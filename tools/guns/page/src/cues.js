// Reuse the actual range takes and playback speeds. One clock schedules all
// discharges, even if the browser skips an exposure on a slower device.
{
  let context, clip;
  async function load() {
    const response = await (window.armoryCues?.() || fetch('range/art/cues.bin'));
    const sheet = new DataView(await response.arrayBuffer()),
      head = sheet.getUint32(0, true);
    const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(sheet.buffer, 4, head)));
    const buffers = {};
    return { sheet, head, buffers, meta };
  }
  window.armoryCue = async (variant, event, id) => {
    if (id === 'test') return null;
    const foundry = maker(id);
    const name = ARMORY.founders[foundry].arms[variant >> 1];
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') await context.resume();
      const { sheet, head, buffers, meta } = await (clip ??= load());
      const cues = meta.events[event + name + (variant & 1)];
      if (!cues) return null;
      for (const [key] of cues) {
        if (buffers[key]) continue;
        const [offset, count] = meta.takes[key];
        const buffer = context.createBuffer(1, count, 24000),
          out = buffer.getChannelData(0);
        for (let i = 0; i < count; i++) out[i] = sheet.getInt16(4 + head + 2 * (offset + i), true) / 32768;
        buffers[key] = buffer;
      }
      return ({ count = 1, spacing = 0, quiet = false, durationScale = 1 } = {}) => {
        const nodes = [],
          t = context.currentTime;
        const gains = [];
        for (const [key, delay, volume, pitch] of cues) {
          const gain = context.createGain();
          gain.gain.value = volume * (quiet ? 1 / 3 : 1);
          gain.connect(context.destination);
          gains.push(gain);
          for (let i = 0; i < count; i++) {
            const node = context.createBufferSource();
            node.buffer = buffers[key];
            node.playbackRate.value = pitch;
            node.connect(gain);
            node.start(t + (delay * durationScale) / 1000 + i * spacing);
            nodes.push(node);
          }
        }
        return {
          stop() {
            for (const n of nodes) n.stop();
            for (const g of gains) g.disconnect();
          },
        };
      };
    } catch {
      clip = null;
      return null;
    }
  };
}
