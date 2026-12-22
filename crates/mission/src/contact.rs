//! The first Lattice contact. A scout keeps its identity, wounds and kill credit across
//! the rifle pickup. Hidden enemies use the same negative clock as the other patrols.
//! The shutter, its sound cues and the rush all follow the checkpoint's simulation clock.

use crate::foes::navigation::footing;
use crate::maths::{ease, max, mix, unit};
use crate::parts::Enemy;
use crate::run::Run;
use crate::tables::{Kind, Step};

const SHUTTER_Z: f64 = 284.;
const OPEN: f64 = 9.62;
const SILL: f64 = 1.45;
const FLIGHT: f64 = 0.68;
const RUSH: f64 = 2.05;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Duct {
    West,
    East,
}

impl Duct {
    const fn side(self) -> f64 {
        match self {
            Self::West => -1.,
            Self::East => 1.,
        }
    }

    const fn mouth(self) -> (f64, f64) {
        match self {
            Self::West => (-2.57, 288.),
            Self::East => (2.57, 286.),
        }
    }

    const fn burst(self) -> f64 {
        match self {
            Self::West => 2.8,
            Self::East => 4.2,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Contact {
    Scout(Duct),
    Vent(Duct, bool),
    Rush { trip: f64, lean: f64 },
}

impl Contact {
    pub(crate) const fn name(self) -> &'static str {
        match self {
            Self::Scout(_) => "scout",
            Self::Vent(..) => "vent",
            Self::Rush { .. } => "rush",
        }
    }

    pub(crate) fn stumble(self, time: f64) -> f64 {
        let Self::Rush { trip, .. } = self else { return 0. };
        // They pitch forward quickly, then catch their weight on the following step.
        ease((time - trip + 0.14) / 0.14) * (1. - ease((time - trip) / 0.32))
    }

    /// Leave steering, crowd separation and collision in the shared pursuit code.
    /// A falling front rank briefly loses ground to those still charging up behind.
    pub(crate) fn stride(self, time: f64, pace: f64) -> (f64, f64) {
        let Self::Rush { trip, lean } = self else { return (pace, 0.) };
        let weight = self.stumble(time);
        let run = 1. - ease((time - RUSH + 0.54) / 0.54);
        let charge = 3.6 + (trip - 0.47) * 1.12;
        (mix(pace, charge * (1. - 0.9 * weight), run), lean * (weight * 2.1 - 0.23 * run))
    }

    /// Returns true while an entrance owns the enemy's position. Once on deck it
    /// immediately uses normal pursuit, including line of sight and attack windup.
    pub(crate) fn entering(self, run: &Run, foe: &mut Enemy, dt: f64) -> bool {
        if foe.hp <= 0. {
            // A shot mid-leap must not leave the corpse suspended at the grille.
            let floor = footing(foe.x, foe.z);
            foe.lift = max(floor, foe.lift - 16. * dt * foe.age);
            if foe.lift <= floor {
                foe.contact = None;
            }
            return true;
        }
        match self {
            Self::Scout(duct) => {
                let (x, z) = duct.mouth();
                // The near runner crosses the aisle first. The second hesitates in
                // the far spill of light, then follows into the opposite grille.
                let delay = if duct == Duct::West { 0. } else { 0.6 };
                let age = foe.t - delay;
                let forward = ease(age / 1.54);
                let turn = ease((age - 1.21) / 1.06);
                let across = mix(-0.62, 0.46, forward) + 0.14 * libm::sin(forward * 8.);
                foe.x = mix(duct.side() * across, x, turn);
                foe.z = mix(284.7, z + 1.55, forward) - turn * 1.55;
                foe.lift = SILL * ease((age - 2.19) / 0.81);
                if age >= 3. {
                    foe.contact = Some(Self::Vent(duct, false));
                    foe.age = 0.;
                    foe.t = -duct.burst();
                    foe.appearance = 0.;
                }
                true
            }
            Self::Vent(duct, trailing) => {
                let release = duct.burst() + if trailing { 0.32 } else { 0. };
                let elapsed = if run.step == Step::Search { 0. } else { run.age };
                foe.t = elapsed - release;
                if foe.t < 0. {
                    foe.age = 0.;
                    foe.appearance = 0.;
                    return true;
                }
                foe.appearance = 1.;
                let (x, z) = duct.mouth();
                let progress = unit(foe.t / FLIGHT);
                foe.x = x - duct.side() * progress * if trailing { 1.03 } else { 2.28 };
                foe.z = z + progress * if trailing { 0.83 } else { 1.68 };
                // A ballistic arc from the duct, with a short upward kick.
                foe.lift = (1. - progress) * (SILL + 3.32 * progress);
                if progress >= 1. {
                    foe.contact = None;
                }
                true
            }
            Self::Rush { trip, .. } => {
                foe.t = run.age - OPEN;
                if foe.t < 0. {
                    foe.age = 0.;
                    foe.appearance = 0.;
                    return true;
                }
                foe.appearance = 1.;
                // Give the player a readable entry even if pressed against the door.
                foe.cool = max(foe.cool, 0.28);
                if foe.t >= RUSH {
                    foe.contact = None;
                }
                foe.t < (trip - 0.47) * 0.55
            }
        }
    }
}

impl Run {
    /// The pressure shutter is a real obstruction until its last broken leaf clears.
    #[must_use]
    pub fn contact_closed(&self) -> bool {
        self.step == Step::Search || (self.step == Step::Breach && self.age < OPEN)
    }

    pub(crate) fn scouts(&mut self) {
        for duct in [Duct::West, Duct::East] {
            let index = self.spawn(Kind::Skitter, -duct.side() * 0.62, 284.7, 0.);
            self.host[index].contact = Some(Contact::Scout(duct));
        }
    }

    pub(crate) fn prime_contact(&mut self) {
        for duct in [Duct::West, Duct::East] {
            let (x, z) = duct.mouth();
            let returning = self.host.iter().any(
                |foe| matches!(foe.contact, Some(Contact::Scout(side) | Contact::Vent(side, false)) if side == duct),
            );
            for trailing in [false, true] {
                if returning && !trailing {
                    continue;
                }
                let index = self.spawn(Kind::Skitter, x, z, duct.burst() + if trailing { 0.32 } else { 0. });
                self.host[index].contact = Some(Contact::Vent(duct, trailing));
                self.host[index].lift = SILL;
            }
        }
        for (x, z, trip, lean) in [
            (-0.65, -16.95, 0.47, 1.),
            (0.64, -17.12, 0.61, -1.),
            (-1.31, -18.28, 0.77, -1.),
            (0.02, -18.53, 0.92, 1.),
            (1.33, -18.82, 1.11, -1.),
        ] {
            let index = self.spawn(Kind::Husk, x, 300. + z, OPEN);
            self.host[index].contact = Some(Contact::Rush { trip, lean });
        }
    }

    pub(crate) fn signal_contact(&mut self, prev: f64) {
        use Duct::{East, West};
        let (prev, age) = if self.step == Step::Search {
            let Some(at) = self.scout_at else { return };
            (self.t - at - (self.age - prev), self.t - at)
        } else {
            (prev, self.age)
        };
        let crossed = |at| prev < at && age >= at;
        let (west, west_z) = West.mouth();
        let (east, east_z) = East.mouth();
        let sounds: &[(f64, &str, f64, f64)] = match self.step {
            Step::Search => &[(0.22, "ductLeft", west, west_z), (0.91, "ductRight", east, east_z)],
            Step::Breach => &[
                (West.burst(), "ventWest", west, west_z),
                (East.burst(), "ventEast", east, east_z),
                (5.55, "doorHit1", -1.28, SHUTTER_Z),
                (6.25, "doorHit2", 0.82, SHUTTER_Z),
                (6.58, "doorHit3", 0.34, SHUTTER_Z),
                (8.05, "doorHit4", -0.87, SHUTTER_Z),
                (8.63, "doorHit5", 0.56, SHUTTER_Z),
                (9.2, "doorBreak", 0., SHUTTER_Z),
                (OPEN, "doorRush", 0., SHUTTER_Z),
            ],
            _ => return,
        };
        for &(time, name, x, z) in sounds {
            if crossed(time) {
                // The run along a duct moves by itself, from the side it starts on.
                if name.starts_with("duct") {
                    self.panned(name, self.pan(x, z));
                } else {
                    self.enemy_sound(name, x, z);
                }
            }
        }
        if self.step == Step::Breach
            && crossed(West.burst())
            && !self.note.as_ref().is_some_and(|note| note.tag.is_some())
        {
            self.venn("Skitterlings. Keep clear of those vents.", 2.6);
        }
    }
}
