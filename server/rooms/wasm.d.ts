// Wrangler bundles a `.wasm` import as the module compiled, ready to instantiate.
declare module '*.wasm' {
  const module: WebAssembly.Module;
  export default module;
}
