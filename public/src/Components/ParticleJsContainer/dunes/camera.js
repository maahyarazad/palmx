import { DUNES } from './config.js';
import { terrainHeight } from './terrain.js';

/**
 * Camera that flies over the dunes as the page scrolls.
 *
 * Same behaviour as the original canvas version, except that every smoothing constant is now
 * expressed per second instead of per frame, so a 120 Hz display behaves like a 60 Hz one
 * (the per-frame constants made the dust react twice as fast at 120 Hz).
 */
export function createCamera() {
    return { x: 0, z: 0, y: 2.7, t: 0, vel: 0, lastScroll: null };
}

// 60 fps equivalents of the old per-frame factors: 0.3 (attack) and 0.035 (settle).
const VEL_ATTACK_SECONDS = 0.0467;
const VEL_SETTLE_SECONDS = 0.4677;
// A scroll of 3 % of the viewport height per frame at 60 fps (1.8 viewport heights per second) is full lift.
const FULL_LIFT_VIEWPORTS_PER_SECOND = 1.8;

/**
 * Advances the camera by one frame.
 * @returns {{dX: number, dZ: number, scrolled: boolean}} camera travel since the last frame
 */
export function stepCamera(cam, { now, dt, scrollY, scrollMax, viewHeight, still }) {
    const delta = cam.lastScroll === null ? 0 : scrollY - cam.lastScroll;
    cam.lastScroll = scrollY;

    if (!still) {
        const speed = Math.abs(delta) / Math.max(dt, 1 / 240);
        const target = Math.min(1, speed / (FULL_LIFT_VIEWPORTS_PER_SECOND * viewHeight));
        const tau = target > cam.vel ? VEL_ATTACK_SECONDS : VEL_SETTLE_SECONDS;
        cam.vel += (target - cam.vel) * (1 - Math.exp(-dt / tau));
    }

    const progress = scrollMax > 0 ? Math.min(1, Math.max(0, scrollY / scrollMax)) : 0;
    const targetX = 7 * Math.sin(progress * 2.4);
    const targetZ = progress * DUNES.TRAVEL + (still ? 0 : now * 0.00022); // slow idle drift
    const targetT = progress * 1.3 + (still ? 0 : now * 0.00003);
    const k = still ? 1 : 1 - Math.exp(-dt * 3.2);

    const oldX = cam.x;
    const oldZ = cam.z;
    cam.x += (targetX - cam.x) * k;
    cam.z += (targetZ - cam.z) * k;
    cam.t += (targetT - cam.t) * k;

    // Stay above the dunes right in front of the camera
    const groundAhead = terrainHeight(cam.x, cam.z + 1.4, cam.t);
    const targetY = Math.max(2.7 - 0.45 * progress, groundAhead + 1.0);
    cam.y += (targetY - cam.y) * k;

    return { dX: cam.x - oldX, dZ: cam.z - oldZ, scrolled: delta !== 0 };
}
