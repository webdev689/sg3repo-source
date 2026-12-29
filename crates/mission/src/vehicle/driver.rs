//! A tick of a called vehicle on open ground, at somebody's controls or nobody's: where it goes, what it breaks and
//! what it strikes, and whoever is in its way.

use super::crash::Ground;
use super::drive::Controls;
use super::roam::{Knock, Roam};
use super::{Frame, Vehicle};
use crate::casualty::Blast as Source;
use crate::destruction::collapse::RAM;
use crate::land::Land;
use crate::maths::{angle, hypot, max, min, unit};
use crate::ordnance::blast::{girth, mass};
use crate::run::Run;
use crate::tables::Kind;

/// Seconds a delivered vehicle takes to settle on its springs.
const SETTLES: f64 = 0.85;
/// Faster than this it runs a creature down, which costs it so much speed and the creature so much health.
const RUNS_DOWN: f64 = 2.;
/// Faster than this into a parked car, a hull wrecks it, metres a second.
const WRECKS: f64 = 5.;
const COSTS: f64 = 0.38;
const CRUSHES: f64 = 9.;
/// The room anybody on foot is left beside a hull, metres.
pub(crate) const ELBOW: f64 = 0.42;
/// How far off its engine is heard while it drives.
const HEARD: f64 = 34.;

impl Vehicle {
    /// Whether somebody `wide` has room at a place beside it, on the floor it is on itself.
    fn room(&self, land: &Land, [x, z]: [f64; 2], wide: f64) -> bool {
        land.stands(x, land.floor_by(x, z, self.y), z, wide) && !self.overhangs(land, [x, z])
    }

    /// Where whoever is on foot under its hull goes: out to the nearer side of it, or the other where that is shut.
    pub(crate) fn aside(&self, land: &Land, x: f64, z: f64) -> Option<[f64; 2]> {
        let [across, ahead] = self.local(x, z);
        let out = self.frame.size()[0] + ELBOW;
        let first = if across < 0. { -out } else { out };
        let sides = [first, -first].map(|across| self.point([across, 0., -ahead]));
        sides.into_iter().map(|[x, _, z]| [x, z]).find(|&at| self.room(land, at, 0.36))
    }

    /// The nearest place beside its hull to somebody `wide` who is inside it.
    fn beside(&self, land: &Land, x: f64, z: f64, wide: f64) -> Option<[f64; 2]> {
        let ([half, _, long], [across, ahead]) = (self.frame.size(), self.local(x, z));
        let out = [(half + wide - across.abs(), true), (long + wide - ahead.abs(), false)];
        let ways = if out[0].0 <= out[1].0 { out } else { [out[1], out[0]] };
        let near = |(_, side): (f64, bool)| {
            let edge = |at: f64, half: f64| if at < 0. { -half - wide } else { half + wide };
            let [x, _, z] =
                self.point(if side { [edge(across, half), 0., -ahead] } else { [across, 0., -edge(ahead, long)] });
            [x, z]
        };
        ways.map(near).into_iter().find(|&at| self.room(land, at, 0.3)).or_else(|| self.aside(land, x, z))
    }

    fn pace(&self) -> f64 {
        hypot(&[self.motion.speed, self.motion.slip])
    }
}

impl Run {
    /// Moves a vehicle on, in two steps as its trial did.
    pub(crate) fn roams(&mut self, id: u32, controls: Controls, hand: bool, dt: f64) {
        // Once wrecked, a falling shell still has to settle on its springs.
        if self.vehicle(id).is_some_and(|car| car.alive() && !car.intact()) {
            return;
        }
        let closure = match self.operation.as_deref() {
            Some(crate::operation::Operation::Conquest(fight)) => fight.road_blockage(self, id),
            _ => None,
        };
        self.roll_hull(id, controls, hand, dt, None, closure);
        if let Some(car) = self.vehicle(id).copied() {
            self.runs_down(car);
        }
    }

    /// Shared suspension, drivetrain and impacts. Field armour has its own running gear and a stabilised gun.
    /// Keep the field gear out of the live vehicle list so the called-vehicle loop never advances it a second time.
    pub(crate) fn roll_hull(
        &mut self,
        id: u32,
        controls: Controls,
        hand: bool,
        dt: f64,
        mut field: Option<&mut Roam>,
        closure: Option<([f64; 2], f64)>,
    ) {
        for step in 0..2 {
            let Some(mut car) = self.vehicle(id).copied() else { return };
            if step == 0
                && car.frame == Frame::Mastiff
                && let Some(roam) = &mut car.roam
            {
                let pilot = car.fielded || self.gunner.is_some_and(|seat| seat.car == id && seat.chair.drives());
                roam.tick_boost(pilot && car.running && car.hp > 0.);
            }
            let heading = car.yaw;
            if let Some(gear) = field.as_deref() {
                car.roam = Some(*gear);
            }
            let knock = car.step(controls, hand, &Ground::about(self, &car).with_closure(closure), dt / 2.);
            if let Some(gear) = field.as_deref_mut() {
                if car.roam.is_some_and(|gear| gear.tipped()) {
                    car.rest(&Ground::about(self, &car));
                }
                if let Some(next) = car.roam.take() {
                    *gear = next;
                }
            } else if car.frame != Frame::Mastiff {
                car.turret.yaw = angle(car.turret.yaw + angle(car.yaw - heading));
            }
            // A collision can bring a wall down on this same hull. Its damage must survive the next substep.
            if let Some(held) = self.car(id) {
                *held = car;
            }
            if let Some(knock) = knock {
                car.roam = field.as_deref().copied().or(car.roam);
                self.knocked(&car, knock);
            }
        }
        if let Some(car) = self.vehicle(id).filter(|car| car.pace() > 1.) {
            self.works.noises.push(([car.x, car.y, car.z], HEARD));
        }
    }

    /// Does something in the turn of everyone aboard a vehicle.
    pub(crate) fn aboard(&mut self, id: u32, act: impl Fn(&mut Self)) {
        for (seat, _) in self.gunners().into_iter().filter(|(_, gunner)| gunner.car == id) {
            self.as_commander(seat, &act);
        }
    }

    fn knocked(&mut self, car: &Vehicle, knock: Knock) {
        let vehicle = Some(car.id);
        let born = self.t;
        let report =
            |what, at, way, on, size| crate::events::Event::Ordnance { what, at, way, on, size, born, vehicle };
        let hard = match knock {
            Knock::Broke { id, at, way: [x, z], speed } => {
                let stuff = self.land.as_ref().map_or("wall", |land| land.field.stuff(id));
                self.ram_land(id, at, [x, z]);
                self.events.push(report("ram", at, [x, 0., z], stuff, speed));
                speed
            }
            Knock::Struck { at, way: [x, z], speed } => {
                self.events.push(report("bump", at, [x, 0., z], "steel", speed));
                if speed > WRECKS {
                    self.pummel(at, RAM);
                }
                speed
            }
            // Its delivery has told of that landing already.
            Knock::Landed { speed } if car.roam.is_some_and(|roam| roam.age() < SETTLES) => speed * 0.6,
            Knock::Landed { speed } => {
                let soft = self.land.as_ref().is_some_and(|land| land.digs(car.x, car.z));
                let on = if soft { "soil" } else { "paving" };
                self.events.push(report("landed", [car.x, car.y, car.z], [0., 1., 0.], on, speed));
                speed * 0.6
            }
        };
        self.aboard(car.id, |run| run.shake = max(run.shake, min(0.76, 0.05 + hard / 26.)));
    }

    /// Whoever is under a hull goes to the side of it, and at speed a creature goes under it.
    pub(crate) fn runs_down(&mut self, car: Vehicle) {
        self.run_contacts(car, false);
    }

    /// Conquest handles friendly and hostile soldiers and squad clearance itself.
    /// Resolve only the third force here, using the same physics and costs.
    pub(crate) fn runs_down_lattice(&mut self, car: Vehicle) {
        self.run_contacts(car, true);
    }

    fn run_contacts(&mut self, car: Vehicle, lattice_only: bool) {
        if !car.intact() {
            return;
        }
        let Some(land) = self.land.take() else { return };
        let (sin, cos) = (libm::sin(car.yaw), libm::cos(car.yaw));
        let (ahead, side) = (car.motion.speed, car.motion.slip);
        let way = [sin * ahead + cos * side, sin * side - cos * ahead];
        let (pace, mut slowed) = (car.pace(), 0.);
        // Breaking through crystalline bodies costs hull as well as speed. Sum this tick's
        // contacts before moving them aside, so one pile-up gives one directional hit.
        let mut load = 0.;
        let mut contact = [0.; 2];
        let mut struck = alloc::vec::Vec::new();
        for (index, foe) in self.host.iter_mut().enumerate() {
            if lattice_only && (foe.march.is_some() || !matches!(foe.kind, Kind::Husk | Kind::Skitter)) {
                continue;
            }
            let there = foe.hp > 0. && foe.t >= 0. && foe.ordeal.gone.is_none() && !foe.phased();
            let overlaps = || {
                let feet = foe.lift + foe.ordeal.up();
                let sill = car.sill([foe.x, foe.z]);
                feet + foe.size() > sill && feet < sill + car.frame.size()[1]
            };
            if !there || matches!(foe.kind, Kind::Bulwark) || !car.covers(foe.x, foe.z, girth(foe.kind)) || !overlaps()
            {
                if foe.crushed_by == Some(car.id) {
                    foe.crushed_by = None;
                }
                continue;
            }
            // The damage flash also belongs to bullets and burns. Only a prior
            // ram by this hull can suppress a second hit during the same contact.
            if pace > RUNS_DOWN && foe.crushed_by != Some(car.id) {
                foe.crushed_by = Some(car.id);
                struck.push(index);
                slowed += COSTS;
                if foe.kind != Kind::Soldier {
                    let weight = mass(foe.kind) * foe.rank.might();
                    load += weight;
                    contact[0] += foe.x * weight;
                    contact[1] += foe.z * weight;
                }
            }
            if foe.kind != Kind::Nest
                && let Some([x, z]) = car.beside(&land, foe.x, foe.z, girth(foe.kind))
            {
                (foe.x, foe.z, foe.lift) = (x, z, land.floor_by(x, z, foe.lift));
            }
        }
        if !lattice_only {
            self.push_squad(&car, |x, z| car.aside(&land, x, z));
        }
        self.land = Some(land);
        if !lattice_only {
            self.with_operation(|operation, run| operation.gives_way(run, &car));
        }
        if struck.is_empty() {
            return;
        }
        if load > 0. {
            let impact = 5. + 3. * unit((pace - RUNS_DOWN) / 9.);
            let eased = if self.hull_story(&car) { 0.45 } else { 1. };
            self.batter_hull(car.id, load * impact * eased, contact.map(|axis| axis / load), false);
        }
        let kept = max(0., 1. - slowed / pace);
        if let Some(car) = self.car(car.id) {
            (car.motion.speed, car.motion.slip) = (ahead * kept, side * kept);
        }
        // For Conquest armour the gunner also steers. A called Panther still
        // attributes a ram to the wheel, never to its separate roof gunner.
        let driver = self
            .gunners()
            .into_iter()
            .find(|(_, gunner)| gunner.car == car.id && (lattice_only || gunner.chair.drives()));
        if driver.is_none() && car.fielded {
            for index in struck {
                self.crushed(index, way, pace, true);
            }
            return;
        }
        let by = driver.map(|(seat, _)| seat).or(car.roam.map(|roam| roam.by)).unwrap_or(self.seat);
        self.as_commander(by, |run| {
            for index in struck {
                run.crushed(index, way, pace, false);
            }
        });
        self.aboard(car.id, |run| run.shake = max(run.shake, 0.12));
    }

    fn crushed(&mut self, index: usize, way: [f64; 2], pace: f64, relief: bool) {
        let foe = &self.host[index];
        let (kind, at) = (foe.kind, [foe.x, foe.lift + 0.5, foe.z]);
        self.happened("crush", at, [way[0], 0., way[1]], "flesh", pace);
        if kind == Kind::Soldier {
            return self.splash_soldier(index, 3., CRUSHES, Source::Local);
        }
        if kind != Kind::Nest {
            let share = (0.55 + 0.03 * pace) / mass(kind);
            self.host[index].ordeal.throw([way[0] * share, 1.2 + 0.16 * pace, way[1] * share], 4.);
        }
        if relief {
            self.faction_hit(index, CRUSHES);
        } else {
            self.pound(index, CRUSHES);
        }
        self.host[index].hurt = max(self.host[index].hurt, 0.16);
    }
}

/// What the hull takes of a blow aimed at a rider. The Panther with supplies has a covered ring in place of a gun.
pub(super) fn plate(car: &Vehicle) -> f64 {
    match car.frame {
        Frame::Panther if car.racked() => 0.52,
        Frame::Panther => 0.6,
        Frame::Meerkat => 0.25,
        Frame::Mastiff => 0.38,
    }
}
