// The shaft is a single quad standing in the scene. Everything that makes it
// read as light rather than as a gradient happens in the fragment stage.

varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
