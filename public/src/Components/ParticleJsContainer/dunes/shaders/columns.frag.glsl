// Pass 1: where on screen does the terrain at depth step k of column c appear?
// One texel per (column, step): the old code walked these 220 steps one after another per column.
layout(location = 0) out vec4 oColor;

void main() {
  int c = int(gl_FragCoord.x);
  int k = int(gl_FragCoord.y);
  float dz = stepDepth(k);
  float ox = ((float(c) + 0.5) * CELL - uCam.x) / uView.z;
  terrain(ox * dz, dz);
  oColor = encodeY(uView.w - (gHeight - uCam.y) * uView.z / dz);
}
