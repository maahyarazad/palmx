import { DUNES } from './config.js';
import { terrainHeight } from './terrain.js';

const { VN, VF, K_SCALE } = DUNES;

/** Floats per surface particle in the GPU buffer: x, z, age, life, seed. */
export const PARTICLE_STRIDE = 5;

/**
 * Initial state of the surface particles (the GPU advances and respawns them after that).
 * Positions are relative to the camera; particles sit on the terrain, so y is never stored.
 */
export function createParticleState(count, tanH, rnd = Math.random) {
    const data = new Float32Array(count * PARTICLE_STRIDE);
    for (let i = 0; i < count; i++) {
        const o = i * PARTICLE_STRIDE;
        // Sample evenly in inverse depth so dots spread evenly down the screen
        const z = 1 / (VF + (VN - VF) * Math.pow(rnd(), 1.35));
        const life = 2.5 + rnd() * 6;
        data[o] = (rnd() * 2 - 1) * tanH * z * 1.08;
        data[o + 1] = z;
        data[o + 2] = rnd() * life; // start part-way through its life so the field does not pulse in unison
        data[o + 3] = life;
        data[o + 4] = rnd();
    }
    return data;
}

/** Floats per mote in the vertex buffer: screenX, screenY, radius (device px), alpha, kind, depth step. */
export const MOTE_STRIDE = 6;

/**
 * Floating dust above the dunes. There are only a few hundred, so they are simulated on the CPU;
 * the GPU does the occlusion test and the drawing.
 */
export class Motes {
    constructor(count) {
        this.count = count;
        this.x = new Float32Array(count);
        this.y = new Float32Array(count);
        this.z = new Float32Array(count);
        this.age = new Float32Array(count);
        this.life = new Float32Array(count);
        this.seed = new Float32Array(count);
        this.vertices = new Float32Array(count * MOTE_STRIDE);
    }

    respawn(i, cam, tanH, rnd = Math.random) {
        const z = 1.4 + Math.pow(rnd(), 1.6) * 34;
        const x = (rnd() * 2 - 1) * tanH * z * 1.05;
        this.z[i] = z;
        this.x[i] = x;
        this.y[i] = terrainHeight(cam.x + x, cam.z + z, cam.t) + 0.05 + rnd() * 1.6;
        this.life[i] = 4 + rnd() * 8;
        this.age[i] = 0;
        this.seed[i] = rnd();
    }

    reset(cam, tanH, rnd = Math.random) {
        for (let i = 0; i < this.count; i++) {
            this.respawn(i, cam, tanH, rnd);
            this.age[i] = rnd() * this.life[i];
        }
    }

    /**
     * Advances the motes and fills `vertices` with the ones on screen.
     * @returns {number} how many vertices were written
     */
    update({ dt, dX, dZ, time, vel, still, cam, view }, rnd = Math.random) {
        const { W, H, f, cx, horizon, tanH, dpr } = view;
        const out = this.vertices;
        let visible = 0;
        for (let i = 0; i < this.count; i++) {
            const s = this.seed[i];
            let z = this.z[i] - dZ;
            let x = this.x[i] - dX + (still ? 0 : Math.sin(time * 0.0003 + s * 20) * 0.04 * dt);
            let y = this.y[i] + (still ? 0 : (0.03 + 0.1 * s + vel * 2.2 * s) * dt);
            let age = this.age[i] + dt;
            if (age > this.life[i] || z < 0.9 || z > 40 || Math.abs(x) > tanH * z * 1.15 || y > cam.y + 2.5) {
                this.respawn(i, cam, tanH, rnd);
                z = this.z[i];
                x = this.x[i];
                y = this.y[i];
                age = 0;
            }
            this.z[i] = z;
            this.x[i] = x;
            this.y[i] = y;
            this.age[i] = age;

            const inv = 1 / z;
            const sx = cx + x * f * inv;
            const sy = horizon - (y - cam.y) * f * inv;
            if (sx < -40 || sx >= W + 40 || sy < -40 || sy >= H + 40) continue;

            let env = still ? 0.8 : Math.sin((Math.PI * age) / this.life[i]) * 1.5;
            if (env > 1) env = 1;
            const fog = 1 - Math.exp(-z * 0.04);
            const o = visible * MOTE_STRIDE;
            out[o] = sx;
            out[o + 1] = sy;
            if (z < 3) { // close: a soft, faint bokeh disc
                out[o + 2] = (6 + (14 * (3 - z)) / 2.1) * dpr;
                out[o + 3] = 0.16 * env;
                out[o + 4] = 1;
            } else { // far: a small glow
                out[o + 2] = (1.4 + 9 * inv) * dpr;
                out[o + 3] = 0.5 * env * (1 - fog);
                out[o + 4] = 0;
            }
            out[o + 5] = Math.trunc((VN - inv) * K_SCALE) - 1; // nearest depth step in front of the mote
            visible++;
        }
        return visible;
    }
}
