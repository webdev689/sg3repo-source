//! The blocks a body stands on and runs into, on the terrain under them, as the rules read them: what is underfoot,
//! what is in the way, sliding along a side, and terrain too steep to walk up.

use super::step::{Body, Mode, TUNING};
use core::iter::once;
use navmesh::{Block, Blocks, Terrain};

/// Whether a block's footprint holds a point, `margin` past its edges.
fn holds(block: &Block, x: f64, y: f64, margin: f64) -> bool {
    x > block.min_x - margin && x < block.max_x + margin && y > block.min_y - margin && y < block.max_y + margin
}

/// The ground under a point: the higher of the terrain and the highest block top at or below `z` plus a step.
pub fn ground_at(blocks: &Blocks, terrain: &dyn Terrain, x: f64, y: f64, z: f64) -> f64 {
    navmesh::ground_at(blocks, terrain, x, y, z + TUNING.step)
}

/// The first block standing in the way at a point of a body `height` tall with its feet at `z`.
fn blocking_at(blocks: &Blocks, x: f64, y: f64, z: f64, height: f64) -> Option<&Block> {
    blocks.near(x, y).find(|block| holds(block, x, y, TUNING.radius) && in_the_way(block, z, height))
}

/// Whether a block overlaps the column of a body `height` tall with its feet at `z`: its top over a step above the
/// feet, its underside below the head. Written as `bottom - height < z` so a head clamped to `bottom - height` is
/// exactly clear of it.
fn in_the_way(block: &Block, z: f64, height: f64) -> bool {
    block.top > z + TUNING.step && block.bottom - height < z
}

/// Whether a body `height` tall with its feet at `z` fits at a point: no block is in the way of it there.
pub fn room_at(blocks: &Blocks, x: f64, y: f64, z: f64, height: f64) -> bool {
    blocking_at(blocks, x, y, z, height).is_none()
}

/// Whether a block in the way at a point of a body with its feet at `z` also rises over `lip` by more than a step:
/// what a body going over a lip that high cannot pass, where a block no higher than the lip, or one hung over the
/// head, it can.
pub fn rising_over(blocks: &Blocks, x: f64, y: f64, z: f64, lip: f64) -> bool {
    blocks.near(x, y).any(|block| {
        holds(block, x, y, TUNING.radius) && in_the_way(block, z, TUNING.height) && block.top > lip + TUNING.step
    })
}

/// The lowest underside over a body with its feet at `z` at a point, within its radius: of the blocks whose
/// underside is over a step above the feet, so neither the ground nor a wall beside it; infinite when none is.
fn ceiling_at(blocks: &Blocks, x: f64, y: f64, z: f64) -> f64 {
    lowest_over(blocks, x, y, z, TUNING.radius)
}

/// The lowest underside straight over a point, of the blocks whose underside is over a step above feet at `z`: a roof
/// over the body, never a block of a wall beside it; infinite when none is.
pub fn roof_over(blocks: &Blocks, x: f64, y: f64, z: f64) -> f64 {
    lowest_over(blocks, x, y, z, 0.0)
}

fn lowest_over(blocks: &Blocks, x: f64, y: f64, z: f64, margin: f64) -> f64 {
    blocks
        .near(x, y)
        .filter(|block| holds(block, x, y, margin) && block.bottom > z + TUNING.step)
        .fold(f64::INFINITY, |lowest, block| if block.bottom < lowest { block.bottom } else { lowest })
}

/// The feet of a body `height` tall rising from `from` towards `to` at a point, stopped where its head meets a
/// ceiling; never below `from`.
pub fn under_ceiling(blocks: &Blocks, x: f64, y: f64, from: f64, to: f64, height: f64) -> f64 {
    let highest = ceiling_at(blocks, x, y, from) - height;
    libm::fmin(to, libm::fmax(highest, from))
}

/// Whether a block stands in the way at a point of a body `height` tall with its feet at `feet`, asked only beside a
/// block, so open ground costs no look at the ground.
fn in_way(blocks: &Blocks, x: f64, y: f64, height: f64, feet: impl FnOnce() -> f64) -> bool {
    let mut beside = blocks.near(x, y).filter(|block| holds(block, x, y, TUNING.radius)).peekable();
    if beside.peek().is_none() {
        return false;
    }
    let z = feet();
    beside.any(|block| in_the_way(block, z, height))
}

/// Where the feet of a body moved to (x, y) stand: on its feet, on the ground there when that is lower by no more
/// than a step, as the feet follow it down; otherwise where they are, as a body that falls has not dropped yet.
pub fn feet_after(blocks: &Blocks, terrain: &dyn Terrain, body: &Body, x: f64, y: f64) -> f64 {
    if body.mode != Mode::Ground {
        return body.z;
    }
    let ground = ground_at(blocks, terrain, x, y, body.z);
    if ground < body.z && ground >= body.z - TUNING.step { ground } else { body.z }
}

/// A block ahead of a body, and how deep it runs the way the body faces.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WallAhead {
    pub block: Block,
    pub depth: f64,
}

/// The block ahead of the body along a bearing, a short reach past its radius, and how deep it runs that way.
pub fn wall_ahead(blocks: &Blocks, body: &Body, bearing: f64) -> Option<WallAhead> {
    let (x, y) = probe(body, bearing);
    let block = *blocking_at(blocks, x, y, body.z, TUNING.height)?;
    Some(WallAhead { block, depth: depth_along(&block, bearing) })
}

/// How deep a block runs along a bearing: across it east to west or north to south, whichever the bearing is nearer.
fn depth_along(block: &Block, bearing: f64) -> f64 {
    let (direction_x, direction_y) = (libm::sin(bearing), -libm::cos(bearing));
    if direction_x.abs() > direction_y.abs() { block.max_x - block.min_x } else { block.max_y - block.min_y }
}

/// The point a short reach past the body's radius along a bearing, where the wall ahead of it is looked for.
fn probe(body: &Body, bearing: f64) -> (f64, f64) {
    let reach = TUNING.radius + 0.15;
    (body.x + libm::sin(bearing) * reach, body.y - libm::cos(bearing) * reach)
}

/// The wall ahead of a body along a bearing as it holds it: the block ahead, or the top one of the blocks stacked flush
/// on it there, so a face built of blocks one on another is climbed and hung from as one wall.
pub fn wall_top(blocks: &Blocks, body: &Body, bearing: f64, ahead: WallAhead) -> WallAhead {
    let (x, y) = probe(body, bearing);
    let (east, south) = (libm::sin(bearing), -libm::cos(bearing));
    let across_x = east.abs() > south.abs();
    // Where a block stacked on `under` must stand: on its face, along the wall where it holds the probe or the wall's
    // end where the probe lies past it.
    let held = |under: &Block| {
        if across_x {
            (if east > 0.0 { under.min_x } else { under.max_x }, y.clamp(under.min_y, under.max_y))
        } else {
            (x.clamp(under.min_x, under.max_x), if south > 0.0 { under.min_y } else { under.max_y })
        }
    };
    // Its underside within a hair of the top; its face as near the body as the wall's below, reaching back over that
    // face so it stands on it; and it holds that point along the wall.
    let stacked = |block: &Block, under: &Block| {
        let (face_x, face_y) = held(under);
        let on_face = if across_x {
            (if east > 0.0 { under.min_x - block.min_x } else { block.max_x - under.max_x }) >= -1e-6
                && (block.min_x - 1e-6..=block.max_x + 1e-6).contains(&face_x)
                && (block.min_y..=block.max_y).contains(&face_y)
        } else {
            (if south > 0.0 { under.min_y - block.min_y } else { block.max_y - under.max_y }) >= -1e-6
                && (block.min_y - 1e-6..=block.max_y + 1e-6).contains(&face_y)
                && (block.min_x..=block.max_x).contains(&face_x)
        };
        on_face && (block.bottom - under.top).abs() <= 1e-6 && block.top > under.top
    };
    let mut top = ahead;
    loop {
        let (face_x, face_y) = held(&top.block);
        let Some(above) = blocks.near(face_x, face_y).find(|block| stacked(block, &top.block)) else { return top };
        top = WallAhead { block: *above, depth: depth_along(above, bearing) };
    }
}

/// Moves along the ground by (`move_x`, `move_y`), sliding along a block's side or terrain too steep to walk up, and
/// stepping up onto a block no higher than a step. A path the blocks leave open and no steeper than the slope limit is
/// walked whole; otherwise each axis is tried alone, so the body slides along the rise. Answers the new (x, y).
pub fn slide(blocks: &Blocks, terrain: &dyn Terrain, body: &Body, move_x: f64, move_y: f64) -> (f64, f64) {
    let past_blocks = along_axes(blocks, terrain, false, body, move_x, move_y);
    let (whole_x, whole_y) = (body.x + move_x, body.y + move_y);
    let run = (move_x * move_x + move_y * move_y).sqrt();
    if past_blocks == (whole_x, whole_y) && !too_steep(terrain, body.z, (body.x, body.y), (whole_x, whole_y), run) {
        return past_blocks;
    }
    along_axes(blocks, terrain, true, body, move_x, move_y)
}

/// The move an axis at a time, each axis taken where no block stops it, nor, with `slopes`, the terrain.
fn along_axes(
    blocks: &Blocks,
    terrain: &dyn Terrain,
    slopes: bool,
    body: &Body,
    move_x: f64,
    move_y: f64,
) -> (f64, f64) {
    let open = |from: (f64, f64), to: (f64, f64), run: f64| {
        !in_way(blocks, to.0, to.1, TUNING.height, || feet_after(blocks, terrain, body, to.0, to.1))
            && !(slopes && too_steep(terrain, body.z, from, to, run))
    };
    let (mut x, mut y) = (body.x, body.y);
    if open((x, y), (x + move_x, y), move_x.abs()) {
        x += move_x;
    }
    if open((x, y), (x, y + move_y), move_y.abs()) {
        y += move_y;
    }
    (x, y)
}

/// The nearest point to (x, y) clear of every block, for a body `height` tall with its feet standing at `feet` there:
/// (x, y) itself when no block is in the way, else pushed straight out of those that are, along one axis or both, onto
/// no terrain that stops a move; where nowhere near is clear, it stays.
pub fn pushed_out(
    blocks: &Blocks,
    terrain: &dyn Terrain,
    x: f64,
    y: f64,
    height: f64,
    feet: impl Fn(f64, f64) -> f64,
) -> (f64, f64) {
    if !in_way(blocks, x, y, height, || feet(x, y)) {
        return (x, y);
    }
    let z = feet(x, y);
    let pushing: Vec<&Block> =
        blocks.near(x, y).filter(|block| holds(block, x, y, TUNING.radius) && in_the_way(block, z, height)).collect();
    // Out past a block's near side, or past either side from within its footprint.
    let exits = |at: f64, low: f64, high: f64| {
        [(at >= low).then_some(high + TUNING.radius), (at <= high).then_some(low - TUNING.radius)]
    };
    let x_exits = pushing.iter().flat_map(|block| exits(x, block.min_x, block.max_x)).flatten();
    let y_exits = pushing.iter().flat_map(|block| exits(y, block.min_y, block.max_y)).flatten();
    let (xs, ys): (Vec<f64>, Vec<f64>) = (once(x).chain(x_exits).collect(), once(y).chain(y_exits).collect());
    let open = |to: (f64, f64), push: f64| {
        !in_way(blocks, to.0, to.1, height, || feet(to.0, to.1)) && !too_steep(terrain, z, (x, y), to, push)
    };
    xs.iter()
        .flat_map(|&to_x| ys.iter().map(move |&to_y| (to_x, to_y)))
        .map(|to| (to, ((to.0 - x) * (to.0 - x) + (to.1 - y) * (to.1 - y)).sqrt()))
        .filter(|&(to, push)| push > 0.0 && open(to, push))
        .min_by(|(_, one), (_, other)| one.total_cmp(other))
        .map_or((x, y), |(to, _)| to)
}

/// How far either side of a point the ground's own slope is read, metres: a centimetre, so a grid's ground, blended
/// cell to cell in facets with a crease between, is read on the facet the point stands on and not across a crease
/// beside it.
const SLOPE_READ_M: f64 = 0.01;

/// Whether the terrain stops a move from `from` to `to`, `run` metres across, for feet at `z`: a wall of it along the
/// move, ground that would lift the feet more than a step, or lifts them where the terrain rises along the move more
/// steeply than the slope limit, or where the ground there is itself steeper than it, whichever way the move crosses
/// it. Terrain ahead no higher than the feet never stops it.
fn too_steep(terrain: &dyn Terrain, z: f64, from: (f64, f64), to: (f64, f64), run: f64) -> bool {
    let ahead = terrain.height_at(to.0, to.1);
    terrain.walled(from, to)
        || ahead > z + TUNING.step
        || (ahead > z
            && (ahead - terrain.height_at(from.0, from.1) > TUNING.slope * run
                || steeper_than_walked(terrain, to, ahead)))
}

/// Whether the ground at `at`, `height` high there, rises more steeply than the slope limit in its steepest way, read
/// `SLOPE_READ_M` either side along each axis. A side more than a step off the ground there is a wall or a drop, left
/// out: the slope is read from the point itself toward the other side, and is level along an axis whose sides are
/// both left out. Squares are compared, so no root is taken.
fn steeper_than_walked(terrain: &dyn Terrain, at: (f64, f64), height: f64) -> bool {
    let along = |east: f64, south: f64| {
        let side = |sign: f64| {
            let there = terrain.height_at(at.0 + sign * east, at.1 + sign * south);
            ((there - height).abs() <= TUNING.step).then_some(there)
        };
        match (side(1.0), side(-1.0)) {
            (Some(ahead), Some(behind)) => (ahead - behind) / (2.0 * SLOPE_READ_M),
            (Some(ahead), None) => (ahead - height) / SLOPE_READ_M,
            (None, Some(behind)) => (height - behind) / SLOPE_READ_M,
            (None, None) => 0.0,
        }
    };
    let (east, south) = (along(SLOPE_READ_M, 0.0), along(0.0, SLOPE_READ_M));
    east * east + south * south > TUNING.slope * TUNING.slope
}
