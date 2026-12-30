// WebGPU's flags by the specification's values: TypeScript's libraries declare the flag types but no constants for
// them, and these also let tests run where no WebGPU global exists.

export const BUFFER_USAGE = {
  mapRead: 0x01,
  copySource: 0x04,
  copyDestination: 0x08,
  index: 0x10,
  vertex: 0x20,
  uniform: 0x40,
  queryResolve: 0x200,
} as const;

/** `GPUMapMode.READ`. */
export const MAP_READ = 0x1;

export const TEXTURE_USAGE = {
  copySource: 0x01,
  copyDestination: 0x02,
  textureBinding: 0x04,
  renderAttachment: 0x10,
} as const;

export const SHADER_STAGE = { vertex: 0x1, fragment: 0x2 } as const;
