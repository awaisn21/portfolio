// The hero point field — chaos to structure.
//
// Each point knows two positions: where it sits in the unstructured scatter
// (aScatter) and where it belongs in the lattice (aLattice). uProgress, driven
// by the hero's scroll, moves it from one to the other. aDelay staggers the
// arrival so the lattice assembles rather than snapping into place.

uniform float uProgress;
uniform float uTime;
uniform float uPixelRatio;
uniform float uSize;

attribute vec3 aScatter;
attribute vec3 aLattice;
attribute float aDelay;
attribute float aSeed;

varying float vResolved;
varying float vDepth;

void main() {
  // A point with a high aDelay starts later, then crosses a shorter window, so
  // every point still arrives exactly at uProgress = 1.
  float d = clamp((uProgress - aDelay * 0.35) / (1.0 - aDelay * 0.35), 0.0, 1.0);
  d = d * d * (3.0 - 2.0 * d);

  vec3 pos = mix(aScatter, aLattice, d);

  // Alive before any scroll, and gone by the time the lattice resolves: the
  // amplitude falls to zero as d approaches 1.
  pos += sin(uTime * 0.25 + aSeed * 6.28) * 0.09 * (1.0 - d);

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // uPixelRatio cancels the device pixel ratio out of the on-screen size, so a
  // point is the same size in CSS pixels on a 1x and a 2x display.
  gl_PointSize = max(1.0, uSize * uPixelRatio / -mvPosition.z);

  vResolved = d;
  vDepth = -mvPosition.z;
}
