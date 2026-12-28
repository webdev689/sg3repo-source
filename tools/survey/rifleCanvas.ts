// The worker paints the mission's first-person layer directly. It never copies the WebGPU target.
export function rifleCanvas(render: HTMLCanvasElement) {
  const layer = document.createElement('canvas');
  layer.id = 'arms';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated';
  render.after(layer);
  return layer.transferControlToOffscreen();
}
