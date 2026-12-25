// Equipment and the action strip share the weapon hub's integer grid, palette and Signal font.
import { fieldArt } from '../arms/fieldUtility.ts';
import { gearPosition, gearRow, keycap, type InputMode as Mode } from '../arms/hud.ts';
import { C, painter, type Painter, type Signal } from '../arms/painter.ts';
import { patchable } from '../../platform/fieldSoldier.ts';
import { inMission, pauseContext, type Deployment } from '../../platform/missionAccess.ts';
import type { Profile, Run } from '../run.ts';
import { handsFull } from '../squad.ts';
import type { Edges } from './screen.ts';
import { boostState, drawBoostGauge } from './boostGauge.ts';
import { type Bench, toolOffered, toolUp } from '../repairs.ts';
import { boostTint } from '../../platform/ordnance.ts';
import { rescueStep } from './rescueGuide.ts';
import { fragClock } from './shared.ts';
import { stageOf } from '../../platform/introStage.ts';

type Target = 'b' | 'z' | '3' | 'm' | 'i' | 'p' | ' ' | null;
type File = Pick<Profile, 'drill' | 'practice' | 'boostPack' | 'haul'>;
type BladeState = Pick<Run, 'step' | 'gun' | 'action' | 'p' | 'rescue' | 'blade' | 'sprint' | 'squad'>;
type StripState = BladeState &
  Bench &
  Deployment &
  Pick<Run, 'age' | 'ordnance' | 'support' | 'frags' | 'aim' | 'rack'> & {
    note: { who: string } | null;
  };
type State = StripState & Pick<Run, 'dead' | 'frag' | 'utility' | 'weaponEffects'>;

type ThrowState = Pick<State, 'step' | 'rack' | 'frags' | 'squad'>;
export function throwEnabled({ step, rack, frags, squad }: ThrowState, drill = false) {
  if (handsFull({ squad })) return false;
  const stage = stageOf(step);
  if (stage.rescue && rack) return !drill && frags > 0 && rack.broken < 0;
  return stage.frags || (drill && (stage.heavy || stage.heavyLanded));
}

export function gearVisible(run: ThrowState & Pick<State, 'action'> & { frag: { age: number } | null }, drill = false) {
  return throwEnabled(run, drill) || run.action === 'frag' || (run.frag?.age ?? Infinity) < fragClock.fuse;
}

export function equipment(run: State, file: File) {
  const age = run.frag?.age ?? Infinity;
  const live = age < fragClock.fuse;
  if (!gearVisible(run, file.drill)) return null;
  // This is the field inventory. Secured goods and retired plate stacks never count.
  // A single demolition charge does not unlock the field medkit menu.
  const utility = stageOf(run.step).frags && inMission(run.step, file.practice, file.drill);
  const stock = utility ? (run.utility?.stock ?? file.haul?.field.medkit.reduce((sum, n) => sum + n, 0) ?? 0) : 0;
  // The slot shows whichever piece it would hand over, by that piece's own key.
  const tool = run.utility?.item.kind === 'repairTool';
  return {
    utility,
    tool,
    // The utility slot names its key where it opens the pack, and wherever a patch would heal.
    inspect: tool || pauseContext(run, file) === 'deployment' || (stock > 0 && patchable(run)),
    stock,
    stowed: !!run.blade?.drawn,
    frags: file.drill ? Infinity : run.frags,
    drawing: run.action === 'frag' && !live,
    fuse: live ? fragClock.fuse - age : null,
  };
}

function movement(run: StripState, file: File) {
  const m = run.p.motion;
  if (!m || run.note || run.aim > 0.5) return '';
  if (m.ledge > 0) return 'CLIMB';
  return file.boostPack && boostState(run) === 'armed' ? 'BOOST' : '';
}

/** The blade's own keys belong on the strip: a soldier in the field whose hands are not on someone. */
function bladeCarried(run: BladeState) {
  const stage = stageOf(run.step);
  return !!run.gun && stage.screen !== 'hub' && stage.play && !rescueStep(run) && !handsFull(run);
}

/** Whether a press of them works now. */
export function bladeAvailable(run: BladeState) {
  const kind = run.p.motion?.kind;
  return (
    bladeCarried(run) &&
    (run.action === 'idle' || run.action === 'fire') &&
    kind !== 'climb' &&
    kind !== 'mantle' &&
    run.blade?.action !== 'sheathe'
  );
}

export function strikeLabel(run: BladeState) {
  const kind = run.p.motion?.kind;
  if (kind === 'jump' || kind === 'fall' || kind === 'boost') return 'PLUNGE';
  return run.sprint && !run.p.tired && kind === 'ground' ? 'LUNGE' : 'STRIKE';
}

/** Sol Court and combat lay out, draw and hit-test the same command cells. */
export function fieldCell(key: string, label: string, tint: string, off = false) {
  const cap = key ? Math.max(16, key.length * 6 + 6) : 0;
  return {
    key,
    label,
    tint: off ? C.blue : tint,
    ink: off ? C.blue : C.ice,
    cap,
    width: cap + label.length * 6 + (key ? 18 : 26),
  };
}
type FieldCell = ReturnType<typeof fieldCell>;
export function stripWidth(cells: readonly FieldCell[]) {
  return 6 + cells.reduce((n, c) => n + c.width, 0);
}

export function fieldPen(ctx: OffscreenCanvasRenderingContext2D, signal: Signal) {
  return painter(
    {
      rect(x, y, w, h, c) {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, w, h);
      },
      icon() {},
    },
    signal,
  );
}

export function drawFieldStrip(p: Painter, strip: { cells: readonly FieldCell[]; width: number; height: number }) {
  const { bevel, box, text } = p;
  const mid = Math.floor(strip.height / 2);
  bevel(0, 0, strip.width, strip.height, 5, C.ink, C.glass, true);
  let x = 3;
  for (const cell of strip.cells) {
    const { key, label, cap, width, tint, ink } = cell;
    if (x > 3) box(x, mid - 6, 1, 12, C.steel);
    if (key) {
      const k = x + 7;
      bevel(k, mid - 7, cap, 14, 2, '#131d2a', tint);
      box(k + 2, mid + 5, cap - 4, 1, '#18223657');
      text(key, k + cap / 2, mid - 4, C.night, 1, 0.5);
      text(label, k + cap + 5, mid - 4, ink);
    } else text(label, x + width / 2, mid - 4, tint, 1, 0.5);
    x += width;
  }
}

// Drawing and pointer input use the very same positions, even when the available keys change.
export function fieldStrip(run: StripState, file: File, e: Edges, mode: Mode, orbitalsOpen = false) {
  const pad = mode === 'pad',
    touch = mode === 'touch';
  const cells: (FieldCell & { target: Target })[] = [];
  const add = (key: string, label: string, tint: string, target: Target = null, off = false) => {
    cells.push({ ...fieldCell(key, label, tint, off), target });
  };
  if (!orbitalsOpen && bladeCarried(run)) {
    // A reload, a throw or a climb dims them where they are: they never leave and come back under a finger.
    const off = !bladeAvailable(run);
    const toggle = touch ? '' : pad ? 'HOLD B' : 'Z';
    if (run.blade?.drawn) {
      add(touch ? '' : 'B', strikeLabel(run), C.gold, 'b', off);
      add(toggle, 'SHEATHE', C.gold, 'z', off);
    } else {
      add(touch ? '' : 'B', 'QUICK CUT', C.gold, 'b', off);
      add(toggle, 'DRAW BLADE', C.gold, 'z', off);
    }
    if (toolOffered(run)) add(touch ? '' : pad ? 'HOLD Y' : '3', toolUp(run) ? 'PUT AWAY' : 'REPAIR TOOL', C.teal, '3');
  }
  if (touch) add('', 'CODEX', C.teal, 'm');
  else {
    add(pad ? 'VIEW' : 'M', 'CODEX', C.ice, 'm');
    const action = movement(run, file);
    if (action) add(pad ? 'LB' : 'SPACE', action, action === 'BOOST' ? boostTint : C.gold, ' ');
    else if (pauseContext(run, file) === 'deployment') add(pad ? 'START' : 'I', 'STARFARER', C.cloud, 'i');
    else add(pad ? 'START' : 'P', 'PAUSE', C.cloud, 'p');
  }
  const width = stripWidth(cells);
  const right = 755 + e.r;
  const scale = Math.min(
    1,
    Math.max(1, right - (gearRow.left + gearRow.gunWidth + gearRow.gap + gearRow.width + 8 + e.l)) / width,
  );
  const x = right - Math.round(width * scale);
  return { cells, x, y: (touch ? 390 : 395) + e.b, width, height: touch ? 29 : 24, scale };
}

export function stripTarget(strip: ReturnType<typeof fieldStrip>, x: number, y: number) {
  if (y < strip.y - 4 || y >= strip.y + strip.height + 4) return null;
  const u = (x - strip.x) / strip.scale;
  let left = 3;
  for (const c of strip.cells) {
    if (u >= left && u < left + c.width) return c.target;
    left += c.width;
  }
  return null;
}

export function medpatch(p: Painter, x: number, y: number) {
  const { box, bevel } = p;
  bevel(x, y + 2, 23, 15, 2, C.ink, '#254d49');
  box(x + 2, y + 3, 19, 2, '#568d7e');
  box(x + 3, y + 3, 9, 1, '#97d3ac');
  box(x + 2, y + 6, 19, 1, '#142f31');
  box(x + 2, y + 7, 19, 6, '#376657');
  box(x + 2, y + 14, 19, 1, '#538574');
  for (const i of [3, 18]) {
    box(x + i, y + 4, 2, 11, '#132529');
    box(x + i, y + 7, 2, 3, '#8bafa1');
    box(x + i, y + 7, 2, 1, '#c9d9b8');
  }
  box(x + 10, y + 5, 3, 9, '#f0f3d1');
  box(x + 7, y + 8, 9, 3, '#f0f3d1');
  box(x + 10, y + 5, 3, 1, '#ffffff');
}

export function grenade(p: Painter, x: number, y: number) {
  const { box, bevel, line } = p;
  // Pin, steel spoon and segmented shell.
  bevel(x + 14, y, 7, 7, 2, C.ink, '#c4cbd0');
  box(x + 16, y + 2, 3, 3, '#263245');
  box(x + 7, y + 1, 9, 6, C.ink);
  box(x + 8, y + 2, 7, 2, '#707e81');
  box(x + 8, y + 2, 5, 1, '#d7d8bf');
  line(x + 6, y + 1, x + 2, y + 9, C.ink);
  line(x + 7, y + 2, x + 3, y + 10, '#c1c5ac');
  line(x + 8, y + 2, x + 4, y + 10, '#5b6866');
  bevel(x + 5, y + 5, 13, 14, 4, C.ink, '#28291f');
  box(x + 8, y + 5, 7, 1, C.gold);
  box(x + 7, y + 6, 9, 1, '#bb8046');
  for (let row = 0; row < 3; row++) {
    const t = y + 8 + row * 3;
    const indent = row === 2 ? 1 : 0;
    box(x + 6 + indent, t, 3 - indent, 2, '#a99d6b');
    box(x + 10, t, 3, 2, '#83774d');
    box(x + 14, t, 3 - indent, 2, '#5b573a');
    box(x + 7, t, 2, 1, '#dfcb8e');
    box(x + 10, t, 3, 1, '#b3a474');
  }
  box(x + 9, y + 17, 5, 1, '#59553e');
}

export function equipmentTarget(
  e: Edges,
  x: number,
  y: number,
  hasGear: boolean,
  gun: boolean,
  secondary: boolean,
  utility = true,
) {
  const left = gearRow.left + e.l,
    foot = gearRow.foot + e.b;
  if (hasGear) {
    for (const isThrow of [false, true]) {
      if (!isThrow && !utility) continue;
      const at = gearPosition(e, isThrow);
      if (x >= at.x && x < at.x + gearRow.width && y >= at.y && y < at.y + gearRow.height) return isThrow ? 'g' : 'f';
    }
  }
  if (gun && x >= left && x < left + gearRow.gunWidth) {
    if (y >= foot - 47 && y < foot) return 'r';
    if (secondary && y >= foot - 78 && y < foot - 49) return 'x';
  }
  return null;
}

/** Recessed equipment socket. Sol Court uses a square version for its destinations. */
export function gearPlate(p: Painter, x: number, y: number, w: number, h: number, tint: string) {
  p.bevel(x, y, w, h, 5, C.ink, C.glass, true);
  p.box(x + 6, y + 1, 13, 1, tint);
  p.bevel(x + 3, y + 3, w - 6, h - 6, 3, C.steel, '#1b2939');
}

export function gearSlots(
  p: Painter,
  kit: Omit<NonNullable<ReturnType<typeof equipment>>, 'tool'> & { tool?: boolean },
  e: Edges,
  mode: Mode,
  keys = { throw: 'G', heal: 'F' },
  icon?: (x: number, y: number) => void,
) {
  const { box, bevel, text } = p;
  for (const isThrow of [false, true]) {
    if (!isThrow && !kit.utility) continue;
    const { x, y } = gearPosition(e, isThrow),
      count = isThrow ? kit.frags : kit.stock;
    const fuse = isThrow ? kit.fuse : null,
      drawing = isThrow && kit.drawing;
    const tint = fuse !== null && fuse < 0.36 ? C.warn : isThrow ? C.gold : C.teal;
    const w = gearRow.width,
      h = gearRow.height;
    gearPlate(p, x, y, w, h, tint);
    if (isThrow) grenade(p, x + 12, y + 8);
    else if (icon) icon(x + 6, y + 2);
    else medpatch(p, x + 11, y + 8);
    if (fuse !== null) {
      const tenths = Math.ceil(fuse * 10);
      bevel(x + 4, y + 3, 29, 10, 2, C.night, C.ink);
      text('LIVE', x + 7, y + 4, tint);
      bevel(x + 18, y + 22, 24, 12, 2, C.ink, C.night);
      text(String(Math.floor(tenths / 10)), x + 22, y + 24, tint);
      box(x + 29, y + 29, 2, 2, tint);
      text(String(tenths % 10), x + 33, y + 24, tint);
      box(x + 5, y + h - 3, w - 10, 2, C.steel);
      box(x + 5, y + h - 3, Math.ceil(((w - 10) * fuse) / fragClock.fuse), 2, tint);
      continue;
    }
    if (mode !== 'touch' && (isThrow ? !kit.stowed : kit.inspect)) {
      const own = kit.tool ? (['Y', '3'] as const) : (['←', keys.heal] as const);
      const key = mode === 'pad' ? (isThrow ? 'RB' : own[0]) : isThrow ? keys.throw : own[1];
      keycap(p, key, x + 3, y + 3, count ? tint : C.blue, key === 'RB' ? 16 : 12);
    }
    if (drawing) box(x + 5, y + h - 3, w - 10, 2, tint);
    const value = count > 999 ? '999+' : String(count);
    const width = count === Infinity ? 17 : Math.max(13, value.length * 6 + 6);
    const right = x + w - 2;
    bevel(right - width, y + h - 14, width, 12, 2, C.ink, '#08111cef');
    if (count === Infinity)
      p.mask(
        right - 14,
        y + h - 11,
        ['.###...###.', '#...#.#...#', '#....#....#', '#...#.#...#', '.###...###.'],
        C.ice,
      );
    else text(value, right - width / 2, y + h - 12, count ? C.ice : C.blue, 1, 0.5);
  }
}

export function drawGear(
  ctx: OffscreenCanvasRenderingContext2D,
  signal: Signal,
  run: State,
  file: File,
  e: Edges,
  mode: Mode,
  secondary: boolean,
  orbitalsOpen = false,
) {
  if (run.dead || stageOf(run.step).screen === 'hub') return;
  const p = fieldPen(ctx, signal);
  if (file.boostPack) drawBoostGauge(p, run, e, mode === 'touch', secondary);
  const kit = equipment(run, file);
  const item = run.utility?.item;
  if (kit) gearSlots(p, kit, e, mode, undefined, item ? (x, y) => fieldArt.icon(ctx, item, x, y, 32) : undefined);
  const strip = fieldStrip(run, file, e, mode, orbitalsOpen);
  ctx.save();
  ctx.translate(strip.x, strip.y);
  ctx.scale(strip.scale, 1);
  drawFieldStrip(p, strip);
  ctx.restore();
}
