// One colour, one channel of variation: alpha.
//
// uColor is --paper, read from the stylesheet and passed in by
// components/point-field.tsx. No colour is written down here.

precision mediump float;

uniform vec3 uColor;
uniform float uAlphaScatter;
uniform float uAlphaResolved;
uniform vec2 uDepthRange;

varying float vResolved;
varying float vDepth;

void main() {
  // A round point rather than the square gl_Point quad.
  float dist = length(gl_PointCoord - vec2(0.5));
  float disc = 1.0 - smoothstep(0.35, 0.5, dist);
  if (disc <= 0.001) discard;

  // Scattered points are faint; resolved ones firm up.
  float alpha = mix(uAlphaScatter, uAlphaResolved, vResolved);

  // Depth: far points sit back rather than crowding the near ones.
  float far = smoothstep(uDepthRange.x, uDepthRange.y, vDepth);
  alpha *= mix(1.0, 0.25, far);

  gl_FragColor = vec4(uColor, alpha * disc);
}
