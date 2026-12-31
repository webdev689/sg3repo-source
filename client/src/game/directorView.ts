// A developer's view of the local rules' decisions, on the briefing and wrist's north-up chart.
// The arrows join reported positions and goals. Never request routes from the live navigator here.
import type { GroundChart } from '../mission/operations/groundChart.ts';
import { red } from '../mission/scene/draw.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { stickReach } from '../mission/scene/touch.ts';
import { amber, cutOn, glow, muted, night, paper } from '../mission/scene/watchInk.ts';
import type { DirectorGroup, DirectorRegion, DirectorSource, DirectorState } from '../rules/director.ts';
import { companyFrom, loadFieldRules } from '../rules/company.ts';
import { missionFrom } from '../rules/mission.ts';
import { label } from './courtControls.ts';
import { OVERLAY_SCALE } from './layers.ts';

type Pen = OffscreenCanvasRenderingContext2D;
type Source = { readonly play: DirectorSource; readonly field: { readonly chart: GroundChart | undefined } };
const width = 338,
  height = 266,
  short = 206;
const left = 9,
  top = 27;
const tiers = { live: amber, distant: paper, strategic: '#97beff' } as const;
const control = { Quiet: muted, Occupied: paper, Infested: amber, Alerted: red, Cleared: glow } as const;
const levels: readonly DirectorGroup['tier'][] = ['live', 'distant', 'strategic'];
const states: readonly DirectorRegion['control'][] = ['Quiet', 'Occupied', 'Infested', 'Alerted', 'Cleared'];

function groupMark(ctx: Pen, x: number, y: number, tier: DirectorGroup['tier'], alert = false) {
  ctx.save();
  ctx.translate(x, y);
  if (tier === 'strategic') ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  if (tier === 'live') ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
  else ctx.rect(-3, -3, 6, 6);
  ctx.strokeStyle = night;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = tiers[tier];
  ctx.fill();
  ctx.restore();
  if (alert) {
    ctx.strokeStyle = red;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
}

interface Marker {
  x: number;
  y: number;
  half: number;
}

const overlaps = (a: Marker, b: Marker) => Math.abs(a.x - b.x) < a.half + b.half && Math.abs(a.y - b.y) < 11;

function map(
  ctx: Pen,
  chart: GroundChart,
  { groups, regions, pressure }: DirectorState,
  focus: readonly DirectorGroup[],
  side: number,
) {
  const scale = side / chart.metres,
    across = (x: number) => left + (x - chart.west) * scale,
    down = (z: number) => top + (z - chart.north) * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, side, side);
  ctx.clip();
  ctx.drawImage(chart.picture, left, top, side, side);
  ctx.fillStyle = '#06121e42';
  ctx.fillRect(left, top, side, side);
  for (const region of regions) {
    const x = across(region.x),
      y = down(region.z);
    ctx.fillStyle = night;
    ctx.fillRect(x - 5, y - 5, 10, 10);
    label(ctx, region.control[0]!, x, y, 9, control[region.control], 10, 'Space', 'center');
  }
  // Keep the approach faint. The bright leg ends in an open arrowhead.
  ctx.lineWidth = 1.2;
  for (const group of groups) {
    const x = across(group.x),
      y = down(group.z),
      endX = across(group.toX),
      endY = down(group.toZ);
    const color = group.alert ? red : tiers[group.tier];
    ctx.beginPath();
    ctx.moveTo(across(group.fromX), down(group.fromZ));
    ctx.lineTo(x, y);
    ctx.strokeStyle = color + '70';
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    if (Math.hypot(endX - x, endY - y) > 5) {
      const a = Math.atan2(endY - y, endX - x);
      for (const turn of [-0.6, 0.6]) {
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX - 3 * Math.cos(a + turn), endY - 3 * Math.sin(a + turn));
      }
    }
    ctx.stroke();
  }
  const taken: Marker[] = [];
  for (const group of groups) {
    const x = across(group.x),
      y = down(group.z);
    groupMark(ctx, x, y, group.tier, group.alert);
    taken.push({ x, y, half: group.alert ? 7 : 5 });
  }
  // Badges grow as seats join them. Check the new width against earlier badges,
  // including any that were moved inward at the edge of the chart.
  const badges: (Marker & { seats: number[] })[] = [];
  for (const member of pressure) {
    const seats = [member.seat + 1];
    let x = across(member.x),
      y = down(member.z);
    for (;;) {
      const half = seats.length * 5;
      const badge = {
        x: Math.max(left + half, Math.min(left + side - half, x)),
        y: Math.max(top + 5, Math.min(top + side - 5, y)),
        half,
        seats,
      };
      const other = badges.findIndex((placed) => overlaps(badge, placed));
      if (other < 0) {
        badges.push(badge);
        break;
      }
      const merged = badges.splice(other, 1)[0]!;
      seats.push(...merged.seats);
      x += ((merged.x - x) * merged.seats.length) / seats.length;
      y += ((merged.y - y) * merged.seats.length) / seats.length;
    }
  }
  taken.push(...badges);
  for (const { x, y, half, seats } of badges) {
    cutOn(ctx, x - half, y - 5, half * 2, 10, 3, glow, night);
    label(ctx, seats.sort((a, b) => a - b).join('·'), x, y, 9, night, half * 2 - 2, 'DM', 'center');
  }
  // Keep each rotating ID beside its own marker, clear of the other ID and commanders.
  // If the chart is crowded the coordinates and ID remain in the rows below it.
  for (const group of focus) {
    const x = Math.max(left + 9, Math.min(left + side - 9, across(group.x))),
      y = Math.max(top + 5, Math.min(top + side - 5, down(group.z))),
      offset = x < left + side / 2 ? 18 : -18;
    const choices = [
      [offset, 0],
      [-offset, 0],
      [0, 12],
      [0, -12],
      [offset, 12],
      [offset, -12],
    ] as const;
    for (const [horizontal, vertical] of choices) {
      const center = Math.max(left + 9, Math.min(left + side - 9, x + horizontal));
      const middle = Math.max(top + 5, Math.min(top + side - 5, y + vertical));
      const candidate = { x: center, y: middle, half: 9 };
      if (taken.some((placed) => overlaps(candidate, placed))) continue;
      taken.push(candidate);
      ctx.fillStyle = night;
      ctx.fillRect(center - 9, middle - 5, 18, 10);
      label(ctx, String(group.id), center, middle, 9, group.alert ? red : tiers[group.tier], 17, 'DM', 'center');
      break;
    }
  }
  ctx.restore();
}

/** Only the development view reads this data. All totals are taken from one survey, including in a split party. */
export function drawDirector(ctx: Pen, chart: GroundChart, state: DirectorState, time = 0, compact = false) {
  const tall = compact ? short : height,
    side = tall - 64,
    column = side + 18,
    gap = compact ? 11 : 13;
  ctx.clearRect(0, 0, width, height);
  cutOn(ctx, 1, 1, width - 2, tall - 2, 7, '#071320f5', '#486173');
  label(ctx, 'FIELD DIRECTOR', 9, 14, 14, amber, 105, 'Barlow');
  label(ctx, 'BUDGET', 133, 14, 10, muted, 44);
  const { groups, regions, pressure, active, limit } = state;
  const reserves = regions.reduce((sum, region) => sum + region.reserve, 0);
  label(ctx, active + ' / ' + limit, 225, 14, 11, active >= limit ? red : paper, 52, 'DM', 'right');
  label(ctx, 'RESERVES', 240, 14, 10, muted, 55);
  label(ctx, String(reserves), 328, 14, 11, paper, 30, 'DM', 'right');
  // Cycle the coordinate rows through every group. Keep a long-lived garrison from always taking both rows.
  const ordered = groups.toSorted((a, b) => levels.indexOf(a.tier) - levels.indexOf(b.tier));
  const start = 2 * (Math.floor(time / 3) % Math.max(1, Math.ceil(ordered.length / 2)));
  const focus = ordered.slice(start, start + 2);
  map(ctx, chart, state, focus, side);
  const row = (y: number, title: string, reading: string, ink: string) => {
    label(ctx, title, column + 16, y, 10, ink, 52);
    label(ctx, reading, 328, y, 10, paper, 260 - column, 'DM', 'right');
  };
  label(ctx, 'GROUPS   /   UNITS', column, 32, 10, muted, 109);
  for (const [i, tier] of levels.entries()) {
    const y = 32 + (i + 1) * gap,
      same = groups.filter((group) => group.tier === tier);
    groupMark(ctx, column + 5, y, tier);
    row(y, tier, same.length + ' / ' + same.reduce((n, group) => n + group.count, 0), tiers[tier]);
  }
  const alarm = 32 + 4 * gap,
    force = alarm + (compact ? 13 : 18),
    wait = force + 5 * gap + (compact ? 12 : 19);
  groupMark(ctx, column + 5, alarm, 'live', true);
  row(alarm, 'alert', String(groups.filter((group) => group.alert).length), red);
  label(ctx, 'FORCE   /   RESERVE', column, force, 10, muted, 109);
  for (const [i, status] of states.entries()) {
    const y = force + (i + 1) * gap,
      same = regions.filter((region) => region.control === status);
    label(ctx, status[0]!, column + 5, y, 10, control[status], 10, 'Space', 'center');
    row(
      y,
      status,
      same.reduce((n, region) => n + region.strength, 0) + ' / ' + same.reduce((n, region) => n + region.reserve, 0),
      control[status],
    );
  }
  label(ctx, 'QUIET WAIT', column, wait, 10, glow, 109);
  for (const { seat, value } of pressure)
    label(
      ctx,
      'P' + (seat + 1) + ' ' + Math.ceil(value) + 's',
      column + (compact ? seat * 42 : (seat % 2) * 56),
      wait + (compact ? 11 : 15 + (seat >> 1) * 14),
      10,
      paper,
      compact ? 40 : 52,
      'DM',
    );
  if (!focus.length) label(ctx, 'No groups', left, tall - 20, 11, muted, 318);
  for (const [index, group] of focus.entries()) {
    const y = tall - 26 + index * 14,
      point = (x: number, z: number) => Math.round(x) + ',' + Math.round(z);
    label(ctx, '#' + group.id + ' ' + group.order, left, y, 10, group.alert ? red : tiers[group.tier], 126);
    label(
      ctx,
      point(group.x, group.z) + '  →  ' + point(group.toX, group.toZ) + ' m',
      328,
      y,
      10,
      paper,
      182,
      'DM',
      'right',
    );
  }
}

/** A single, bounded layer. Repaint at most twice per simulation second, or after a retry, rewind or deployment. */
export class DirectorView {
  private play: DirectorSource | undefined;
  private previous = -Infinity;
  private surveyed = -Infinity;
  private panel: Pen | undefined;
  private snapshot: DirectorState | null = null;
  private compact: boolean | undefined;

  /** Load only on deployment. The solo run and Company prediction still own separate instances. */
  async rules(company: boolean) {
    try {
      const module = await WebAssembly.compileStreaming(
        fetch(new URL('../../../generated/wasm/director.wasm', import.meta.url)),
      );
      return [missionFrom(module, true), company ? companyFrom(module, true) : undefined] as const;
    } catch (error) {
      // An absent or stale optional build should never block a deployment. Validate the normal
      // module independently and keep its usual retry and error handling.
      console.warn('Field Director unavailable. Loading regular mission rules.', error);
      return loadFieldRules(company);
    }
  }

  draw(source: Source | undefined, time: number | undefined, ctx: Pen, screen: Screen, touch: boolean) {
    if (!source?.play.director || time === undefined) {
      this.play = undefined;
      this.snapshot = null;
      return;
    }
    if (source.play !== this.play || time < this.previous || time >= this.surveyed + 0.5) {
      this.play = source.play;
      this.surveyed = time;
      this.snapshot = source.play.director();
      this.compact = undefined;
    }
    this.previous = time;
    if (!this.snapshot) return;
    const [t, , b, inset] = screen.safe;
    const x = inset + 8,
      y = t + (touch ? 8 : 74);
    const bottom = screen.height - b - (touch ? 432 - 269 + stickReach + 8 : 70);
    // Preserve text and marker size above the movement stick on a shallow phone.
    const compact = bottom - y < height * 0.88,
      tall = compact ? short : height;
    if (compact !== this.compact) {
      const chart = source.field.chart;
      if (!chart) return;
      if (!this.panel) {
        this.panel = new OffscreenCanvas(width * OVERLAY_SCALE, height * OVERLAY_SCALE).getContext('2d') ?? undefined;
        if (!this.panel) return;
        this.panel.scale(OVERLAY_SCALE, OVERLAY_SCALE);
      }
      drawDirector(this.panel, chart, this.snapshot, this.surveyed, compact);
      this.compact = compact;
    }
    if (!this.panel) return;
    const scale = Math.min(1, (screen.width / 2 - x - 14) / width, (bottom - y) / tall);
    if (scale <= 0) return;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(
      this.panel.canvas,
      0,
      0,
      width * OVERLAY_SCALE,
      tall * OVERLAY_SCALE,
      x,
      y,
      width * scale,
      tall * scale,
    );
    ctx.restore();
  }
}
