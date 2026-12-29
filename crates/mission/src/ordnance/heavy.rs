//! The ordnance weapons: how one is taken from the link it came down in, the spare magazines it brings, and the
//! Ordnance Pack, which is all that fills those again. What each weapon fires is in `flamer.rs`, `lobber.rs` and,
//! for the Gatling, `fire.rs`.

use super::flamer::Jet;
use super::lobber::Drum;
use super::ranks::{REFILLS, SPARES, at};
use super::{FLAMETHROWER, LOBBER, PACK};
use crate::json::Writer;
use crate::maths::max;
use crate::parts::Action;
use crate::run::Run;
use crate::support::{BOOST, GATLING};
use crate::tables::Gun;

/// Seconds the hands take to fill them from the pack.
const FILL: f64 = 1.25;
/// A charge carries a fixed pair. A deeper weapon belt does not enlarge the pack.
const PER_CHARGE: u32 = 2;
/// When, in a change of tank or drum, the old one is unlocked, is out of the hand, and the new one locks.
const OFF: f64 = 0.64;
const AWAY: f64 = 1.12;
/// How near the player stands to take what a link brought, and the seconds it takes to draw it.
const REACH: f64 = 2.9;
const DRAWN: f64 = 1.55;

/// What a link set down and nobody has taken yet.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Landed {
    pub piece: u32,
    /// The rank whoever called it has it at.
    pub rank: u32,
    pub at: [f64; 2],
    /// When its link opened, on the run's clock.
    pub born: f64,
}

/// One back slot per soldier. A weapon change leaves the slot and any remaining refills intact.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
enum Back {
    #[default]
    Empty,
    Boost {
        rank: u32,
    },
    Ordnance {
        left: u32,
        full: u32,
    },
}

/// What the player has for the ordnance weapon they carry.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Heavy {
    /// The full magazines beside the one in the weapon, and how many it came with.
    spares: u32,
    belt: u32,
    back: Back,
    /// How far a change of magazine has been told of.
    told: u32,
    /// A refill found the weapon empty, so a change of magazine follows it.
    owed: bool,
    /// The trigger has been held since it last did something.
    held: bool,
    pub(crate) jet: Jet,
    pub(crate) drum: Drum,
}

impl Gun {
    /// The weapon a piece of ordnance brings.
    pub(crate) const fn brought_by(piece: u32) -> Option<Self> {
        match piece {
            GATLING => Some(Self::Gatling),
            FLAMETHROWER => Some(Self::Flamethrower),
            LOBBER => Some(Self::Lobber),
            _ => None,
        }
    }

    pub(crate) const fn ordnance(self) -> bool {
        matches!(self, Self::Gatling | Self::Flamethrower | Self::Lobber)
    }
}

/// Whether a piece comes down in a link and waits there to be taken.
pub(crate) const fn waits(piece: u32) -> bool {
    matches!(piece, BOOST | PACK) || Gun::brought_by(piece).is_some()
}

impl Heavy {
    fn refills(&self) -> Option<u32> {
        if let Back::Ordnance { left, .. } = self.back { Some(left) } else { None }
    }

    /// Nobody holds the trigger any more.
    pub(crate) fn rest(&mut self) {
        (self.jet, self.held, self.owed) = (Jet::default(), false, false);
    }

    /// What the others see of it: the pack on the commander's back, and the fire they throw.
    pub(crate) fn write_worn(&self, out: &mut Writer<'_>, gun: Option<Gun>) {
        let burns = gun == Some(Gun::Flamethrower);
        if matches!(self.back, Back::Boost { .. }) {
            out.flag("boostPack", true);
        }
        if !burns && self.refills().is_none() {
            return;
        }
        out.open("heavy", "{");
        if let Some(left) = self.refills() {
            out.whole("pack", left);
        }
        if burns {
            self.jet.write(out);
        }
        out.close("}");
    }
}

impl Run {
    /// Only the intro can restore a fitted pack. A field link keeps its caller's rank, even on a teammate.
    pub(crate) fn boost_rank(&self) -> Option<u32> {
        match self.heavy.back {
            Back::Boost { rank } => Some(rank),
            Back::Empty if self.land.is_none() && self.profile.boost_pack => Some(self.support.calls.rank(BOOST)),
            _ => None,
        }
    }

    /// The ordnance weapon carried.
    pub(crate) fn carried(&self) -> Option<Gun> {
        self.ammo.iter().map(|(gun, _)| *gun).find(|gun| gun.ordnance())
    }

    /// The nearest thing a link brought within reach.
    fn landed_near(&self) -> Option<usize> {
        let far = |landed: &Landed| self.drop_range(landed.at, REACH);
        let ready = |landed: &Landed| self.t - landed.born > DRAWN && far(landed) < REACH;
        let near = self.works.landed.iter().enumerate().filter(|(_, landed)| ready(landed));
        near.min_by(|(_, one), (_, two)| far(one).total_cmp(&far(two))).map(|(index, _)| index)
    }

    /// Takes what a link brought: a weapon in place of the one carried, or the pack onto the back.
    pub(crate) fn take_landed(&mut self) -> bool {
        let Some(index) = self.landed_near() else { return false };
        let landed = self.works.landed.remove(index);
        self.cancel_burst();
        if let Some(gun) = Gun::brought_by(landed.piece) {
            self.blade = crate::blade::Blade::default();
            self.ammo.retain(|(held, _)| !held.ordnance());
            self.load(gun, gun.arms().mag);
            self.gun = Some(gun);
            let spares = at(SPARES, landed.rank);
            self.heavy = Heavy { spares, belt: spares, back: self.heavy.back, ..Heavy::default() };
            self.sound("equip");
        } else {
            self.heavy.back = if landed.piece == BOOST {
                Back::Boost { rank: landed.rank }
            } else {
                let full = at(REFILLS, landed.rank);
                Back::Ordnance { left: full, full }
            };
            self.player.motion.fit_pack(self.boost_rank().unwrap_or(1));
            self.sound("packOn");
        }
        self.pose(Action::Equip);
        true
    }

    /// Whether the hands are free for the weapon's own business.
    pub(crate) fn heavy_ready(&self) -> bool {
        let firing = self.action == Action::Fire && self.gun == Some(Gun::Flamethrower);
        (self.action == Action::Idle || firing) && !self.handling()
    }

    /// An empty weapon tries to reload once per pull. The next magazine or a release
    /// resets the latch so a held trigger cannot repeat the dry click every tick.
    pub(crate) fn empty_trigger(&mut self, gun: Gun) {
        if !self.heavy.held {
            self.heavy.held = true;
            self.change_magazine(gun);
        }
    }

    /// Starts a change of magazine. Whether the weapon had a spare for it.
    pub(crate) fn change_magazine(&mut self, gun: Gun) -> bool {
        if !self.heavy_ready() || self.rounds(gun).is_some_and(|rounds| rounds >= gun.arms().mag) {
            return false;
        }
        if self.heavy.spares == 0 {
            self.sound(if gun == Gun::Lobber { "lobClick" } else { "dryClick" });
            self.advise(if self.pack_left() {
                "Refill from the Ordnance Pack."
            } else {
                "Call the Ordnance Pack for more."
            });
            return false;
        }
        self.heavy.told = 0;
        self.pose(Action::Reload);
        self.sound(match gun {
            Gun::Flamethrower => "flameHandle",
            Gun::Lobber => "lobHandle",
            // One recording from the first touch to the lock.
            _ => gun.arms().reload_fx,
        });
        true
    }

    /// One press adds up to two spares. If the belt is full, use a spare to reload an empty gun.
    pub(crate) fn refill(&mut self) {
        let Some(gun) = self.gun.filter(|gun| gun.ordnance() && self.brings()) else { return };
        if !self.heavy_ready() {
            return;
        }
        match self.heavy.refills() {
            None => self.advise("You have no Ordnance Pack yet."),
            Some(0) => self.advise("The Ordnance Pack is empty. Call another."),
            Some(_) if self.heavy.spares >= self.heavy.belt => {
                if self.rounds(gun) == Some(0) {
                    self.change_magazine(gun);
                } else {
                    self.advise("Your spares are full.");
                }
            }
            Some(_) => {
                self.sprint = false;
                self.pose(Action::Fill);
                self.sound("packFill");
            }
        }
    }

    /// Whether no full magazine is left, and whether the pack can fill more.
    pub(crate) fn spent_spares(&self) -> bool {
        self.heavy.spares == 0
    }

    pub(crate) fn pack_left(&self) -> bool {
        self.heavy.refills().is_some_and(|left| left > 0)
    }

    pub(crate) fn advise(&mut self, text: &str) {
        self.com(text.into(), 2.6, "Visor");
    }

    /// The change of magazine of a weapon brought to a mission: the old one goes, a spare comes home, the hands are
    /// free. What was left in the old one is lost.
    pub(crate) fn changing(&mut self, gun: Gun, finishing: bool) {
        let arms = gun.arms();
        let stages = [OFF, if gun == Gun::Gatling { arms.commit } else { AWAY }, arms.commit];
        while stages.get(self.heavy.told as usize).is_some_and(|&at| self.act >= at) {
            self.heavy.told += 1;
            match self.heavy.told {
                1 => self.unlatched(gun),
                2 => self.load(gun, 0),
                _ => {
                    self.load(gun, arms.mag);
                    self.heavy.spares = self.heavy.spares.saturating_sub(1);
                    self.heavy.held = false;
                    self.heavy.drum.fill();
                    if gun != Gun::Gatling {
                        self.sound(arms.reload_fx);
                    }
                }
            }
        }
        if finishing && self.act >= arms.reload {
            self.pose(Action::Idle);
        }
    }

    fn unlatched(&mut self, gun: Gun) {
        match gun {
            Gun::Flamethrower => self.sound("flameUnlatch"),
            Gun::Lobber => self.sound("lobUnlatch"),
            _ => {}
        }
    }

    /// One tick of the weapon in the hand, and of the last of the fuel once it is put away.
    pub(crate) fn advance_heavy(&mut self, dt: f64, trigger: bool) {
        if !self.brings() {
            return;
        }
        if self.action == Action::Fill
            && self.act >= FILL
            && let Back::Ordnance { left, .. } = &mut self.heavy.back
        {
            *left = left.saturating_sub(1);
            self.heavy.spares = (self.heavy.spares + PER_CHARGE).min(self.heavy.belt);
            self.heavy.owed = self.gun.and_then(|gun| self.rounds(gun)) == Some(0);
            self.pose(Action::Equip);
            self.sound("packFilled");
            self.advise(match self.heavy.refills() {
                Some(1) => "Spares added. One refill left.",
                Some(2) => "Spares added. Two refills left.",
                Some(3) => "Spares added. Three refills left.",
                Some(4) => "Spares added. Four refills left.",
                Some(5) => "Spares added. Five refills left.",
                _ => "Spares added. The pack is empty.",
            });
        }
        if self.heavy.owed && self.action == Action::Idle {
            self.heavy.owed = false;
            if let Some(gun) = self.gun.filter(|gun| gun.ordnance()) {
                self.change_magazine(gun);
            }
        }
        let trigger = trigger && !self.blade.active() && !self.handling() && !self.player.motion.climbing();
        self.burn_fuel(dt, trigger && self.gun == Some(Gun::Flamethrower));
        self.work_drum(trigger && self.gun == Some(Gun::Lobber));
        self.heavy.held &= trigger;
    }

    /// Whether the weapon in the hand is firing, so that the player cannot run with it.
    pub(crate) fn heavy_firing(&self) -> bool {
        self.heavy.jet.burning() || self.drum_turning()
    }

    /// Where a weapon's muzzle is in the world: metres right of the eye, over it and ahead of it, at the hip and aimed.
    pub(crate) fn muzzle_of(&self, hip: [f64; 3], aimed: [f64; 3]) -> [f64; 3] {
        let me = &self.player;
        let [side, up, ahead]: [f64; 3] = core::array::from_fn(|i| crate::maths::mix(hip[i], aimed[i], self.aim));
        let (sin, cos) = (libm::sin(me.pitch), libm::cos(me.pitch));
        let forward = ahead * cos - up * sin;
        let from = [me.x, me.y, me.z];
        let at = [
            me.x + forward * libm::sin(me.yaw) + side * libm::cos(me.yaw),
            me.y + ahead * sin + up * cos,
            me.z - forward * libm::cos(me.yaw) + side * libm::sin(me.yaw),
        ];
        // Pressed against a wall, it leaves on this side of it.
        let (way, far) = (core::array::from_fn(|i| at[i] - from[i]), crate::maths::hypot(&[side, up, ahead]));
        let way = super::sight::unit_of(way);
        match self.met(from, way, far + 0.16) {
            Some(met) => super::sight::along(from, way, max(0.15, met.far - 0.16)),
            None => at,
        }
    }

    /// Which way the player looks, one metre long.
    pub(crate) fn looking(&self) -> [f64; 3] {
        let me = &self.player;
        let flat = libm::cos(me.pitch);
        [libm::sin(me.yaw) * flat, libm::sin(me.pitch), -libm::cos(me.yaw) * flat]
    }

    pub(crate) fn write_heavy(&self, out: &mut Writer<'_>) {
        if !self.brings() {
            return;
        }
        if !self.works.landed.is_empty() {
            let near = self.landed_near();
            out.open("landed", "[");
            for (index, landed) in self.works.landed.iter().enumerate() {
                out.open("", "{");
                out.whole("slot", landed.piece);
                out.number("x", landed.at[0]);
                out.number("z", landed.at[1]);
                out.number("born", landed.born);
                out.flag("near", near == Some(index));
                out.close("}");
            }
            out.close("]");
        }
        self.write_lobs(out);
        let gun = self.carried();
        if gun.is_none() && self.heavy.refills().is_none() {
            return;
        }
        out.open("heavy", "{");
        if let Back::Ordnance { left, full } = self.heavy.back {
            out.whole("pack", left);
            out.whole("packed", full);
        }
        if let Some(gun) = gun {
            out.whole("spares", self.heavy.spares);
            out.whole("belt", self.heavy.belt);
            if gun == Gun::Flamethrower {
                self.heavy.jet.write(out);
            } else if gun == Gun::Lobber {
                self.heavy.drum.write(out);
            }
        }
        out.close("}");
        self.write_ahead(out);
    }
}
