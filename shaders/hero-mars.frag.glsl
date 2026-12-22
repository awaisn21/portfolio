// a ball worked out on a flat square. it stays round near the edge of the
// frame, and the outline is smooth even with antialiasing off.

precision highp float;

uniform sampler2D uSurface;
uniform vec3 uInk;
uniform vec3 uAccent;
uniform vec3 uPaper;
uniform vec3 uSun;
uniform float uSpin;
uniform float uTilt;
uniform float uFade;
uniform float uPixel;
uniform float uReach;

varying vec2 vDisc;

void main() {
  float r = length(vDisc);
  if (r >= uReach) discard;

  float inside = 1.0 - smoothstep(1.0 - uPixel, 1.0, r);
  vec3 n = vec3(vDisc, sqrt(max(0.0, 1.0 - r * r)));

  // lean the axis, then turn the ball
  float ct = cos(uTilt);
  float st = sin(uTilt);
  vec3 q = vec3(ct * n.x + st * n.y, ct * n.y - st * n.x, n.z);
  float cs = cos(uSpin);
  float ss = sin(uSpin);
  q = vec3(cs * q.x - ss * q.z, q.y, ss * q.x + cs * q.z);

  float u = atan(q.z, -q.x) / 6.2831853;
  float v = 1.0 - acos(clamp(q.y, -1.0, 1.0)) / 3.1415927;
  float tone = texture2D(uSurface, vec2(fract(u), v)).r;

  float facing = dot(n, uSun);
  float lit = smoothstep(-0.1, 0.95, facing);
  float level = tone * (0.035 + 1.15 * lit);

  // ink to amber to paper, so no fourth colour can appear. the amber carries a
  // trace of paper, because pure amber rounds to just outside the palette.
  vec3 amber = mix(uAccent, uPaper, 0.05);
  vec3 ground = mix(uInk, amber, smoothstep(0.0, 0.72, level) * 0.96);
  ground = mix(ground, uPaper, smoothstep(0.62, 1.1, level) * 0.7);

  // thin air on the lit side only
  float air = 1.0 - smoothstep(1.0, uReach, r);
  air = air * air * air * smoothstep(-0.1, 0.9, dot(vDisc / max(r, 0.001), normalize(uSun.xy))) * 0.22;

  // weigh each by what it covers, or the dark side gets an amber outline
  float glow = air * (1.0 - inside);
  float alpha = inside + glow;
  vec3 colour = (ground * inside + amber * glow) / max(alpha, 0.0001);
  gl_FragColor = vec4(colour, alpha * uFade);
}
