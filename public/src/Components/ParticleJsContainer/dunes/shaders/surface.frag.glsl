// Pass 3: shade the dune surface at low resolution (one pixel per CELL x CELL CSS px).
// A pixel shows the nearest depth step whose terrain reaches up to the pixel's row; the horizon
// from pass 2 only ever rises with depth, so that step can be found by binary search.
uniform sampler2D uOcc;
layout(location = 0) out vec4 oColor;

void main() {
  int c = int(gl_FragCoord.x);
  int rows = int(uDelta.w);
  float y = (float(rows - 1) - floor(gl_FragCoord.y) + 0.5) * CELL; // row centre, CSS px from the top

  int lo = int(uAnim.z);
  int hi = STEPS; // STEPS means "no terrain reaches this row" (sky)
  for (int i = 0; i < 9; i++) {
    if (lo < hi) {
      int mid = (lo + hi) >> 1;
      if (decodeY(texelFetch(uOcc, ivec2(c, mid), 0)) <= y) hi = mid; else lo = mid + 1;
    }
  }
  if (lo >= STEPS) {
    oColor = vec4(0.0); // transparent: the CSS sky shows through
    return;
  }

  float dz = stepDepth(lo);
  float ox = ((float(c) + 0.5) * CELL - uCam.x) / uView.z;
  terrain(ox * dz, dz);
  light();

  float fog = 1.0 - exp(-dz * 0.034);
  float sheen = gSpecular * (1.0 - fog);
  float side = 0.8 + 0.4 * (float(c) / uDelta.z); // brighter toward the right, like the light
  vec3 color = (DARK + (LIT - DARK) * gLambert + SHEEN * sheen) * side;
  color += (HAZE - color) * fog;
  oColor = vec4(min(color, vec3(255.0)) / 255.0, 1.0);
}
