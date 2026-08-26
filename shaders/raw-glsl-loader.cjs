/**
 * Turbopack has no built-in way to import a `.glsl` file as a string, and
 * `?raw` is not supported for it. This is the smallest possible
 * webpack-compatible loader that turns the file's text into a module, wired up
 * in `next.config.ts`. It exists so the shaders can live in real `.glsl` files
 * rather than as template literals inside a `.ts` module.
 */
module.exports = function rawGlsl(source) {
  return `export default ${JSON.stringify(source)};`;
};
