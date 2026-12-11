import { useEffect, useRef } from "react";
import "./ParticleJsContainer.css";

/**
 * Full-screen animated background: a field of light particles drawn over rolling
 * dunes on two canvases (no static image). The camera flies forward as the page
 * scrolls and scroll speed kicks dust off the surface. Respects
 * prefers-reduced-motion (renders still frames only).
 *
 * Ported from particle-dunes.html; the algorithm is unchanged.
 */
const ParticleJsContainer = () => {
    const surfaceRef = useRef(null);
    const dotsRef = useRef(null);

    useEffect(() => {
        const surfCanvas = surfaceRef.current;
        const dotCanvas = dotsRef.current;
        let raf = 0;
        const sctx = surfCanvas.getContext('2d');
        const dctx = dotCanvas.getContext('2d');
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  
        // ---- World / camera constants -------------------------------------------
        const NEAR = 1.1, FAR = 85, VN = 1 / NEAR, VF = 1 / FAR;
        const STEPS = 220;          // depth samples per screen column (terrain ray march)
        const CELL = 4;             // CSS px per surface pixel (surface is drawn low-res, then smoothed)
        const TRAVEL = 40;          // how far the camera flies over the whole page
  
        // Light comes from the upper right, behind the dunes (like the reference image)
        const L = norm(0.5, 0.55, 0.67);
        const HV = norm(L[0], L[1] + 0.25, L[2] - 1);   // half vector with the view direction, for crest sheen
  
        const DARK = [20, 25, 50], LIT = [118, 126, 172], SHEEN = [150, 152, 182], HAZE = [40, 45, 68];
        const DOT = [205, 212, 245];
  
        function norm(x, y, z) { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; }
  
        // ---- Terrain: a few layered sine waves make soft, rolling dunes ------------
        let TH = 0, TGX = 0, TGZ = 0, LAM = 0, SPEC = 0;
        function terrain(x, z, t) {
          const a1 = 0.17 * x + 0.09 * z + t * 0.7;
          const a2 = -0.09 * x + 0.21 * z + 1.7 - t * 0.45;
          const a3 = 0.38 * x - 0.16 * z + 0.6 + t * 1.1;
          const a4 = 0.12 * x + 0.47 * z + 2.3 - t * 0.3;
          const s1 = Math.sin(a1), c1 = Math.cos(a1);
          const s2 = Math.sin(a2), c2 = Math.cos(a2);
          const s3 = Math.sin(a3), c3 = Math.cos(a3);
          const s4 = Math.sin(a4), c4 = Math.cos(a4);
          TH  = 1.15 * s1 + 0.8 * s2 + 0.3 * s3 + 0.14 * s4;
          TGX = 0.1955 * c1 - 0.072 * c2 + 0.114 * c3 + 0.0168 * c4;
          TGZ = 0.1035 * c1 + 0.168 * c2 - 0.048 * c3 + 0.0658 * c4;
        }
        function light() {
          const inv = 1 / Math.sqrt(TGX * TGX + 1 + TGZ * TGZ);
          const nx = -TGX * inv, ny = inv, nz = -TGZ * inv;
          const l = nx * L[0] + ny * L[1] + nz * L[2];
          LAM = l < 0.2 ? 0 : (l - 0.2) / 0.8;
          let h = nx * HV[0] + ny * HV[1] + nz * HV[2];
          h = h > 0 ? h : 0; h *= h; h *= h; h *= h; h *= h;
          SPEC = h;
        }
  
        // ---- Sizing ---------------------------------------------------------------
        let W, H, dpr, dW, dH, dImg, dData, d32, sW, sH, sImg, s32, occ, f, cx, horizon, tanH;
        const stepDz = new Float32Array(STEPS);
        for (let k = 0; k < STEPS; k++) stepDz[k] = 1 / (VN + (VF - VN) * k / (STEPS - 1));
        const kScale = (STEPS - 1) / (VN - VF);
  
        // Particles on the surface
        let N = 0, px, pz, age, life, seed;
        // Floating dust above the surface
        let M = 0, mx, my, mz, mage, mlife, mseed;
        // Sprite queue for glints / bokeh drawn after the pixel pass
        let spark = new Float32Array(4 * 4000), sparkN = 0;
  
        function resize() {
          W = innerWidth; H = innerHeight;
          dpr = Math.min(window.devicePixelRatio || 1, 1.5);
          if (W * H * dpr * dpr > 3.4e6) dpr = Math.sqrt(3.4e6 / (W * H));
          dW = Math.round(W * dpr); dH = Math.round(H * dpr);
          dotCanvas.width = dW; dotCanvas.height = dH;
          dImg = dctx.createImageData(dW, dH); dData = dImg.data; d32 = new Uint32Array(dData.buffer);
  
          sW = Math.ceil(W / CELL); sH = Math.ceil(H / CELL);
          surfCanvas.width = sW; surfCanvas.height = sH;
          sImg = sctx.createImageData(sW, sH); s32 = new Uint32Array(sImg.data.buffer);
          occ = new Float32Array(sW * STEPS);
  
          f = Math.max(H * 1.05, W * 0.55);
          cx = W / 2; horizon = H * 0.4; tanH = (W / 2) / f;
  
          const area = (W * H) / (1440 * 900);
          N = Math.round(Math.min(110000, Math.max(26000, 72000 * area)));
          px = new Float32Array(N); pz = new Float32Array(N);
          age = new Float32Array(N); life = new Float32Array(N); seed = new Float32Array(N);
          for (let i = 0; i < N; i++) { spawn(i); age[i] = Math.random() * life[i]; }
  
          M = Math.round(Math.min(320, Math.max(110, 200 * area)));
          mx = new Float32Array(M); my = new Float32Array(M); mz = new Float32Array(M);
          mage = new Float32Array(M); mlife = new Float32Array(M); mseed = new Float32Array(M);
          for (let i = 0; i < M; i++) { spawnMote(i); mage[i] = Math.random() * mlife[i]; }
          dirty = true;
        }
  
        function spawn(i) {
          // Sample evenly in inverse depth so dots spread evenly down the screen
          const v = VF + (VN - VF) * Math.pow(Math.random(), 1.35);
          const z = 1 / v;
          pz[i] = z;
          px[i] = (Math.random() * 2 - 1) * tanH * z * 1.08;
          life[i] = 2.5 + Math.random() * 6;
          age[i] = 0;
          seed[i] = Math.random();
        }
        function spawnMote(i) {
          const z = 1.4 + Math.pow(Math.random(), 1.6) * 34;
          const x = (Math.random() * 2 - 1) * tanH * z * 1.05;
          terrain(camX + x, camZ + z, camT);
          mz[i] = z; mx[i] = x; my[i] = TH + 0.05 + Math.random() * 1.6;
          mlife[i] = 4 + Math.random() * 8; mage[i] = 0; mseed[i] = Math.random();
        }
  
        // ---- Camera driven by scroll ---------------------------------------------
        let camX = 0, camZ = 0, camY = 2.7, camT = 0;
        let lastScroll = scrollY, vel = 0, dirty = true;
  
        function progress() {
          const max = document.documentElement.scrollHeight - innerHeight;
          return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
        }
  
        // ---- Surface pass: ray-march each column, shade, and record occlusion ------
        function renderSurface() {
          s32.fill(0);
          for (let c = 0; c < sW; c++) {
            const ox = ((c + 0.5) * CELL - cx) / f;
            const side = 0.8 + 0.4 * (c / sW);          // brighter toward the right, like the light in the image
            let runMin = Infinity, rowBot = sH;
            const base = c * STEPS;
            let k = 0;
            for (; k < STEPS; k++) {
              const dz = stepDz[k];
              terrain(camX + ox * dz, camZ + dz, camT);
              const sy = horizon - (TH - camY) * f / dz;
              if (sy < runMin) {
                let rowTop = Math.ceil(sy / CELL - 0.5);
                if (rowTop < 0) rowTop = 0;
                if (rowTop < rowBot) {
                  light();
                  const fog = 1 - Math.exp(-dz * 0.034);
                  const sh = SPEC * (1 - fog);
                  let r = (DARK[0] + (LIT[0] - DARK[0]) * LAM + SHEEN[0] * sh) * side;
                  let g = (DARK[1] + (LIT[1] - DARK[1]) * LAM + SHEEN[1] * sh) * side;
                  let b = (DARK[2] + (LIT[2] - DARK[2]) * LAM + SHEEN[2] * sh) * side;
                  r += (HAZE[0] - r) * fog; g += (HAZE[1] - g) * fog; b += (HAZE[2] - b) * fog;
                  const col = 0xff000000 | (Math.min(255, b) << 16) | (Math.min(255, g) << 8) | Math.min(255, r);
                  for (let row = rowTop; row < rowBot; row++) s32[row * sW + c] = col;
                  rowBot = rowTop;
                }
                runMin = sy;
              }
              occ[base + k] = runMin;
              if (runMin < 0) break;
            }
            for (k++; k < STEPS; k++) occ[base + k] = runMin;
          }
          sctx.putImageData(sImg, 0, 0);
        }
  
        // ---- Pixel helpers ---------------------------------------------------------
        function plot(ix, iy, a, r, g, b) {
          if (ix < 0 || iy < 0 || ix >= dW || iy >= dH) return;
          const j = (iy * dW + ix) << 2;
          dData[j] = r; dData[j + 1] = g; dData[j + 2] = b; dData[j + 3] += a;
        }
        function splat(x, y, a, r, g, b) {          // anti-aliased single dot
          const X = x - 0.5, Y = y - 0.5;
          const ix = Math.floor(X), iy = Math.floor(Y), fx = X - ix, fy = Y - iy;
          plot(ix, iy, a * (1 - fx) * (1 - fy), r, g, b);
          plot(ix + 1, iy, a * fx * (1 - fy), r, g, b);
          plot(ix, iy + 1, a * (1 - fx) * fy, r, g, b);
          plot(ix + 1, iy + 1, a * fx * fy, r, g, b);
        }
        function disc(x, y, rad, a, r, g, b) {
          const R = Math.ceil(rad + 0.5);
          const ix = Math.round(x), iy = Math.round(y);
          for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
            const d = Math.hypot(ix + dx + 0.5 - x, iy + dy + 0.5 - y);
            const w = rad + 0.5 - d;
            if (w > 0) plot(ix + dx, iy + dy, a * (w > 1 ? 1 : w), r, g, b);
          }
        }
        function queueSpark(x, y, rad, a, type) {
          if (sparkN * 4 >= spark.length) return;
          const o = sparkN++ * 4;
          spark[o] = x; spark[o + 1] = y; spark[o + 2] = rad; spark[o + 3] = type ? -a : a;
        }
  
        // ---- Dots pass ---------------------------------------------------------------
        function renderDots(dt, dX, dZ, time) {
          d32.fill(0);
          sparkN = 0;
          const lift = vel;
          for (let i = 0; i < N; i++) {
            let z = pz[i] - dZ, x = px[i] - dX, a = age[i] + dt;
            if (a > life[i]) { spawn(i); z = pz[i]; x = px[i]; a = 0; }          // twinkle out, fade back in
            else if (z < NEAR * 0.85 || z > FAR || (x > 0 ? x : -x) > tanH * z * 1.12) {
              spawn(i); z = pz[i]; x = px[i]; a = age[i] = life[i] * 0.3;          // left the view: recycle at full brightness
            }
            pz[i] = z; px[i] = x; age[i] = a;
  
            terrain(camX + x, camZ + z, camT);
            const s = seed[i];
            const y = TH + lift * (0.05 + 1.3 * s * s) / (1 + z * 0.05);
            const inv = 1 / z;
            const sx = cx + x * f * inv;
            const sy = horizon - (y - camY) * f * inv;
            if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
  
            // hidden behind a nearer dune?
            const ki = (((VN - inv) * kScale) | 0) - 1;
            if (ki >= 0 && sy > occ[((sx / CELL) | 0) * STEPS + ki] + 1.2) continue;
  
            light();
            const fog = 1 - Math.exp(-z * 0.03);
            let env = still ? 0.85 : Math.sin(Math.PI * a / life[i]) * 1.6;
            if (env > 1) env = 1;
            const side = 0.75 + 0.5 * (sx / W);
            let br = (0.35 + 0.95 * LAM + 1.1 * SPEC) * env * (1 - fog * 0.65) * side;
  
            const X = sx * dpr, Y = sy * dpr;
            const rad = (0.32 + 3.0 * inv) * dpr;
  
            if (s > 0.993) {                       // a few bright glints, soft bokeh up close
              if (z < 3.3) { if (s > 0.997) queueSpark(X, Y, (5 + 14 * (3.3 - z) / 2.2) * dpr, 0.2 * env * side, 1); }
              else queueSpark(X, Y, (1.8 + 12 * inv) * dpr, Math.min(1, 0.6 * env * (1 - fog * 0.6) * side), 0);
              continue;
            }
            const A = Math.min(255, br * 205);
            const r = DOT[0] - 40 * (1 - LAM), g = DOT[1] - 34 * (1 - LAM), b = DOT[2] - 10 * (1 - LAM);
            if (rad < 1.15) splat(X, Y, A * Math.max(0.45, rad), r, g, b);
            else disc(X, Y, rad * 0.75, A * 0.8, r, g, b);
          }
  
          // Floating dust above the dunes
          for (let i = 0; i < M; i++) {
            const s = mseed[i];
            let z = mz[i] - dZ, x = mx[i] - dX + (still ? 0 : Math.sin(time * 0.0003 + s * 20) * 0.04 * dt);
            let y = my[i] + (still ? 0 : (0.03 + 0.1 * s + vel * 2.2 * s) * dt);
            let a = mage[i] + dt;
            if (a > mlife[i] || z < 0.9 || z > 40 || (x > 0 ? x : -x) > tanH * z * 1.15 || y > camY + 2.5) {
              spawnMote(i); z = mz[i]; x = mx[i]; y = my[i]; a = 0;
            }
            mz[i] = z; mx[i] = x; my[i] = y; mage[i] = a;
            const inv = 1 / z;
            const sx = cx + x * f * inv, sy = horizon - (y - camY) * f * inv;
            if (sx < -40 || sx >= W + 40 || sy < -40 || sy >= H + 40) continue;
            const ki = (((VN - inv) * kScale) | 0) - 1;
            const col = Math.min(sW - 1, Math.max(0, (sx / CELL) | 0));
            if (ki >= 0 && sy > occ[col * STEPS + ki] + 1) continue;
            let env = still ? 0.8 : Math.sin(Math.PI * a / mlife[i]) * 1.5;
            if (env > 1) env = 1;
            const fog = 1 - Math.exp(-z * 0.04);
            if (z < 3) queueSpark(sx * dpr, sy * dpr, (6 + 14 * (3 - z) / 2.1) * dpr, 0.16 * env, 1);
            else queueSpark(sx * dpr, sy * dpr, (1.4 + 9 * inv) * dpr, 0.5 * env * (1 - fog), 0);
          }
  
          dctx.putImageData(dImg, 0, 0);
  
          dctx.globalCompositeOperation = 'lighter';
          for (let o = 0; o < sparkN * 4; o += 4) {
            const a = spark[o + 3], rad = spark[o + 2];
            dctx.globalAlpha = a < 0 ? -a : a;
            dctx.drawImage(a < 0 ? bokehSprite : glowSprite, spark[o] - rad, spark[o + 1] - rad, rad * 2, rad * 2);
          }
          dctx.globalAlpha = 1;
          dctx.globalCompositeOperation = 'source-over';
        }
  
        // ---- Sprites -----------------------------------------------------------------
        function makeSprite(stops) {
          const c = document.createElement('canvas'); c.width = c.height = 64;
          const g = c.getContext('2d');
          const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
          stops.forEach(([o, col]) => grad.addColorStop(o, col));
          g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
          return c;
        }
        const glowSprite = makeSprite([
          [0, 'rgba(255,255,255,1)'], [0.12, 'rgba(240,243,255,.95)'],
          [0.3, 'rgba(195,205,245,.28)'], [1, 'rgba(160,175,230,0)']
        ]);
        const bokehSprite = makeSprite([
          [0, 'rgba(225,230,255,.55)'], [0.68, 'rgba(215,222,252,.5)'],
          [0.86, 'rgba(210,218,250,.28)'], [1, 'rgba(200,210,245,0)']
        ]);
  
        // ---- Main loop -----------------------------------------------------------------
        let last = performance.now();
        function frame(now) {
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
  
          // Scroll velocity -> dust lift (fast attack, slow settle)
          const sNow = scrollY, ds = sNow - lastScroll;
          lastScroll = sNow;
          if (ds !== 0) dirty = true;
          if (!still) {
            const target = Math.min(1, Math.abs(ds) / (H * 0.03));
            vel += (target - vel) * (target > vel ? 0.3 : 0.035);
          }
  
          // Camera targets from scroll position (+ a slow idle drift)
          const p = progress();
          const idle = still ? 0 : now * 0.00022;
          const tz = p * TRAVEL + idle;
          const tx = 7 * Math.sin(p * 2.4);
          const tt = p * 1.3 + (still ? 0 : now * 0.00003);
          const k = still ? 1 : 1 - Math.exp(-dt * 3.2);
  
          const oX = camX, oZ = camZ;
          camX += (tx - camX) * k;
          camZ += (tz - camZ) * k;
          camT += (tt - camT) * k;
          terrain(camX, camZ + 1.4, camT);
          const ty = Math.max(2.7 - 0.45 * p, TH + 1.0);
          camY += (ty - camY) * k;
  
          if (!still || dirty) {
            renderSurface();
            renderDots(still ? 0 : dt, camX - oX, camZ - oZ, now);
            dirty = false;
          }
          raf = requestAnimationFrame(frame);
        }
  
        addEventListener('resize', resize);
        resize();
        raf = requestAnimationFrame(frame);
  
      return () => {
        cancelAnimationFrame(raf);
        removeEventListener('resize', resize);
      };
    }, []);

    return (
        <div className="dune-scene" aria-hidden="true">
            <canvas ref={surfaceRef} className="dune-surface" />
            <canvas ref={dotsRef} />
            <div className="dune-vignette" />
        </div>
    );
};

export default ParticleJsContainer;
