// One colour, one channel of variation: alpha.
//
// uColor is --paper, read from the stylesheet and passed in by
// components/point-field.tsx. No colour is written down here.

precision mediump float;

uniform vec3 uColor;
uniform float uAlphaScatter;
uniform float uAlphaResolved;
uniform vec2 uDepthRange;

// How strongly the field is thinned under the work section's reserved text
// band. Zero everywhere else on the site.
uniform float uBand;

// The hero's practical light. uLamp.w is its strength, and it is zero
// everywhere below the first station.
uniform vec4 uLamp;
uniform vec3 uLampColour;
uniform float uLampFalloff;
uniform float uLampTint;

varying float vResolved;
varying float vDepth;
varying float vCoc;
varying float vClear;
varying float vConverged;
varying float vScreen;
varying vec3 vWorld;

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

  // The card copy sits in the bottom 42% of the frame, over a field of
  // defocused points. The field is thinned there rather than covered: no
  // scrim, no panel, no gradient behind the type. Ramped across a tenth of
  // the frame, so there is no horizontal edge to see.
  alpha *= mix(1.0, 0.35, uBand * smoothstep(0.48, 0.36, vScreen));

  // Never in front of the centred plane's face.
  alpha *= vClear;

  // Converged, a point is opaque and its disc is hard. Anything that dimmed
  // it — depth, defocus, the scatter's own faintness — is lifted out, because
  // the field is no longer a field: it is the surface the page ends on.
  alpha = mix(alpha, 1.0, vConverged);
  disc = mix(disc, 1.0 - smoothstep(0.44, 0.5, dist), vConverged);

  vec3 colour = uColor;

  if (uLamp.w > 0.001) {
    // Inverse square, the way a real source falls off.
    float d = distance(vWorld, uLamp.xyz);
    float lit = 1.0 / (1.0 + d * d * uLampFalloff);

    // A point nearer the camera than the source catches a rim; one behind it
    // stays dark, because the light is passing it rather than facing it.
    float facing = mix(0.35, 1.0, smoothstep(-2.5, 2.5, vWorld.z - uLamp.z));
    lit = clamp(lit * facing * uLamp.w, 0.0, 1.0);

    // Colour does the work. At lit = 0 this is exactly --paper, unchanged.
    colour = mix(uColor, uLampColour, lit * uLampTint);
    // A touch of lift, and no more: the density in the beam comes from where
    // the points are, not from how bright they are.
    alpha *= 1.0 + lit * 0.15;
  }

  gl_FragColor = vec4(colour, clamp(alpha, 0.0, 1.0) * disc);
}
