// The hero point field — chaos to structure.
//
// Each point knows two positions: where it sits in the unstructured scatter
// (aScatter) and where it belongs in the lattice (aLattice). uProgress, driven
// by the hero's scroll, moves it from one to the other. aDelay staggers the
// arrival so the lattice assembles rather than snapping into place.

uniform float uProgress;
uniform float uDelaminate;
uniform float uTime;
uniform float uPixelRatio;
uniform float uSize;

// Depth of field.
uniform float uFocalZ;
uniform float uCoc;
uniform float uMaxSize;

// Motion blur, without a postprocess pass.
uniform float uVelocity;
uniform float uSmear;

// Pointer repulsion.
uniform vec3 uPointer;
uniform float uRepelRadius;
uniform float uRepelStrength;

attribute vec3 aScatter;
attribute vec3 aLattice;
attribute vec3 aStrata;
attribute float aDelay;
attribute float aSeed;

varying float vResolved;
varying float vDepth;
varying float vCoc;

void main() {
  // A point with a high aDelay starts later, then crosses a shorter window, so
  // every point still arrives exactly at uProgress = 1.
  float d = clamp((uProgress - aDelay * 0.35) / (1.0 - aDelay * 0.35), 0.0, 1.0);
  d = d * d * (3.0 - 2.0 * d);

  // Station 1: scatter resolves into the flat lattice.
  vec3 base = mix(aScatter, aLattice, d);
  // Station 2: the lattice delaminates into four strata, each keeping its
  // xy grid and taking its own z.
  vec3 pos = mix(base, aStrata, uDelaminate);

  // Alive before any scroll, and gone by the time the lattice resolves: the
  // amplitude falls to zero as d approaches 1.
  pos += sin(uTime * 0.25 + aSeed * 6.28) * 0.09 * (1.0 - d);

  // Scroll velocity spreads the field along the travel axis. The focus pull
  // below turns that spread into softness, so fast scroll blurs and still
  // scroll is sharp, with no second render pass.
  pos.z += uVelocity * uSmear * (aSeed - 0.5) * 2.0;

  // The pointer pushes points aside inside a soft radius, and only near the
  // depth it is pointing at, so it disturbs one layer rather than all four.
  vec2 away = pos.xy - uPointer.xy;
  float reach = length(away);
  if (reach > 1e-4 && uRepelStrength > 0.0) {
    float onPlane = 1.0 - smoothstep(0.0, 6.0, abs(pos.z - uPointer.z));
    float push = uRepelStrength * onPlane * (1.0 - smoothstep(0.0, uRepelRadius, reach));
    pos.xy += (away / reach) * push;
  }

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Depth of field. Distance from the focal plane becomes a circle of
  // confusion: an out of focus point is drawn larger, and the fragment stage
  // makes it softer and dimmer. Never brighter.
  float focus = abs(mvPosition.z - uFocalZ);
  float coc = smoothstep(0.0, 3.0, focus);

  // uPixelRatio cancels the device pixel ratio out of the on-screen size, so a
  // point is the same size in CSS pixels on a 1x and a 2x display.
  gl_PointSize = max(1.0, uSize * uPixelRatio / -mvPosition.z);
  gl_PointSize *= 1.0 + coc * uCoc;
  // A real lens has a largest circle of confusion. Without this cap, a point
  // the camera passes within a unit of covers a quarter of the screen.
  gl_PointSize = min(gl_PointSize, uMaxSize * uPixelRatio);

  vResolved = d;
  vDepth = -mvPosition.z;
  vCoc = coc;
}
