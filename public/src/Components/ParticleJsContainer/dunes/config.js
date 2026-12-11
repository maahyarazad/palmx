/**
 * Scene constants for the particle dunes background.
 *
 * Single source of truth: the JS side reads DUNES directly and every GLSL program gets the
 * same numbers through glslConstants(), so the CPU helpers (camera height, floating dust)
 * and the shaders can never drift apart.
 */
const normalize = (v) => {
    const length = Math.hypot(...v);
    return v.map((c) => c / length);
};

const NEAR = 1.1;
const FAR = 85;
const STEPS = 220; // depth samples per screen column
const VN = 1 / NEAR;
const VF = 1 / FAR;

// Light comes from the upper right, behind the dunes.
const LIGHT = normalize([0.5, 0.55, 0.67]);
const HALF_VECTOR = normalize([LIGHT[0], LIGHT[1] + 0.25, LIGHT[2] - 1]);

export const DUNES = Object.freeze({
    NEAR,
    FAR,
    STEPS,
    VN,
    VF,
    /** Converts an inverse depth to a (fractional) depth step index. */
    K_SCALE: (STEPS - 1) / (VN - VF),
    /** CSS px per surface pixel: the dune surface is shaded at low resolution, then smoothed. */
    CELL: 4,
    /** How far the camera flies over the whole page. */
    TRAVEL: 40,
    MAX_DPR: 1.5,
    MAX_BUFFER_PIXELS: 3.4e6,
    LIGHT,
    HALF_VECTOR,
    // Four layered sine waves make the soft, rolling dunes: h = sum(amp * sin(kx*x + kz*z + phase + speed*t))
    WAVES: Object.freeze({
        amp: [1.15, 0.8, 0.3, 0.14],
        kx: [0.17, -0.09, 0.38, 0.12],
        kz: [0.09, 0.21, -0.16, 0.47],
        phase: [0, 1.7, 0.6, 2.3],
        speed: [0.7, -0.45, 1.1, -0.3],
    }),
    // 0-255 colours
    PALETTE: Object.freeze({
        dark: [20, 25, 50],
        lit: [118, 126, 172],
        sheen: [150, 152, 182],
        haze: [40, 45, 68],
        dot: [205, 212, 245],
    }),
    /** Screen-space horizon values are stored as 16-bit fixed point in this range (CSS px). */
    OCC_MIN: -1024,
    OCC_RANGE: 8192,
    /** Offset (CSS px) of the 3x3 kernel that reproduces the old `filter: blur(1.5px)` (sigma 1.5). */
    BLUR_OFFSET: 2,
    /** The old CSS also scaled the surface layer by 1.01 to hide the blurred edges. */
    SURFACE_SCALE: 1.01,
});

/** Highest point of the terrain (all four waves at their crest). */
export const MAX_HEIGHT = DUNES.WAVES.amp.reduce((sum, a) => sum + a, 0);

/** How many surface particles (N) and floating dust motes (M) a viewport gets. */
export function particleCounts(width, height) {
    const area = (width * height) / (1440 * 900);
    return {
        N: Math.round(Math.min(110000, Math.max(26000, 72000 * area))),
        M: Math.round(Math.min(320, Math.max(110, 200 * area))),
    };
}

// GLSL needs a decimal point on float literals.
const num = (n) => {
    const text = String(n);
    return /[.eE]/.test(text) ? text : `${text}.0`;
};
const vec = (values) => `vec${values.length}(${values.map(num).join(', ')})`;

/** GLSL `const` declarations shared by every program (placed before common.glsl). */
export function glslConstants({ maxPointSize = 64 } = {}) {
    const { WAVES, PALETTE } = DUNES;
    return [
        `const float PI = 3.14159265358979;`,
        `const int STEPS = ${DUNES.STEPS};`,
        `const float NEAR = ${num(DUNES.NEAR)};`,
        `const float FAR = ${num(DUNES.FAR)};`,
        `const float VN = ${num(DUNES.VN)};`,
        `const float VF = ${num(DUNES.VF)};`,
        `const float K_SCALE = ${num(DUNES.K_SCALE)};`,
        `const float CELL = ${num(DUNES.CELL)};`,
        `const float OCC_MIN = ${num(DUNES.OCC_MIN)};`,
        `const float OCC_RANGE = ${num(DUNES.OCC_RANGE)};`,
        `const float BLUR_OFFSET = ${num(DUNES.BLUR_OFFSET)};`,
        `const float SURFACE_SCALE = ${num(DUNES.SURFACE_SCALE)};`,
        `const float MAX_POINT = ${num(maxPointSize)};`,
        `const vec4 W_AMP = ${vec(WAVES.amp)};`,
        `const vec4 W_KX = ${vec(WAVES.kx)};`,
        `const vec4 W_KZ = ${vec(WAVES.kz)};`,
        `const vec3 LIGHT = ${vec(DUNES.LIGHT)};`,
        `const vec3 HALF_VEC = ${vec(DUNES.HALF_VECTOR)};`,
        `const vec3 DARK = ${vec(PALETTE.dark)};`,
        `const vec3 LIT = ${vec(PALETTE.lit)};`,
        `const vec3 SHEEN = ${vec(PALETTE.sheen)};`,
        `const vec3 HAZE = ${vec(PALETTE.haze)};`,
        `const vec3 DOT_COLOR = ${vec(PALETTE.dot)};`,
    ].join('\n');
}
