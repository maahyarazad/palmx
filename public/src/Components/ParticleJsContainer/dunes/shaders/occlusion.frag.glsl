// Pass 2: the horizon. For every (column, step), the highest point on screen that any step
// up to this one reaches (a running minimum of the screen row). Whatever lies below that line
// is hidden behind nearer dunes. The surface pass and the particles both look this up.
uniform sampler2D uSy;
layout(location = 0) out vec4 oColor;

void main() {
  int c = int(gl_FragCoord.x);
  int k = int(gl_FragCoord.y);
  float horizon = 1.0e9;
  // steps nearer than uAnim.z are below the bottom of the screen and can never hide anything
  for (int j = int(uAnim.z); j <= k; j++) {
    horizon = min(horizon, decodeY(texelFetch(uSy, ivec2(c, j), 0)));
  }
  oColor = encodeY(horizon);
}
