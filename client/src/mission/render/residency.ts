// Evict only entries that were absent from this submitted frame. A working set
// larger than the target remains complete. Dynamic buffers and textures have their own lifetime.
type Resident = { touched: number; batch: { buffer: { size: number; destroy(): void } | null } };
export function trimGround(cache: Map<string, Resident>, frame: number, bytes: number, total?: number) {
  let held = total ?? 0;
  if (total === undefined) for (const { batch } of cache.values()) held += batch.buffer?.size ?? 0;
  if (held <= bytes) return held;
  const cold = [...cache.entries()].filter(([, e]) => e.touched < frame).sort((a, b) => a[1].touched - b[1].touched);
  for (const [key, { batch }] of cold) {
    // Try for some headroom among cold entries. Keep the last two frames when they fit.
    if (held <= bytes && (held <= bytes * 0.88 || cache.get(key)!.touched >= frame - 2)) break;
    held -= batch.buffer?.size ?? 0;
    batch.buffer?.destroy();
    cache.delete(key);
  }
  return held;
}
