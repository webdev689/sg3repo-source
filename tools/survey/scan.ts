// The game's transmat scan on a clear canvas of its own, over the whole page.
import { configureCanvas } from '../../client/src/gpu/start.ts';
import { BUFFER_USAGE } from '../../client/src/gpu/usage.ts';
import { LAYER_SHADER } from '../../client/src/game/layers.ts';
import type { ScanAsk } from './messages.ts';

export function scanner(device: GPUDevice, canvas: OffscreenCanvas): (ask: ScanAsk) => void {
  const context = configureCanvas(device, canvas, 'premultiplied'),
    module = device.createShaderModule({ code: LAYER_SHADER }),
    pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'across' },
      fragment: { module, entryPoint: 'transfer', targets: [{ format: navigator.gpu.getPreferredCanvasFormat() }] },
    }),
    phase = device.createBuffer({ size: 16, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination }),
    group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 2, resource: { buffer: phase } }],
    });
  return ({ age, width, height, steady }) => {
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    device.queue.writeBuffer(phase, 0, new Float32Array([age, Number(steady), width / height, 0]));
    const encoder = device.createCommandEncoder(),
      pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            loadOp: 'clear',
            clearValue: [0, 0, 0, 0],
            storeOp: 'store',
          },
        ],
      });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
  };
}
