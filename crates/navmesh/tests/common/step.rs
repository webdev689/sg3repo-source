//! The body, what a walker asks of it, the numbers it moves by, and one step of it: the rules for each way it can be
//! held. A body steps by whole ticks of `TICK_SECONDS`.

use super::blocks::{
    WallAhead, feet_after, ground_at, pushed_out, rising_over, roof_over, room_at, slide, under_ceiling, wall_ahead,
    wall_top,
};
use core::f64::consts::PI;
use navmesh::{Block, Blocks, Terrain};

/// One tick of the rules, in seconds.
pub const TICK_SECONDS: f64 = 1.0 / 60.0;

/// The body's measures and pace, in metres, metres a second and seconds.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Tuning {
    pub walk: f64,
    pub run: f64,
    pub jump: f64,
    pub gravity: f64,
    pub radius: f64,
    pub step: f64,
    /// The body's height, feet to crown.
    pub height: f64,
    pub grounded_to_jump: f64,
    /// How high a lip can be grabbed from the feet, standing, and how much higher in the air.
    pub reach: f64,
    pub reach_in_air: f64,
    /// The highest lip vaulted over, and the deepest block.
    pub vault: f64,
    pub vault_depth: f64,
    /// Hanging from a lip, it is this far over the feet.
    pub hang: f64,
    pub shimmy: f64,
    pub climb: f64,
    /// The steepest terrain walked up, in metres of rise a metre across: about 50°.
    pub slope: f64,
}

pub const TUNING: Tuning = Tuning {
    walk: 4.43,
    run: 7.59,
    jump: 4.5,
    gravity: 20.0,
    radius: 0.35,
    step: 0.5,
    height: 1.8,
    grounded_to_jump: 0.1,
    reach: 1.8,
    reach_in_air: 0.15,
    vault: 1.2,
    vault_depth: 0.8,
    hang: 1.8,
    shimmy: 1.0,
    climb: 1.0,
    slope: 1.19,
};

/// What a walker asks of the body this tick: movement relative to where it looks (-1..1), the look's bearing in
/// radians clockwise from north, and the jump.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Controls {
    pub forward: f64,
    pub sideways: f64,
    pub yaw: f64,
    pub jump: bool,
}

/// How the body is held: on its feet, in the air, hanging from a lip, on a wall, or mantling or vaulting over one.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    Ground,
    Air,
    Hang,
    Climb,
    Mantle,
    Vault,
}

/// A mantle's or a vault's start and end (x, y, z), its progress 0..1, and how long it takes.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Over {
    pub from: [f64; 3],
    pub to: [f64; 3],
    pub progress: f64,
    pub seconds: f64,
}

/// The body: its feet (x east, y south, z up, metres), its velocity, the way it faces, and how it is held.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Body {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub vx: f64,
    pub vy: f64,
    pub vz: f64,
    pub facing: f64,
    pub mode: Mode,
    /// How long it has stood on the ground, for the jump.
    pub grounded: f64,
    pub over: Option<Over>,
    /// The lip it hangs from, climbs towards or goes over.
    pub lip: f64,
}

/// A body standing on open ground at (x, y), facing south.
#[must_use]
pub const fn standing(x: f64, y: f64) -> Body {
    Body {
        x,
        y,
        z: 0.0,
        vx: 0.0,
        vy: 0.0,
        vz: 0.0,
        facing: PI,
        mode: Mode::Ground,
        grounded: 1.0,
        over: None,
        lip: 0.0,
    }
}

/// Where the controls point the body on the ground, in metres east and south per unit, and how long that is.
#[derive(Clone, Copy, Debug)]
struct Wish {
    x: f64,
    y: f64,
    length: f64,
}

/// Whether a body has room to stand at a point with its feet at `z`.
fn room_to_stand(blocks: &Blocks, x: f64, y: f64, z: f64) -> bool {
    room_at(blocks, x, y, z, TUNING.height)
}

/// Where a move through the air from the body's spot to (`x`, `y`) ends: there, unless it brings the feet onto a top
/// with no room to stand on it, as a table under a low ceiling; then where it was, so the body is never pushed out from
/// under it.
fn kept_from_low_tops(blocks: &Blocks, terrain: &dyn Terrain, body: &Body, x: f64, y: f64) -> (f64, f64) {
    let ground = ground_at(blocks, terrain, x, y, body.z);
    if ground > body.z && !room_to_stand(blocks, x, y, ground) { (body.x, body.y) } else { (x, y) }
}

/// Whether a roof over a body holds its head under a lip at `lip` and a body's height: no going over it from there,
/// so neither is a wall taken hold of that a climb would only hang from for good.
fn roofed_under(blocks: &Blocks, body: &Body, lip: f64) -> bool {
    roof_over(blocks, body.x, body.y, body.z) < lip + TUNING.height
}

/// Starts a mantle up onto a lip, or a vault over a low, thin block: the body goes over it in time with its rise.
/// None where there is no room to stand over the lip, or where a vault lands, under a floor above it; for a mantle,
/// where what is over the body leaves its head no room to rise to the lip; or where the terrain walls the way over.
fn go_over(
    body: &Body,
    ahead: &WallAhead,
    bearing: f64,
    vault: bool,
    blocks: &Blocks,
    terrain: &dyn Terrain,
) -> Option<Body> {
    if !vault && roofed_under(blocks, body, ahead.block.top) {
        return None;
    }
    let (direction_x, direction_y) = (libm::sin(bearing), -libm::cos(bearing));
    let rise = ahead.block.top - body.z;
    let onto = TUNING.radius + 0.3;
    let (onto_x, onto_y) = (body.x + direction_x * onto, body.y + direction_y * onto);
    let (onto_x, onto_y) =
        if vault { (onto_x, onto_y) } else { on_top(blocks, terrain, body, &ahead.block, onto_x, onto_y) };
    if !room_to_stand(blocks, onto_x, onto_y, ahead.block.top) {
        return None;
    }
    let reach_over = if vault { clearing(&ahead.block, body, direction_x, direction_y) + 0.2 } else { onto };
    if vault && !room_to_stand(blocks, body.x + direction_x * reach_over, body.y + direction_y * reach_over, body.z) {
        return None;
    }
    if vault && walled_on_the_way(blocks, body, (direction_x, direction_y), reach_over, ahead.block.top) {
        return None;
    }
    let to = if vault {
        [body.x + direction_x * reach_over, body.y + direction_y * reach_over, body.z]
    } else {
        [onto_x, onto_y, ahead.block.top]
    };
    if terrain.walled((body.x, body.y), (to[0], to[1])) {
        return None;
    }
    let seconds = (0.25 + 0.22 * libm::fmax(rise, 0.0)) * 1.05;
    Some(Body {
        mode: if vault { Mode::Vault } else { Mode::Mantle },
        over: Some(Over { from: [body.x, body.y, body.z], to, progress: 0.0, seconds }),
        vx: 0.0,
        vy: 0.0,
        vz: 0.0,
        lip: ahead.block.top,
        facing: bearing,
        ..*body
    })
}

/// Whether a block taller than the lip stands anywhere on a vault's way, read at steps no longer than the body's
/// radius: a thin wall behind the block vaulted, which neither the point over the lip nor the landing meets.
fn walled_on_the_way(blocks: &Blocks, body: &Body, direction: (f64, f64), reach: f64, lip: f64) -> bool {
    let steps = libm::fmax((reach / TUNING.radius).ceil(), 1.0);
    (1..=steps as u32).any(|step| {
        let along = reach * f64::from(step) / steps;
        rising_over(blocks, body.x + direction.0 * along, body.y + direction.1 * along, body.z, lip)
    })
}

/// Where a mantle over `lip` lands: at (`x`, `y`), or, where no top within a step of the lip lies under that point but
/// one does at the nearest point of the lip's run along its face, at that point.
fn on_top(blocks: &Blocks, terrain: &dyn Terrain, body: &Body, lip: &Block, x: f64, y: f64) -> (f64, f64) {
    let on = |(x, y): (f64, f64)| ground_at(blocks, terrain, x, y, lip.top) >= lip.top - TUNING.step;
    let square = square_into(lip, body);
    let along = if square == 0.0 || square == PI {
        (x.clamp(lip.min_x, lip.max_x), y)
    } else {
        (x, y.clamp(lip.min_y, lip.max_y))
    };
    if on((x, y)) || !on(along) { (x, y) } else { along }
}

/// How far a body goes along (`direction_x`, `direction_y`) before its radius clears the block's far side, head on or
/// slantwise. A vault carries it that far and a little more, so it lands past the block wherever it met it from.
fn clearing(block: &Block, body: &Body, direction_x: f64, direction_y: f64) -> f64 {
    let out = |at: f64, direction: f64, low: f64, high: f64| {
        if direction > 0.0 {
            (high + TUNING.radius - at) / direction
        } else if direction < 0.0 {
            (low - TUNING.radius - at) / direction
        } else {
            f64::INFINITY
        }
    };
    libm::fmin(out(body.x, direction_x, block.min_x, block.max_x), out(body.y, direction_y, block.min_y, block.max_y))
}

/// Whether a lip `rise` over the feet, on a block `depth` deep, is vaulted rather than mantled.
fn vaults(rise: f64, ahead: &WallAhead) -> bool {
    rise <= TUNING.vault && ahead.depth <= TUNING.vault_depth
}

/// An angle wrapped into (-PI, PI].
fn wrap(angle: f64) -> f64 {
    let turns = libm::floor((angle + PI) / (2.0 * PI));
    let wrapped = angle - turns * 2.0 * PI;
    if wrapped <= -PI { wrapped + 2.0 * PI } else { wrapped }
}

/// One step of the body for `seconds` among `blocks` standing on `terrain`: walking on the ground, up steps and
/// slopes; jumping and falling; grabbing a lip on a jump to hang, mantle or vault; climbing a wall too high to grab.
pub fn step_body(body: &Body, controls: &Controls, blocks: &Blocks, terrain: &dyn Terrain, seconds: f64) -> Body {
    let unit = |value: f64| if value.is_finite() { value.clamp(-1.0, 1.0) } else { 0.0 };
    let yaw = if controls.yaw.is_finite() { wrap(controls.yaw) } else { 0.0 };
    let controls = &Controls { forward: unit(controls.forward), sideways: unit(controls.sideways), yaw, ..*controls };
    let (sin, cos) = (libm::sin(controls.yaw), libm::cos(controls.yaw));
    let wish_x = sin * controls.forward + cos * controls.sideways;
    let wish_y = -cos * controls.forward + sin * controls.sideways;
    let wish = Wish { x: wish_x, y: wish_y, length: (wish_x * wish_x + wish_y * wish_y).sqrt() };
    match body.mode {
        Mode::Mantle | Mode::Vault => going_over(body, blocks, seconds),
        Mode::Hang | Mode::Climb => on_wall(body, controls, blocks, terrain, seconds),
        Mode::Air => in_air(body, controls, blocks, terrain, seconds, wish),
        Mode::Ground => on_ground(body, controls, blocks, terrain, seconds, wish),
    }
}

/// Mantling or vaulting: along the way at its pace, rising first and then going over, so it never cuts the lip.
fn going_over(body: &Body, blocks: &Blocks, seconds: f64) -> Body {
    let Some(over) = body.over else { return Body { mode: Mode::Ground, ..*body } };
    let progress = libm::fmin(over.progress + seconds / over.seconds, 1.0);
    let along = |axis: usize| over.from[axis] + (over.to[axis] - over.from[axis]) * progress;
    let z = if body.mode == Mode::Vault {
        over.from[2] + libm::sin(progress * PI) * (body.lip - over.from[2] + 0.2)
    } else {
        over.from[2] + (over.to[2] - over.from[2]) * libm::fmin(progress * 1.6, 1.0)
    };
    let (x, y) = (along(0), along(1));
    let z = under_ceiling(blocks, x, y, body.z, z, TUNING.height);
    let next = Body { x, y, z, over: Some(Over { progress, ..over }), ..*body };
    if progress >= 1.0 { Body { mode: Mode::Ground, over: None, z: over.to[2], grounded: 0.0, ..next } } else { next }
}

/// Hanging from a lip or climbing a wall: forward at the lip goes over, sideways moves along it, and on the wall
/// forward climbs and a jump kicks off.
fn on_wall(body: &Body, controls: &Controls, blocks: &Blocks, terrain: &dyn Terrain, seconds: f64) -> Body {
    let Some(ahead) = wall_ahead(blocks, body, body.facing) else {
        return Body { mode: Mode::Air, ..*body };
    };
    // A lip is hung as it was caught, off square or not; along it and over it the body goes square to its face, so it
    // keeps to the lip as it shimmies and lands on the top as from a square hold.
    let square = square_into(&ahead.block, body);
    let ahead = wall_top(blocks, body, body.facing, ahead);
    let lip_above = ahead.block.top - body.z;
    let climbing = body.mode == Mode::Climb;
    if controls.jump && climbing {
        let (back_x, back_y) = (-libm::sin(body.facing) * 3.0, libm::cos(body.facing) * 3.0);
        return Body { mode: Mode::Air, vx: back_x, vy: back_y, vz: TUNING.jump, ..*body };
    }
    if controls.forward > 0.0
        && lip_above <= TUNING.hang + 0.01
        && let Some(over) = go_over(body, &ahead, square, false, blocks, terrain)
    {
        return over;
    }
    let (along_x, along_y) = (libm::cos(square), libm::sin(square));
    let pace = if climbing { TUNING.climb } else { TUNING.shimmy };
    let along = controls.sideways * pace * seconds;
    let moved = Body { x: body.x + along_x * along, y: body.y + along_y * along, ..*body };
    // Off the end of the block there is nothing to hold, square to it or as caught, so a shimmy never rounds its
    // corner; into a block beside it no room, and past the terrain's wall nowhere to be.
    let holds = wall_ahead(blocks, &moved, body.facing).is_some()
        && wall_ahead(blocks, &moved, square).is_some()
        && room_at(blocks, moved.x, moved.y, body.z, TUNING.height)
        && !terrain.walled((body.x, body.y), (moved.x, moved.y));
    let (x, y) = if holds { (moved.x, moved.y) } else { (body.x, body.y) };
    let mut z = body.z;
    if climbing {
        let climbed = libm::fmax(z + controls.forward * TUNING.climb * seconds, ground_at(blocks, terrain, x, y, z));
        z = under_ceiling(blocks, x, y, z, climbed, TUNING.height);
    }
    let lip = ahead.block.top;
    // A hold taken below the wall's top, at a seam between blocks stacked on it, climbs on to the top.
    let mode = match body.mode {
        Mode::Climb if lip - z <= TUNING.hang => Mode::Hang,
        Mode::Hang if lip - z > TUNING.hang + 0.01 => Mode::Climb,
        mode => mode,
    };
    if mode == Mode::Hang {
        z = lip - TUNING.hang;
    }
    Body { x, y, z, mode, lip, vx: 0.0, vy: 0.0, vz: 0.0, ..*body }
}

/// In the air: falling under gravity, exactly for a constant pull so a jump's apex does not hang on the tick, and
/// catching a lip in reach when pressed into a wall.
fn in_air(body: &Body, controls: &Controls, blocks: &Blocks, terrain: &dyn Terrain, seconds: f64, wish: Wish) -> Body {
    let mut fall_speed = body.vz - TUNING.gravity * seconds;
    let rising = body.z + body.vz * seconds - 0.5 * TUNING.gravity * seconds * seconds;
    let (x, y) = slide(blocks, terrain, body, body.vx * seconds, body.vy * seconds);
    let (x, y) = kept_from_low_tops(blocks, terrain, body, x, y);
    // The head meets a ceiling: the rise stops there and its upward speed ends.
    let z = under_ceiling(blocks, x, y, body.z, rising, TUNING.height);
    if z < rising {
        fall_speed = libm::fmin(fall_speed, 0.0);
    }
    // Sinking past the top of a block beside it, a body slow to clear it is pushed out, judged where its feet end:
    // on the ground they reach, or else where they fell to.
    let (x, y) = pushed_out(blocks, terrain, x, y, TUNING.height, |x, y| {
        libm::fmax(z, ground_at(blocks, terrain, x, y, body.z))
    });
    let moved = Body { x, y, z, ..*body };
    if wish.length > 0.0
        && controls.forward > 0.0
        && let Some(ahead) = wall_ahead(blocks, &moved, controls.yaw)
        && ahead.block.top - z <= TUNING.reach + TUNING.reach_in_air
    {
        let rise = ahead.block.top - z;
        let floor = ground_at(blocks, terrain, x, y, body.z);
        // A lip too low to hang from, with the feet clear of the ground, is climbed straight over. Where bodies never
        // climb, only a lip within a vault of the floor is gone over, and none is hung from.
        let low_lip = ahead.block.top - TUNING.hang < floor;
        let goes_over =
            if terrain.climbs() { rise <= TUNING.vault || low_lip } else { ahead.block.top - floor <= TUNING.vault };
        if goes_over {
            // Over it, unless the terrain walls the way past it: then it lands as if no lip stood there.
            if let Some(over) = go_over(&moved, &ahead, controls.yaw, vaults(rise, &ahead), blocks, terrain) {
                return over;
            }
        } else if terrain.climbs() && !roofed_under(blocks, &moved, ahead.block.top) {
            return Body {
                z: ahead.block.top - TUNING.hang,
                mode: Mode::Hang,
                lip: ahead.block.top,
                facing: controls.yaw,
                vx: 0.0,
                vy: 0.0,
                vz: 0.0,
                ..moved
            };
        }
    }
    let ground = ground_at(blocks, terrain, x, y, body.z);
    if z <= ground {
        return Body { z: ground, vz: 0.0, mode: Mode::Ground, grounded: 0.0, ..moved };
    }
    Body { vz: fall_speed, ..moved }
}

/// On the ground: walking where the controls point, up steps and off edges; jumping, or going over a lip in reach;
/// and taking hold of a wall too high to grab.
fn on_ground(
    body: &Body,
    controls: &Controls,
    blocks: &Blocks,
    terrain: &dyn Terrain,
    seconds: f64,
    wish: Wish,
) -> Body {
    // A body set down overlapping a block is pushed out before it moves.
    let (x, y) =
        pushed_out(blocks, terrain, body.x, body.y, TUNING.height, |x, y| feet_after(blocks, terrain, body, x, y));
    let body = &Body { x, y, ..*body };
    let facing = if wish.length > 0.0 { libm::atan2(wish.x, -wish.y) } else { body.facing };
    let scale = if wish.length > 0.0 { TUNING.walk * seconds / libm::fmax(wish.length, 1.0) } else { 0.0 };
    let (x, y) = slide(blocks, terrain, body, wish.x * scale, wish.y * scale);
    let ground = ground_at(blocks, terrain, x, y, body.z);
    let (moved_x, moved_y) = (x - body.x, y - body.y);
    let (vx, vy) = (moved_x / libm::fmax(seconds, 1e-6), moved_y / libm::fmax(seconds, 1e-6));
    let grounded = body.grounded + seconds;
    let next = Body { x, y, vx, vy, z: ground, grounded, facing, ..*body };
    if ground < body.z - TUNING.step {
        return Body { z: body.z, mode: Mode::Air, vz: 0.0, grounded: 0.0, ..next };
    }
    // Six ticks of 1/60 s add up a hair short of 0.1 s, so the stand before a jump is held to within a nanosecond.
    if controls.jump && grounded + 1e-9 >= TUNING.grounded_to_jump {
        let ahead = if controls.forward > 0.0 { wall_ahead(blocks, &next, controls.yaw) } else { None };
        // A lip in reach from the ground is vaulted if low and thin, else mantled; a higher one is caught in the air.
        // Where bodies never climb, the reach is a vault's.
        let reach = if terrain.climbs() { TUNING.reach } else { TUNING.vault };
        if let Some(ahead) = ahead.filter(|ahead| ahead.block.top - next.z <= reach)
            && let Some(over) =
                go_over(&next, &ahead, controls.yaw, vaults(ahead.block.top - next.z, &ahead), blocks, terrain)
        {
            return over;
        }
        return Body { mode: Mode::Air, vz: TUNING.jump, vx: vx * 1.05, vy: vy * 1.05, grounded: 0.0, ..next };
    }
    // Pressing into a wall too high to grab, the body takes hold of it, square to it, and climbs, where bodies climb
    // and a ceiling leaves room to go over its top.
    let takes_hold = controls.forward > 0.0 && terrain.climbs();
    let wall = if takes_hold { wall_ahead(blocks, &next, controls.yaw) } else { None };
    let into = wall
        .filter(|wall| wall.block.top - next.z > TUNING.reach && !roofed_under(blocks, &next, wall.block.top))
        .and_then(|wall| pressed_into(&wall.block, body, &next, controls.yaw).map(|facing| (wall.block.top, facing)));
    match into {
        Some((lip, facing)) => Body { mode: Mode::Climb, facing, lip, ..next },
        None => next,
    }
}

/// How near square to a wall a look must be for a body pressed into it to take hold of it.
const CLIMB_SQUARE: f64 = 45.0 * PI / 180.0;

/// The bearing square into the side of `block` a body stands against, if its move from `before` to `after` made no
/// way into that side, however it slid along it, and the look is within `CLIMB_SQUARE` of square to it.
fn pressed_into(block: &Block, before: &Body, after: &Body, yaw: f64) -> Option<f64> {
    let into = square_into(block, after);
    let stopped = if into == 0.0 || into == PI { after.y == before.y } else { after.x == before.x };
    (stopped && wrap(yaw - into).abs() <= CLIMB_SQUARE).then_some(into)
}

/// The bearing square into the side of `block` nearest a body standing outside it.
fn square_into(block: &Block, body: &Body) -> f64 {
    let gap_x = libm::fmax(block.min_x - body.x, body.x - block.max_x);
    let gap_y = libm::fmax(block.min_y - body.y, body.y - block.max_y);
    if gap_y >= gap_x {
        if body.y > block.max_y { 0.0 } else { PI }
    } else if body.x > block.max_x {
        -PI / 2.0
    } else {
        PI / 2.0
    }
}
