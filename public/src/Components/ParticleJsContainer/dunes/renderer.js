/**
 * WebGL2 renderer for the particle-dunes background.
 *
 * The original drew everything in software on the main thread: a 220-step ray march for every
 * screen column plus a per-particle terrain lookup and rasteriser for up to 110,000 particles,
 * then uploaded two full-screen images every frame. Here the GPU does all of it:
 *
 *   1  columns    (c, step) -> screen row where that step's terrain lands          [sW x STEPS]
 *   2  occlusion  running minimum over the steps = the horizon seen so far         [sW x STEPS]
 *   3  surface    shade the dunes at low resolution by searching the horizon        [sW x sH]
 *   4  particles  advance every particle on the GPU (transform feedback), then draw
 *                 them as additive point sprites, skipping any behind a nearer dune
 *   5  composite  smooth the surface up to the screen UNDER the particles
 *
 * The JavaScript left per frame is the camera, a few hundred floating motes and a handful of
 * GL calls. Shaders live in ./shaders as plain .glsl files and are imported with Vite's built-in
 * `?raw` suffix.
 */
import { DUNES, MAX_HEIGHT, glslConstants, particleCounts } from './config.js';
import { wavePhases } from './terrain.js';
import { createCamera, stepCamera } from './camera.js';
import { MOTE_STRIDE, Motes, PARTICLE_STRIDE, createParticleState } from './particles.js';
import { checkProgram, createTarget, deleteTarget, submitProgram } from './gl.js';

import commonSource from './shaders/common.glsl?raw';
import fullscreenVertex from './shaders/fullscreen.vert.glsl?raw';
import columnsFragment from './shaders/columns.frag.glsl?raw';
import occlusionFragment from './shaders/occlusion.frag.glsl?raw';
import surfaceFragment from './shaders/surface.frag.glsl?raw';
import compositeFragment from './shaders/composite.frag.glsl?raw';
import updateVertex from './shaders/particles.update.vert.glsl?raw';
import particlesVertex from './shaders/particles.draw.vert.glsl?raw';
import motesVertex from './shaders/motes.vert.glsl?raw';
import spriteFragment from './shaders/sprite.frag.glsl?raw';

const { STEPS, CELL, VN, K_SCALE } = DUNES;

// Texture units: each render target keeps its own, so no pass ever samples what it writes.
const UNIT_SY = 0;
const UNIT_OCCLUSION = 1;
const UNIT_SURFACE = 2;

// Layout of the Frame uniform block in common.glsl (7 x vec4, std140)
const FRAME_FLOATS = 28;

const NOOP_FRAGMENT = 'void main() {}';

function defaultGetScroll() {
    return { y: window.scrollY, max: document.documentElement.scrollHeight - window.innerHeight };
}

function computeView(width, height, devicePixelRatio) {
    let dpr = Math.min(devicePixelRatio || 1, DUNES.MAX_DPR);
    if (width * height * dpr * dpr > DUNES.MAX_BUFFER_PIXELS) dpr = Math.sqrt(DUNES.MAX_BUFFER_PIXELS / (width * height));
    const f = Math.max(height * 1.05, width * 0.55);
    return {
        W: width,
        H: height,
        dpr,
        dW: Math.round(width * dpr),
        dH: Math.round(height * dpr),
        sW: Math.ceil(width / CELL),
        sH: Math.ceil(height / CELL),
        f,
        cx: width / 2,
        horizon: height * 0.4,
        tanH: width / 2 / f,
    };
}

/** First depth step whose terrain can reach the screen at all; nearer ones are below the bottom edge. */
function firstUsefulStep(camY, view) {
    const clearance = camY - MAX_HEIGHT;
    if (clearance <= 0) return 0;
    const nearestVisible = (clearance * view.f) / (view.sH * CELL - view.horizon);
    if (nearestVisible <= DUNES.NEAR) return 0;
    return Math.min(STEPS - 1, Math.max(0, Math.floor((VN - 1 / nearestVisible) * K_SCALE) - 1));
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} [options]
 * @param {boolean} [options.reducedMotion] render still frames only (re-rendered when the page scrolls)
 * @param {() => {y: number, max: number}} [options.getScroll] scroll position and scroll range
 * @param {boolean} [options.failIfMajorPerformanceCaveat] give up instead of using a software renderer
 * @returns the renderer, or null when WebGL2 is unavailable or the shaders did not build
 */
export function createDunesRenderer(canvas, options = {}) {
    const {
        reducedMotion = false,
        getScroll = defaultGetScroll,
        failIfMajorPerformanceCaveat = true,
    } = options;

    const gl = canvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        failIfMajorPerformanceCaveat,
    });
    if (!gl) {
        console.warn('[dunes] WebGL2 is not available here; showing the static sky only.');
        return null;
    }

    // ---- Programs ----------------------------------------------------------------------------
    const maxPointSize = Math.floor(gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1]);
    const header = [
        '#version 300 es',
        'precision highp float;',
        'precision highp int;',
        'precision highp sampler2D;',
        glslConstants({ maxPointSize }),
        commonSource,
    ].join('\n');

    const sources = {
        columns: [fullscreenVertex, columnsFragment],
        occlusion: [fullscreenVertex, occlusionFragment],
        surface: [fullscreenVertex, surfaceFragment],
        composite: [fullscreenVertex, compositeFragment],
        update: [updateVertex, NOOP_FRAGMENT, ['vState', 'vSeed']],
        particles: [particlesVertex, spriteFragment],
        motes: [motesVertex, spriteFragment],
    };
    const programs = {};
    try {
        const submitted = Object.entries(sources).map(([name, [vertex, fragment, feedback]]) =>
            submitProgram(gl, name, `${header}\n${vertex}`, `${header}\n${fragment}`, feedback));
        for (const entry of submitted) programs[entry.name] = checkProgram(gl, entry);
    } catch (error) {
        console.error('[dunes]', error.message);
        for (const program of Object.values(programs)) gl.deleteProgram(program);
        return null;
    }

    const samplers = {
        occlusion: { uSy: UNIT_SY },
        surface: { uOcc: UNIT_OCCLUSION },
        composite: { uSurface: UNIT_SURFACE },
        particles: { uOcc: UNIT_OCCLUSION },
        motes: { uOcc: UNIT_OCCLUSION },
    };
    for (const [name, program] of Object.entries(programs)) {
        const block = gl.getUniformBlockIndex(program, 'Frame');
        if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(program, block, 0);
        gl.useProgram(program);
        for (const [uniform, unit] of Object.entries(samplers[name] || {})) {
            gl.uniform1i(gl.getUniformLocation(program, uniform), unit);
        }
    }

    // ---- Per-frame uniforms ------------------------------------------------------------------
    const frameData = new ArrayBuffer(FRAME_FLOATS * 4);
    const frameFloats = new Float32Array(frameData);
    const frameInts = new Int32Array(frameData);
    const phases = new Float32Array(4);
    const frameBuffer = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, frameBuffer);
    gl.bufferData(gl.UNIFORM_BUFFER, frameData.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, frameBuffer);

    const emptyVertexArray = gl.createVertexArray(); // fullscreen passes generate their vertices from gl_VertexID

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DITHER);
    gl.clearColor(0, 0, 0, 0);

    // ---- State that depends on the viewport size -----------------------------------------------
    let view = null;
    let pendingSize = null;
    let targets = null; // { sy, occlusion, surface }
    let particles = null; // { count, current, buffers, vaos, feedback }
    let motes = null;
    let moteResources = null; // { count, buffer, vao }

    function createTargets() {
        deleteTarget(gl, targets?.sy);
        deleteTarget(gl, targets?.occlusion);
        deleteTarget(gl, targets?.surface);
        gl.activeTexture(gl.TEXTURE0 + UNIT_SY);
        const sy = createTarget(gl, view.sW, STEPS, gl.NEAREST);
        gl.activeTexture(gl.TEXTURE0 + UNIT_OCCLUSION);
        const occlusion = createTarget(gl, view.sW, STEPS, gl.NEAREST);
        gl.activeTexture(gl.TEXTURE0 + UNIT_SURFACE);
        const surface = createTarget(gl, view.sW, view.sH, gl.LINEAR);
        targets = { sy, occlusion, surface };
    }

    function deleteParticles() {
        if (!particles) return;
        particles.buffers.forEach((buffer) => gl.deleteBuffer(buffer));
        particles.vaos.forEach((vao) => gl.deleteVertexArray(vao));
        particles.feedback.forEach((tf) => gl.deleteTransformFeedback(tf));
        particles = null;
    }

    function createParticles(count) {
        deleteParticles();
        const initial = createParticleState(count, view.tanH);
        const stride = PARTICLE_STRIDE * 4;
        const buffers = [gl.createBuffer(), gl.createBuffer()];
        buffers.forEach((buffer, i) => {
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            if (i === 0) gl.bufferData(gl.ARRAY_BUFFER, initial, gl.DYNAMIC_COPY);
            else gl.bufferData(gl.ARRAY_BUFFER, initial.byteLength, gl.DYNAMIC_COPY);
        });
        // vaos[i] reads buffers[i]; feedback[i] writes buffers[i]. A buffer is never both in one pass.
        const vaos = buffers.map((buffer) => {
            const vao = gl.createVertexArray();
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.enableVertexAttribArray(0);
            gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0);
            gl.enableVertexAttribArray(1);
            gl.vertexAttribPointer(1, 1, gl.FLOAT, false, stride, 16);
            return vao;
        });
        const feedback = buffers.map((buffer) => {
            const tf = gl.createTransformFeedback();
            gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf);
            gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffer);
            return tf;
        });
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        particles = { count, current: 0, buffers, vaos, feedback };
    }

    function createMoteResources(count) {
        if (moteResources) {
            gl.deleteBuffer(moteResources.buffer);
            gl.deleteVertexArray(moteResources.vao);
        }
        const stride = MOTE_STRIDE * 4;
        const buffer = gl.createBuffer();
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, count * stride, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 16);
        gl.bindVertexArray(null);
        moteResources = { count, buffer, vao };
    }

    function applySize({ width, height, devicePixelRatio }) {
        const previous = view;
        view = computeView(width, height, devicePixelRatio);
        if (canvas.width !== view.dW || canvas.height !== view.dH) {
            canvas.width = view.dW;
            canvas.height = view.dH;
        }
        if (!previous || previous.sW !== view.sW || previous.sH !== view.sH) createTargets();

        // Keep the particles when only the height changed a little (mobile address bars resize
        // the viewport while scrolling); only a different count needs a fresh field.
        const counts = particleCounts(width, height);
        if (!particles || particles.count !== counts.N) createParticles(counts.N);
        if (!motes || motes.count !== counts.M) {
            motes = new Motes(counts.M);
            motes.reset(cam, view.tanH);
            createMoteResources(counts.M);
        }
        dirty = true;
    }

    // ---- Frame -------------------------------------------------------------------------------
    const cam = createCamera();
    let still = reducedMotion;
    let dirty = true;
    let lastNow = null;
    let frameCounter = 0;
    const debugState = { hideSurface: false };

    function writeFrameUniforms({ kStart, dX, dZ, dt }) {
        const u = frameFloats;
        wavePhases(cam.x, cam.z, cam.t, phases);
        u.set(phases, 0);
        u[4] = view.W; u[5] = view.H; u[6] = view.f; u[7] = view.horizon;
        u[8] = view.cx; u[9] = cam.y; u[10] = view.tanH; u[11] = view.dpr;
        u[12] = cam.vel; u[13] = still ? 1 : 0; u[14] = kStart; u[15] = dt;
        u[16] = dX; u[17] = dZ; u[18] = view.sW; u[19] = view.sH;
        u[20] = view.dW; u[21] = view.dH; u[22] = 0; u[23] = 0;
        frameInts[24] = frameCounter;
        gl.bindBuffer(gl.UNIFORM_BUFFER, frameBuffer);
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, frameData);
    }

    function drawFullscreen(program, target, width, height) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.framebuffer : null);
        gl.viewport(0, 0, width, height);
        gl.useProgram(program);
        gl.bindVertexArray(emptyVertexArray);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function advanceParticles() {
        const source = particles.current;
        const destination = 1 - source;
        gl.useProgram(programs.update);
        gl.bindVertexArray(particles.vaos[source]);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, particles.feedback[destination]);
        gl.enable(gl.RASTERIZER_DISCARD);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, particles.count);
        gl.endTransformFeedback();
        gl.disable(gl.RASTERIZER_DISCARD);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        particles.current = destination;
    }

    function renderFrame(now) {
        if (pendingSize) {
            const size = pendingSize;
            pendingSize = null;
            applySize(size);
        }
        if (!view) return false;

        if (lastNow === null) lastNow = now - 1000 / 60;
        const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
        lastNow = now;

        const scroll = getScroll();
        const moved = stepCamera(cam, { now, dt, scrollY: scroll.y, scrollMax: scroll.max, viewHeight: view.H, still });
        if (still && !dirty && !moved.scrolled) return false;
        dirty = false;
        frameCounter = (frameCounter + 1) | 0;

        const particleDt = still ? 0 : dt;
        writeFrameUniforms({ kStart: firstUsefulStep(cam.y, view), dX: moved.dX, dZ: moved.dZ, dt: particleDt });

        // 1-3: dune surface and the horizon the particles are tested against
        drawFullscreen(programs.columns, targets.sy, view.sW, STEPS);
        drawFullscreen(programs.occlusion, targets.occlusion, view.sW, STEPS);
        drawFullscreen(programs.surface, targets.surface, view.sW, view.sH);

        // 4: particles (and a few hundred motes) into the screen
        advanceParticles();
        const visibleMotes = motes.update({
            dt: particleDt, dX: moved.dX, dZ: moved.dZ, time: now, vel: cam.vel, still, cam, view,
        });

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, view.dW, view.dH);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE); // everything is premultiplied; dots and glows add up
        gl.useProgram(programs.particles);
        gl.bindVertexArray(particles.vaos[particles.current]);
        gl.drawArrays(gl.POINTS, 0, particles.count);
        if (visibleMotes > 0) {
            gl.useProgram(programs.motes);
            gl.bindVertexArray(moteResources.vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, moteResources.buffer);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, motes.vertices, 0, visibleMotes * MOTE_STRIDE);
            gl.drawArrays(gl.POINTS, 0, visibleMotes);
        }

        // 5: the surface goes underneath: result = particles + surface * (1 - particles.alpha)
        if (!debugState.hideSurface) {
            gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ONE_MINUS_DST_ALPHA, gl.ONE);
            drawFullscreen(programs.composite, null, view.dW, view.dH);
        }
        gl.disable(gl.BLEND);
        return true;
    }

    // ---- Loop and public API -------------------------------------------------------------------
    let raf = 0;
    let running = false;
    let disposed = false;

    function tick(now) {
        raf = 0;
        if (disposed || !running) return;
        renderFrame(now);
        if (!still) schedule();
    }

    function schedule() {
        if (!raf && !disposed) raf = requestAnimationFrame(tick);
    }

    function readTarget(target) {
        const data = new Uint8Array(target.width * target.height * 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
        gl.readPixels(0, 0, target.width, target.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { width: target.width, height: target.height, data };
    }

    return {
        /** The size is applied before the next frame, so a burst of resize events costs one rebuild. */
        resize(width, height, devicePixelRatio = 1) {
            pendingSize = { width, height, devicePixelRatio };
            dirty = true;
            if (running) schedule();
        },
        setReducedMotion(value) {
            if (still === value) return;
            still = value;
            dirty = true;
            if (running) schedule();
        },
        /** Re-render soon (needed in reduced-motion mode, where nothing else would). */
        invalidate() {
            dirty = true;
            if (running) schedule();
        },
        start() {
            running = true;
            schedule();
        },
        stop() {
            running = false;
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
        },
        /** Renders one frame right now (what the loop does each tick). */
        renderFrame,
        dispose() {
            disposed = true;
            running = false;
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
            deleteParticles();
            if (moteResources) {
                gl.deleteBuffer(moteResources.buffer);
                gl.deleteVertexArray(moteResources.vao);
            }
            deleteTarget(gl, targets?.sy);
            deleteTarget(gl, targets?.occlusion);
            deleteTarget(gl, targets?.surface);
            Object.values(programs).forEach((program) => gl.deleteProgram(program));
            gl.deleteBuffer(frameBuffer);
            gl.deleteVertexArray(emptyVertexArray);
        },
        /** Read-back helpers for tests and debugging. Not used in normal operation. */
        debug: {
            gl,
            state: debugState,
            get view() { return view; },
            get camera() { return cam; },
            readColumns: () => readTarget(targets.sy),
            readSurface: () => readTarget(targets.surface),
            readHorizon: () => readTarget(targets.occlusion),
            readFrame() {
                const data = new Uint8Array(view.dW * view.dH * 4);
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                gl.readPixels(0, 0, view.dW, view.dH, gl.RGBA, gl.UNSIGNED_BYTE, data);
                return { width: view.dW, height: view.dH, data };
            },
            readParticles() {
                const data = new Float32Array(particles.count * PARTICLE_STRIDE);
                gl.bindBuffer(gl.COPY_READ_BUFFER, particles.buffers[particles.current]);
                gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, data);
                gl.bindBuffer(gl.COPY_READ_BUFFER, null);
                return data;
            },
        },
    };
}
