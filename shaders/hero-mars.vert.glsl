uniform float uReach;

varying vec2 vDisc;

void main() {
  vDisc = position.xy * 2.0 * uReach;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
