// The baggage check, the transport strap and the brass tag belong to the
// same evacuation. All small items are supported by the original furniture.
import type { G, Point } from '../render/g.ts';
import { black, dark, edge, iron, steel } from '../wreck/kit.ts';
import { bone, brass } from '../wreck/insignia.ts';
import { hand, tape, wardCross, names, drag } from '../wreck/walkStamps.ts';
import type { Cover, ExpeditionPlan, Room } from './expeditionPlan.ts';
import { amber, enamel, hues, pair, wallKit, type Kit } from './shiftKit.ts';

// One last place for the crew. The left arm lies under the torn jacket,
// the other reaches for the latch. Stagger the wrists, knees, boot soles
// and the separate bones of the forearm, even at a low angle on the deck.
function remains({ bar, block, mat }: Kit, plan: ExpeditionPlan) {
  const cloth = plan.site === 'derelict' ? '#6d6b63' : plan.site === 'cave' ? '#736147' : '#434f5e';
  const ash = '#aa9e85',
    ivory = '#cfbda1';
  const shoulder: Point = [0.12, 0.17, 0.89];
  const elbow: Point = [0.41, 0.086, 0.77];
  const wrist: Point = [0.62, 0.053, 0.5];
  mat(drag(), -0.36, 0.031, 1.04, 1.32, 1.87);
  block(-0.21, 0.083, 0.98, 0.53, 0.092, 0.43, cloth);
  block(-0.35, 0.124, 0.97, 0.15, 0.132, 0.31, dark);
  block(-0.31, 0.199, 0.973, 0.059, 0.029, 0.107, brass);
  bar([-0.28, 0.182, 0.989], [0.23, 0.17, 0.977], 0.03, ash, 6);
  for (let i = 0; i < 5; i++) {
    const u = -0.115 + i * 0.053;
    for (const s of pair) {
      const rib: Point = [u, 0.149, 0.98 + s * (0.124 + i * 0.009)];
      bar([u - 0.022, 0.187, 0.985], rib, 0.013, ivory);
      bar(rib, [u - 0.011, 0.239, 0.983 + s * 0.066], 0.012, ash);
    }
  }
  block(0.276, 0.164, 0.966, 0.184, 0.176, 0.165, ivory, 0.08, 0.1);
  block(0.186, 0.149, 0.943, 0.1, 0.141, 0.126, ash, -0.074);
  block(0.181, 0.202, 0.917, 0.082, 0.079, 0.11, ivory, 0.067);
  block(0.209, 0.249, 0.928, 0.026, 0.012, 0.026, black);
  for (const s of pair) {
    block(0.256, 0.254, 0.932 + s * 0.04, 0.041, 0.019, 0.032, black);
    const hip: Point = [-0.4, 0.138, 0.978 + s * 0.11];
    const knee: Point = [s < 0 ? -0.76 : -0.87, s < 0 ? 0.138 : 0.091, s < 0 ? 0.6 : 1.22];
    const foot: Point = [s < 0 ? -1.18 : -1.31, 0.095, s < 0 ? 0.68 : 1.35];
    bar(hip, knee, 0.092, cloth, 6);
    bar(knee, foot, 0.061, dark, 6);
    block(knee[0], knee[1] + 0.048, knee[2], 0.132, 0.092, 0.142, iron);
    block(foot[0], 0.11, foot[2], 0.22, 0.18, 0.153, black);
    block(foot[0] - 0.103, 0.106, foot[2] + s * 0.028, 0.048, 0.157, 0.212, iron);
    bar(elbow, [wrist[0] + s * 0.017, wrist[1], wrist[2] + s * 0.023], 0.013, ivory, 5);
  }
  bar(shoulder, elbow, 0.032, ash, 6);
  block(0.647, 0.046, 0.454, 0.088, 0.05, 0.091, ivory);
  for (let i = 0; i < 4; i++) {
    const u = 0.62 + i * 0.017;
    bar([u, 0.048, 0.433], [u + 0.021, 0.035, 0.371 + i * 0.008], 0.007, ash);
  }
  bar([0.056, 0.143, 1.118], [-0.146, 0.066, 1.32], 0.054, cloth, 5);
  bar([-0.146, 0.066, 1.32], [-0.4, 0.046, 1.213], 0.035, cloth, 5);
  mat(hand(2), 0.69, 0.025, 0.37, 0.17, 0.24);
}

// The break glass switch and the empty rack read from either approach.
// The exterior frame's rear tangent is clear of rails and the jump lane.
export function dispatchRack(k: Kit, plan: ExpeditionPlan, half: number) {
  const { bar, block, panel } = k;
  const colour = hues[plan.site];
  const wide = Math.min(2.8, half - 0.41);
  if (wide < 1.48) return;
  block(0, 1.48, 0.134, wide * 2, 2.05, 0.105, dark);
  block(0, 2.246, 0.209, wide * 2, 0.106, 0.087, colour);
  panel(enamel('S-417', amber), 0, 1.935, 0.244, 1.45, 0.38);
  const x = 0.706;
  block(x, 1.199, 0.231, 0.376, 0.558, 0.181, '#873f35');
  block(x, 1.209, 0.331, 0.289, 0.383, 0.05, black);
  bar([x - 0.089, 1.205, 0.379], [x + 0.089, 1.199, 0.37], 0.038, brass, 6);
  block(x, 1.478, 0.323, 0.227, 0.059, 0.027, amber);
  for (const s of pair) {
    const u = s * (wide - 0.285);
    block(u, 1.39, 0.261, 0.465, 1.34, 0.156, black);
    for (const j of pair) {
      const at = u + j * 0.163;
      bar([at, 1.962, 0.37], [u + j * 0.064, 1.21, 0.45], 0.029, steel);
      block(at, 1.76, 0.334, 0.054, 0.491, 0.087, colour);
    }
    block(u, 1.184, 0.443, 0.198, 0.089, 0.062, brass);
    block(u, 0.966, 0.449, 0.061, 0.355, 0.033, iron);
  }
  panel(names(), -0.4, 1.146, 0.261, 0.61, 0.835);
  panel(tape(), 0, 0.551, 0.219, wide * 2, 0.114);
  remains(k, plan);
}

// Leave two painted bands where the removable panel and lid meet, including
// on the short ends. They disappear with the collider after a breach.
export function bands(g: G, c: Cover) {
  const { x, z, w, h, d } = c;
  const k = wallKit(g, x, z);
  for (const s of pair) {
    const v = s * (d / 2 + 0.09),
      u = s * (w / 2 + 0.09);
    for (const p of pair) {
      k.block(0, h * 0.32 + 0.099 * p, v, w * 0.64, 0.089, 0.022, '#edba46');
      k.block(u, h * 0.32 + 0.099 * p, 0, 0.022, 0.089, d * 0.64, '#edba46');
    }
    k.block(0, h + 0.031, s * 0.09, w * 0.54, 0.016, 0.084, '#edba46');
  }
}

export function leftBehind(g: G, r: Room, plan: ExpeditionPlan, lost = 0) {
  const furniture = r.cover.find((c) => c.kind === 'table' || c.kind === 'bed');
  if (!furniture || lost & (1 << r.cover.indexOf(furniture))) return;
  const { x, z, w, h, d } = furniture;
  const facing = w >= d ? (z < r.z ? 'N' : 'S') : x < r.x ? 'W' : 'E';
  const k = wallKit(g, x, z, facing);
  const { block, bar, mat } = k;
  if (r.role === 'mess') {
    // One plate was scraped clean. A tin cup tipped onto the next tray.
    for (let i = 0; i < 7; i++) {
      const at = -0.88 + 0.056 * i;
      block(at, h + 0.084, 0.12 + Math.sin(i * 11) * 0.079, 0.079, 0.043, 0.094, i % 2 ? '#9d7444' : '#77674e');
    }
    block(0.367, h + 0.077, 0.01, 0.024, 0.014, 0.29, bone);
    block(0.367, h + 0.081, -0.154, 0.062, 0.024, 0.079, steel);
    bar([0.129, h + 0.087, 0.316], [-0.047, h + 0.087, 0.437], 0.082, steel, 7);
    bar([-0.047, h + 0.087, 0.437], [-0.061, h + 0.087, 0.447], 0.067, black, 7);
    mat(hand(1), -0.41, h + 0.066, 0.064, 0.148, 0.239);
  }
  if (r.role === 'ward' || r.role === 'berths') {
    // A packed bag with an old service plate and a pair of travel shoes.
    block(-0.551, h + 0.074, 0, 0.58, 0.195, 0.431, plan.site === 'wreck' ? '#836048' : iron);
    for (const s of pair) {
      block(-0.551 + s * 0.197, h + 0.17, 0, 0.042, 0.04, 0.439, brass);
      block(0.445, h + 0.02, 0.096 * s, 0.244, 0.099, 0.144, dark);
      block(0.516, h + 0.067, 0.096 * s, 0.099, 0.079, 0.132, edge);
      for (let j = 0; j < 3; j++) block(0.388 + j * 0.027, h + 0.074, 0.096 * s, 0.012, 0.011, 0.106, bone);
    }
    if (r.role === 'ward') mat(wardCross(), -0.55, h + 0.176, 0, 0.196, 0.196);
    else mat(names(), -0.55, h + 0.176, 0, 0.231, 0.186);
  }
}
