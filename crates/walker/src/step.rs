//! One tick of a body: on its feet, in the air, or going over a lip. Controls are held to their range where they
//! enter, so a body never takes a NaN or an infinity from them.

use crate::blocks::{
    Block, feet_after, ground_at, larger, pushed_out, room_at, slide, smaller, under_ceiling, wall_ahead,
};
use crate::body::{
    Body, Controls, GRAVITY, HEIGHT, JUMP_SPEED, MANTLE_REACH, MANTLE_REACH_IN_AIR, MANTLE_RISE, Mode, Over,
    PLACEHOLDER_CROUCH_PACE, RUN_PACE, SETTLE_TICKS, STEP, TAKEOFF_CARRY, VAULT_ARC, VAULT_HEIGHT, WALK_PACE, height,
};
use crate::over::{go_over, vaults};
use core::f64::consts::PI;
use rules::TICK_SECONDS;

/// Where the controls point the body on the ground, metres east and south for each unit, and how long that is.
#[derive(Clone, Copy, Debug)]
struct Wish {
    x: f64,
    y: f64,
    length: f64,
}

/// An axis held to its range: past it counts as its end, and no number as none.
fn held(axis: f64) -> f64 {
    if axis.is_finite() { axis.clamp(-1.0, 1.0) } else { 0.0 }
}

/// An angle wrapped into (-PI, PI].
#[must_use]
pub fn wrap(angle: f64) -> f64 {
    let turns = libm::floor((angle + PI) / (2.0 * PI));
    let wrapped = angle - turns * 2.0 * PI;
    if wrapped <= -PI { wrapped + 2.0 * PI } else { wrapped }
}

/// The body one tick on among `blocks`, under `controls`: walking, running and crouching on the ground, up steps and
/// off edges; jumping and falling; and mantling or vaulting a lip in reach.
#[must_use]
pub fn step(body: &Body, controls: &Controls, blocks: &[Block]) -> Body {
    let yaw = if controls.yaw.is_finite() { wrap(controls.yaw) } else { 0.0 };
    let controls = &Controls { forward: held(controls.forward), sideways: held(controls.sideways), yaw, ..*controls };
    let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
    let (x, y) = (sin * controls.forward + cos * controls.sideways, -cos * controls.forward + sin * controls.sideways);
    let wish = Wish { x, y, length: libm::sqrt(x * x + y * y) };
    match body.mode {
        Mode::Mantle | Mode::Vault => going_over(body, blocks),
        Mode::Air => in_air(body, controls, blocks, wish),
        Mode::Ground => on_ground(body, controls, blocks, wish),
    }
}

/// On the ground: crouched while the crouch is held or no room is left to stand; walking, running or crouching where
/// the controls point, up steps and off edges; and, once the feet have settled, jumping, or going over a lip in reach.
fn on_ground(body: &Body, controls: &Controls, blocks: &[Block], wish: Wish) -> Body {
    // A body set down overlapping a block is pushed out before it moves.
    let (x, y) = pushed_out(blocks, body.x, body.y, height(body.crouched), |x, y| feet_after(blocks, body, x, y));
    let body = &Body { x, y, ..*body };
    let crouched = controls.crouch || !room_at(blocks, x, y, body.z, HEIGHT);
    let facing = if wish.length > 0.0 { libm::atan2(wish.x, -wish.y) } else { body.facing };
    let pace = if crouched {
        PLACEHOLDER_CROUCH_PACE
    } else if controls.run {
        RUN_PACE
    } else {
        WALK_PACE
    };
    let scale = if wish.length > 0.0 { pace * TICK_SECONDS / larger(wish.length, 1.0) } else { 0.0 };
    let (x, y) = slide(blocks, body, height(crouched), wish.x * scale, wish.y * scale);
    let ground = ground_at(blocks, x, y, body.z);
    let (vx, vy) = ((x - body.x) / TICK_SECONDS, (y - body.y) / TICK_SECONDS);
    let settled = if body.settled < SETTLE_TICKS { body.settled + 1 } else { SETTLE_TICKS };
    let next = Body { x, y, z: ground, vx, vy, vz: 0.0, facing, crouched, settled, ..*body };
    if ground < body.z - STEP {
        return Body { z: body.z, mode: Mode::Air, settled: 0, ..next };
    }
    // A jump stands a crouched body up, so it needs the room to.
    if !controls.jump || settled < SETTLE_TICKS || !room_at(blocks, x, y, ground, HEIGHT) {
        return next;
    }
    let ahead = if controls.forward > 0.0 { wall_ahead(blocks, &next, controls.yaw, HEIGHT) } else { None };
    // A lip in reach from the ground is vaulted if low and thin, else mantled.
    if let Some(ahead) = ahead.filter(|ahead| ahead.block.top - ground <= MANTLE_REACH)
        && let Some(over) = go_over(&next, &ahead, controls.yaw, vaults(ahead.block.top - ground, &ahead), blocks)
    {
        return over;
    }
    let (vx, vy) = (vx * TAKEOFF_CARRY, vy * TAKEOFF_CARRY);
    Body { mode: Mode::Air, vx, vy, vz: JUMP_SPEED, crouched: false, settled: 0, ..next }
}

/// In the air: falling under gravity, exactly for a constant pull, so a jump's top does not hang on the tick; the
/// head stopped by a ceiling; and a lip caught when pressed into it, as near the feet as a vault or as near the floor
/// as a mantle reaches. A lip higher than both is not held: the body falls on.
fn in_air(body: &Body, controls: &Controls, blocks: &[Block], wish: Wish) -> Body {
    let tall = height(body.crouched);
    let rising = body.z + body.vz * TICK_SECONDS - 0.5 * GRAVITY * TICK_SECONDS * TICK_SECONDS;
    let (x, y) = slide(blocks, body, tall, body.vx * TICK_SECONDS, body.vy * TICK_SECONDS);
    let (x, y) = kept_from_low_tops(blocks, body, tall, x, y);
    let z = under_ceiling(blocks, x, y, body.z, rising, tall);
    let falling = body.vz - GRAVITY * TICK_SECONDS;
    // The head met a ceiling: the rise ends there, and its upward speed with it.
    let falling = if z < rising && falling > 0.0 { 0.0 } else { falling };
    // Sinking past the top of a block beside it, a body slow to clear it is pushed out, judged where its feet end: on
    // the ground they reach, or else where they fell to.
    let (x, y) = pushed_out(blocks, x, y, tall, |x, y| larger(z, ground_at(blocks, x, y, body.z)));
    // Crouched under a ceiling, it stays crouched until it has room to stand.
    let crouched = body.crouched && !room_at(blocks, x, y, z, HEIGHT);
    let moved = Body { x, y, z, crouched, ..*body };
    if wish.length > 0.0
        && controls.forward > 0.0
        && let Some(ahead) = wall_ahead(blocks, &moved, controls.yaw, height(crouched))
        && ahead.block.top - z <= MANTLE_REACH + MANTLE_REACH_IN_AIR
    {
        let rise = ahead.block.top - z;
        let floor = ground_at(blocks, x, y, body.z);
        if (rise <= VAULT_HEIGHT || ahead.block.top - MANTLE_REACH < floor)
            && let Some(over) = go_over(&moved, &ahead, controls.yaw, vaults(rise, &ahead), blocks)
        {
            return over;
        }
    }
    let ground = ground_at(blocks, x, y, body.z);
    if z <= ground {
        return Body { z: ground, vz: 0.0, mode: Mode::Ground, settled: 0, ..moved };
    }
    Body { vz: falling, ..moved }
}

/// Where a move through the air from the body's spot to (`x`, `y`) ends: there, unless it brings the feet onto a top
/// with no room to stand on it, as a table under a low ceiling; then where it was, so the body is never pushed out
/// from under the ceiling.
fn kept_from_low_tops(blocks: &[Block], body: &Body, tall: f64, x: f64, y: f64) -> (f64, f64) {
    let ground = ground_at(blocks, x, y, body.z);
    if ground > body.z && !room_at(blocks, x, y, ground, tall) { (body.x, body.y) } else { (x, y) }
}

/// Going over a lip: along the way a tick at a time, a mantle rising first and then going over so it never cuts the
/// lip, a vault arcing over it; then on its feet where the way ends.
fn going_over(body: &Body, blocks: &[Block]) -> Body {
    let over = body.over;
    let elapsed = over.elapsed.saturating_add(1);
    let done = elapsed >= over.ticks;
    let progress = if done { 1.0 } else { f64::from(elapsed) / f64::from(over.ticks) };
    let along = |axis: usize| over.from[axis] + (over.to[axis] - over.from[axis]) * progress;
    let z = if body.mode == Mode::Vault {
        over.from[2] + libm::sin(progress * PI) * (over.lip - over.from[2] + VAULT_ARC)
    } else {
        over.from[2] + (over.to[2] - over.from[2]) * smaller(progress * MANTLE_RISE, 1.0)
    };
    let (x, y) = (along(0), along(1));
    let z = under_ceiling(blocks, x, y, body.z, z, HEIGHT);
    let next = Body { x, y, z, crouched: false, over: Over { elapsed, ..over }, ..*body };
    if done { Body { mode: Mode::Ground, z: over.to[2], settled: 0, over: Over::default(), ..next } } else { next }
}
