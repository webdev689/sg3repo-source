//! A commander at the gun of a vehicle on open ground, and what the squad's own fire does to an enemy's hull. The
//! chase has a gunner of its own (`pursuit.rs`), who only ever shoots at vehicles on a road.

use super::arms::Arms;
use super::drive::Controls;
use super::seats::{Chair, View};
use super::turret::{REACH, Sights};
use super::{Frame, Vehicle};
use crate::conquest::Reservist;
use crate::events::{Event, Held};
use crate::json::Writer;
use crate::land::{BODY, STEP};
use crate::maths::{clamp, hypot, max, min, unit};
use crate::operation::Operation;
use crate::ordnance::blast::girth;
use crate::parts::{Action, Enemy, HitKind, Trace};
use crate::run::Run;
use crate::sortie::bands::SHOT;
use crate::tables::Gun;
use crate::traversal::{Motion, RADIUS};

/// How far from a vehicle its gun can be taken, metres.
pub(crate) const BOARDS: f64 = 2.4;
/// How far beside the hull whoever gets out stands.
const STEPS_OUT: f64 = 0.75;
/// How far over or under it the ground there may be and still count as its own level.
const LEVEL: f64 = 1.24;
/// A round of a Panther's gun: the health it takes of a soldier, and of a hull.
const ROUND: [f64; 2] = [1.3, 5.];
/// Aim assistance takes whoever is this near the middle of the view, radians.
const ASSIST: f64 = 0.026;
/// How wide a soldier is to a turret's round, metres.
const WIDE: f64 = 0.42;
/// How many of the armory's points one of a hull is, and how many one of a soldier's health is.
const POINTS: f64 = 14.;
pub(crate) const HEALTH: f64 = 100. / 3.;

fn targetable(foe: &Enemy) -> bool {
    foe.hp > 0. && foe.t >= 0. && foe.ordeal.gone.is_none() && !foe.phased()
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Gunner {
    /// The vehicle.
    pub car: u32,
    pub sights: Sights,
    /// On a field vehicle one commander drives the hull and aims the turret independently.
    pub controls: Controls,
    pub handbrake: bool,
    /// Which seat they have, and what it sees by, in one that was called down.
    pub chair: Chair,
    pub view: View,
}

/// What a round meets.
#[derive(Clone, Copy, Debug)]
pub(super) enum Met {
    Nothing,
    Ground,
    Solid,
    Hull(u32),
    Soldier(usize),
    /// One of the second line, who is not yet of the host.
    Section(Reservist),
}

impl Gunner {
    /// Whether their seat has a vehicle's gun.
    pub(crate) fn guns(&self, car: &Vehicle) -> bool {
        self.chair.guns(car)
    }
}

impl Run {
    /// Whether the player could take a vehicle's gun: their hands are free, and nobody has it.
    pub(crate) fn could_man(&self, car: &Vehicle) -> bool {
        let taken = |gunner: &Gunner| gunner.car == car.id;
        car.alive()
            && car.running
            && !car.hostile
            && car.roam.is_none()
            && self.utility_ready()
            && car.gap(self.player.x, self.player.z) < BOARDS
            && (self.player.motion.height - car.y).abs() < 1.8
            && self
                .land
                .as_ref()
                .is_some_and(|land| land.straight_to_door([self.player.x, self.player.z], [car.x, car.z]))
            && !self.gunners().iter().any(|(_, gunner)| taken(gunner))
    }

    /// Every commander at a gun, by seat.
    pub(crate) fn gunners(&self) -> alloc::vec::Vec<(usize, Gunner)> {
        let others = self.squad.iter().flat_map(|squad| squad.commanders());
        let mine = self.gunner.map(|gunner| (self.seat, gunner));
        others.filter_map(|own| Some((own.seat, own.gunner?))).chain(mine).collect()
    }

    /// A soldier loses HP and a hull loses a percentage. Change the readout only when
    /// boarding or leaving, before a wreck can deal its own blow to the soldier.
    pub(super) fn clear_incoming(&mut self) {
        self.incoming.clear();
        self.hurt = 0.;
        self.from = None;
    }

    pub(crate) fn take_gun(&mut self, id: u32) {
        let Some(car) = self.vehicle(id).copied() else { return };
        self.clear_incoming();
        self.cancel_burst();
        self.patch = None;
        self.put_by();
        self.douse();
        self.service.owed = false;
        self.pose(Action::Idle);
        (self.player.vx, self.player.vz, self.sprint, self.aim) = (0., 0., false, 0.);
        self.gunner = Some(Gunner {
            car: id,
            sights: Sights::new(car.frame),
            controls: Controls::default(),
            handbrake: false,
            chair: Chair::Gun,
            view: View::default(),
        });
        self.sit(&car);
        self.player.yaw = car.yaw;
        self.player.pitch = -0.07;
        self.panned("fragDraw", 0.);
    }

    /// The player's body is behind the turret for as long as they have its gun.
    pub(crate) fn sit(&mut self, car: &Vehicle) {
        let [x, y, z] = car.point(car.frame.mount().ring);
        let me = &mut self.player;
        (me.x, me.y, me.z, me.motion) = (x, y + 0.8, z, Motion::standing(y - 0.8));
    }

    /// Out of the vehicle and onto the ground beside it, where there is room.
    pub(crate) fn leave_gun(&mut self) {
        self.leave_at(None);
    }

    /// A commander who has checked a field exit steps onto that exact spot. A wreck can eject
    /// anyone, including those who have no unobstructed exit, through the fallback search.
    pub(crate) fn leave_at(&mut self, exit: Option<[f64; 3]>) {
        let Some(gunner) = self.gunner.take() else { return };
        self.clear_incoming();
        if gunner.chair.drives()
            && let Some(roam) = self.car(gunner.car).and_then(|held| held.roam.as_mut())
        {
            roam.cancel_boost();
        }
        self.pose(Action::Idle);
        self.aim = 0.;
        let Some(car) = self.vehicle(gunner.car).copied() else { return };
        let [x, height, z] = exit.unwrap_or_else(|| self.step_out(&car, gunner.chair));
        let me = &mut self.player;
        (me.x, me.y, me.z, me.motion) = (x, height + 1.61, z, Motion::standing(height));
        (me.vx, me.vz) = (0., 0.);
    }

    /// A voluntary departure from a field vehicle needs a free, reachable step on its own level.
    pub(crate) fn safe_exit(&self, car: &Vehicle, chair: Chair) -> Option<[f64; 3]> {
        let fight = match self.operation.as_deref() {
            Some(Operation::Conquest(fight)) => Some(fight),
            _ => None,
        };
        self.exit_from(car, chair, fight)
    }

    pub(crate) fn exit_from(
        &self,
        car: &Vehicle,
        chair: Chair,
        fight: Option<&crate::conquest::Conquest>,
    ) -> Option<[f64; 3]> {
        let land = self.land.as_ref()?;
        let [half, _, long] = car.frame.size();
        let right = matches!(chair, Chair::Gun | Chair::Right);
        let (aside, behind) = (if right { half + STEPS_OUT } else { -half - STEPS_OUT }, long + STEPS_OUT);
        let spots = [
            [aside, 0.],
            [-aside, 0.],
            [aside, long],
            [-aside, long],
            [0., behind],
            [0., -behind],
            [aside, -long],
            [-aside, -long],
        ];
        let foot = |[across, back]: [f64; 2]| {
            let [x, _, z] = car.point([across, 0., back]);
            [x, max(land.floor_by(x, z, car.y), land.top(x, z, RADIUS, car.y + BODY)), z]
        };
        let out = |bank: bool| {
            let clear = |&[x, y, z]: &[f64; 3]| {
                let ground = land.floor_by(x, z, car.y);
                ground - car.y < LEVEL
                    && y <= max(ground, car.y) + STEP
                    && self.hull_at(x, z, 0.4, y) == 0.
                    && if bank { land.stands_by_door(x, y, z, 0.4) } else { land.stands(x, y, z, 0.4) }
                    && !car.overhangs(land, [x, z])
            };
            if car.fielded {
                return spots.map(foot).into_iter().filter(clear).find(|&[x, y, z]| {
                    let (from, to) = ([car.x, car.z], [x, z]);
                    (y - car.y).abs() < LEVEL
                        && fight.is_none_or(|fight| fight.safe_hatch(self, car, [x, y, z]))
                        && self.vacant(0.5, |by, on| hypot(&[by - x, on - z]))
                        && if bank { land.straight_to_door(from, to) } else { land.straight(from, to, 0.15) }
                });
            }
            // Whoever leaves a called vehicle prefers a clear side on its level to a drop.
            let worse =
                |&[x, y, z]: &[f64; 3]| (!self.vacant(0.5, |by, on| hypot(&[by - x, on - z])), car.y - y >= LEVEL);
            spots.into_iter().take(6).map(foot).filter(clear).min_by_key(worse)
        };
        // A crew steps out where routes go, and on a steep bank or shore only where there is no such place.
        out(false).or_else(|| out(true))
    }

    /// A lost field vehicle ejects its crew even when every door was blocked.
    pub(crate) fn step_out(&self, car: &Vehicle, chair: Chair) -> [f64; 3] {
        if let Some(spot) = self.safe_exit(car, chair) {
            return spot;
        }
        let side = if matches!(chair, Chair::Gun | Chair::Right) { 1. } else { -1. };
        let [half, _, long] = car.frame.size();
        let Some(land) = &self.land else {
            let [x, _, z] = car.point([side * (half + STEPS_OUT), 0., 0.]);
            return [x, self.floor(x, z), z];
        };
        if car.fielded {
            for n in 0..48 {
                let turn = f64::from(n % 16) * core::f64::consts::TAU / 16.;
                let far = long + 0.9 + f64::from(n / 16);
                let [x, _, z] = car.point([side * far * libm::cos(turn), 0., far * libm::sin(turn)]);
                let y = land.floor_by(x, z, car.y);
                if !car.overhangs(land, [x, z])
                    && land.stands(x, y, z, 0.4)
                    && self.hull_at(x, z, 0.4, y) == 0.
                    && self.vacant(0.5, |by, on| hypot(&[by - x, on - z]))
                {
                    return [x, y, z];
                }
            }
        }
        [car.x, max(land.floor_by(car.x, car.z, car.y), land.top(car.x, car.z, RADIUS, car.y + BODY)), car.z]
    }

    /// A tick at the gun, in place of all that a soldier on foot does. The crosshair is the camera's middle, so the gun
    /// is laid on the first thing there, and a round goes where the barrel truly points.
    pub(crate) fn man(&mut self, held: &Held, dt: f64) {
        if self.riding() {
            return self.rides(held, dt);
        }
        let Some(mut gunner) = self.gunner.take() else { return };
        self.look_about(held, dt);
        gunner.controls = Controls {
            throttle: clamp(held.z, -1., 1.),
            steer: clamp(held.x, -1., 1.),
            brake: held.brake || held.interact,
        };
        gunner.handbrake = held.sprint;
        let Some(car) = self.vehicle(gunner.car).filter(|car| car.alive()).copied() else {
            self.gunner = Some(gunner);
            return;
        };
        self.sit(&car);
        let [start, way] = gunner.sights.line(self, &car);
        gunner.sights.marked = None;
        let (far, met) = self.meets(&car, start, way, REACH);
        let mut aim: [f64; 3] = core::array::from_fn(|i| start[i] + way[i] * far);
        match met {
            Met::Hull(id) if self.vehicle(id).is_some_and(|car| car.hostile && car.alive()) => {
                gunner.sights.marked = Some(id);
            }
            Met::Soldier(index) => gunner.sights.marked = Some(self.host[index].id),
            _ if self.options.assist => {
                if let Some((id, middle)) = self.near_middle(gunner.sights.eye, way) {
                    (gunner.sights.marked, aim) = (Some(id), middle);
                }
            }
            _ => {}
        }
        gunner.sights.target = aim;
        let ballistic = matches!(car.arms(), Some(Arms::Autocannon | Arms::Launcher));
        let mut hot = false;
        if let Some(car) = self.car(gunner.car) {
            car.cycle(dt);
            if ballistic {
                car.lay(aim, dt);
            } else if !car.racked() {
                car.aim(aim, dt);
            }
            hot = car.turret.locked;
        }
        let rolling = matches!(self.operation.as_deref(), Some(Operation::Conquest(fight)) if fight.rolling(car.id));
        let shot = if held.fire && !rolling && gunner.guns(&car) { self.pull(gunner.car) } else { None };
        let fired = shot.map(|car| (car, car.turret.locked && !hot));
        self.gunner = Some(gunner);
        match fired {
            Some((car, hot)) if car.frame == Frame::Panther => {
                self.turret_shot(&car, car.gun().1, REACH);
                if hot {
                    self.sound("turretHot");
                }
            }
            Some((car, _)) if ballistic => self.shell(&car),
            Some((car, _)) => {
                self.recoil = 1.;
                self.shake = max(self.shake, 0.3);
                let (from, to) = self.field_round(&car);
                let seat = self.seat;
                self.with_operation(|operation, run| {
                    if let Operation::Conquest(conquest) = operation {
                        conquest.lob(run, car.id, from, to, Some(seat));
                    }
                });
            }
            None => {}
        }
    }

    /// The field crew's shot runs from the muzzle to the first obstruction. Use that same segment
    /// for the commander's sight, including while the gun is still traversing.
    fn field_round(&self, car: &Vehicle) -> ([f64; 3], [f64; 3]) {
        let (from, way) = (car.muzzle(), car.gun().1);
        let far = self.meets(car, from, way, REACH).0;
        (from, core::array::from_fn(|i| from[i] + way[i] * far))
    }

    /// The first thing a round from a vehicle meets, and how far off.
    pub(super) fn meets(&self, mine: &Vehicle, from: [f64; 3], way: [f64; 3], reach: f64) -> (f64, Met) {
        let mut best = (reach, Met::Nothing);
        if let Some(land) = self.land.as_deref() {
            let ground = self.land_reach(land, from, way, reach);
            if ground < best.0 {
                best = (ground, Met::Ground);
            }
            if let Some((_, far)) = land.field.nearest(from, way, best.0) {
                best = (far, Met::Solid);
            }
            if let Some((_, far)) = self.barrier_hit(from, way, best.0) {
                best = (far, Met::Solid);
            }
        }
        if let Some((at, id)) = self.first_hull(Some(mine.id), from, way, best.0) {
            best = (at, Met::Hull(id));
        }
        for (index, foe) in self.host.iter().enumerate().filter(|(_, foe)| targetable(foe)) {
            if let Some(gait) = foe.gait {
                if let Some(hit) = self.guard_line(foe, gait, from, way, 1.35)
                    && hit.dist < best.0
                {
                    best = (hit.dist, Met::Soldier(index));
                }
                continue;
            }
            // Where the round is as it goes past him.
            let flat = max(1e-6, way[0] * way[0] + way[2] * way[2]);
            let past = ((foe.x - from[0]) * way[0] + (foe.z - from[2]) * way[2]) / flat;
            let [x, y, z]: [f64; 3] = core::array::from_fn(|i| from[i] + way[i] * past);
            let off = hypot(&[x - foe.x, z - foe.z]);
            if past <= 0. || past >= best.0 || off >= max(WIDE, girth(foe.kind)) {
                continue;
            }
            let high = y - self.soles(foe) - foe.ordeal.up();
            if (0.0..foe.size()).contains(&high) {
                best = (past, Met::Soldier(index));
            }
        }
        if let Some((man, far)) = self.reserve_on(from, way, best.0) {
            best = (far, Met::Section(man));
        }
        best
    }

    /// Whoever of the enemy's is nearest the middle of the view, if aim assistance would take them.
    pub(super) fn near_middle(&self, eye: [f64; 3], look: [f64; 3]) -> Option<(u32, [f64; 3])> {
        let land = self.land.as_deref()?;
        let cars = self.vehicles.iter().filter(|car| car.hostile && car.alive());
        let hulls = cars.map(|car| (car.id, [car.x, car.y + car.frame.size()[1] * 0.62, car.z]));
        let soldiers = self.host.iter().filter(|foe| targetable(foe));
        let all = hulls
            .chain(soldiers.map(|foe| (foe.id, [foe.x, self.soles(foe) + foe.ordeal.up() + foe.size() * 0.55, foe.z])));
        let mut best = (ASSIST, None);
        for (id, middle) in all {
            let line: [f64; 3] = core::array::from_fn(|i| middle[i] - eye[i]);
            let far = max(0.1, hypot(&line));
            let off = libm::acos(clamp((0..3).map(|i| line[i] * look[i]).sum::<f64>() / far, -1., 1.));
            if far < REACH && off < best.0 && land.sees(&self.damage, eye, middle) {
                best = (off, Some((id, middle)));
            }
        }
        best.1
    }

    /// A round of the Panther's gun, along `way`.
    pub(super) fn turret_shot(&mut self, car: &Vehicle, way: [f64; 3], reach: f64) {
        self.sound("turretShot");
        self.recoil = min(1., self.recoil + 0.34);
        if car.roam.is_some() {
            // It is heard as far as a rifle.
            self.works.noises.push((car.muzzle(), SHOT));
        }
        self.trace = Some(self.roof_round(car, way, reach));
    }

    /// A relief crew on the same gun, without a trigger in the squad.
    pub(crate) fn relief_roof(&mut self, car: &Vehicle) {
        self.works.noises.push((car.muzzle(), SHOT));
        self.sound_at("turretShot", car.x, car.z);
        self.roof_hit(car, car.gun().1, super::seats::CARRIES, true);
    }

    pub(crate) fn roof_round(&mut self, car: &Vehicle, way: [f64; 3], reach: f64) -> Trace {
        self.roof_hit(car, way, reach, false)
    }

    /// What comes of such a round, whoever fired it, and where it went.
    fn roof_hit(&mut self, car: &Vehicle, way: [f64; 3], reach: f64, relief: bool) -> Trace {
        let from = car.muzzle();
        let (far, met) = self.meets(car, from, way, reach);
        let at: [f64; 3] = core::array::from_fn(|i| from[i] + way[i] * far);
        if let Some(car) = self.car(car.id) {
            car.turret.mark = at;
        }
        let [x, y, z] = at;
        let trace = Trace {
            x,
            y,
            z,
            born: self.t,
            beam: false,
            kind: Gun::Gatling,
            impact: !matches!(met, Met::Nothing),
            organic: matches!(met, Met::Soldier(_) | Met::Section(_)),
        };
        if self.guessed() {
            return trace;
        }
        let met = if let Met::Section(man) = met { Met::Soldier(self.commit_reservist(man)) } else { met };
        match met {
            Met::Nothing | Met::Section(_) => {}
            Met::Ground => self.burst(at, "#c7a884", 5, 3.),
            Met::Solid => {
                self.shoot_cover(from, way, far + 0.05, 2);
            }
            Met::Hull(id) if relief => {
                if self.vehicle(id).is_some_and(|hit| hit.intact() && hit.hostile) {
                    self.batter_hull(id, ROUND[1], [x, z], true);
                }
            }
            Met::Hull(id) => {
                self.hit_hull(id, ROUND[1], at, true);
            }
            Met::Soldier(index) if relief => {
                if self.host[index].kind == crate::tables::Kind::Soldier {
                    self.struck_by_army(self.host[index].id, ROUND[0], &["cross", "back"], at);
                } else {
                    self.faction_hit(index, ROUND[0]);
                }
                self.happened("roundFlesh", at, way, "flesh", 0.);
            }
            Met::Soldier(index) if self.host[index].kind == crate::tables::Kind::Bulwark => {
                self.guard_round(index, at, way, ROUND[0]);
            }
            Met::Soldier(index) => {
                if !self.mates_doing() {
                    (self.hit, self.hit_kind) = (1., HitKind::Hit);
                }
                self.bullet_hit(index, Gun::Gatling, ROUND[0], None, at);
            }
        }
        trace
    }

    /// The player hits a vehicle, of whose hull they take this much, or what its armour lets in of it. False where it
    /// is none of the enemy's, or done for.
    pub(crate) fn hit_hull(&mut self, id: u32, amount: f64, at: [f64; 3], shuts: bool) -> bool {
        let now = self.t;
        let Some(car) = self.car(id).filter(|car| car.hostile && car.alive() && car.hp > 0.) else { return false };
        let share = if shuts { car.plate } else { 1. };
        let before = car.hp;
        car.hp = max(0., car.hp - amount * share);
        car.struck = Some(now);
        car.hit_from = car.local(at[0], at[2]);
        if let Some(gear) = &mut car.roam {
            gear.condition.shot(car.hit_from, car.frame, (before - car.hp) / car.full);
        }
        let (loss, dead, tank) = (before - car.hp, car.hp <= 0., car.frame == Frame::Meerkat);
        let guard = share < 0.5;
        self.burst(at, if guard { "#c9d4dc" } else { "#ffb45a" }, if guard { 3 } else { 6 }, 3.4);
        self.enemy_sound(if guard { "hullGuard" } else { "hullHit" }, at[0], at[2]);
        if self.mates_doing() {
            return true;
        }
        self.hit = 1.;
        self.hit_kind = if dead {
            HitKind::Kill
        } else if guard {
            HitKind::Guard
        } else {
            HitKind::Hit
        };
        if dead {
            self.kills += 1;
            self.unconfirmed_kills += 1;
        }
        let result = if dead {
            "kill"
        } else if tank && !guard {
            "weak"
        } else {
            "hit"
        };
        let [x, y, z] = at;
        self.events.push(Event::Damage { id, born: now, x, y, z, amount: loss * POINTS, result });
        true
    }

    /// Use the exact hull the shot met, including when the hit lay beyond an empty tracer's reach.
    pub(crate) fn shoot_hull(&mut self, id: u32, points: f64, at: [f64; 3]) -> bool {
        self.hit_hull(id, points / POINTS, at, true)
    }

    /// A vehicle within `far` metres of a place along a line.
    pub(crate) fn hull_on(&self, from: [f64; 3], way: [f64; 3], far: f64) -> Option<u32> {
        self.first_hull(None, from, way, far).map(|(_, id)| id)
    }

    /// A blast of the player's: what it takes of each of the enemy's hulls at its middle, less the further off.
    pub(crate) fn blast_hulls(&mut self, burst: [f64; 3], reach: f64, most: f64) {
        for index in 0..self.vehicles.len() {
            let car = &self.vehicles[index];
            let gap = car.blast_gap(burst);
            let (id, at) = (car.id, [car.x, car.y + 1.4, car.z]);
            if gap < reach {
                self.hit_hull(id, most * (1. - 0.7 * unit(gap / reach)), at, false);
            }
        }
    }

    pub(crate) fn write_gunner(&self, out: &mut Writer<'_>) {
        if let Some(gunner) = &self.gunner {
            out.open("ride", "{");
            out.whole("id", gunner.car);
            match self.vehicle(gunner.car).filter(|car| car.roam.is_some()) {
                Some(car) => self.write_seat(out, gunner, car),
                None => gunner.sights.write(out),
            }
            if let Some(car) = self.vehicle(gunner.car).filter(|car| gunner.guns(car)) {
                if car.roam.is_none() && car.frame != Frame::Panther {
                    if matches!(car.arms(), Some(Arms::Autocannon | Arms::Launcher)) {
                        if let Some(hit) = self.falls_on(car) {
                            out.list("falls", &hit);
                        }
                    } else {
                        out.list("falls", &self.field_round(car).1);
                    }
                }
                out.list("rounds", &car.rounds().map(f64::from));
            }
            out.close("}");
        }
        let seated: alloc::vec::Vec<f64> = self
            .gunners()
            .iter()
            .filter(|(_, gunner)| self.vehicle(gunner.car).is_some_and(|car| car.roam.is_some()))
            .filter_map(|&(seat, _)| self.pad(seat))
            .chain(self.riders().map(|(pad, ..)| pad))
            .map(f64::from)
            .collect();
        if !seated.is_empty() {
            out.list("seated", &seated);
        }
    }
}
