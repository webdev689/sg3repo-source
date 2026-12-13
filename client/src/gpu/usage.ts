// WebGPU's flags by the specification's values: TypeScript's libraries declare the flag types but no constants for
// them, and these also let tests run where no WebGPU global exists.

export const BUFFER_USAGE = {
  mapRead: 0x01,
  copySource: 0x04,
  copyDestination: 0x08,
  vertex: 0x20,
  uniform: 0x40,
  queryResolve: 0x200,
} as const;

/** `GPUMapMode.READ`. */
export const MAP_READ = 0x1;
