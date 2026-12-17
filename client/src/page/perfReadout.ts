// The performance readout, shown when the page's address asks for it with `?perf`: what the game's frames cost, as
// the game's thread measures them, and how many faults the page has heard. It is for whoever tunes the game, so it is
// written on the page rather than drawn: it costs the game's drawing nothing. Without `?perf` it is never made.
import type { PerfSaid } from '../platform/messages.ts';

const tenths = (milliseconds: number): string => milliseconds.toFixed(1);

/** The readout's lines for `perf` (null before the first) and `faults`. */
export function perfLines(perf: PerfSaid | null, faults: number): string {
  const measured = perf
    ? [
        `frame ${tenths(perf.frameMs)} ms, worst ${tenths(perf.worstMs)} ms`,
        `cpu ${tenths(perf.cpuMs)} ms`,
        perf.gpuMs === null ? 'gpu not timed' : `gpu ${tenths(perf.gpuMs)} ms`,
        ...(perf.link
          ? [
              `lag ${tenths(perf.link.lagMs)} ms, ±${tenths(perf.link.strayMs)}`,
              `lost ${(perf.link.lost * 100).toFixed(1)}%`,
            ]
          : []),
      ]
    : ['measuring'];
  return [...measured, `faults ${faults}`].join('\n');
}

/** Whether the page's address, by its query `search`, asks for the readout: `perf` among its names. */
export const perfAsked = (search: string): boolean => /[?&]perf(?:[=&]|$)/.test(search);

export class PerfReadout {
  private readonly text: HTMLPreElement;
  private perf: PerfSaid | null = null;
  private faults = 0;

  constructor(page: Document) {
    const text = page.createElement('pre');
    // Not for a screen reader: it changes every two seconds and says nothing a player needs.
    text.setAttribute('aria-hidden', 'true');
    Object.assign(text.style, {
      position: 'fixed',
      // Clear of a phone's notch and rounded corners.
      left: 'env(safe-area-inset-left)',
      top: 'env(safe-area-inset-top)',
      margin: '0',
      padding: '6px',
      font: '12px ui-monospace, monospace',
      color: '#fff',
      background: 'rgba(0, 0, 0, 0.6)',
      pointerEvents: 'none',
    });
    page.body.append(text);
    this.text = text;
    this.write();
  }

  /** The game's latest measure. */
  measured(perf: PerfSaid): void {
    this.perf = perf;
    this.write();
  }

  /** The page heard a fault. */
  faulted(): void {
    this.faults++;
    this.write();
  }

  private write(): void {
    this.text.textContent = perfLines(this.perf, this.faults);
  }
}
