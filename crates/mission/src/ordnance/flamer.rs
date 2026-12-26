//! The Flamethrower: the pressure behind its trigger, the fuel in its tank, and the jet it throws. What the fuel does
//! once it has left is in `fire.rs`.

use super::sight::{along, unit_of};
use crate::json::Writer;
use crate::maths::{max, min, mix};
use crate::parts::Action;
use crate::run::Run;
use crate::tables::Gun;
use core::f64::consts::TAU;

/// Pieces of fuel a second at full pressure, how fast they leave, and how many a tank holds: eight seconds of them.
const RATE: f64 = 44.;
const SPEED: f64 = 26.;
pub(crate) const TANK: u32 = 352;
/// The nozzle from the eye, metres right, up and ahead, on the lines the gun is drawn along.
const HIP: [f64; 3] = [0.104, -0.115, 0.466];
const AIMED: [f64; 3] = [0.1, -0.108, 0.666];
/// The jet and the look meet this far out, and it is sent up a little to come down there.
const MEET: f64 = 13.;
const SENT_UP: f64 = 0.55;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Jet {
    /// From nothing to all of it.
    press: f64,
    /// Fuel due and not yet a whole piece.
    owed: f64,
    lit: bool,
}

impl Jet {
    pub(crate) const fn burning(&self) -> bool {
        self.press > 0.05
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.number("press", self.press);
    }
}

impl Run {
    /// One tick of the jet. The last of a tank comes out in coughs.
    pub(crate) fn burn_fuel(&mut self, dt: f64, trigger: bool) {
        let fuel = self.rounds(Gun::Flamethrower).unwrap_or(0);
        let ready = trigger && self.heavy_ready() && self.player.hp > 0.;
        let firing = ready && fuel > 0;
        if ready && fuel == 0 && !self.heavy.held {
            self.heavy.held = true;
            self.change_magazine(Gun::Flamethrower);
        }
        let share = f64::from(fuel) / f64::from(TANK);
        let most = if share < 0.07 {
            let cough = libm::sin(self.t * 31.) + libm::sin(self.t * 47.) + 0.35;
            0.45 + 0.55 * (share / 0.07) * if cough > 0. { 1. } else { 0. }
        } else {
            1.
        };
        if firing && !self.heavy.jet.lit {
            self.heavy.jet.lit = true;
            self.sprint = false;
            self.pose(Action::Fire);
            self.sound(Gun::Flamethrower.arms().fx);
            self.shake = max(self.shake, 0.09);
        } else if !firing && self.heavy.jet.lit {
            self.heavy.jet.lit = false;
            if self.action == Action::Fire {
                self.pose(Action::Idle);
            }
            self.sound(if fuel == 0 { "flameEmpty" } else { "flameStop" });
        }
        let jet = &mut self.heavy.jet;
        jet.press = if firing { min(most, jet.press + dt * 9.) } else { max(0., jet.press - dt * 3.4) };
        if jet.press > 0.06 {
            jet.owed += dt * RATE * (0.25 + 0.75 * jet.press);
        }
        while self.heavy.jet.owed >= 1. {
            self.heavy.jet.owed -= 1.;
            let left = self.rounds(Gun::Flamethrower).unwrap_or(0);
            if left == 0 && self.heavy.jet.press < 0.12 {
                break;
            }
            self.throw_fuel(self.heavy.jet.press);
            if firing && left > 0 {
                self.load(Gun::Flamethrower, left - 1);
                if left == 1 {
                    self.advise("Tank empty.");
                }
            }
        }
    }

    /// The jet goes out at once, for whoever has no hand left for it.
    pub(crate) fn douse(&mut self) {
        if core::mem::take(&mut self.heavy.jet).lit {
            self.sound("flameStop");
        }
    }

    /// One piece of fuel leaves the nozzle, `push` of full pressure behind it.
    fn throw_fuel(&mut self, push: f64) {
        let from = self.muzzle_of(HIP, AIMED);
        let me = self.player;
        let [x, y, z] = along([me.x, me.y, me.z], self.looking(), MEET);
        let to = unit_of([x - from[0], y - from[1] + SENT_UP, z - from[2]]);
        let spread = mix(0.034, 0.019, self.aim) * roots::sqrt(self.draw_fire());
        let spin = self.draw_fire() * TAU;
        let (right, over) = beside(to);
        let (a, b) = (spread * libm::cos(spin), spread * libm::sin(spin));
        let way = unit_of(core::array::from_fn(|i| to[i] + right[i] * a + over[i] * b));
        let speed = SPEED * (0.5 + 0.5 * push) * (0.96 + 0.08 * self.draw_fire());
        let own = [me.vx, 0., me.vz];
        let speed = core::array::from_fn(|i| way[i] * speed + own[i]);
        self.works.fire.emit(from, speed, push, false, self.t, self.seat);
    }
}

/// Two lines square to a line and to each other.
fn beside([x, y, z]: [f64; 3]) -> ([f64; 3], [f64; 3]) {
    let right = unit_of([-z, 0., x]);
    (right, [-right[2] * y, right[2] * x - right[0] * z, right[0] * y])
}
