// Pass 7: smooth the low-resolution surface up to the screen and lay it UNDER the particles
// that are already in the framebuffer (the blend state does the "under").
// The original did this with CSS: filter: blur(1.5px) and transform: scale(1.01).
uniform sampler2D uSurface;
layout(location = 0) out vec4 oColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uCanvas.xy;
  uv = (uv - 0.5) / SURFACE_SCALE + 0.5;
  vec2 tap = vec2(BLUR_OFFSET) / uView.xy;
  // 3 x 3 taps with weights (0.28125, 0.4375, 0.28125) per axis: a Gaussian with sigma 1.5 px
  vec4 sum = vec4(0.0);
  for (int j = -1; j <= 1; j++) {
    float wy = j == 0 ? 0.4375 : 0.28125;
    for (int i = -1; i <= 1; i++) {
      float wx = i == 0 ? 0.4375 : 0.28125;
      sum += wx * wy * texture(uSurface, uv + vec2(float(i), float(j)) * tap);
    }
  }
  oColor = sum;
}
