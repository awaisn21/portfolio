// A narrow slit of light through a gap in a dark room.
//
// The curve below is measured from a reference image, not modelled. It is
// asymmetric, and the asymmetry is the whole reason it reads as light through
// a gap rather than as a glow: the left side spills across a wall and holds a
// plateau where that wall catches it, and the right side is occluded by the
// edge and dies inside sixty pixels. Pure inverse square reproduces neither.
//
// Distances below are fractions of the frame's width, taken from pixels at a
// 1440 wide reference.

precision mediump float;

uniform float uStrength;
// The palette, handed in from app/globals.css. Nothing is written down here.
uniform vec3 uAmbient;
uniform vec3 uPool;
uniform vec3 uWall;
uniform vec3 uMid;
uniform vec3 uWash;
uniform vec3 uCore;
uniform float uTaper;
uniform float uSlitU;
uniform float uSpan;
uniform float uFloor;

varying vec2 vUv;

/** The measured luminance, 0 to 255, at a signed distance from the slit. */
float measured(float d) {
  if (d >= 0.0) {
    // Left of the slit: steep drop, then the lit wall, then ambient.
    if (d < 0.00417) return mix(242.0, 206.0, d / 0.00417);
    if (d < 0.00972) return mix(206.0, 171.0, (d - 0.00417) / 0.00555);
    if (d < 0.02083) return mix(171.0, 118.0, (d - 0.00972) / 0.01111);
    if (d < 0.04167) return mix(118.0, 80.0, (d - 0.02083) / 0.02084);
    // The plateau. A surface catching light, not a gradient.
    if (d < 0.07639) return mix(80.0, 82.0, (d - 0.04167) / 0.03472);
    if (d < 0.125) return mix(82.0, 27.0, (d - 0.07639) / 0.04861);
    if (d < 0.18056) return mix(27.0, 15.0, (d - 0.125) / 0.05556);
    if (d < 0.31944) return mix(15.0, 10.0, (d - 0.18056) / 0.13888);
    return 10.0;
  }
  // Right of the slit: occluded, and effectively gone by sixty pixels.
  float r = -d;
  if (r < 0.00417) return mix(242.0, 64.0, r / 0.00417);
  if (r < 0.00972) return mix(64.0, 42.0, (r - 0.00417) / 0.00555);
  if (r < 0.02083) return mix(42.0, 26.0, (r - 0.00972) / 0.01111);
  if (r < 0.04167) return mix(26.0, 10.0, (r - 0.02083) / 0.02084);
  return 10.0;
}

/** The measured colour at a given luminance, as a ramp through the samples. */
vec3 shade(float lum) {
  if (lum < 15.0) return mix(uAmbient, uPool, (lum - 10.0) / 5.0);
  if (lum < 27.0) return mix(uPool, uMid, (lum - 15.0) / 12.0);
  if (lum < 82.0) return mix(uMid, uWall, (lum - 27.0) / 55.0);
  if (lum < 171.0) return mix(uWall, uWash, (lum - 82.0) / 89.0);
  return mix(uWash, uCore, clamp((lum - 171.0) / 71.0, 0.0, 1.0));
}

void main() {
  // Signed distance from the slit, in fractions of the frame's width. The
  // quad is built so that uv.x maps onto the measured reach on either side.
  float d = (uSlitU - vUv.x) * uSpan;

  float lum;
  if (uFloor > 0.5) {
    // The floor. The beam lands in a pool under the slit and dies with depth
    // into the room, so it is the same curve read across a different surface.
    float depth = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
    lum = measured(d) * depth * 0.62;
  } else {
    // The back wall. A slight taper: the source is above, so the wash weakens
    // as it descends.
    float taper = mix(1.0, uTaper, 1.0 - vUv.y);
    lum = measured(d) * taper;
  }

  vec3 colour = shade(lum);

  // The wall is opaque: the far end of its ramp is the page's own ground, so
  // its edge is seamless and nothing rises above ambient where light does not
  // reach. The floor lies across the wall, so it has to carry its own alpha
  // instead, or its unlit part would paint a dark wedge over the wash behind
  // it. Only the pool shows.
  float alpha = uFloor > 0.5
    ? clamp((lum - 10.0) / 55.0, 0.0, 1.0)
    : 1.0;

  gl_FragColor = vec4(colour, alpha * uStrength);
}
