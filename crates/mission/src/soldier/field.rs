//! The Starfarer on this deployment: how they have stood and moved, the damage done to them and mended, and what their
//! marks make of the moment they are in.

use super::{Company, Mark, Soldier};
use crate::json::Writer;
use crate::maths::{hypot, max, min};
use crate::parts::Action;
use crate::run::Run;

/// Seconds a gun takes to come up out of a sprint: as long as it takes to change to another.
const UP: f64 = crate::tick::EQUIP;
/// Seconds of standing still that steady an aim, of walking that check the corners, and before they can be again.
const STILL: f64 = 1.;
const WALKED: f64 = 2.;
const AGAIN: f64 = 5.;
/// The share of their health below which a soldier is badly hurt, and of a gun's rounds below which it runs low.
const LOW: f64 = 0.35;
const SHORT: f64 = 0.25;
/// Clocks of whole ticks add up to a second within this.
const NEAR: f64 = 1e-9;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Service {
    still: f64,
    walked: f64,
    /// Seconds before the corners count again, and whether the sights are up on them now.
    again: f64,
    checked: bool,
    aiming: bool,
    /// When a gun carried through a sprint is up to fire.
    pub(crate) up: f64,
    /// A shot was asked of it before then.
    pub(crate) owed: bool,
    pub(crate) damage: f64,
    pub(crate) healed: f64,
    pub(crate) downs: u32,
    /// Consecutive simulation ticks past the mission line, shared across changes of seat.
    pub(crate) beyond: u32,
    /// The direction at the instant the room counted the tick, before display smoothing.
    pub(crate) return_bearing: f64,
    /// Last in-bounds position, for a landing off the navigation grid.
    pub(crate) crossing: Option<[f64; 2]>,
    /// They have seen a squadmate through already.
    aided: bool,
}

impl Service {
    /// Their hands were on a squadmate, and take up the gun again.
    pub(crate) fn aided(&mut self, soldier: Soldier, now: f64) {
        let first = !core::mem::replace(&mut self.aided, true);
        self.up = now + UP * soldier.aid_ready(first);
    }

    /// The same deployment, gone on with as another soldier.
    pub(crate) fn handed_over(&self) -> Self {
        Self { damage: self.damage, healed: self.healed, downs: self.downs, ..Self::default() }
    }

    fn stand(&mut self, dt: f64, moving: bool, low: bool, running: bool, aim: bool) {
        let aiming = aim && !running;
        if aiming && !self.aiming {
            self.checked = self.again <= NEAR && self.walked >= WALKED - NEAR;
            if self.checked {
                (self.again, self.walked) = (AGAIN, 0.);
            }
        }
        self.checked &= aiming;
        self.aiming = aiming;
        self.again = max(0., self.again - dt);
        self.still = if moving || running { 0. } else { min(STILL, self.still + dt) };
        if running {
            self.walked = 0.;
        } else if moving || low {
            self.walked = min(WALKED, self.walked + dt);
        } else if self.walked < WALKED - NEAR {
            self.walked = 0.;
        }
    }
}

impl Run {
    /// Who else is near the player, on their feet or not.
    pub(crate) fn beside(&self) -> Company {
        let allies = self.allies.iter().filter(|ally| ally.t >= 0.).map(|ally| ([ally.x, ally.z], true));
        let alone = Company { nearest: f64::INFINITY, anybody: f64::INFINITY };
        allies.chain(self.squadmates()).fold(alone, |company, ([x, z], up)| {
            let far = self.near(x, z);
            Company {
                nearest: if up { min(company.nearest, far) } else { company.nearest },
                anybody: min(company.anybody, far),
            }
        })
    }

    /// The clocks of how the player stands and moves, for a tick that may have ended a sprint.
    pub(crate) fn stand(&mut self, dt: f64, moving: bool, aim: bool, ran: bool) {
        let low = self.player.motion.low;
        self.service.stand(dt, moving, low, self.sprint, aim);
        if ran && !self.sprint {
            self.service.up = self.t + UP * self.soldier.sprint_ready(self.beside());
        }
    }

    /// The player has seen a squadmate through: brought back, or set down somewhere safe.
    pub(crate) fn aided(&mut self, revived: bool) {
        self.firearm.aided(self.t, revived);
        self.service.aided(self.soldier, self.t);
    }

    /// What the sprint takes from stamina a second, or the rest gives it.
    pub(crate) fn breath(&self, sprint: bool) -> f64 {
        if sprint {
            -self.soldier.sprint_cost(self.boost_rank().is_some() || self.carried().is_some())
        } else {
            self.soldier.stamina_regen(self.beside())
        }
    }

    /// How fast the hands go through what they are doing, against the time the rules give it.
    pub(crate) fn quickness(&self) -> f64 {
        match self.action {
            Action::Reload => self.soldier.reload_speed() + self.hurry(),
            Action::Equip => 1. / self.soldier.switch_ready(),
            Action::Frag if self.frag.is_none() => 1. / self.soldier.throw_time(),
            _ => 1.,
        }
    }

    pub(crate) fn aim_time(&self) -> f64 {
        self.soldier.aim_time(self.service.checked)
    }

    /// How wide a shot goes for this Starfarer, aimed or from the hip.
    pub(crate) fn steadiness(&self, aimed: bool) -> f64 {
        self.soldier.spread(aimed, self.service.still >= STILL - NEAR)
    }

    /// Whether the player's arm is metal, which no Medpatch works on.
    pub(crate) fn steel(&self) -> bool {
        self.soldier.bionic_arm() || self.profile.steel == Some(true)
    }

    /// Below a third or so of their health.
    pub(crate) fn badly_hurt(&self, hp: f64) -> bool {
        hp < LOW * self.soldier.max_hp()
    }

    pub(crate) fn wounded(&self) -> bool {
        self.player.hp < self.soldier.max_hp()
    }

    /// Health back, as far as it goes, and the readout of it.
    pub(crate) fn restore(&mut self, amount: f64) {
        let gain = min(amount, self.soldier.max_hp() - self.player.hp);
        self.repair = self.t;
        self.amount = Some(libm::ceil(gain));
        self.heal(gain);
    }

    /// Health back a little at a time, with no readout.
    pub(crate) fn heal(&mut self, gain: f64) {
        self.player.hp += gain;
        self.player.lag = max(self.player.lag, self.player.hp);
        self.service.healed += gain;
    }

    /// The nearest known place with rounds, for one who keeps count and is down to their last quarter; `None` for
    /// anyone else, and nowhere where none is known.
    fn counted(&self) -> Option<Option<[f64; 2]>> {
        let gun = self.gun.filter(|_| self.soldier.has(Mark::T6))?;
        let (left, full) = self.supply_left(gun)?;
        let far = |at: &[f64; 2]| hypot(&[at[0] - self.player.x, at[1] - self.player.z]);
        (f64::from(left) <= SHORT * f64::from(full))
            .then(|| self.loot.rounds().chain(self.support.supplies).min_by(|a, b| far(a).total_cmp(&far(b))))
    }

    pub(crate) fn write_soldier(&self, out: &mut Writer<'_>) {
        let service = &self.service;
        out.open("soldier", "{");
        out.number("maxHp", self.soldier.max_hp());
        out.number("maxStamina", self.soldier.max_stamina());
        out.flag("bionicArm", self.soldier.bionic_arm());
        out.flag("low", self.player.hp > 0. && self.badly_hurt(self.player.hp));
        out.number("damage", service.damage);
        out.number("healed", service.healed);
        out.whole("downs", service.downs);
        if self.soldier.has(Mark::C6) {
            self.wind.write(out);
        }
        if let Some(supply) = self.counted() {
            match supply {
                Some([x, z]) => {
                    out.open("supply", "[");
                    out.number("", x);
                    out.number("", z);
                    out.close("]");
                }
                None => out.null("supply"),
            }
        }
        out.unseen(|out| {
            for (key, value) in [
                ("still", service.still),
                ("walked", service.walked),
                ("again", service.again),
                ("up", max(0., service.up - self.t)),
            ] {
                out.number(key, value);
            }
            out.flag("checked", service.checked);
            out.flag("owed", service.owed);
        });
        out.close("}");
    }
}

impl Soldier {
    /// How fast a soldier walks with another on their back, where anybody would at `pace`.
    pub(crate) fn carrying(self, pace: f64) -> f64 {
        crate::tick::WALK - (crate::tick::WALK - pace) * self.carry_penalty()
    }
}
