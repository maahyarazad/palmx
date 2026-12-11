// Draws the floating dust. The CPU simulates the few hundred motes and projects them to the
// screen; the horizon test needs the GPU's occlusion texture, so it happens here.
layout(location = 0) in vec4 aMote; // screen x, screen y (CSS px), radius (device px), alpha
layout(location = 1) in vec2 aKind; // 0 glow / 1 bokeh, nearest depth step

uniform sampler2D uOcc;

flat out vec4 vColor;
flat out vec4 vShape;

void main() {
  float sx = aMote.x;
  float sy = aMote.y;
  int ki = int(aKind.y);
  if (ki >= int(uAnim.z)) {
    int column = clamp(int(sx / CELL), 0, int(uDelta.z) - 1);
    float horizon = decodeY(texelFetch(uOcc, ivec2(column, ki), 0));
    if (sy > horizon + 1.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 1.0;
      vColor = vec4(0.0);
      vShape = vec4(0.0);
      return;
    }
  }
  float dpr = uCam.w;
  float radius = aMote.z;
  gl_Position = vec4(sx * dpr / uCanvas.x * 2.0 - 1.0, 1.0 - sy * dpr / uCanvas.y * 2.0, 0.0, 1.0);
  gl_PointSize = min(MAX_POINT, ceil(2.0 * radius) + 2.0);
  vColor = vec4(1.0, 1.0, 1.0, aMote.w);
  vShape = vec4(aKind.x < 0.5 ? 2.0 : 3.0, radius, sx * dpr, uCanvas.y - sy * dpr);
}
