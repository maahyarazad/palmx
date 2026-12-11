'use strict';

// The particle-dunes background renders on the GPU, but its scene constants, camera and
// particle logic are plain ES modules. These tests cover everything that can run without a
// browser; the shaders themselves are checked against the original canvas renderer in a real
// browser (see the PR notes).

const test = require('node:test');
const assert = require('node:assert/strict');

const DIR = '../public/src/Components/ParticleJsContainer/dunes';
const load = (name) => import(`${DIR}/${name}.js`);

test('scene constants: light vectors are unit length and the depth mapping round-trips', async () => {
    const { DUNES } = await load('config');
    for (const v of [DUNES.LIGHT, DUNES.HALF_VECTOR]) {
        assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-12);
    }
    // step index -> inverse depth -> step index (this is how the shaders find a depth step)
    for (const k of [0, 1, 57, 109, 218, DUNES.STEPS - 1]) {
        const inv = DUNES.VN + ((DUNES.VF - DUNES.VN) * k) / (DUNES.STEPS - 1);
        assert.ok(Math.abs((DUNES.VN - inv) * DUNES.K_SCALE - k) < 1e-9, `step ${k}`);
    }
});

test('glslConstants: every float literal has a decimal point and the shared values are present', async () => {
    const { glslConstants, DUNES } = await load('config');
    const source = glslConstants({ maxPointSize: 511 });
    for (const line of source.split('\n')) {
        assert.match(line, /^const (float|int|vec[234]) [A-Z_]+ = .+;$/, line);
    }
    for (const match of source.matchAll(/const float \w+ = ([^;]+);/g)) {
        assert.match(match[1], /[.eE]/, `float literal needs a decimal point: ${match[0]}`);
    }
    assert.match(source, new RegExp(`const int STEPS = ${DUNES.STEPS};`));
    assert.match(source, /const float MAX_POINT = 511\.0;/);
    assert.match(source, /const vec4 W_AMP = vec4\(1\.15, 0\.8, 0\.3, 0\.14\);/);
});

test('wavePhases: shaders using reduced phases match absolute-coordinate heights after hours of drift', async () => {
    const { terrainHeight, wavePhases } = await load('terrain');
    const { DUNES } = await load('config');
    const { amp, kx, kz } = DUNES.WAVES;
    // what the shader computes, with the phases stored as float32 like the uniform buffer does
    const relativeHeight = (phases, dx, dz) => {
        let h = 0;
        for (let i = 0; i < 4; i++) h += amp[i] * Math.sin(phases[i] + kx[i] * dx + kz[i] * dz);
        return h;
    };
    const cases = [
        { x: 0, z: 0, t: 0 },
        { x: 6.3, z: 41.7, t: 1.3 },
        { x: -7, z: 7919.4, t: 205.2 }, // ~10 hours of idle drift
        { x: 3.1, z: 123456.789, t: 9876.5 },
    ];
    for (const { x, z, t } of cases) {
        const phases = wavePhases(x, z, t);
        for (const p of phases) assert.ok(p >= 0 && p < Math.PI * 2 + 1e-6);
        for (const [dx, dz] of [[0, 1.1], [3.5, 12], [-9, 40], [20, 85]]) {
            const got = relativeHeight(phases, dx, dz);
            const want = terrainHeight(x + dx, z + dz, t);
            assert.ok(Math.abs(got - want) < 5e-4, `camera (${x}, ${z}, ${t}) offset (${dx}, ${dz}): ${got} vs ${want}`);
        }
    }
});

test('particleCounts: scales with the viewport inside fixed limits', async () => {
    const { particleCounts } = await load('config');
    assert.deepEqual(particleCounts(1440, 900), { N: 72000, M: 200 });
    assert.deepEqual(particleCounts(320, 480), { N: 26000, M: 110 });
    assert.deepEqual(particleCounts(7680, 4320), { N: 110000, M: 320 });
});

test('createParticleState: every particle starts inside the view frustum with a valid lifetime', async () => {
    const { createParticleState, PARTICLE_STRIDE } = await load('particles');
    const { DUNES } = await load('config');
    const tanH = 0.76;
    const count = 5000;
    const data = createParticleState(count, tanH);
    assert.equal(data.length, count * PARTICLE_STRIDE);
    for (let i = 0; i < count; i++) {
        const [x, z, age, life, seed] = data.subarray(i * PARTICLE_STRIDE, (i + 1) * PARTICLE_STRIDE);
        assert.ok(z >= DUNES.NEAR - 1e-4 && z <= DUNES.FAR + 1e-3, `z ${z}`);
        assert.ok(Math.abs(x) <= tanH * z * 1.08 + 1e-4, `x ${x} at z ${z}`);
        assert.ok(life >= 2.5 && life <= 8.5);
        assert.ok(age >= 0 && age <= life);
        assert.ok(seed >= 0 && seed < 1);
    }
});

test('stepCamera: dust lift is the same at 60 Hz and 144 Hz (smoothing is per second, not per frame)', async () => {
    const { createCamera, stepCamera } = await load('camera');
    const simulate = (hz) => {
        const cam = createCamera();
        const dt = 1 / hz;
        let scrollY = 0;
        for (let frame = 0; frame < hz; frame++) { // one second of scrolling at 1000 px/s
            scrollY += 1000 * dt;
            stepCamera(cam, { now: frame * dt * 1000, dt, scrollY, scrollMax: 5000, viewHeight: 900, still: false });
        }
        return cam.vel;
    };
    const at60 = simulate(60);
    const at144 = simulate(144);
    assert.ok(at60 > 0.5 && at60 < 1, `lift should have built up, got ${at60}`);
    assert.ok(Math.abs(at60 - at144) < 0.05, `60 Hz ${at60} vs 144 Hz ${at144}`);
});

test('stepCamera: a page opened part-way down does not spike the dust lift, and reduced motion never lifts', async () => {
    const { createCamera, stepCamera } = await load('camera');
    const cam = createCamera();
    const first = stepCamera(cam, { now: 16, dt: 1 / 60, scrollY: 2400, scrollMax: 4000, viewHeight: 900, still: false });
    assert.equal(first.scrolled, false);
    assert.equal(cam.vel, 0);

    const still = createCamera();
    for (let i = 0; i < 30; i++) {
        stepCamera(still, { now: i * 16, dt: 0, scrollY: i * 100, scrollMax: 4000, viewHeight: 900, still: true });
    }
    assert.equal(still.vel, 0);
    // reduced motion snaps straight to the scroll position instead of easing
    const progress = (29 * 100) / 4000;
    assert.ok(Math.abs(still.z - progress * 40) < 1e-9);
});

test('Motes.update: stays in bounds, respawns, and reports only what is on screen', async () => {
    const { Motes, MOTE_STRIDE } = await load('particles');
    const { DUNES } = await load('config');
    const view = { W: 1440, H: 900, f: 945, cx: 720, horizon: 360, tanH: 720 / 945, dpr: 1 };
    const cam = { x: 0, y: 2.7, z: 0, t: 0 };
    const motes = new Motes(200);
    motes.reset(cam, view.tanH);
    for (let frame = 0; frame < 600; frame++) { // 10 s, flying forward
        const dZ = 0.03;
        cam.z += dZ;
        const visible = motes.update({ dt: 1 / 60, dX: 0, dZ, time: frame * 16, vel: 0.2, still: false, cam, view });
        assert.ok(visible >= 0 && visible <= 200);
        for (let v = 0; v < visible; v++) {
            const [sx, sy, rad, alpha, kind, step] = motes.vertices.subarray(v * MOTE_STRIDE, (v + 1) * MOTE_STRIDE);
            assert.ok(sx >= -40 && sx < view.W + 40 && sy >= -40 && sy < view.H + 40);
            assert.ok(rad > 0 && alpha >= 0 && alpha <= 0.5);
            assert.ok(kind === 0 || kind === 1);
            // negative = nearer than the first depth step, which the shaders skip (nothing can hide it)
            assert.ok(Number.isInteger(step) && step < DUNES.STEPS);
        }
    }
    for (let i = 0; i < motes.count; i++) {
        assert.ok(motes.z[i] >= 0.9 && motes.z[i] <= 40, `z ${motes.z[i]}`);
        assert.ok(motes.age[i] <= motes.life[i] + 1e-3);
    }
});
