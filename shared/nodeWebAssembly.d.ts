// Node runs WebAssembly, but its types (@types/node 22) do not declare it, while the browser's and the Workers' do.
// Tests run the shared code on Node, so this declares, for the Node project alone, the little of it that code and
// its tests use, as the browser's types declare it.
declare namespace WebAssembly {
  interface ModuleExportDescriptor {
    kind: 'function' | 'global' | 'memory' | 'table';
    name: string;
  }
  class Module {
    constructor(bytes: ArrayBuffer | ArrayBufferView);
    static exports(module: Module): ModuleExportDescriptor[];
  }
  type Exports = Record<string, unknown>;
  class Instance {
    constructor(module: Module, imports?: Record<string, Record<string, unknown>>);
    readonly exports: Exports;
  }
  class Memory {
    constructor(descriptor: { initial: number });
    readonly buffer: ArrayBuffer;
  }
  class RuntimeError extends Error {}
}
