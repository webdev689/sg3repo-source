//! Mobile relief in the Lattice regions. A vehicle belongs to one finite crew. It keeps its stock,
//! damage and position whether the commander is in the driver's seat, watching from a roof or far away.
//! These vehicles are already on the ground when the squad deploys. They never occupy an ordnance slot.

#[path = "relief_orders.rs"]
mod orders;
use super::loadout::variant;
use super::pilot::PARK;
use super::route::Drives;
use super::{BURNS, Crew, Driver, Duty, Fall, Frame, Mark, Run, Side, Vehicle, apart};
use crate::conquest::crew::{BEAT, KEEPS, LOOKS, RELOAD, REST, sight};
use crate::json::Writer;
use crate::land::Land;
use crate::maths::max;
use crate::parts::{Enemy, Status};
use crate::tables::{Gun, Kind};
use crate::vehicle::arms::{Arms, Trigger};
use crate::vehicle::crash::Ground;
use crate::vehicle::driver::ELBOW;
use alloc::vec::Vec;
use core::f64::consts::TAU;
use orders::{Order, Watch};

/// A disabled vehicle needs at least this share of its hull to turn its engine over once.
const RESTART: f64 = 0.5;

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct MotorPool {
    teams: Vec<Team>,
    serial: u32,
    roads: Vec<([f64; 2], Drives)>,
}

#[derive(Clone, Debug, PartialEq)]
struct Team {
    crew: Crew,
    watch: Watch,
    disabled: bool,
    /// A recoverable hull never replaces a loss. Keep its identity even while awaiting repairs.
    salvage: bool,
    /// One distress call when an autonomous crew has to abandon its vehicle.
    distress: bool,
    /// The previous target and when this crew last had direct sight.
    contact: Option<([f64; 2], f64)>,
    /// Broken contact or leaving a seat must cut a burst short.
    occupied: bool,
}

impl MotorPool {
    /// The roads to a mission's places lead round cliffs and compounds.
    pub(crate) fn with_roads(land: &Land, places: impl Iterator<Item = [f64; 2]> + Clone) -> Self {
        Self { serial: 0, teams: Vec::new(), roads: places.clone().zip(Drives::all(land, places)).collect() }
    }

    /// The same survey issues the same guns, regardless of the order of other random draws.
    pub(crate) fn issued(mut self, serial: u32) -> Self {
        self.serial = serial;
        self
    }

    /// A relief crew yields its whole cabin during a squad handoff. A stranded
    /// or disabled vehicle has no autonomous crew at its controls.
    pub(crate) fn seats(&self, run: &Run, car: &Vehicle) -> u32 {
        self.teams
            .iter()
            .find(|team| team.crew.id == car.id && !team.disabled)
            .map_or(0, |team| team.crew.seats(run, car))
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>, run: &Run) {
        out.open("crews", "[");
        for team in &self.teams {
            let crew = &team.crew;
            let Some(car) = run.vehicle(crew.id) else { continue };
            out.open("", "{");
            out.whole("id", crew.id);
            if !team.disabled && !orders::occupied(run, car.id) && car.intact() {
                team.watch.write(out, car);
            }
            out.text("duty", crew.duty.name());
            out.number("age", crew.age);
            out.number("charge", crew.charge(car.fitted()));
            out.list("tracer", &car.turret.mark);
            match run.gunners_pad(crew.id) {
                Some(pad) => out.whole("pad", pad),
                None => out.null("pad"),
            }
            out.close("}");
        }
        out.close("]");
    }

    pub(crate) fn disabled(&mut self, run: &Run) -> Option<u32> {
        for team in &mut self.teams {
            if core::mem::take(&mut team.distress)
                && team.disabled
                && run.vehicle(team.crew.id).is_some_and(|car| car.alive() && car.hp > 0.)
            {
                return Some(team.crew.id);
            }
        }
        None
    }

    /// A foot section steps clear of an approaching driver. Use the same clearance for a called
    /// vehicle and a relief crew. A newly landed hull may need an immediate free side or end.
    pub(crate) fn clear_line(&self, run: &Run, line: &mut [Enemy], dt: f64) {
        let Some(land) = run.land.as_deref() else { return };
        for car in &run.vehicles {
            let [half, _, long] = car.frame.size();
            for man in line.iter_mut().filter(|man| man.hp > 0.) {
                // On another floor than it: neither level with it, nor on the slope that it drives along.
                if ![[car.x, car.z], [man.x, man.z]].into_iter().any(|at| car.meets(at, man.lift)) {
                    continue;
                }
                let [across, ahead] = car.local(man.x, man.z);
                let fallback = car.covers(man.x, man.z, ELBOW);
                let speed = car.motion.speed;
                if !fallback
                    && (speed * ahead <= 0.
                        || ahead.abs() > long + speed.abs() * 0.6
                        || across.abs() > half + ELBOW + 0.4)
                {
                    continue;
                }
                let side = if across < 0. { -1. } else { 1. };
                let end = if ahead < 0. { -1. } else { 1. };
                let width = (half + ELBOW + 0.45) * side;
                let length = (long + ELBOW + 0.1) * end;
                let choices = [[width, ahead], [across, length], [-width, ahead]];
                for [left, front] in choices {
                    let [x, _, z] = car.point([left, 0., -front]);
                    let lift = land.height(x, z);
                    if (man.lift - lift).abs() > 0.65
                        || land.past(x, z).is_some()
                        || !land.free(x, z, 0.4)
                        || !land.straight([man.x, man.z], [x, z], 0.35)
                        || !super::Conquest::off_hulls(run, [x, z])
                    {
                        continue;
                    }
                    let share = if fallback {
                        1.
                    } else {
                        crate::maths::min(1., dt * 5.2 / max(0.01, apart([man.x, man.z], [x, z])))
                    };
                    man.x += (x - man.x) * share;
                    man.z += (z - man.z) * share;
                    man.lift = land.height(man.x, man.z);
                    break;
                }
            }
        }
    }

    pub(crate) fn active(&self) -> bool {
        !self.teams.is_empty()
    }

    pub(crate) fn pos(&self, run: &Run, id: u32) -> Option<[f64; 2]> {
        let car = run.vehicle(id)?;
        (car.fielded && car.alive() && car.hp > 0. && self.teams.iter().any(|team| team.crew.id == id))
            .then_some([car.x, car.z])
    }

    pub(crate) fn recovered(&self, run: &Run, id: u32) -> bool {
        self.teams.iter().any(|team| team.crew.id == id && team.salvage && !team.disabled)
            && self.pos(run, id).is_some()
    }

    /// A field repair gets the crew moving again, preserving the rest of its damage and ammunition.
    pub(crate) fn restart(&mut self, run: &mut Run, id: u32) -> bool {
        let Some(team) = self.teams.iter_mut().find(|team| team.crew.id == id && team.disabled) else { return false };
        let Some(car) = run.car(id).filter(|car| car.fielded && car.alive() && car.hp > 0.) else { return false };
        car.hp = max(car.hp, car.full * RESTART);
        team.wake(run, id);
        true
    }

    /// Empty space for the full hull, a drivable departure, no civilian or squad position under it.
    /// Never teleport a stuck crew to this test position after the initial deployment.
    pub(crate) fn deploy(
        &mut self,
        run: &mut Run,
        frame: Frame,
        colour: Gun,
        [origin, goal]: [[f64; 2]; 2],
        clear_post: impl Fn([f64; 2]) -> bool,
        stranded: bool,
    ) -> Option<u32> {
        // Always arm the first active escort. A recovered truck or one behind a walker may carry supplies.
        let arms = if frame == Frame::Panther && !stranded && self.teams.is_empty() {
            frame.standard()
        } else {
            variant(frame, self.serial)
        };
        // A clear apron can be on the wrong side of a wall. Keep the first
        // safe fallback for mobile goals with no baked road or a newly opened gate.
        let road = self.roads.iter().find(|(at, _)| apart(*at, goal) < 1.).map(|(_, roads)| roads.of(frame));
        let mut pad = None;
        // A site's apron may have a pile of supply crates or a newly fallen wall on it.
        'search: for radius in [0., 6., 12., 18., 24.] {
            for step in 0..if radius == 0. { 1 } else { 12 } {
                let (sin, cos) = libm::sincos(TAU * f64::from(step) / 12.);
                let spot = [origin[0] + radius * sin, origin[1] - radius * cos];
                if !clear_post(spot)
                    || !run.vacant(5., |x, z| apart(spot, [x, z]))
                    || run.host.iter().any(|foe| foe.hp > 0. && apart(spot, [foe.x, foe.z]) < 5.)
                    || run.vehicles.iter().any(|other| other.gap(spot[0], spot[1]) < 5.)
                {
                    continue;
                }
                let connected =
                    road.is_none_or(|way| run.land.as_ref().is_some_and(|land| land.by_drive(way, spot).is_finite()));
                if !connected && pad.is_some() {
                    continue;
                }
                let heading = libm::atan2(goal[0] - spot[0], spot[1] - goal[1]);
                for turn in [0., 0.125, -0.125, 0.25, -0.25, 0.5] {
                    let fall = Fall { arms, side: Side::Ours, spot, yaw: heading + turn * TAU, at: run.t };
                    if fall.clear(run) && fall.departure(run) {
                        pad = Some(fall);
                        if connected {
                            break 'search;
                        }
                        break;
                    }
                }
            }
        }
        let fall = pad?;
        let mut car = fall.car(run);
        car.rest(&Ground::about(run, &car));
        car.fielded = true;
        car.side = Some(colour);
        car.running = !stranded;
        if stranded {
            car.hp = car.full * 0.25;
            car.roam.as_mut()?.condition.shot([0., 1.], frame, 0.45);
        }
        run.n += 1;
        car.id = run.n;
        self.teams.push(Team::new(&car, run.t, stranded));
        run.vehicles.push(car);
        Some(car.id)
    }

    /// Wrecks have their own retirement, independent of a commander's called vehicle or a new beacon.
    pub(crate) fn tick(&mut self, run: &mut Run, dt: f64, quiet: bool) {
        self.teams.retain_mut(|team| {
            let id = team.crew.id;
            let Some(car) = run.vehicle(id).copied() else { return false };
            if let Some(born) = car.wrecked {
                if run.t - born > BURNS {
                    run.vehicles.retain(|vehicle| vehicle.id != id);
                    run.burst([car.x, car.y + 0.8, car.z], "#8b8f96", 18, 3.);
                    return false;
                }
                if car.roam.is_some_and(|gear| !gear.lies()) {
                    run.roll_hull(id, PARK, false, dt, None, None);
                }
                return true;
            }
            if car.hp > 0. {
                let goal = team.watch.destination().unwrap_or([car.x, car.z]);
                let road = self
                    .roads
                    .iter()
                    .filter(|(at, _)| apart(*at, goal) < 30.)
                    .min_by(|(a, _), (b, _)| apart(*a, goal).total_cmp(&apart(*b, goal)))
                    .map(|(_, road)| road);
                let local_quiet = quiet && run.nearest(car.x, car.z) < 96.;
                team.step(run, &car, dt, goal, road, local_quiet);
            }
            if let Some(car) = run.vehicle(id).filter(|car| car.alive() && car.hp <= 0.).copied() {
                run.lose_vehicle(&car);
            }
            true
        });
    }
}

impl Team {
    fn new(car: &Vehicle, now: f64, stranded: bool) -> Self {
        let crew = Crew {
            id: car.id,
            side: Side::Ours,
            gear: None,
            hull: car.hp,
            bearing: 0.,
            driver: Driver::default(),
            duty: Duty::Hold,
            age: 0.,
            cool: 1.5,
            looks: 0.,
            rounds: 0,
            mark: None,
            aim: car.point([0., 2.4, -40.]),
            since: now,
            empty: None,
            out: false,
            abandoned: None,
            handoff: 0.,
        };
        Self {
            crew,
            watch: Watch::new([car.x, car.z]),
            disabled: stranded,
            salvage: stranded,
            distress: false,
            contact: None,
            occupied: false,
        }
    }

    fn wake(&mut self, run: &mut Run, id: u32) {
        let Some(car) = run.car(id) else { return };
        car.running = true;
        let (x, z) = (car.x, car.z);
        self.disabled = false;
        self.distress = false;
        self.crew.since = run.t;
        if apart(self.watch.home, [x, z]) > 25. {
            self.recall();
        }
        run.sound_at("tankWake", x, z);
    }

    fn step(&mut self, run: &mut Run, car: &Vehicle, dt: f64, goal: [f64; 2], road: Option<&Drives>, quiet: bool) {
        let id = car.id;
        if self.disabled && car.hp >= car.full * RESTART {
            self.wake(run, id);
        }
        // The player input loop has already moved every piloted hull, and any crewed weapons it owns.
        // Squad riders keep their seats for a nearby commander changing seats. Their roof gun
        // still fires during that handoff, so the escort crew must wait for them to dismount too.
        let operators = run.gunners();
        let occupied = operators.iter().any(|(_, seat)| seat.car == id) || run.riders().any(|(_, car, _)| car == id);
        if self.occupied != occupied {
            self.occupied = occupied;
            if !occupied && matches!(self.watch.order, Order::Park) && apart(self.watch.home, [car.x, car.z]) > 25. {
                self.recall();
            }
            self.crew.driver = Driver::default();
            self.crew.since = run.t;
            self.cease();
            self.contact = None;
        }
        if occupied {
            if !operators.iter().any(|(_, seat)| seat.car == id && seat.chair.drives()) {
                run.roams(id, PARK, false, dt);
            }
            if !operators.iter().any(|(_, seat)| seat.car == id && seat.guns(car))
                && let Some(held) = run.car(id)
            {
                held.cycle(dt);
            }
            return;
        }

        if !self.disabled && car.hp < car.full * 0.18 {
            self.disabled = true;
            self.distress = true;
            self.issue(Order::Park, [car.x, car.z]);
            self.cease();
            self.contact = None;
            if let Some(held) = run.car(id) {
                held.running = false;
            }
        }
        let braked = self.disabled || run.t - self.crew.since < 1.25 || self.pauses(run, car);
        self.crew.driver.finite = true;
        let orders = if braked { PARK } else { self.crew.relief_orders(run, car, dt, goal, road) };
        if self.crew.driver.failed {
            self.failed(run.t, [car.x, car.z]);
        }
        let sprint = car.frame == Frame::Mastiff
            && !orders.brake
            && self.crew.mark.is_none()
            && apart([car.x, car.z], goal) > 50.;
        run.roams(id, orders, sprint, dt);
        let Some(now) = run.vehicle(id).filter(|car| car.alive() && car.hp > 0.).copied() else { return };
        if now.roam.is_some_and(|gear| gear.tumbles()) {
            self.cease();
        } else if !self.disabled {
            let local = self.watch.destination().is_none();
            if now.frame == Frame::Meerkat && now.motion.speed.abs() > 0.35 {
                self.cease();
            } else {
                self.engage(run, &now, dt, quiet || local);
                self.watch_road(run, dt);
            }
        }
    }

    fn cease(&mut self) {
        self.crew.mark = None;
        self.crew.cool = 0.7;
        self.crew.turn(Duty::Hold);
    }

    /// The whole aiming and firing chain belongs to the real gun. If the mark ducks behind a wall or
    /// a nearby commander moves into the blast zone, release the trigger, even midway through a burst.
    fn engage(&mut self, run: &mut Run, car: &Vehicle, dt: f64, quiet: bool) {
        let Some(held) = run.car(car.id) else { return };
        held.cycle(dt);
        let arms = held.fitted();
        if arms == Arms::Rack || held.rounds()[0] == 0 || held.turret.locked {
            self.cease();
            return;
        }
        let crew = &mut self.crew;
        crew.age += dt;
        crew.cool -= dt;
        crew.looks -= dt;
        if crew.looks <= 0. && crew.duty == Duty::Hold {
            crew.looks = LOOKS;
            let found = self.find(run, car, quiet);
            self.crew.mark = found.map(Mark::Soldier);
        }
        let Some(Mark::Soldier(id)) = self.crew.mark else { return };
        let Some((index, _)) = run.host.iter().enumerate().find(|(_, foe)| foe.id == id) else {
            return self.cease();
        };
        let Some(target) = sightline(run, car, index, quiet) else { return self.cease() };
        let crew = &mut self.crew;
        self.contact = Some(([target[0], target[2]], run.t));
        crew.aim = target;
        let now = run.t;
        let Some(held) = run.car(car.id) else { return };
        let cannon = matches!(arms, Arms::Cannon | Arms::Siege);
        let roof = arms == Arms::Roof;
        let aligned = if roof {
            held.swings(target, dt) < 0.04
        } else {
            held.lay(target, dt);
            held.aligned(target)
        };
        match crew.duty {
            Duty::Hold if crew.cool <= 0. && aligned => {
                crew.turn(Duty::Warn);
                run.sound_at(if cannon { "tankLay" } else { "raiderLay" }, car.x, car.z);
            }
            Duty::Warn if crew.age >= arms.warning() => {
                crew.turn(Duty::Fire);
                crew.rounds = 0;
            }
            Duty::Fire if crew.age > 1.4 => self.cease(),
            Duty::Fire if aligned && (!roof || crew.age >= f64::from(crew.rounds) * BEAT) && held.fire(now) => {
                held.turret.spent += 1;
                crew.rounds += 1;
                let fired = *held;
                if roof {
                    run.relief_roof(&fired);
                } else {
                    run.launch_round(&fired, Trigger::Relief, None);
                }
                if crew.rounds >= arms.burst() {
                    crew.turn(Duty::Hold);
                    crew.cool = if roof {
                        REST
                    } else if cannon {
                        RELOAD
                    } else {
                        1.4
                    };
                }
            }
            _ => {}
        }
    }

    /// Prefer an exposed Flicker, then a creature closing on the defended group. Do not use an unseen
    /// guard or a nest in another room as a marker. Ties keep the original spawn order.
    fn find(&self, run: &Run, car: &Vehicle, quiet: bool) -> Option<u32> {
        let mut best = None;
        let mut score = f64::INFINITY;
        for (index, foe) in run.host.iter().enumerate() {
            let near = apart([car.x, car.z], [foe.x, foe.z]);
            let stays = self.crew.mark == Some(Mark::Soldier(foe.id));
            let danger = if foe.flicker.is_some() {
                0.55
            } else if foe.kind == Kind::Skitter && car.frame == Frame::Panther {
                0.74
            } else {
                1.
            };
            let cost = near * danger * if stays { KEEPS } else { 1. };
            if cost < score && sightline(run, car, index, quiet).is_some() {
                best = Some(foe.id);
                score = cost;
            }
        }
        best
    }
}

fn sightline(run: &Run, car: &Vehicle, index: usize, quiet: bool) -> Option<[f64; 3]> {
    let foe = &run.host[index];
    if !matches!(foe.kind, Kind::Skitter | Kind::Husk)
        || foe.hp <= 0.
        || foe.t < 0.
        || foe.phased()
        || foe.ordeal.gone.is_some()
    {
        return None;
    }
    let at = [foe.x, foe.z];
    let range = apart([car.x, car.z], at);
    let splash = car.fitted().splash();
    if range > if quiet { 12. } else { sight(car.frame) }
        || splash > 0. && (range < 12. || !run.vacant(splash + 2.5, |x, z| apart(at, [x, z])))
    {
        return None;
    }
    let to = [foe.x, run.footing_of(index) + foe.ordeal.up() + foe.size() * 0.55, foe.z];
    if !car.ranges(to)
        || splash > 0.
            && run.vehicles.iter().any(|ally| !ally.hostile && ally.intact() && ally.blast_gap(to) < splash + 1.)
    {
        return None;
    }
    let eye = car.gun().0;
    let line = core::array::from_fn(|i| to[i] - eye[i]);
    let blocked = run.vehicles.iter().any(|other| other.id != car.id && other.intercept(eye, line, 1.).is_some());
    (!blocked && run.land.as_deref()?.sees(&run.damage, eye, to)).then_some(to)
}

impl Run {
    /// Consume the attacker's turn only once it has committed to this hull. A pilot has the
    /// entire windup to move clear. The same claw cannot strike a passing soldier on a miss.
    pub(crate) fn bite_vehicle(&mut self, foe: &mut Enemy, id: u32) -> bool {
        let Some(car) = self.vehicle(id).filter(|car| car.fielded && car.alive() && car.hp > 0.) else {
            return false;
        };
        let bug = foe.kind == Kind::Skitter;
        let from = [foe.x, self.soles(foe) + foe.ordeal.up() + 0.8, foe.z];
        let close = car.gap(foe.x, foe.z) < if bug { 1.2 } else { 1.65 }
            && (from[1] - car.y - 0.8).abs() < if bug { 0.75 } else { 1.3 };
        if foe.status == Status::Attack {
            if !foe.dealt && foe.age >= 0.36 {
                foe.dealt = true;
                if close
                    && car.motion.speed.abs() < 3.
                    && self
                        .land
                        .as_deref()
                        .is_some_and(|land| land.sees(&self.damage, from, [car.x, car.y + 1., car.z]))
                {
                    self.batter_hull(id, foe.claw_force(), [from[0], from[2]], false);
                }
            }
            if foe.age >= 0.64 {
                (foe.status, foe.age, foe.cool) = (Status::Idle, 0., if bug { 0.76 } else { 1.1 });
            }
            return true;
        }
        if !close {
            return false;
        }
        let next = if foe.cool <= 0. { Status::Attack } else { Status::Idle };
        if foe.status != next {
            (foe.status, foe.age, foe.dealt) = (next, 0., false);
        }
        true
    }
}

#[path = "relief_escort.rs"]
mod escort;
pub(crate) use escort::Escort;

#[cfg(test)]
#[path = "relief_tests.rs"]
mod tests;
