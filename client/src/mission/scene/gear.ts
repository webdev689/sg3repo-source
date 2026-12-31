// Equipment and the action strip share the weapon hub's integer grid, palette and Signal font.
import { bindingKeys, type FieldControls } from '../../platform/keyBindings.ts';
import { fieldMotion } from '../hudMotion.ts';
import type { UtilityItem } from '../arms/fieldUtility.ts';
import { gearPosition, gearRow, keycap, keyLegend, type InputMode as Mode } from '../arms/hud.ts';
import { C, painter, type Painter, type Signal } from '../arms/painter.ts';
import { patchable, utilityStock } from '../../platform/fieldSoldier.ts';
import { grenadeReady, liveThrow } from '../demolition.ts';
import { droneReserve, fragClock } from '../../platform/itemFacts.ts';
import type { ItemArt } from '../../platform/loot.ts';
import { inMission, pauseContext, type Deployment } from '../../platform/missionAccess.ts';
import { takesRows, type Performed } from '../dialogue.ts';
import { drawItem } from '../itemArt.ts';
import type { Profile, Run } from '../run.ts';
import { handsFull } from '../squad.ts';
import type { Edges } from './screen.ts';
import { boostState, drawBoostGauge } from './boostGauge.ts';
import { boostTint } from '../../platform/ordnance.ts';
import { rescueStep } from './rescueGuide.ts';
import { stageOf } from '../../platform/introStage.ts';

type Target = 'b' | 'z' | 'm' | 'i' | 'p' | ' ' | null;
type File = Pick<Profile, 'drill' | 'practice' | 'boostPack' | 'haul'>;
type BladeState = Pick<Run, 'step' | 'hollow' | 'gun' | 'action' | 'p' | 'rescue' | 'blade' | 'sprint' | 'squad'>;
type StripState = BladeState &
  Deployment &
  Pick<Run, 'ride' | 'age' | 'ordnance' | 'support' | 'frags' | 'grenade' | 'aim' | 'rack'> & {
    note: Pick<Performed, 'who' | 'command'> | null;
  };
type State = StripState &
  Pick<Run, 'dead' | 'frag' | 'canFrag' | 'utility' | 'utilityEmpty' | 'drone' | 'weaponEffects'>;

type ThrowState = Pick<State, 'step' | 'rack' | 'frags' | 'squad'>;
export function throwEnabled({ step, rack, frags, squad }: ThrowState, drill = false) {
  if (handsFull({ squad })) return false;
  const stage = stageOf(step);
  if (stage.rescue && rack) return !drill && frags > 0 && rack.broken < 0;
  return stage.frags || (drill && (stage.heavy || stage.heavyLanded));
}

export function gearVisible(run: ThrowState & Pick<State, 'action'> & { frag: { age: number } | null }, drill = false) {
  return throwEnabled(run, drill) || liveThrow(run);
}

export function equipment(run: State, file: File) {
  const age = run.frag?.age ?? Infinity;
  const live = age < fragClock.fuse;
  if (!gearVisible(run, file.drill)) return null;
  // This is the field inventory. Secured goods and retired plate stacks never count.
  // A single demolition charge does not unlock the field medkit menu.
  const utility =
    (!run.utilityEmpty || !!run.utility) && stageOf(run.step).frags && inMission(run.step, file.practice, file.drill);
  const stock = utility ? utilityStock(run, file) : 0;
  const kind = run.utility?.item.kind ?? 'medkit';
  const flight = run.drone;
  return {
    utility,
    ...(utility && flight && flight.kind === kind && flight.spent === undefined && { flight }),
    // A spent device has no second action. A charged one works even at full health.
    inspect:
      utility &&
      (kind === 'repairTool' ||
        (!run.utility?.held &&
          stock > 0 &&
          (kind !== 'medkit' || pauseContext(run, file) === 'deployment' || patchable(run)))),
    stock,
    teachThrow: false,
    stowed: !!run.blade?.drawn || run.canFrag === false,
    frags: file.drill ? Infinity : run.frags,
    drawing: run.action === 'frag' && !live,
    fuse: live ? fragClock.fuse - age : null,
  };
}

function movement(run: StripState, file: File) {
  const m = run.p.motion;
  if (!m || takesRows(run.note) || run.aim > 0.5) return '';
  if (m.ledge > 0) return 'CLIMB';
  return file.boostPack && boostState(run) === 'armed' ? 'BOOST' : '';
}

/** The blade's own keys belong on the strip: a soldier in the field whose hands are not on someone. */
function bladeCarried(run: BladeState) {
  const stage = stageOf(run.step);
  return (
    (!!run.gun || (!!run.hollow?.taken && run.hollow.beat < 8)) &&
    stage.screen !== 'hub' &&
    stage.play &&
    !rescueStep(run) &&
    !handsFull(run)
  );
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
      keyLegend(p, key, k + cap / 2, mid - 4);
      text(label, k + cap + 5, mid - 4, ink);
    } else text(label, x + width / 2, mid - 4, tint, 1, 0.5);
    x += width;
  }
}

// Drawing and pointer input use the very same positions, even when the available keys change.
export function fieldStrip(run: StripState, file: File, e: Edges, mode: Mode, listOpen = false, prefs?: FieldControls) {
  const pad = mode === 'pad',
    touch = mode === 'touch';
  const cells: (FieldCell & { target: Target })[] = [];
  const add = (key: string, label: string, tint: string, target: Target = null, off = false) => {
    cells.push({ ...fieldCell(key, label, tint, off), target });
  };
  const keys = bindingKeys(run.ride ? undefined : prefs);
  if (!run.ride && !listOpen && bladeCarried(run)) {
    // A reload, a throw or a climb dims them where they are: they never leave and come back under a finger.
    const off = !bladeAvailable(run);
    const attack = touch ? '' : pad ? 'B' : keys.melee;
    const toggle = touch ? '' : pad ? 'HOLD B' : keys.blade;
    if (run.blade?.drawn) {
      add(attack, strikeLabel(run), C.gold, 'b', off);
      add(toggle, 'SHEATHE', C.gold, 'z', off);
    } else {
      add(attack, 'QUICK CUT', C.gold, 'b', off);
      add(toggle, 'DRAW BLADE', C.gold, 'z', off);
    }
  }
  if (touch) add('', 'CODEX', C.teal, 'm');
  else {
    add(pad ? 'VIEW' : keys.codex, 'CODEX', C.ice, 'm');
    const action = !run.ride && movement(run, file);
    if (action) add(pad ? 'LB' : keys.jump.toUpperCase(), action, action === 'BOOST' ? boostTint : C.gold, ' ');
    else if (pauseContext(run, file) === 'deployment') add(pad ? 'START' : keys.inventory, 'STARFARER', C.cloud, 'i');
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

/** Each slot with its key and its count. `picture` draws what it holds, 32 across. */
export function gearSlots(
  p: Painter,
  kit: NonNullable<ReturnType<typeof equipment>>,
  e: Edges,
  mode: Mode,
  picture: (isThrow: boolean, x: number, y: number) => void,
  prefs?: FieldControls,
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
    if (isThrow && kit.teachThrow && count && !kit.stowed && fuse === null && !drawing) {
      // A steady bracket follows the slot. Keep the button, counter and hitbox intact.
      for (const side of [x - 3, x + w + 1]) {
        box(side, y - 1, 2, h + 2, C.teal);
        for (const end of [y - 2, y + h]) box(side < x ? side : side - 6, end, 8, 2, C.teal);
      }
    }
    gearPlate(p, x, y, w, h, tint);
    picture(isThrow, x + 6, y + 2);
    if (!isThrow && kit.flight) {
      const { kind, grade, left, remaining } = kit.flight;
      const colour = kind === 'medDrone' ? C.teal : C.gold;
      const value = String(Math.ceil(remaining));
      const width = value.length * 6 + 5;
      bevel(x + 2, y + 2, 23, 11, 2, C.ink, C.night);
      text(Math.ceil(left) + 's', x + 5, y + 4, left <= 5 ? C.warn : C.ice);
      bevel(x + w - width - 2, y + h - 16, width, 11, 2, C.ink, C.night);
      text(value, x + w - width, y + h - 14, colour);
      box(x + 4, y + h - 4, w - 8, 2, C.steel);
      box(x + 4, y + h - 4, Math.ceil(((w - 8) * remaining) / droneReserve(kind, grade)), 2, colour);
      continue;
    }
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
      const key = mode === 'pad' ? (isThrow ? 'RB' : '←') : bindingKeys(prefs)[isThrow ? 'grenade' : 'utility'];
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

const pictures: Record<UtilityItem['kind'], ItemArt> = {
  medkit: 'medkit',
  ammoCrate: 'ammo',
  repairTool: 'repair',
  medDrone: 'medDrone',
  supportDrone: 'supportDrone',
};

export function drawGear(
  ctx: OffscreenCanvasRenderingContext2D,
  signal: Signal,
  run: State,
  file: File,
  e: Edges,
  mode: Mode,
  secondary: boolean,
  listOpen = false,
  teachThrow?: boolean,
  prefs?: FieldControls,
) {
  if (run.dead || stageOf(run.step).screen === 'hub') return;
  const p = fieldPen(ctx, signal);
  if (file.boostPack) fieldMotion.draw(ctx, 'boost', () => drawBoostGauge(p, run, e, mode === 'touch', secondary));
  else fieldMotion.forget('boost');
  const kit = equipment(run, file);
  if (kit && mode === 'keys' && listOpen) kit.inspect = false;
  if (kit && teachThrow !== undefined) {
    kit.teachThrow = teachThrow;
    kit.stowed ||= !grenadeReady(run);
  }
  const { kind, grade } = run.utility?.item ?? { kind: 'medkit', grade: 0 };
  if (kit)
    fieldMotion.draw(ctx, 'gear', () =>
      gearSlots(
        p,
        kit,
        e,
        mode,
        (isThrow, x, y) =>
          isThrow
            ? drawItem(ctx, run.grenade?.kind ?? 'frag', run.grenade?.grade ?? 0, x, y, 32)
            : drawItem(ctx, pictures[kind], grade, x, y, 32),
        prefs,
      ),
    );
  drawControls(ctx, p, fieldStrip(run, file, e, mode, listOpen, prefs));
}

export function drawControls(ctx: OffscreenCanvasRenderingContext2D, p: Painter, strip: ReturnType<typeof fieldStrip>) {
  fieldMotion.draw(
    ctx,
    'controls',
    () => {
      ctx.save();
      ctx.translate(strip.x, strip.y);
      ctx.scale(strip.scale, 1);
      drawFieldStrip(p, strip);
      ctx.restore();
    },
    0,
  );
}
