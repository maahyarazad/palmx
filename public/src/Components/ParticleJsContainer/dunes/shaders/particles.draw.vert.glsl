// Draws the surface particles: puts each one on the terrain, hides it if a nearer dune is in
// the way, lights it, and turns it into a point sprite of the right size and brightness.
layout(location = 0) in vec4 aState; // x, z, age, life
layout(location = 1) in float aSeed;

uniform sampler2D uOcc;

flat out vec4 vColor; // rgb, alpha scale
flat out vec4 vShape; // kind, radius, centre (framebuffer px, origin bottom-left)

void hidePoint() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // outside the clip volume
  gl_PointSize = 1.0;
  vColor = vec4(0.0);
  vShape = vec4(0.0);
}

void sprite(float kind, float radius, float alpha, vec2 centre) {
  gl_PointSize = min(MAX_POINT, ceil(2.0 * radius) + 2.0);
  vColor = vec4(1.0, 1.0, 1.0, alpha);
  vShape = vec4(kind, radius, centre);
}

void main() {
  float x = aState.x;
  float z = aState.y;
  float age = aState.z;
  float life = aState.w;
  float seed = aSeed;
  float f = uView.z;
  float inv = 1.0 / z;

  terrain(x, z);
  float y = gHeight + uAnim.x * (0.05 + 1.3 * seed * seed) / (1.0 + z * 0.05); // dust lifts off when scrolling fast
  float sx = uCam.x + x * f * inv;
  float sy = uView.w - (y - uCam.y) * f * inv;
  if (sx < 0.0 || sx >= uView.x || sy < 0.0 || sy >= uView.y) { hidePoint(); return; }

  // hidden behind a nearer dune?
  int ki = int((VN - inv) * K_SCALE) - 1;
  if (ki >= int(uAnim.z)) {
    float horizon = decodeY(texelFetch(uOcc, ivec2(int(sx / CELL), ki), 0));
    if (sy > horizon + 1.2) { hidePoint(); return; }
  }

  light();
  float dpr = uCam.w;
  float fog = 1.0 - exp(-z * 0.03);
  float env = uAnim.y > 0.5 ? 0.85 : min(1.0, sin(PI * age / life) * 1.6); // twinkle in and out
  float side = 0.75 + 0.5 * (sx / uView.x);
  vec2 centre = vec2(sx * dpr, uCanvas.y - sy * dpr);
  gl_Position = vec4(sx * dpr / uCanvas.x * 2.0 - 1.0, 1.0 - sy * dpr / uCanvas.y * 2.0, 0.0, 1.0);

  if (seed > 0.993) { // a few bright glints, soft bokeh when close
    if (z < 3.3) {
      if (seed <= 0.997) { hidePoint(); return; }
      sprite(3.0, (5.0 + 14.0 * (3.3 - z) / 2.2) * dpr, 0.2 * env * side, centre);
    } else {
      sprite(2.0, (1.8 + 12.0 * inv) * dpr, min(1.0, 0.6 * env * (1.0 - fog * 0.6) * side), centre);
    }
    return;
  }

  float brightness = (0.35 + 0.95 * gLambert + 1.1 * gSpecular) * env * (1.0 - fog * 0.65) * side;
  float alpha = min(1.0, brightness * 205.0 / 255.0);
  vec3 color = (DOT_COLOR - vec3(40.0, 34.0, 10.0) * (1.0 - gLambert)) / 255.0;
  float radius = (0.32 + 3.0 * inv) * dpr;
  vColor = vec4(color, 1.0);
  if (radius < 1.15) { // sub-pixel: spread over the four nearest pixels
    vColor.a = alpha * max(0.45, radius);
    vShape = vec4(0.0, 0.0, centre);
    gl_PointSize = 2.0;
  } else {
    float r = radius * 0.75;
    vColor.a = alpha * 0.8;
    vShape = vec4(1.0, r, centre);
    gl_PointSize = min(MAX_POINT, ceil(2.0 * r + 1.0) + 1.0);
  }
}
