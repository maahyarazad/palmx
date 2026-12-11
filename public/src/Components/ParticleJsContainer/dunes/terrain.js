import { DUNES } from './config.js';

const { amp, kx, kz, phase, speed } = DUNES.WAVES;
const TAU = Math.PI * 2;

/** Terrain height at world position (x, z) and time t (double precision, used on the CPU). */
export function terrainHeight(x, z, t) {
    let height = 0;
    for (let i = 0; i < 4; i++) {
        height += amp[i] * Math.sin(kx[i] * x + kz[i] * z + phase[i] + speed[i] * t);
    }
    return height;
}

/**
 * Phase of each wave at the camera position, reduced to [0, 2*PI).
 *
 * The GPU never sees world coordinates: it evaluates the terrain relative to the camera as
 * sin(phases + kx*dx + kz*dz). Reducing the large part (camera travel and time grow without
 * bound, the idle drift never stops) in double precision here keeps float32 shaders accurate
 * however long the page stays open.
 */
export function wavePhases(camX, camZ, camT, out = new Float32Array(4)) {
    for (let i = 0; i < 4; i++) {
        const a = kx[i] * camX + kz[i] * camZ + phase[i] + speed[i] * camT;
        out[i] = a - TAU * Math.floor(a / TAU);
    }
    return out;
}
