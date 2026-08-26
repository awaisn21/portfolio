/**
 * Shaders are imported as strings so they can live in real `.glsl` files
 * (syntax highlighting, no template-literal escaping). The bundler side is
 * `shaders/raw-glsl-loader.cjs`, wired up in `next.config.ts`; this tells
 * TypeScript what the import resolves to.
 */
declare module "*.glsl" {
  const source: string;
  export default source;
}
