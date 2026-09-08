// A crack of light in a dark room.
//
// The light is a LINE SEGMENT, not an infinite vertical line, and everything
// follows from that. It emits between 15% and 95% of the frame's height and
// nowhere else, so above and below those ends the brightness falls off
// radially and the top and bottom of the frame go dark on their own. There is
// no plane edge to see, because the geometry carrying this reaches well past
// anything it lights.
//
// Two measured curves, both transcribed rather than modelled:
//
// - Across the crack: a steep drop to the left, a plateau where a wall catches
//   the wash, and death inside 60px on the right. That asymmetry is why it
//   reads as a gap rather than a glow, and no analytic falloff produces the
//   plateau.
// - Along the crack: ambient until 30% of the height, climbing to a narrow hot
//   core at 63%, then away to ambient by 99%.
//
// Distances across are fractions of the frame's width, from pixels at a 1440
// wide reference. Vertical positions are fractions of its height, from the top.

precision mediump float;

uniform float uStrength;
// The palette, handed in from app/globals.css. Nothing is written down here.
uniform vec3 uAmbient;
uniform vec3 uPool;
uniform vec3 uWall;
uniform vec3 uMid;
uniform vec3 uWash;
uniform vec3 uCore;
// The frame, and where the crack stands in it.
uniform float uAspect;
uniform float uQuadW;
uniform float uQuadH;
uniform float uCrackX;
uniform float uSegTop;
uniform float uSegBottom;
uniform float uFloor;

varying vec2 vUv;

/** The room with no light in it. */
const float AMBIENT = 5.0;

/** The measured luminance across the crack, at a signed distance from it. */
float across(float d) {
  if (d >= 0.0) {
    // Left of the crack: steep drop, then the lit wall, then ambient.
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
  // Right of the crack: occluded, and effectively gone by sixty pixels.
  float r = -d;
  if (r < 0.00417) return mix(242.0, 64.0, r / 0.00417);
  if (r < 0.00972) return mix(64.0, 42.0, (r - 0.00417) / 0.00555);
  if (r < 0.02083) return mix(42.0, 26.0, (r - 0.00972) / 0.01111);
  if (r < 0.04167) return mix(26.0, 10.0, (r - 0.02083) / 0.02084);
  return 10.0;
}

/** How much the crack emits at a height, as a share of the frame from the top. */
float emit(float y) {
  if (y < 0.10) return mix(4.0, 5.0, y / 0.10);
  if (y < 0.20) return 5.0;
  if (y < 0.30) return mix(5.0, 7.0, (y - 0.20) / 0.10);
  if (y < 0.35) return mix(7.0, 9.0, (y - 0.30) / 0.05);
  if (y < 0.40) return mix(9.0, 15.0, (y - 0.35) / 0.05);
  if (y < 0.50) return mix(15.0, 31.0, (y - 0.40) / 0.10);
  if (y < 0.60) return mix(31.0, 56.0, (y - 0.50) / 0.10);
  // The hot core: a narrow band, not the whole segment.
  if (y < 0.63) return mix(56.0, 250.0, (y - 0.60) / 0.03);
  if (y < 0.70) return mix(250.0, 60.0, (y - 0.63) / 0.07);
  if (y < 0.80) return mix(60.0, 39.0, (y - 0.70) / 0.10);
  if (y < 0.90) return mix(39.0, 44.0, (y - 0.80) / 0.10);
  if (y < 0.95) return mix(44.0, 13.0, (y - 0.90) / 0.05);
  if (y < 0.99) return mix(13.0, 10.0, (y - 0.95) / 0.04);
  return 10.0;
}

/** The pool on the floor, left of the crack. Modest: a pool, not a spotlight. */
float pooled(float d) {
  float r = abs(d);
  if (r < 0.02778) return mix(19.0, 15.0, r / 0.02778);
  if (r < 0.0625) return mix(15.0, 14.0, (r - 0.02778) / 0.03472);
  if (r < 0.11111) return mix(14.0, 7.0, (r - 0.0625) / 0.04861);
  if (r < 0.26389) return mix(7.0, 5.0, (r - 0.11111) / 0.15278);
  return 5.0;
}

/** The measured colour at a given luminance, as a ramp through the samples. */
vec3 shade(float lum) {
  if (lum < 15.0) return mix(uAmbient, uPool, clamp((lum - 5.0) / 10.0, 0.0, 1.0));
  if (lum < 27.0) return mix(uPool, uMid, (lum - 15.0) / 12.0);
  if (lum < 82.0) return mix(uMid, uWall, (lum - 27.0) / 55.0);
  if (lum < 171.0) return mix(uWall, uWash, (lum - 82.0) / 89.0);
  // Reaches the core a little before the peak, so the hottest pixels are
  // exactly --lamp and carry none of the wash's saturation.
  return mix(uWash, uCore, clamp((lum - 171.0) / 62.0, 0.0, 1.0));
}

void main() {
  // Where this fragment sits in the frame, with y measured from the top.
  float fx = (vUv.x - 0.5) * uQuadW + 0.5;
  float fy = 0.5 - (vUv.y - 0.5) * uQuadH;

  // Both axes in fractions of the frame's width, so the radial distance below
  // means the same thing whichever way it is measured.
  vec2 p = vec2(fx, fy / uAspect);
  vec2 a = vec2(uCrackX, uSegTop / uAspect);
  vec2 b = vec2(uCrackX, uSegBottom / uAspect);
  vec2 pa = p - a;
  vec2 ba = b - a;
  float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  float d = length(pa - ba * t);

  // Signed, so the left and right branches of the measured curve survive being
  // read radially.
  float signed = fx >= uCrackX ? d : -d;

  float lum;
  if (uFloor > 0.5) {
    // The floor. The pool sits under the crack and dies within 380px.
    float band = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
    lum = AMBIENT + (pooled(signed) - AMBIENT) * band;
  } else {
    // The wall. Full strength across the crack, scaled by what the crack is
    // emitting at that height.
    float shape = clamp((across(signed) - 10.0) / 232.0, 0.0, 1.0);
    float e = (emit(mix(uSegTop, uSegBottom, t)) - AMBIENT) / (250.0 - AMBIENT);

    // On the crack itself the profile is exact. Away from it the dimmer parts
    // of the segment are allowed to cast proportionally more, because a crack
    // lights the wall along its whole length: coupling the wash strictly to
    // the profile collapses it onto the core's height and the light reads as a
    // flare rather than as a slit.
    float spread = mix(e, pow(e, 0.45), smoothstep(0.0, 0.05, d));
    lum = AMBIENT + shape * spread * (250.0 - AMBIENT);
  }

  // Nothing rises above the page's own ground where no light reaches, and the
  // geometry's own edges are far outside anything lit, so no boundary shows.
  float alpha = clamp((lum - 10.0) / 8.0, 0.0, 1.0);
  if (alpha < 0.004) discard;

  gl_FragColor = vec4(shade(lum), alpha * uStrength);
}
