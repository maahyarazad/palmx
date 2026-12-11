// Small WebGL2 helpers: parallel-friendly program builds and render targets.

function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
}

/**
 * Starts compiling and linking a program without waiting for the result, so every program of
 * the renderer builds in parallel on drivers that support it. Call checkProgram() afterwards.
 */
export function submitProgram(gl, name, vertexSource, fragmentSource, feedbackVaryings) {
    const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    if (feedbackVaryings) gl.transformFeedbackVaryings(program, feedbackVaryings, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(program);
    return { name, program, vertex, fragment };
}

/** Waits for a submitted program; throws with the driver's log if it did not build. */
export function checkProgram(gl, submitted) {
    const { name, program, vertex, fragment } = submitted;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const logs = [
            gl.getShaderInfoLog(vertex) && `vertex: ${gl.getShaderInfoLog(vertex)}`,
            gl.getShaderInfoLog(fragment) && `fragment: ${gl.getShaderInfoLog(fragment)}`,
            gl.getProgramInfoLog(program) && `link: ${gl.getProgramInfoLog(program)}`,
        ].filter(Boolean);
        throw new Error(`shader program "${name}" failed to build\n${logs.join('\n')}`);
    }
    gl.detachShader(program, vertex);
    gl.detachShader(program, fragment);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return program;
}

/** An RGBA8 texture with a framebuffer to draw into it. */
export function createTarget(gl, width, height, filter) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(framebuffer);
        gl.deleteTexture(texture);
        throw new Error(`${width}x${height} render target is incomplete (0x${status.toString(16)})`);
    }
    return { texture, framebuffer, width, height };
}

export function deleteTarget(gl, target) {
    if (!target) return;
    gl.deleteFramebuffer(target.framebuffer);
    gl.deleteTexture(target.texture);
}
