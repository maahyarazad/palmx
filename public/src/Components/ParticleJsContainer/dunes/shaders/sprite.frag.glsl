// Fragment shader shared by the particle and mote programs. Everything is added into the
// framebuffer (premultiplied), which is how the original canvas layer accumulated dots and glows.
//   kind 0: sub-pixel dot, a bilinear splat over the four nearest pixels
//   kind 1: anti-aliased disc
//   kind 2: glow sprite, kind 3: bokeh sprite (radial gradients, as the old 64 px sprite canvases)
flat in vec4 vColor; // rgb, alpha scale
flat in vec4 vShape; // kind, radius, centre (framebuffer px)

layout(location = 0) out vec4 oColor;

// piecewise-linear gradient with stops at 0, t1, t2, 1; interpolated before premultiplying, like a canvas gradient
vec4 ramp(float t, vec4 c0, vec4 c1, vec4 c2, vec4 c3, float t1, float t2) {
  if (t < t1) return mix(c0, c1, t / t1);
  if (t < t2) return mix(c1, c2, (t - t1) / (t2 - t1));
  return mix(c2, c3, clamp((t - t2) / (1.0 - t2), 0.0, 1.0));
}

void main() {
  vec2 d = gl_FragCoord.xy - vShape.zw;
  float kind = vShape.x;
  vec3 color = vColor.rgb;
  float a;
  if (kind < 0.5) {
    a = vColor.a * max(0.0, 1.0 - abs(d.x)) * max(0.0, 1.0 - abs(d.y));
  } else if (kind < 1.5) {
    a = vColor.a * clamp(vShape.y + 0.5 - length(d), 0.0, 1.0);
  } else {
    float t = length(d) / vShape.y;
    vec4 g = kind < 2.5
      ? ramp(t, vec4(1.0, 1.0, 1.0, 1.0),
                vec4(240.0 / 255.0, 243.0 / 255.0, 1.0, 0.95),
                vec4(195.0 / 255.0, 205.0 / 255.0, 245.0 / 255.0, 0.28),
                vec4(160.0 / 255.0, 175.0 / 255.0, 230.0 / 255.0, 0.0), 0.12, 0.3)
      : ramp(t, vec4(225.0 / 255.0, 230.0 / 255.0, 1.0, 0.55),
                vec4(215.0 / 255.0, 222.0 / 255.0, 252.0 / 255.0, 0.5),
                vec4(210.0 / 255.0, 218.0 / 255.0, 250.0 / 255.0, 0.28),
                vec4(200.0 / 255.0, 210.0 / 255.0, 245.0 / 255.0, 0.0), 0.68, 0.86);
    color = g.rgb;
    a = g.a * vColor.a;
  }
  a = min(a, 1.0);
  oColor = vec4(color * a, a);
}
