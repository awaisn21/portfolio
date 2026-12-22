// the mars surface from ridgeline, drawn once into a texture.
// only brightness is kept here. the palette goes on later.

precision highp float;

varying vec2 vUv;

vec3 hash3(vec3 p) {
  p = vec3(
    dot(p, vec3(127.1, 311.7, 74.7)),
    dot(p, vec3(269.5, 183.3, 246.1)),
    dot(p, vec3(113.5, 271.9, 124.6))
  );
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(dot(hash3(i), f), dot(hash3(i + vec3(1, 0, 0)), f - vec3(1, 0, 0)), u.x);
  float b = mix(dot(hash3(i + vec3(0, 1, 0)), f - vec3(0, 1, 0)), dot(hash3(i + vec3(1, 1, 0)), f - vec3(1, 1, 0)), u.x);
  float c = mix(dot(hash3(i + vec3(0, 0, 1)), f - vec3(0, 0, 1)), dot(hash3(i + vec3(1, 0, 1)), f - vec3(1, 0, 1)), u.x);
  float d = mix(dot(hash3(i + vec3(0, 1, 1)), f - vec3(0, 1, 1)), dot(hash3(i + vec3(1, 1, 1)), f - vec3(1, 1, 1)), u.x);
  return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 6; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

// dark bowl, bright rim. most cells have none.
float crater(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float v = 0.0;
  for (int x = -1; x <= 1; x++)
  for (int y = -1; y <= 1; y++)
  for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 h = hash3(i + g + 17.0);
    if (h.x < 0.35) continue;
    float r = 0.1 + 0.22 * (0.5 + 0.5 * h.y);
    float d = length(g + 0.5 + 0.5 * hash3(i + g) - f);
    float bowl = 1.0 - smoothstep(0.0, r, d);
    float rim = smoothstep(r - 0.05, r, d) * (1.0 - smoothstep(r, r + 0.06, d));
    v += rim * 0.45 - bowl * 0.3;
  }
  return v;
}

void main() {
  float phi = vUv.x * 6.2831853;
  float theta = (1.0 - vUv.y) * 3.1415927;
  vec3 p = vec3(-cos(phi) * sin(theta), cos(theta), sin(phi) * sin(theta));

  float warp = fbm(p * 1.4);
  float region = smoothstep(-0.12, 0.28, fbm(p * 1.15 + warp * 1.6));
  float streak = 1.0 - abs(fbm(p * 4.0 + warp * 3.0) * 2.2);
  float detail = fbm(p * 14.0 + warp);

  float tone = mix(0.18, 0.44, region);
  tone = mix(tone, 0.68, smoothstep(0.35, 0.95, region * 0.7 + streak * 0.45) * 0.7);
  tone *= 0.88 + detail * 0.45;
  tone *= 1.0 + crater(p * 6.0) * 0.32 + crater(p * 17.0 + 3.1) * 0.18;

  float cap = smoothstep(0.91, 0.96, abs(p.y) + fbm(p * 7.0) * 0.06);
  tone = mix(tone, 0.92, cap);

  gl_FragColor = vec4(vec3(tone), 1.0);
}
