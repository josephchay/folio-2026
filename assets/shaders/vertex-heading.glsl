attribute vec2 position;
attribute vec2 uv;

varying vec2 vUv;

// full-screen triangle: no camera, no matrices
void main() {
  vUv = uv;

  gl_Position = vec4(position, 0.0, 1.0);
}
