// The planet a mission is picked on: the live galaxy map's own drawing of a world and its regions.
import { ConquestPass } from '../../client/src/gpu/conquestPass.ts';
import { fetchPart } from '../../client/src/gpu/conquestAtlas.ts';
import { configureCanvas, requestDevice, watchDevice } from '../../client/src/gpu/start.ts';
import { initial, select } from '../../client/src/game/conquestInput.ts';
import { drawOrbit, focusSite } from '../../client/src/game/conquestOrbit.ts';
import { ChartPaint, type Atlas } from '../../client/src/game/conquestPaint.ts';
import type { Bounds, Campaign, ChartState } from '../../client/src/game/conquestTypes.ts';

const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));
/** How far round a world comes from as it is brought up, in radians. */
const swing = 1.5;

export class Globe {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: GPUCanvasContext;
  private readonly pass: ConquestPass;
  private readonly paint: ChartPaint;
  private readonly state: ChartState;
  private goal: { lon: number; lat: number } | undefined;
  private at = { x: -1, y: -1 };
  private last = 0;

  private constructor(
    canvas: HTMLCanvasElement,
    context: GPUCanvasContext,
    pass: ConquestPass,
    frames: Atlas,
    data: Campaign,
  ) {
    [this.canvas, this.context, this.pass] = [canvas, context, pass];
    this.paint = new ChartPaint(frames, data);
    this.state = initial(data, { hub: '', sectors: [] });
    Object.assign(this.state, { level: 3, zoom: 1.24 });
  }
  /** `lost` hears of a planet that can no longer be drawn. */
  static async start(canvas: HTMLCanvasElement, data: Campaign, lost: (why: unknown) => void): Promise<Globe> {
    const device = await requestDevice(navigator);
    watchDevice(device, { lost, fault: lost });
    // The game draws on a Worker's canvas, which the page's own differs from in name only.
    const context = configureCanvas(device, canvas as unknown as OffscreenCanvas);
    const [frames, sheet] = await Promise.all([
      fetchPart('mission/keel/chart-hud').then((file) => file.json() as Promise<Atlas>),
      fetchPart('mission/keel/chart-atlas')
        .then((file) => file.blob())
        .then((file) => createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })),
    ]);
    const pass = await ConquestPass.create(device, navigator.gpu.getPreferredCanvasFormat(), sheet);
    sheet.close();
    return new Globe(canvas, context, pass, frames, data);
  }

  /** Turns a region to the front, swinging its world in where another was up. */
  show(world: string, site: number) {
    const { state } = this,
      body = state.data.worlds.find(({ id }) => id === world)!;
    this.goal = focusSite(body, site);
    if (state.world !== body) {
      select(state, body);
      Object.assign(state, { lon: this.goal.lon - swing, lat: 0 });
    }
    state.site = site;
  }
  /** A hand on the globe, moved from one place on the page to another. */
  turn(dx: number, dy: number, box: Bounds) {
    this.goal = undefined;
    this.state.lon -= (dx * 4) / box.w;
    this.state.lat = clamp(this.state.lat - (dy * 4) / box.h, -1.52, 1.52);
  }
  zoom(by: number) {
    this.state.zoom = clamp(this.state.zoom * by, 1, 2.1);
  }
  /** Where the pointer is, or off the globe. The region under it is named. */
  hover(x: number, y: number) {
    this.at = { x, y };
  }
  /** The region at a place on the page, or -1. */
  pick(x: number, y: number): number {
    const id = this.paint.pick(x, y);
    return id.startsWith('site-') ? Number(id.slice(5)) : -1;
  }

  /** Draws the world in `box`, or large and bare behind the other screens. */
  frame(now: number, box: Bounds | undefined, steady: boolean) {
    const { canvas, paint, state, goal } = this,
      dt = clamp((now - this.last) / 1000, 0, 0.1),
      mix = steady ? 1 : 1 - Math.exp(-dt * 6),
      ratio = Math.min(2, devicePixelRatio || 1),
      size = { width: Math.round(innerWidth * ratio), height: Math.round(innerHeight * ratio), ratio };
    this.last = now;
    state.time = steady ? 2.25 : state.time + dt;
    if (goal) {
      const gap = goal.lon - state.lon;
      state.lon += Math.atan2(Math.sin(gap), Math.cos(gap)) * mix;
      state.lat += (goal.lat - state.lat) * mix;
    }
    if (canvas.width !== size.width || canvas.height !== size.height) Object.assign(canvas, size);
    paint.begin(size, { x: 0, y: 0, w: innerWidth, h: innerHeight }, 0);
    if (box) {
      drawOrbit(paint, state, box);
      this.named();
    } else {
      const reach = Math.max(innerWidth * 0.42, innerHeight * 0.62);
      paint.planet(state.world, innerWidth * 0.5, innerHeight + reach * 0.42, reach, state.lon, state.lat, state.time);
    }
    paint.submit(this.pass, this.context.getCurrentTexture());
  }
  private named() {
    const { paint, state, at } = this,
      site = this.pick(at.x, at.y);
    if (site < 0 || site === state.site) return;
    const { name } = state.world.regions[site]!,
      wide = paint.width(name, 14) + 16;
    paint.rect(at.x + 16, at.y - 30, wide, 26, '#071320f2');
    paint.text(name, at.x + 16 + wide / 2, at.y - 17, 14, '#d5e7ef', 'signal', 'center');
  }
}
