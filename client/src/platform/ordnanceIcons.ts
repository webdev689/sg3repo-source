// The icons of the ordnance a commander brings to a mission, 16 by 14, one letter a pixel: `#` is the piece's own
// tint, and the rest are the same metal, flame and ground in all of them.
import { C, type Painter } from './portrait/painter.ts';

const INKS: Readonly<Record<string, string>> = {
  s: '#8699a1',
  d: '#647689',
  h: C.hot,
  c: C.cloud,
  w: C.ice,
};

const icons: Readonly<Record<string, readonly string[]>> = {
  artillery: [
    '....ss....ss....',
    '.....sssssss....',
    '......####......',
    '.....######.....',
    '.....######.....',
    '.....##dd##.....',
    '.....######.....',
    '......####......',
    '.......##.......',
    '................',
    '..h...h..h...h..',
    '...h.hhhhhh.h...',
    '.....hhhhhh.....',
    '.cccccccccccccc.',
  ],
  strafe: [
    '.......##.......',
    '......####......',
    '..#...####...#..',
    '.###..####..###.',
    '.##############.',
    '...##########...',
    '......#dd#......',
    '.....##..##.....',
    '...h........h...',
    '...h........h...',
    '................',
    '...h........h...',
    '...h........h...',
    '.cccccccccccccc.',
  ],
  beam: [
    '...ssssssssss...',
    '..ssssddddssss..',
    '......ssss......',
    '......#ww#......',
    '......#ww#......',
    '......#ww#......',
    '......#ww#......',
    '......#ww#......',
    '......#ww#......',
    '.h....#ww#....h.',
    '..h..##ww##..h..',
    '...h.wwwwww.h...',
    '.ccc.hhhhhh.ccc.',
    '....cccccccc....',
  ],
  barrage: [
    '..s......s......',
    '..#......#...s..',
    '..#..s...#...#..',
    '.....#.......#..',
    '.....#....s.....',
    '..........#.....',
    '..h.......#..h..',
    '.hhh........hhh.',
    '..h..h.......h..',
    '....hhh...h.....',
    '.....h...hhh....',
    '..........h.....',
    '................',
    '.cccccccccccccc.',
  ],
  walking: [
    '.............s..',
    '........s....#..',
    '...s....#....#..',
    '...#....#.......',
    '...#............',
    '.............h..',
    '........h...hhh.',
    '...h...hhh.hhhhh',
    '..hhh...h...hhh.',
    '...h.........h..',
    '............#...',
    '.############...',
    '............#...',
    '.cccccccccccccc.',
  ],
  railcannon: [
    '.......ww.......',
    '.......ww.......',
    '.......##.......',
    '...###.##.###...',
    '..#....##....#..',
    '.#.....##.....#.',
    '.#.....##.....#.',
    '.#..hhh##hhh..#.',
    '.#.....##.....#.',
    '.#.....##.....#.',
    '..#...hhhh...#..',
    '...###.hh.###...',
    '................',
    '.cccccccccccccc.',
  ],
};

/** Draws the icon of `id` at `x`, `y`. Whether there is one. */
export function broughtIcon({ mask }: Painter, id: string, x: number, y: number, ink: string): boolean {
  const rows = icons[id];
  if (!rows) return false;
  mask(
    x,
    y,
    rows.map((row) => row.replace(/[^#]/g, '.')),
    ink,
  );
  for (const [letter, colour] of Object.entries(INKS))
    if (rows.some((row) => row.includes(letter)))
      mask(
        x,
        y,
        rows.map((row) => row.replace(/./g, (one) => (one === letter ? '#' : '.'))),
        colour,
      );
  return true;
}
