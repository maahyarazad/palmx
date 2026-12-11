// Shared by every program. The generated header (#version, precision, constants from config.js)
// comes first, so STEPS, CELL, W_AMP, DARK ... are already declared here.

// One uniform buffer, written once per frame and bound to every program.
layout(std140) uniform Frame {
  vec4 uPhase;   // wave phases at the camera, reduced to [0, 2*PI)
  vec4 uView;    // viewport width, height, focal length, horizon row      (CSS px)
  vec4 uCam;     // principal point x, camera height, tan(half fov), device pixel ratio
  vec4 uAnim;    // dust lift, reduced-motion flag, first useful depth step, frame time (s)
  vec4 uDelta;   // camera travel since the last frame (x, z), surface texture size (w, h)
  vec4 uCanvas;  // drawing buffer size (w, h)
  ivec4 uInts;   // frame counter, ...
};

// Results of the last terrain() / light() call
float gHeight;
float gSlopeX;
float gSlopeZ;
float gLambert;
float gSpecular;

// Height and slope of the dunes at an offset (dx, dz) from the camera, in world units.
// Four layered sine waves; the part of each phase that depends on where the camera is
// arrives pre-reduced in uPhase, so this stays accurate however far the camera has flown.
void terrain(float dx, float dz) {
  vec4 a = uPhase + W_KX * dx + W_KZ * dz;
  vec4 s = sin(a);
  vec4 c = cos(a);
  gHeight = dot(s, W_AMP);
  gSlopeX = dot(c, W_AMP * W_KX);
  gSlopeZ = dot(c, W_AMP * W_KZ);
}

// Diffuse and crest-sheen terms for the slope from the last terrain() call.
void light() {
  float inv = inversesqrt(gSlopeX * gSlopeX + 1.0 + gSlopeZ * gSlopeZ);
  vec3 n = vec3(-gSlopeX * inv, inv, -gSlopeZ * inv);
  float l = dot(n, LIGHT);
  gLambert = l < 0.2 ? 0.0 : (l - 0.2) / 0.8;
  float h = max(dot(n, HALF_VEC), 0.0);
  h *= h; h *= h; h *= h; h *= h; // ^16
  gSpecular = h;
}

// Depth of sample k along a column. Samples are evenly spaced in inverse depth,
// which is evenly spaced on screen for flat ground.
float stepDepth(int k) {
  return 1.0 / (VN + (VF - VN) * float(k) / float(STEPS - 1));
}

// Screen rows are kept in RGBA8 textures as 16-bit fixed point (0.125 px steps) in the red and green channels.
vec4 encodeY(float y) {
  float q = floor(clamp((y - OCC_MIN) / OCC_RANGE, 0.0, 1.0) * 65535.0 + 0.5);
  float hi = floor(q / 256.0);
  return vec4(hi / 255.0, (q - hi * 256.0) / 255.0, 0.0, 1.0);
}

float decodeY(vec4 t) {
  float q = floor(t.r * 255.0 + 0.5) * 256.0 + floor(t.g * 255.0 + 0.5);
  return OCC_MIN + q / 65535.0 * OCC_RANGE;
}
