//! The blocks a body stands on, walks under and runs into, on open ground at `GROUND` everywhere: what is underfoot,
//! what is overhead, what is in the way, and sliding along a side. Every question looks at each block in turn: a
//! course of a few hundred blocks needs no grid to find the near ones, and a course far larger would.

use crate::body::{Body, LOOK_AHEAD, Mode, RADIUS, STEP};
use core::iter::once;

/// The open ground's height, under and between every block.
pub const GROUND: f64 = 0.0;

/// A block: its footprint (x east, y south, metres), its top, and its underside: at or below the ground for a block
/// standing on it, over it for a slab, a floor or a roof a body walks under.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Block {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
    pub top: f64,
    pub bottom: f64,
}

impl Block {
    /// Whether a point lies within its footprint grown by `margin`, its edge left out.
    fn holds(&self, x: f64, y: f64, margin: f64) -> bool {
        x > self.min_x - margin && x < self.max_x + margin && y > self.min_y - margin && y < self.max_y + margin
    }

    /// Whether a point stands on its top, its edges included: blocks laid side by side share their edges, so a point
    /// on a seam stands on both and none falls between them.
    fn under(&self, x: f64, y: f64) -> bool {
        x >= self.min_x && x <= self.max_x && y >= self.min_y && y <= self.max_y
    }
}

/// The larger of two numbers, the second where they are equal: a comparison, which every machine makes alike.
pub(crate) fn larger(one: f64, other: f64) -> f64 {
    if one > other { one } else { other }
}

/// The smaller of two numbers, the second where they are equal.
pub(crate) fn smaller(one: f64, other: f64) -> f64 {
    if one < other { one } else { other }
}

/// The ground under a point: the highest block top at or below `z` plus a step, or the open ground.
#[must_use]
pub fn ground_at(blocks: &[Block], x: f64, y: f64, z: f64) -> f64 {
    blocks
        .iter()
        .filter(|block| block.under(x, y) && block.top <= z + STEP)
        .fold(GROUND, |ground, block| if block.top > ground { block.top } else { ground })
}

/// Whether a block overlaps the column of a body `height` tall with its feet at `z`: its top over a step above the
/// feet, its underside below the head. Written as `bottom - height < z` so a head held to `bottom - height` is exactly
/// clear of it.
fn in_the_way(block: &Block, z: f64, height: f64) -> bool {
    block.top > z + STEP && block.bottom - height < z
}

/// The first block in the way at a point of a body `height` tall with its feet at `z`.
#[must_use]
pub fn blocking_at(blocks: &[Block], x: f64, y: f64, z: f64, height: f64) -> Option<&Block> {
    blocks.iter().find(|block| block.holds(x, y, RADIUS) && in_the_way(block, z, height))
}

/// Whether a body `height` tall with its feet at `z` fits at a point: no block is in the way of it there.
#[must_use]
pub fn room_at(blocks: &[Block], x: f64, y: f64, z: f64, height: f64) -> bool {
    blocking_at(blocks, x, y, z, height).is_none()
}

/// Whether a block in the way at a point of a body `height` tall with its feet at `z` also rises over `lip` by more
/// than a step: what a body vaulting a lip that high cannot pass, where a block no higher than the lip, or one hung
/// over the head, it can.
pub(crate) fn rising_over(blocks: &[Block], x: f64, y: f64, z: f64, height: f64, lip: f64) -> bool {
    blocks.iter().any(|block| block.holds(x, y, RADIUS) && in_the_way(block, z, height) && block.top > lip + STEP)
}

/// The lowest underside over feet at `z` at a point, within the body's radius, of the blocks whose underside is over
/// a step above the feet, so neither the ground nor a wall beside it; infinite where none is.
#[must_use]
pub fn ceiling_at(blocks: &[Block], x: f64, y: f64, z: f64) -> f64 {
    lowest_over(blocks, x, y, z, RADIUS)
}

/// The lowest underside straight over a point, of the blocks whose underside is over a step above feet at `z`: a roof
/// over the body, never a block of a wall beside it; infinite where none is.
#[must_use]
pub fn roof_over(blocks: &[Block], x: f64, y: f64, z: f64) -> f64 {
    lowest_over(blocks, x, y, z, 0.0)
}

fn lowest_over(blocks: &[Block], x: f64, y: f64, z: f64, margin: f64) -> f64 {
    blocks
        .iter()
        .filter(|block| block.holds(x, y, margin) && block.bottom > z + STEP)
        .fold(f64::INFINITY, |lowest, block| if block.bottom < lowest { block.bottom } else { lowest })
}

/// The feet of a body `height` tall rising from `from` towards `to` at a point, stopped where its head meets a
/// ceiling; never below `from`.
#[must_use]
pub fn under_ceiling(blocks: &[Block], x: f64, y: f64, from: f64, to: f64, height: f64) -> f64 {
    smaller(to, larger(ceiling_at(blocks, x, y, from) - height, from))
}

/// Whether a block stands in the way at a point of a body `height` tall with its feet at `feet`, asked only beside a
/// block, so open ground costs no look at the ground.
fn in_way(blocks: &[Block], x: f64, y: f64, height: f64, feet: impl FnOnce() -> f64) -> bool {
    let mut beside = blocks.iter().filter(|block| block.holds(x, y, RADIUS)).peekable();
    if beside.peek().is_none() {
        return false;
    }
    let z = feet();
    beside.any(|block| in_the_way(block, z, height))
}

/// Where the feet of a body moved to (x, y) stand: on its feet, on the ground there when that is lower by no more
/// than a step, as the feet follow it down; otherwise where they are, as a body that falls has not dropped yet. A
/// move is judged there, so a block a step up from where the feet start, and a wall from where they end, stops it.
pub(crate) fn feet_after(blocks: &[Block], body: &Body, x: f64, y: f64) -> f64 {
    if body.mode != Mode::Ground {
        return body.z;
    }
    let ground = ground_at(blocks, x, y, body.z);
    if ground < body.z && ground >= body.z - STEP { ground } else { body.z }
}

/// A block ahead of a body, and how deep it runs the way the body faces.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WallAhead {
    pub block: Block,
    pub depth: f64,
}

/// The block in the way of a body `height` tall a short reach past its radius along a bearing, and how deep it runs
/// that way: across it east to west, or north to south, whichever the bearing is nearer.
#[must_use]
pub fn wall_ahead(blocks: &[Block], body: &Body, bearing: f64, height: f64) -> Option<WallAhead> {
    let (east, south) = (libm::sin(bearing), -libm::cos(bearing));
    let reach = RADIUS + LOOK_AHEAD;
    let block = *blocking_at(blocks, body.x + east * reach, body.y + south * reach, body.z, height)?;
    let depth = if east.abs() > south.abs() { block.max_x - block.min_x } else { block.max_y - block.min_y };
    Some(WallAhead { block, depth })
}

/// Moves a body `height` tall along the ground by (`move_x`, `move_y`), an axis at a time, each taken where no block
/// stops it: so it slides along a block's side, and steps up onto a block no higher than a step. Answers the new
/// (x, y).
#[must_use]
pub fn slide(blocks: &[Block], body: &Body, height: f64, move_x: f64, move_y: f64) -> (f64, f64) {
    let open = |x: f64, y: f64| !in_way(blocks, x, y, height, || feet_after(blocks, body, x, y));
    let (mut x, mut y) = (body.x, body.y);
    if open(x + move_x, y) {
        x += move_x;
    }
    if open(x, y + move_y) {
        y += move_y;
    }
    (x, y)
}

/// The nearest point to (x, y) clear of every block, for a body `height` tall with its feet standing at `feet` there:
/// (x, y) itself when no block is in the way, else pushed straight out of those that are, along one axis or both. A
/// body beside a block is never pushed out past its far side. Feet sinking past a block's top beside it leave the body
/// overlapping it, stopped by it whichever way it walks, so it is pushed out; where nowhere near is clear, it stays.
pub fn pushed_out(blocks: &[Block], x: f64, y: f64, height: f64, feet: impl Fn(f64, f64) -> f64) -> (f64, f64) {
    if !in_way(blocks, x, y, height, || feet(x, y)) {
        return (x, y);
    }
    let z = feet(x, y);
    let pushing = move || blocks.iter().filter(move |block| block.holds(x, y, RADIUS) && in_the_way(block, z, height));
    // Out past a block's near side, or past either side from within its footprint.
    let exits =
        |at: f64, low: f64, high: f64| [(at >= low).then_some(high + RADIUS), (at <= high).then_some(low - RADIUS)];
    let across = move || once(x).chain(pushing().flat_map(move |block| exits(x, block.min_x, block.max_x)).flatten());
    let down = move || once(y).chain(pushing().flat_map(move |block| exits(y, block.min_y, block.max_y)).flatten());
    let open = |to: (f64, f64)| !in_way(blocks, to.0, to.1, height, || feet(to.0, to.1));
    across()
        .flat_map(|to_x| down().map(move |to_y| (to_x, to_y)))
        .map(|to| (to, libm::sqrt((to.0 - x) * (to.0 - x) + (to.1 - y) * (to.1 - y))))
        .filter(|&(to, push)| push > 0.0 && open(to))
        .min_by(|(_, one), (_, other)| one.total_cmp(other))
        .map_or((x, y), |(to, _)| to)
}
