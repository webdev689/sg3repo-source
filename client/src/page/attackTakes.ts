// Small, timed layers mixed to one mono source per phase. No looping tone, scheduled oscillator or
// second attack timer. The score can drop or cut any one of these as it can a recorded sound.
import type { AttackName } from '../../../shared/attackNames.ts';

export type Material = 'bone' | 'breath' | 'cloth' | 'metal' | 'glass' | 'growl' | 'pulse' | 'stone' | 'wet' | 'arc';
export type Layer = readonly [
  material: Material,
  startMs: number,
  lengthMs: number,
  fromHz: number,
  toHz: number,
  level: number,
];
type Layers = readonly Layer[];
type Take = readonly [wind: Layers, strike: Layers, contact: Layers, held?: Layers];

// Overlapping masks keep the start of a claw, a bolt and a shell distinct even on the same tick.
const clack = (pitch: number, start = 0, gain = 1): Layer => ['bone', start, 68, pitch, pitch * 0.5, gain];
const ring = (pitch: number, start = 0, gain = 1): Layer => ['metal', start, 147, pitch, pitch * 0.97, gain];
const shard = (pitch: number, start = 0, gain = 1): Layer => ['glass', start, 243, pitch, pitch * 1.04, gain];
const blow = (pitch: number, start = 0, gain = 1): Layer => ['pulse', start, 242, pitch * 2.72, pitch, gain];
const hiss = (pitch: number, end: number, length: number, gain = 1, start = 0): Layer => [
  'breath',
  start,
  length,
  pitch,
  end,
  gain,
];
const rip = (pitch: number, start = 0, gain = 1): Layer => ['wet', start, 166, pitch, pitch * 0.35, gain];
const rasp = (pitch: number, end: number, length: number, gain = 1, start = 0): Layer => [
  'growl',
  start,
  length,
  pitch,
  end,
  gain,
];
const grit = (pitch: number, start = 0, gain = 1): Layer => ['stone', start, 332, pitch, pitch * 0.27, gain];
const charge = (pitch: number, end: number, length: number, gain = 1, start = 0): Layer => [
  'arc',
  start,
  length,
  pitch,
  end,
  gain,
];
const rub = (pitch: number, start = 0, gain = 1): Layer => ['cloth', start, 184, pitch, pitch * 0.62, gain];

const teeth = (pitch: number): Layers => [clack(pitch), clack(pitch * 0.73, 16, 0.76), rip(pitch * 1.3, 9, 0.71)];
const chitin = (pitch: number): Layers => [
  clack(pitch),
  clack(pitch * 1.11, 49, 0.65),
  clack(pitch * 0.83, 84, 0.82),
  hiss(290, pitch, 158, 0.63),
];
const wound = (pitch: number): Layers => [blow(pitch), rip(pitch * 11, 4, 0.93), clack(pitch * 3, 24, 0.5)];
const crush = (pitch: number): Layers => [
  blow(pitch),
  grit(pitch * 17, 2, 0.84),
  clack(pitch * 5, 32, 0.52),
  grit(pitch * 32, 79, 0.32),
];
const shards = (pitch: number): Layers => [
  shard(pitch),
  shard(pitch * 1.59, 18, 0.65),
  grit(2232, 2, 0.55),
  clack(pitch * 0.57, 56, 0.47),
];
const blast = (pitch: number): Layers => [
  grit(1800),
  blow(pitch, 4, 1.22),
  hiss(670, 127, 326, 0.8),
  grit(1187, 105, 0.4),
];
const shot = (pitch: number): Layers => [
  clack(2040),
  grit(1066, 0, 0.88),
  blow(pitch, 2, 1.05),
  ring(pitch * 6.7, 38, 0.24),
];
const locks = (pitch: number): Layers => [
  ring(pitch),
  rub(990, 12, 0.6),
  clack(pitch * 0.68, 84),
  ring(pitch * 1.4, 103, 0.46),
];
const dart = (pitch: number): Layers => [
  charge(pitch * 2, pitch * 0.44, 144),
  hiss(4230, 640, 156, 0.8),
  blow(123, 5, 0.6),
];
const grip = (pitch: number): Layers => [
  rub(pitch),
  rip(pitch * 0.58, 33, 0.6),
  clack(pitch * 0.31, 118, 0.74),
  rub(pitch * 0.74, 136, 0.66),
];

// The wind tells the player which attack is coming. The second part plays once per actual beat,
// including misses. The third is heard at a confirmed contact, the last while caught.
export const takes = {
  bite: [chitin(1220), teeth(836), wound(135)],
  pounce: [
    [clack(1640), clack(1230, 34), hiss(226, 2110, 275, 0.82), rasp(171, 290, 235, 0.56)],
    [hiss(2930, 345, 131), clack(478, 8), grit(794, 32, 0.73)],
    wound(88),
  ],
  rake: [
    [hiss(650, 2510, 138), clack(1821, 24), clack(1002, 125)],
    [hiss(3170, 275, 175), ring(745, 26, 0.54), hiss(2760, 423, 122, 0.8, 58)],
    teeth(704),
  ],
  latch: [
    [...chitin(825), rasp(154, 219, 247, 0.74, 58)],
    teeth(612),
    [rip(815), blow(119), rub(1350, 42, 0.67)],
    grip(1630),
  ],
  ambush: [
    [ring(261), grit(2980, 49), hiss(3180, 173, 381, 0.95, 24)],
    [blow(84), clack(892, 7), clack(1428, 48), grit(1196, 8, 0.83)],
    crush(67),
  ],

  swipe: [[rub(735), rasp(112, 84, 162, 0.65)], [hiss(1910, 274, 183), rip(625, 64, 0.38)], wound(103)],
  flurry: [
    [rasp(93, 139, 180), rasp(162, 122, 142, 0.78, 134), clack(517, 91)],
    [hiss(480, 2010, 93), hiss(1870, 310, 138, 0.95, 71), rub(1220, 10, 0.6)],
    wound(129),
  ],
  slam: [
    [rasp(65, 119, 412), grit(540, 0, 0.8), clack(350, 214, 0.7)],
    crush(58),
    [rip(701), blow(69), grit(2121, 44, 0.49)],
  ],
  grab: [
    [rub(641), rasp(126, 70, 334), rub(942, 174, 0.71)],
    [clack(211), rip(510, 22), rub(822, 17)],
    wound(75),
    grip(812),
  ],
  charge: [
    [blow(89), blow(78, 157), blow(81, 272), rasp(72, 145, 397, 1.1)],
    [grit(727), rub(850, 20), blow(72)],
    crush(74),
  ],
  desperation: [
    [rasp(166, 77, 346), rip(892, 3), rasp(98, 191, 158, 0.9, 211)],
    [hiss(2360, 305, 239), clack(269, 52), rasp(140, 52, 202, 0.85)],
    teeth(514),
  ],

  sweep: [
    [charge(108, 611, 452), shard(842, 7, 0.62), hiss(286, 1110, 418, 0.75)],
    [charge(239, 386, 184), hiss(1300, 2410, 182, 0.72)],
    shards(901),
  ],
  pulse: [[shard(1156), shard(767, 82), charge(323, 511, 216, 0.78, 117)], dart(360), shards(1225)],
  eruption: [
    [grit(622), shard(427, 70), shard(589, 168), shard(981, 257)],
    [...shards(730), blow(66, 8, 0.79)],
    crush(84),
  ],
  discharge: [
    [charge(543, 109, 321), clack(421, 74), charge(601, 178, 175, 0.52, 152)],
    [blow(71), charge(720, 83, 243), grit(1780, 3), shard(530, 5, 0.8)],
    shards(663),
  ],
  flankShot: [[hiss(3140, 265, 201), charge(183, 681, 315, 0.9, 86), ring(415, 90, 0.68)], dart(251), shards(721)],

  throw: [
    [rasp(56, 101, 448), clack(223, 94), rip(580, 208)],
    [hiss(173, 1236, 262), blow(76), rub(431, 5)],
    crush(51),
    grip(465),
  ],
  stomp: [
    [blow(54), grit(488, 68), clack(178, 204), grit(940, 221, 0.55)],
    [...crush(43), blow(57, 85, 0.62)],
    wound(63),
  ],
  debris: [[grit(780), grit(1403, 88), clack(354, 151), hiss(380, 1290, 308, 0.66, 91)], blast(66), crush(45)],
  chainRush: [
    [rasp(83, 66, 227), rasp(78, 136, 236, 0.95, 202), blow(68, 38), blow(81, 212)],
    [hiss(112, 1717, 161), blow(61, 2), grit(1337, 24)],
    crush(56),
  ],
  wallRebound: [
    [ring(188), hiss(1120, 350, 279), rasp(65, 131, 351, 0.95, 48)],
    [grit(930), blow(64), ring(179, 37, 0.46), grit(1879, 112, 0.53)],
    crush(65),
  ],
  execution: [
    [rasp(74, 163, 461), hiss(325, 2510, 295, 0.63, 94), clack(652, 274)],
    [hiss(2180, 140, 170), blow(51, 34), grit(1524, 39), rasp(84, 47, 236, 0.67)],
    wound(57),
  ],
  tendril: [
    [rip(430), rip(660, 129), rasp(58, 94, 362, 0.78)],
    [hiss(391, 2935, 129), rip(1081, 62), clack(512, 83)],
    wound(92),
    grip(691),
  ],
  detonate: [
    [rip(831), blow(89, 12), rip(474, 153), blow(126, 173), rip(931, 279)],
    [...blast(61), rip(1472, 34, 1.27)],
    wound(74),
  ],
  corruption: [
    [rasp(91, 61, 341), rip(1210, 23), hiss(671, 2211, 428, 0.72)],
    [rip(770), rip(1287, 52), hiss(2813, 824, 365), grit(734, 44, 0.62)],
    [rip(1760), hiss(2267, 692, 207)],
  ],
  order: [
    [rasp(55, 113, 254), charge(89, 211, 295, 0.68, 88), ring(274, 138, 0.66)],
    [rasp(109, 54, 453), rasp(81, 66, 345, 0.73, 88), blow(62)],
    crush(64),
  ],
  barrage: [
    [charge(103, 326, 437), ring(347), ring(563, 130), ring(829, 238)],
    [...blast(73), shard(639, 9, 0.77)],
    shards(788),
  ],
  guard: [
    [clack(280), clack(344, 87), clack(419, 179), charge(149, 309, 396, 0.7)],
    [ring(262), blow(56), charge(316, 101, 369, 0.7), shard(406, 78, 0.64)],
    shards(489),
  ],
  whip: [
    [rip(760), rub(421, 15), hiss(210, 1642, 256, 0.71)],
    [hiss(1750, 3220, 74), clack(1010, 38), rip(931, 64, 0.82)],
    wound(128),
  ],
  hatch: [
    [rip(710), rip(1260, 88), grit(1194, 93, 0.65), clack(660, 192)],
    [clack(335), rip(1591), hiss(1580, 231, 230, 0.67, 41), ...chitin(904)],
    teeth(651),
  ],
  rupture: [
    [rasp(72, 103, 225), rip(620, 85), hiss(916, 2680, 238, 0.81, 149)],
    [blow(71), rip(967), rip(1991, 54, 0.78), hiss(2448, 381, 376)],
    wound(69),
  ],

  grenade: [[ring(810), clack(2380, 75), rub(1308, 118), hiss(490, 1381, 173, 0.82, 205)], blast(77), crush(98)],
  advance: [[rub(572), blow(109, 4, 0.76), rub(724, 146), ring(566, 174, 0.54)], shot(116), teeth(530)],
  flank: [[rub(1100), hiss(212, 1470, 267), clack(640, 197)], shot(129), teeth(711)],
  roll: [
    [rub(1486), clack(724, 56), hiss(901, 276, 224)],
    [rub(540), blow(103, 8), rub(781, 72), ring(564, 101, 0.56)],
    wound(106),
  ],
  suppress: [[ring(540), clack(343, 46), ring(782, 108), clack(481, 177)], shot(79), crush(107)],
  brace: [[blow(111), ring(334, 17), clack(532, 136), ring(451, 178)], shot(90), crush(87)],
  bash: [
    [rub(491), ring(427, 81), hiss(308, 1550, 176, 0.66, 95)],
    [blow(79), ring(309), grit(1260, 21, 0.56)],
    wound(83),
  ],
  breach: [[ring(437), clack(1216, 119), hiss(1677, 469, 297, 0.77), ring(327, 245)], blast(53), crush(63)],
  relocate: [[rub(689), rub(792, 116), clack(1390, 180)], [rub(1016), clack(582, 41), blow(151, 7, 0.7)], teeth(826)],
  mark: [
    [rub(762), clack(1420, 101), charge(305, 416, 137, 0.56, 145)],
    [charge(478, 214, 114), hiss(1152, 570, 136, 0.8), clack(1482, 57, 0.58)],
    shards(781),
  ],
  predict: [
    [ring(631), rub(538, 54), hiss(146, 871, 327), clack(1062, 249)],
    [...shot(93), hiss(3590, 539, 340, 0.71)],
    crush(120),
  ],
  trap: [
    [ring(369), clack(953, 49), clack(1032, 116), rub(1321, 134, 0.65)],
    [clack(1380), ring(387), grit(1787, 11, 0.81), blow(105)],
    teeth(1451),
  ],

  photon: [[charge(188, 829, 361), shard(641), charge(347, 727, 204, 0.63, 159)], dart(477), shards(1041)],
  torrent: [
    [hiss(159, 1690, 373), rip(632, 7), charge(129, 296, 317, 0.67)],
    [blow(70), rip(2381), hiss(3440, 363, 342), hiss(1630, 416, 236, 0.75, 79)],
    wound(90),
  ],
  lance: [
    [charge(102, 451, 401), ring(531, 61), charge(319, 790, 274, 0.65, 97)],
    [charge(343, 502, 306), hiss(1543, 2811, 243), blow(106), shard(988, 22, 0.58)],
    shards(868),
  ],
  salvo: [[...locks(437), ...locks(685), grit(450, 210, 0.61)], [...shot(74), grit(662, 46, 0.83)], blast(84)],
} satisfies Record<AttackName, Take>;
