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
varying float vCoc;
varying float vClear;

void main() {
  // A round point rather than the square gl_Point quad. The edge widens as the
  // point defocuses, so a point off the focal plane is a soft disc rather than
  // a large hard dot.
  float dist = length(gl_PointCoord - vec2(0.5));
  float inner = mix(0.35, 0.0, vCoc);
  float disc = 1.0 - smoothstep(inner, 0.5, dist);
  if (disc <= 0.001) discard;

  // Scattered points are faint; resolved ones firm up.
  float alpha = mix(uAlphaScatter, uAlphaResolved, vResolved);

  // Depth: far points sit back rather than crowding the near ones.
  float far = smoothstep(uDepthRange.x, uDepthRange.y, vDepth);
  alpha *= mix(1.0, 0.25, far);

  // A defocused point spreads the same light over a larger disc, so it dims by
  // the same token. Nothing in this shader ever gets brighter.
  alpha *= mix(1.0, 0.25, vCoc);

  // Never in front of the centred plane's face.
  alpha *= vClear;

  gl_FragColor = vec4(uColor, alpha * disc);
}
