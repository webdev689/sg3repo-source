// A small picture drawn across a larger screen with its pixels square and even. Read at the nearest pixel, a picture
// scaled by a factor that is not whole shows some of its pixels a screen pixel wider than others, and as the picture
// moves, those widths move across it, so it crawls. Here each picture pixel is flat, and only the one screen pixel its
// edge falls in blends the two pixels either side, read through a filtering sampler. At a whole factor it is the
// nearest pixel exactly.

/** `crisp(picture, filtered, uv)`: the picture at `uv`, its pixels square and even on any screen. */
export const CRISP = /* wgsl */ `
fn crisp(picture: texture_2d<f32>, filtered: sampler, uv: vec2f) -> vec4f {
  let size=vec2f(textureDimensions(picture));
  let p=uv*size;
  let seam=floor(p+.5);
  let q=seam+clamp((p-seam)/max(fwidth(p),vec2f(1e-5)),vec2f(-.5),vec2f(.5));
  return textureSample(picture,filtered,q/size);
}`;
