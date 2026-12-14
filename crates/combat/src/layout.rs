//! Each type's numbers as plain 64-bit floats in one fixed order, as the walker lays out its own: how a fighter crosses
//! combat's WebAssembly door with every bit intact, and what its fingerprint is taken over. A fighter's numbers are its
//! body's in the walker's layout, then its arms'. `cargo xtask schema` writes these numbers out for TypeScript. A flag
//! is held when its number is over a half; a count is a whole number; a weapon is 1 the blade, 2 the rifle, 0 none.

use crate::Fighter;
use crate::aim::{Aim, RAISE_TICKS};
use crate::arms::{Arms, ArmsControls, Ask, Button, Click, Did, Moving, Weapon};
use crate::blade::{Blade, CHAIN_RESTS, SWING_TICKS, Way};
use crate::rifle::{Action, PLACEHOLDER_ROUNDS, Rifle, SHOT_FRAMES};
use walker::Body;
use walker::layout::{BODY_FLOATS, CONTROLS_FLOATS};

pub use rules::fingerprint;

/// The arms' numbers: the weapon wanted, the one last drawn and the one in hand; the weapon drawn or put away (0 for
/// none), whether a draw, and its ticks in; the click kept; the blade's way, whether it swings, its ticks into the
/// swing, its ticks rested and its swings; the rifle's action (0 at rest, 1 firing, 2 reloading), its clock, its frame,
/// its rounds fed, left and spent, and whether a change was asked for; the aim held, its ticks raised, and the look's
/// bearing and tilt. Then what the last tick did, written and never read back: a blow landed, a shot showed, the
/// trigger pulled.
pub const ARMS_WANTED: usize = 0;
pub const ARMS_LAST: usize = 1;
pub const ARMS_HAND: usize = 2;
pub const ARMS_MOVING: usize = 3;
pub const ARMS_DRAWING: usize = 4;
pub const ARMS_MOVED: usize = 5;
pub const ARMS_KEPT: usize = 6;
pub const ARMS_WAY: usize = 7;
pub const ARMS_SWINGING: usize = 8;
pub const ARMS_SWUNG: usize = 9;
pub const ARMS_RESTED: usize = 10;
pub const ARMS_SWINGS: usize = 11;
pub const ARMS_RIFLE: usize = 12;
pub const ARMS_CLOCK: usize = 13;
pub const ARMS_FRAME: usize = 14;
pub const ARMS_FED: usize = 15;
pub const ARMS_LEFT: usize = 16;
pub const ARMS_SPENT: usize = 17;
pub const ARMS_ASKED: usize = 18;
pub const ARMS_HOLDING: usize = 19;
pub const ARMS_RAISED: usize = 20;
pub const ARMS_YAW: usize = 21;
pub const ARMS_PITCH: usize = 22;
pub const ARMS_LANDED: usize = 23;
pub const ARMS_SHOT: usize = 24;
pub const ARMS_PULLED: usize = 25;
pub const ARMS_FLOATS: usize = 26;
/// The arms' controls' numbers: the ask's number (`Ask::ALL`), the swing pressed and held, the fire pressed and held,
/// the aim held, the reload pressed and the look's tilt.
pub const ARMS_ASK: usize = 0;
pub const ARMS_SWING_PRESSED: usize = 1;
pub const ARMS_SWING_HELD: usize = 2;
pub const ARMS_FIRE_PRESSED: usize = 3;
pub const ARMS_FIRE_HELD: usize = 4;
pub const ARMS_AIM: usize = 5;
pub const ARMS_RELOAD: usize = 6;
pub const ARMS_LOOK_PITCH: usize = 7;
pub const ARMS_CONTROLS_FLOATS: usize = 8;
/// Where a fighter's arms start, after its body, and its numbers; one step's numbers through the door: a fighter, the
/// walker's controls, then the arms'.
pub const FIGHTER_ARMS: usize = BODY_FLOATS;
pub const FIGHTER_FLOATS: usize = BODY_FLOATS + ARMS_FLOATS;
pub const FIGHTER_STEP_FLOATS: usize = FIGHTER_FLOATS + CONTROLS_FLOATS + ARMS_CONTROLS_FLOATS;

/// Every number above, by the name TypeScript reads it by, in the order combat's door hands them over.
pub const EXPORTED: [(&str, usize); 39] = [
    ("ARMS_WANTED", ARMS_WANTED),
    ("ARMS_LAST", ARMS_LAST),
    ("ARMS_HAND", ARMS_HAND),
    ("ARMS_MOVING", ARMS_MOVING),
    ("ARMS_DRAWING", ARMS_DRAWING),
    ("ARMS_MOVED", ARMS_MOVED),
    ("ARMS_KEPT", ARMS_KEPT),
    ("ARMS_WAY", ARMS_WAY),
    ("ARMS_SWINGING", ARMS_SWINGING),
    ("ARMS_SWUNG", ARMS_SWUNG),
    ("ARMS_RESTED", ARMS_RESTED),
    ("ARMS_SWINGS", ARMS_SWINGS),
    ("ARMS_RIFLE", ARMS_RIFLE),
    ("ARMS_CLOCK", ARMS_CLOCK),
    ("ARMS_FRAME", ARMS_FRAME),
    ("ARMS_FED", ARMS_FED),
    ("ARMS_LEFT", ARMS_LEFT),
    ("ARMS_SPENT", ARMS_SPENT),
    ("ARMS_ASKED", ARMS_ASKED),
    ("ARMS_HOLDING", ARMS_HOLDING),
    ("ARMS_RAISED", ARMS_RAISED),
    ("ARMS_YAW", ARMS_YAW),
    ("ARMS_PITCH", ARMS_PITCH),
    ("ARMS_LANDED", ARMS_LANDED),
    ("ARMS_SHOT", ARMS_SHOT),
    ("ARMS_PULLED", ARMS_PULLED),
    ("ARMS_FLOATS", ARMS_FLOATS),
    ("ARMS_ASK", ARMS_ASK),
    ("ARMS_SWING_PRESSED", ARMS_SWING_PRESSED),
    ("ARMS_SWING_HELD", ARMS_SWING_HELD),
    ("ARMS_FIRE_PRESSED", ARMS_FIRE_PRESSED),
    ("ARMS_FIRE_HELD", ARMS_FIRE_HELD),
    ("ARMS_AIM", ARMS_AIM),
    ("ARMS_RELOAD", ARMS_RELOAD),
    ("ARMS_LOOK_PITCH", ARMS_LOOK_PITCH),
    ("ARMS_CONTROLS_FLOATS", ARMS_CONTROLS_FLOATS),
    ("FIGHTER_ARMS", FIGHTER_ARMS),
    ("FIGHTER_FLOATS", FIGHTER_FLOATS),
    ("FIGHTER_STEP_FLOATS", FIGHTER_STEP_FLOATS),
];

const fn flag(held: bool) -> f64 {
    if held { 1.0 } else { 0.0 }
}

/// A number as a count no greater than `most`, when it is a whole number such a count holds.
fn count(number: f64, most: u32) -> Option<u32> {
    let whole = number as u32;
    (f64::from(whole) == number && whole <= most).then_some(whole)
}

/// A weapon's number, 0 for none.
fn weapon_number(weapon: Option<Weapon>) -> f64 {
    weapon.map_or(0.0, |weapon| f64::from(weapon as u8))
}

/// The weapon a number names, `Some(None)` for 0, and `None` for no weapon's number.
fn weapon_of(number: f64) -> Option<Option<Weapon>> {
    if number == 0.0 {
        return Some(None);
    }
    Weapon::ALL.into_iter().find(|weapon| f64::from(*weapon as u8) == number).map(Some)
}

impl Arms {
    #[must_use]
    pub fn to_floats(&self) -> [f64; ARMS_FLOATS] {
        let mut floats = [0.0; ARMS_FLOATS];
        (floats[ARMS_WANTED], floats[ARMS_LAST]) = (weapon_number(self.wanted), weapon_number(Some(self.last)));
        floats[ARMS_HAND] = weapon_number(self.hand);
        if let Some(moving) = self.moving {
            floats[ARMS_MOVING] = weapon_number(Some(moving.weapon));
            (floats[ARMS_DRAWING], floats[ARMS_MOVED]) = (flag(moving.draw), f64::from(moving.ticks));
        }
        floats[ARMS_KEPT] = self.kept.map_or(0.0, |click| f64::from(click as u8));
        let blade = &self.blade;
        (floats[ARMS_WAY], floats[ARMS_SWINGING]) = (f64::from(blade.way as u8), flag(blade.swinging.is_some()));
        floats[ARMS_SWUNG] = f64::from(blade.swinging.unwrap_or(0));
        (floats[ARMS_RESTED], floats[ARMS_SWINGS]) = (f64::from(blade.rested), f64::from(blade.swings));
        let rifle = &self.rifle;
        (floats[ARMS_RIFLE], floats[ARMS_CLOCK]) = (f64::from(rifle.action as u8), f64::from(rifle.clock));
        (floats[ARMS_FRAME], floats[ARMS_FED]) = (f64::from(rifle.frame), f64::from(rifle.fed));
        (floats[ARMS_LEFT], floats[ARMS_SPENT]) = (f64::from(rifle.left), f64::from(rifle.spent));
        floats[ARMS_ASKED] = flag(rifle.asked);
        (floats[ARMS_HOLDING], floats[ARMS_RAISED]) = (flag(self.aim.holding), f64::from(self.aim.raised));
        (floats[ARMS_YAW], floats[ARMS_PITCH]) = (self.aim.yaw, self.aim.pitch);
        let did = &self.did;
        (floats[ARMS_LANDED], floats[ARMS_SHOT], floats[ARMS_PULLED]) =
            (flag(did.landed), flag(did.shot), flag(did.pulled));
        floats
    }

    /// The arms the numbers hold, or `None` when one is no number its place can be: a weapon, a way or an action
    /// none has, a count not whole, one past what the arms ever count to, or a look no step makes. What the last tick
    /// did is left unread.
    #[must_use]
    pub fn from_floats(floats: &[f64; ARMS_FLOATS]) -> Option<Self> {
        let moving = match weapon_of(floats[ARMS_MOVING])? {
            None => None,
            Some(weapon) => Some(Moving {
                weapon,
                draw: floats[ARMS_DRAWING] > 0.5,
                ticks: count(floats[ARMS_MOVED], weapon.draw_ticks().checked_sub(1)?)?,
            }),
        };
        let kept = match count(floats[ARMS_KEPT], 2)? {
            0 => None,
            1 => Some(Click::Swing),
            _ => Some(Click::Fire),
        };
        let way = *Way::CHAIN.get(count(floats[ARMS_WAY], 2)? as usize)?;
        let swung = count(floats[ARMS_SWUNG], SWING_TICKS - 1)?;
        let swinging = (floats[ARMS_SWINGING] > 0.5).then_some(swung);
        let rested = count(floats[ARMS_RESTED], CHAIN_RESTS)?;
        let blade = Blade { way, swinging, rested, swings: count(floats[ARMS_SWINGS], u32::MAX)? };
        let action = [Action::Idle, Action::Firing, Action::Reloading];
        // A run's rounds are kept past a change, until the next run's first round counts them afresh.
        let fed = count(floats[ARMS_FED], PLACEHOLDER_ROUNDS)?;
        let rifle = Rifle {
            action: *action.get(count(floats[ARMS_RIFLE], 2)? as usize)?,
            clock: count(floats[ARMS_CLOCK], u32::from(u16::MAX))?,
            frame: count(floats[ARMS_FRAME], SHOT_FRAMES - 1)?,
            fed,
            left: count(floats[ARMS_LEFT], fed)?,
            spent: count(floats[ARMS_SPENT], PLACEHOLDER_ROUNDS)?,
            asked: floats[ARMS_ASKED] > 0.5,
        };
        Some(Self {
            wanted: weapon_of(floats[ARMS_WANTED])?,
            last: weapon_of(floats[ARMS_LAST])??,
            hand: weapon_of(floats[ARMS_HAND])?,
            moving,
            kept,
            blade,
            rifle,
            aim: Aim {
                holding: floats[ARMS_HOLDING] > 0.5,
                raised: count(floats[ARMS_RAISED], RAISE_TICKS)?,
                yaw: floats[ARMS_YAW],
                pitch: floats[ARMS_PITCH],
            },
            did: Did::default(),
        })
        .filter(|arms| Aim::looks(arms.aim.yaw, arms.aim.pitch))
    }
}

impl ArmsControls {
    #[must_use]
    pub fn to_floats(&self) -> [f64; ARMS_CONTROLS_FLOATS] {
        let mut floats = [0.0; ARMS_CONTROLS_FLOATS];
        floats[ARMS_ASK] = f64::from(self.ask.number());
        (floats[ARMS_SWING_PRESSED], floats[ARMS_SWING_HELD]) = (flag(self.swing.pressed), flag(self.swing.held));
        (floats[ARMS_FIRE_PRESSED], floats[ARMS_FIRE_HELD]) = (flag(self.fire.pressed), flag(self.fire.held));
        (floats[ARMS_AIM], floats[ARMS_RELOAD]) = (flag(self.aim), flag(self.reload));
        floats[ARMS_LOOK_PITCH] = self.pitch;
        floats
    }

    /// The controls the numbers hold, as they are: an ask that is no ask's number asks nothing, a flag that is no
    /// number is let go, and the aim holds the tilt to its limit as it steps.
    #[must_use]
    pub fn from_floats(floats: &[f64; ARMS_CONTROLS_FLOATS]) -> Self {
        let held = |at: usize| floats[at] > 0.5;
        Self {
            ask: count(floats[ARMS_ASK], u32::from(u8::MAX)).map_or(Ask::Nothing, |number| Ask::of(number as u8)),
            swing: Button { pressed: held(ARMS_SWING_PRESSED), held: held(ARMS_SWING_HELD) },
            fire: Button { pressed: held(ARMS_FIRE_PRESSED), held: held(ARMS_FIRE_HELD) },
            aim: held(ARMS_AIM),
            reload: held(ARMS_RELOAD),
            pitch: floats[ARMS_LOOK_PITCH],
        }
    }
}

impl Fighter {
    #[must_use]
    pub fn to_floats(&self) -> [f64; FIGHTER_FLOATS] {
        let mut floats = [0.0; FIGHTER_FLOATS];
        floats[..FIGHTER_ARMS].copy_from_slice(&self.body.to_floats());
        floats[FIGHTER_ARMS..].copy_from_slice(&self.arms.to_floats());
        floats
    }

    /// The fighter the numbers hold, or `None` when its body is none or its arms are.
    #[must_use]
    pub fn from_floats(floats: &[f64; FIGHTER_FLOATS]) -> Option<Self> {
        let (body, arms) = floats.split_first_chunk::<BODY_FLOATS>()?;
        Some(Self { body: Body::from_floats(body)?, arms: Arms::from_floats(arms.first_chunk()?)? })
    }
}

#[cfg(test)]
#[path = "layout_tests.rs"]
mod tests;
