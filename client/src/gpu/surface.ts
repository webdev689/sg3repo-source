// How every surface of the 3D scenes reads its picture. Up close each picture pixel is flat, and only the screen pixel
// an edge falls in blends the two either side; from far away the picture's smaller copies give the average of what
// lies under a screen pixel. A read at the nearest pixel does neither: a different pixel lands under each screen pixel
// at every small step of the eye, and the surface crawls.
import { CRISP_AT } from '../platform/crisp.ts';
import { TEXTURE_USAGE } from './usage.ts';

/** The samples a screen pixel of each 3D scene has: an edge covers some of them, and the pixel is their average. */
export const SAMPLES = 4;

/** A reader of pictures bound as `kind`, `layer` naming the one it reads of several. */
const reader = (name: string, kind: string, layer = '') => /* wgsl */ `
fn ${name}(picture: ${kind}<f32>, blended: sampler, ${layer && `${layer}: i32, `}uv: vec2f, across: vec2f, down: vec2f,
  slot: vec4f${layer ? '' : ', isolate: bool'}) -> vec4f {
  let size=vec2f(textureDimensions(picture));
  let x=across*size; let y=down*size;
  let wide=dot(x,x)>dot(y,y);
  let long=select(y,x,wide); let short=select(x,y,wide);
  // A read covers two pixels of the smallest copy there is; where a screen pixel is wider, several stand side by side.
  let least=exp2(f32(textureNumLevels(picture)));
  let rows=clamp(ceil(length(short)/least),1.,4.);
  let height=max(length(short)/rows,1.);
  let steps=clamp(ceil(length(long)/height),1.,8.);
  let level=log2(max(height,length(long)/steps));
  // The outer taps of a trilinear read can reach half a texel into the coarser level.
  let margin=${layer ? 'level' : 'select(level,ceil(level),isolate)'};
  let inset=.5*exp2(min(margin,log2(least)-1.)); let middle=(slot.xy+slot.zw)*.5;
  var sum=vec4f(0.);
  for(var row=0.;row<rows;row+=1.){
    for(var i=0.;i<steps;i+=1.){
      let p=crispAt(uv*size+long*((i+.5)/steps-.5)+short*((row+.5)/rows-.5),abs(x)+abs(y));
      let inside=clamp(p,min(slot.xy+inset,middle),max(slot.zw-inset,middle));
      sum+=textureSampleLevel(picture,blended,inside/size,${layer && `${layer},`}level);
    }
  }
  return sum/(steps*rows);
}`;

/** `surfaceAt`: the average of `picture`, stored premultiplied, under one screen pixel at `uv`, whose steps in `uv`
 *  are `across` and `down`; read in several steps along the pixel's longer side, so a floor seen edgewise keeps its
 *  lines, and never outside `slot`, the left, top, right and bottom of its tile in pixels. `layerAt`: the same of one
 *  of a picture's layers. `cutout`: the samples a cut-out of that alpha covers. */
export const SURFACE = /* wgsl */ `${CRISP_AT}
${reader('surfaceCellAt', 'texture_2d')}
fn surfaceAt(picture: texture_2d<f32>, blended: sampler, uv: vec2f, across: vec2f, down: vec2f, slot: vec4f) -> vec4f {
  return surfaceCellAt(picture,blended,uv,across,down,slot,false);
}
${reader('layerAt', 'texture_2d_array', 'layer')}
fn cutout(alpha: f32) -> u32 { return (1u<<u32(saturate(alpha)*${SAMPLES}.+.5))-1u; }
`;

/** A tile's part of a sheet: its left, top, right and bottom edges, pixels. */
export type Box = readonly [number, number, number, number];

/** The sheet's pixels to a side of each cell of its slots' picture: no two tiles share a cell. */
const CELL = 4;
const cells = (box: Box) => box.map((edge) => Math.floor(edge / CELL)) as unknown as Box;

/** The box, on a `width` by `height` sheet, of the triangle whose corners start at `first`, `floats` numbers each, its
 *  place on the sheet the two at `place`. */
export function boxOf(mesh: Float32Array, first: number, floats: number, place: number, width: number, height: number) {
  const ends = (axis: number, size: number) => {
    const places = [0, 1, 2].map((corner) => mesh[first + corner * floats + axis]! * size);
    return [Math.min(...places), Math.max(...places)] as const;
  };
  const [across, down] = [ends(place, width), ends(place + 1, height)];
  return [across[0], down[0], across[1], down[1]] satisfies Box;
}

/** The tiles a mesh reads of a sheet, by the boxes of its triangles there, joined where they share a cell. */
export function joined(triangles: Iterable<Box>): Box[] {
  const tiles: Box[] = [];
  for (let box of triangles) {
    for (let i = 0; i < tiles.length; i++) {
      const other = tiles[i]!;
      const [left, top, right, bottom] = cells(box);
      const near = cells(other);
      if (near[0] > right || near[2] < left || near[1] > bottom || near[3] < top) continue;
      box = [
        Math.min(box[0], other[0]),
        Math.min(box[1], other[1]),
        Math.max(box[2], other[2]),
        Math.max(box[3], other[3]),
      ];
      tiles.splice(i, 1);
      i = -1;
    }
    tiles.push(box);
  }
  return tiles;
}

/** `slotAt(slots, sheet, uv)`: the tile of `sheet` that `uv` falls in, as `surfaceAt` takes it. */
export const SLOTS = /* wgsl */ `
fn slotAt(slots: texture_2d<u32>, sheet: texture_2d<f32>, uv: vec2f) -> vec4f {
  let cell=vec2i(uv*vec2f(textureDimensions(sheet)))/${CELL};
  return vec4f(textureLoad(slots,clamp(cell,vec2i(0),vec2i(textureDimensions(slots))-1),0));
}
`;

/** A `width` by `height` sheet's `tiles`, each cell of it holding the tile it belongs to. */
export function slotsOf(device: GPUDevice, width: number, height: number, tiles: readonly Box[]): GPUTexture {
  const [across, down] = [Math.ceil(width / CELL), Math.ceil(height / CELL)];
  const data = new Uint16Array(across * down * 4);
  for (const tile of tiles) {
    const [left, top, right, bottom] = cells(tile);
    const whole = [Math.floor(tile[0]), Math.floor(tile[1]), Math.ceil(tile[2]), Math.ceil(tile[3])];
    for (let y = top; y <= Math.min(bottom, down - 1); y++)
      for (let x = left; x <= Math.min(right, across - 1); x++) data.set(whole, (y * across + x) * 4);
  }
  const texture = device.createTexture({
    size: [across, down],
    format: 'rgba16uint',
    usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination,
  });
  device.queue.writeTexture({ texture }, data, { bytesPerRow: across * 8 }, [across, down]);
  return texture;
}
