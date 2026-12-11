// Simulates the surface particles on the GPU (transform feedback: state in, state out).
// A particle is {x, z} relative to the camera plus its age, lifetime and a random seed;
// it sits on the terrain, so its height is never stored. This is what the CPU loop used to do
// for 26,000 - 110,000 particles every frame.
layout(location = 0) in vec4 aState; // x, z, age, life
layout(location = 1) in float aSeed;

out vec4 vState;
out float vSeed;

uint pcg(uint v) {
  uint state = v * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

float nextRandom(inout uint rng) {
  rng = pcg(rng);
  return float(rng >> 8) * (1.0 / 16777216.0);
}

void main() {
  float x = aState.x - uDelta.x; // the camera moved, the particle did not
  float z = aState.y - uDelta.y;
  float age = aState.z + uAnim.w;
  float life = aState.w;
  float seed = aSeed;

  bool expired = age > life;
  bool outside = z < NEAR * 0.85 || z > FAR || abs(x) > uCam.z * z * 1.12;
  if (expired || outside) {
    uint rng = pcg(uint(gl_VertexID) * 2654435761u ^ (uint(uInts.x) * 2246822519u + 374761393u));
    // sample evenly in inverse depth so dots spread evenly down the screen
    z = 1.0 / (VF + (VN - VF) * pow(nextRandom(rng), 1.35));
    x = (nextRandom(rng) * 2.0 - 1.0) * uCam.z * z * 1.08;
    life = 2.5 + nextRandom(rng) * 6.0;
    seed = nextRandom(rng);
    // out of time: fade back in from nothing; left the view: reappear at full brightness
    age = expired ? 0.0 : life * 0.3;
  }

  vState = vec4(x, z, age, life);
  vSeed = seed;
  gl_Position = vec4(0.0);
}
