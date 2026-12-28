//! Who has a vehicle's gun where no commander does, and the shells of the tanks. A Panther warns, then fires a burst
//! whose aim is slower than a soldier who runs. A Meerkat stands and lays its gun, holds it still for the last of that,
//! and fires where whoever it is after was; then its breech is open to load. The squad gets the whole warning.

use super::armour::Crew;
use super::{Conquest, Side, apart};
use crate::destruction::collapse::CANNON;
use crate::json::Writer;
use crate::land::Land;
use crate::maths::{clamp, hypot, max, min, unit};
use crate::parts::{Enemy, HitKind, Stain};
use crate::run::Run;
use crate::squad::Cause;
use crate::vehicle::arms::Trigger;
use crate::vehicle::{Frame, Vehicle};
use alloc::vec::Vec;

/// Seconds between two looks round, and how much nearer than whoever it is on another has to be.
pub(super) const LOOKS: f64 = 0.25;
pub(super) const KEEPS: f64 = 0.7;
/// How far each frame's gun sees, metres.
pub(super) const fn sight(frame: Frame) -> f64 {
    match frame {
        Frame::Panther => 62.,
        Frame::Meerkat => 84.,
        Frame::Mastiff => 76.,
    }
}
/// A Panther's warning, its burst, a round's share of a second, and its rest between two.
pub(super) const WARN: f64 = 0.95;
pub(super) const BURST: u32 = 6;
pub(super) const BEAT: f64 = 0.14;
pub(super) const REST: f64 = 2.6;
/// How fast its aim follows whoever it fires at, metres a second, and how near a round has to pass one of the squad.
const TRACKS: f64 = 3.;
const NEAR: f64 = 0.55;
/// What a round takes of one of the squad, of a soldier it finds and how often it finds one, and of a hull.
const ROUND: f64 = 6.;
const CUTS: f64 = 1.2;
const LUCK: f64 = 0.4;
const DENTS: f64 = 4.;
/// A Meerkat's warning, the last of it with the gun still, how long its breech is open and how long it takes to shut.
pub(super) const LAY: f64 = 1.7;
const STILL: f64 = 0.45;
pub(super) const OPEN: f64 = 2.6;
pub(super) const RELOAD: f64 = 1.8;
/// A shell's flight, metres a second, and what it does where it bursts: how far it reaches, what it takes at the middle
/// of one of the squad, of a soldier and of a hull.
const FLIGHT: f64 = 120.;
const REACH: f64 = 5.5;
const HURTS: f64 = 58.;
const KILLS: f64 = 7.;
const HOLES: f64 = 72.;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Duty {
    Hold,
    Warn,
    Fire,
    Open,
}

impl Duty {
    pub(super) const fn name(self) -> &'static str {
        match self {
            Self::Hold => "hold",
            Self::Warn => "warn",
            Self::Fire => "fire",
            Self::Open => "open",
        }
    }
}

/// Whom a gun is on: one of the squad by pad, a soldier or a vehicle by number.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Mark {
    Squad(u32),
    Soldier(u32),
    Hull(u32),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Shell {
    from: [f64; 3],
    to: [f64; 3],
    born: f64,
    lands: f64,
    rise: f64,
    side: Side,
    /// The commander who fired it, if one did.
    seat: Option<usize>,
}

impl Shell {
    pub(super) fn write(&self, out: &mut Writer<'_>) {
        out.open("", "{");
        out.list("from", &self.from);
        out.list("to", &self.to);
        out.number("born", self.born);
        out.number("lands", self.lands);
        if self.rise > 0. {
            out.number("rise", self.rise);
            out.text("side", self.side.name());
        }
        out.close("}");
    }
}

impl Crew {
    pub(super) fn turn(&mut self, duty: Duty) {
        (self.duty, self.age) = (duty, 0.);
    }

    /// How far through its warning it is, 0 to 1.
    pub(super) fn charge(&self, frame: Frame) -> f64 {
        let warning = if frame == Frame::Meerkat { LAY } else { WARN };
        if self.duty == Duty::Warn { unit(self.age / warning) } else { 0. }
    }
}

impl Conquest {
    /// A tick of the gun of a vehicle no commander has.
    pub(super) fn crew_fires(&mut self, run: &mut Run, crew: &mut Crew, dt: f64) {
        let Some(car) = run.vehicle(crew.id).copied() else { return };
        let tank = car.frame == Frame::Meerkat;
        crew.age += dt;
        crew.cool -= dt;
        crew.looks -= dt;
        if crew.looks <= 0. && crew.duty == Duty::Hold {
            crew.looks = LOOKS;
            crew.mark = self.finds(run, &car, crew);
        }
        // Keep the last visible point when cover breaks the track. The gun holds both angle and range
        // through the last part of a tank warning, even if the target runs straight away.
        let still = crew.duty == Duty::Open || tank && crew.duty == Duty::Warn && crew.age > LAY - STILL;
        let at = crew.mark.filter(|_| !still).and_then(|mark| self.in_sights(run, &car, crew.side, mark));
        // Lose contact before committing and the gunner holds fire. A tank already locked
        // to the last point still expends its round, so a well-timed sidestep works.
        if self.theater.enabled && !still && at.is_none() && matches!(crew.duty, Duty::Fire | Duty::Warn) {
            crew.turn(Duty::Hold);
            crew.mark = None;
            crew.cool = 0.75;
            crew.looks = 0.;
        }
        let step = if matches!(crew.duty, Duty::Hold) || tank { f64::INFINITY } else { TRACKS * dt };
        match at {
            Some(at) => {
                let line: [f64; 3] = core::array::from_fn(|i| at[i] - crew.aim[i]);
                let share = min(1., step / max(1e-6, hypot(&line)));
                crew.aim = core::array::from_fn(|i| crew.aim[i] + line[i] * share);
            }
            None if matches!(crew.duty, Duty::Hold | Duty::Open) => crew.aim = car.point([0., 2.4, -40.]),
            None => {}
        }
        let now = run.t;
        let Some(held) = run.car(crew.id) else { return };
        held.cycle(dt);
        if held.frame == Frame::Mastiff {
            held.lay(crew.aim, dt);
            self.machine_gun(run, crew, at.is_some());
            return;
        }
        let off = if still { 0. } else { held.aim(crew.aim, dt) };
        let muzzle = held.muzzle();
        match crew.duty {
            Duty::Hold if at.is_some() && crew.cool <= 0. && off < 0.1 => {
                crew.turn(Duty::Warn);
                run.sound_at(if tank { "tankLay" } else { "raiderLay" }, muzzle[0], muzzle[2]);
            }
            Duty::Warn if crew.age >= if tank { LAY } else { WARN } => {
                if tank {
                    // A commander boarding mid-reload inherits the same breech, and what is left of its shells.
                    if !held.fire(now) {
                        return;
                    }
                    held.turret.spent += 1;
                    let line: [f64; 3] = core::array::from_fn(|i| crew.aim[i] - muzzle[i]);
                    let (way, far) = (held.gun().1, hypot(&line));
                    let to = core::array::from_fn(|i| muzzle[i] + way[i] * far);
                    self.lob(run, crew.id, muzzle, to, None);
                    crew.turn(Duty::Open);
                } else {
                    crew.turn(Duty::Fire);
                    crew.rounds = 0;
                }
            }
            Duty::Fire if crew.age >= f64::from(crew.rounds) * BEAT && held.fire(now) => {
                held.turret.spent += 1;
                crew.rounds += 1;
                self.crew_round(run, crew, muzzle);
                if crew.rounds >= BURST {
                    crew.turn(Duty::Hold);
                    crew.cool = REST;
                }
            }
            Duty::Open if crew.age >= OPEN => {
                crew.turn(Duty::Hold);
                crew.cool = RELOAD;
                run.sound_at("breechShut", muzzle[0], muzzle[2]);
            }
            _ => {}
        }
    }

    /// The belt, recoil, rate of fire, heat and projectile are the pilot's. The crew warns before committing
    /// a short burst, then takes its finger off the trigger to scan and switch firing positions.
    fn machine_gun(&mut self, run: &mut Run, crew: &mut Crew, visible: bool) {
        let now = run.t;
        let Some(car) = run.car(crew.id) else { return };
        let (from, direction) = car.gun();
        let delta: [f64; 3] = core::array::from_fn(|i| crew.aim[i] - from[i]);
        let alignment = crate::ordnance::sight::dot(direction, delta) / max(0.1, hypot(&delta));
        if car.turret.locked {
            crew.turn(Duty::Hold);
            crew.mark = None;
            return;
        }
        match crew.duty {
            Duty::Hold if visible && crew.cool <= 0. && alignment > 0.996 => {
                crew.turn(Duty::Warn);
                run.sound_at("raiderLay", from[0], from[2]);
            }
            Duty::Warn if crew.age >= WARN => {
                crew.turn(Duty::Fire);
                crew.rounds = 0;
            }
            Duty::Fire if crew.age > 1.25 || crew.rounds >= 10 => {
                crew.turn(Duty::Hold);
                crew.cool = 1.4;
            }
            Duty::Fire if alignment > 0.992 && car.fire(now) => {
                crew.rounds += 1;
                car.turret.spent += 1;
                let shot = *car;
                self.against(run, crew.side, |run, fight| {
                    run.launch_round(&shot, Trigger::Crew(crew.side), Some(fight))
                });
            }
            _ => {}
        }
    }

    /// Check again during a warning or burst. A crew may have bailed out or lost its hull since acquisition.
    pub(super) fn enemy_hull(&self, side: Side, car: &Vehicle) -> bool {
        car.alive() && car.hp > 0. && car.hostile == (side == Side::Ours) && !self.deserted(car.id)
    }

    /// Where whoever a gun is on is hit, while they are there to be.
    fn stands_at(&self, run: &Run, side: Side, mark: Mark) -> Option<[f64; 3]> {
        match mark {
            Mark::Squad(slot) => {
                run.afoot().into_iter().find_map(|(id, [x, y, z])| (id == slot).then_some([x, y - 0.4, z]))
            }
            Mark::Soldier(id) => {
                let foe = self.soldiers(run, side.other()).find(|foe| foe.id == id)?;
                Some([foe.x, run.soles(foe) + 1.1, foe.z])
            }
            Mark::Hull(id) => {
                run.vehicle(id).filter(|car| self.enemy_hull(side, car)).map(|car| [car.x, car.y + 1.3, car.z])
            }
        }
    }

    /// The same test on acquisition and tracking. Neither a friendly hull nor a wreck is transparent.
    fn in_sights(&self, run: &Run, car: &Vehicle, side: Side, mark: Mark) -> Option<[f64; 3]> {
        let to = self.stands_at(run, side, mark)?;
        let eye = car.gun().0;
        let line = core::array::from_fn(|i| to[i] - eye[i]);
        let blocked = run.vehicles.iter().any(|other| {
            other.id != car.id && mark != Mark::Hull(other.id) && other.intercept(eye, line, 1.).is_some()
        });
        (!blocked && !self.obscured(eye, to) && run.land.as_deref()?.sees(&run.damage, eye, to)).then_some(to)
    }

    /// Whom a gun goes for: whoever it sees nearest, and another vehicle before anybody on foot.
    fn finds(&self, run: &Run, car: &Vehicle, crew: &Crew) -> Option<Mark> {
        let tank = car.frame == Frame::Meerkat;
        let mut marks = Vec::new();
        let mut order = Vec::new();
        let mut adds = |share: f64, at: [f64; 2], mark: Mark| {
            let far = apart(at, [car.x, car.z]);
            if far < sight(car.frame) {
                let split = if self.theater.enabled
                    && !matches!(mark, Mark::Hull(_))
                    && self
                        .armour
                        .crews
                        .iter()
                        .any(|ally| ally.id != crew.id && ally.side == crew.side && ally.mark == Some(mark))
                {
                    1.8
                } else {
                    1.
                };
                let cost = far * share * split * if crew.mark == Some(mark) { KEEPS } else { 1. };
                order.push((cost, marks.len()));
                marks.push(mark);
            }
        };
        for other in run.vehicles.iter().filter(|other| self.enemy_hull(crew.side, other)) {
            let load = self.delivery_to(other.id).is_some();
            adds(if load { 0.28 } else { 0.5 }, [other.x, other.z], Mark::Hull(other.id));
        }
        for foe in self.soldiers(run, crew.side.other()) {
            adds(1., [foe.x, foe.z], Mark::Soldier(foe.id));
        }
        if crew.side == Side::Theirs {
            for (slot, [x, _, z]) in run.afoot() {
                adds(if tank { 0.7 } else { 0.8 }, [x, z], Mark::Squad(slot));
            }
        }
        // Use the same ordering as the driver. Breaking ties by insertion index
        // preserves the original stable order without a separate sort in the Wasm.
        crate::maths::nearest_first(&mut order);
        order.into_iter().map(|(_, i)| marks[i]).find(|&mark| self.in_sights(run, car, crew.side, mark).is_some())
    }

    /// One round of a Panther's burst: at whoever of the squad its line passes, and by chance at a soldier.
    fn crew_round(&mut self, run: &mut Run, crew: &Crew, from: [f64; 3]) {
        let [luck, across, up] = [0; 3].map(|_| self.random.draw());
        let Some(car) = run.vehicle(crew.id) else { return };
        let (_, way) = car.gun();
        let wanted: [f64; 3] = core::array::from_fn(|i| crew.aim[i] - from[i]);
        let far = hypot(&wanted);
        let wide = 0.012 * far;
        let aside = (across - 0.5) * 2. * wide;
        let spread = [-way[2] * aside, (up - 0.5) * wide, way[0] * aside];
        let line = core::array::from_fn(|i| way[i] * far + spread[i]);
        // The driver can put a ridge or another hull between the muzzle and the target during a burst.
        let (stop, hull) = self.field_round(run, Some(crew.id), from, line, 2);
        let mark = core::array::from_fn(|i| from[i] + line[i] * stop);
        if let Some(car) = run.car(crew.id) {
            car.turret.mark = mark;
        }
        run.sound_at("raiderShot", from[0], from[2]);
        if stop < 1. || hull.is_some() {
            run.burst(mark, "#c7a884", 4, 2.6);
            if let Some(id) = hull
                && luck < 0.8
                && run.vehicle(id).is_some_and(|other| other.alive() && other.hostile == (crew.side == Side::Ours))
            {
                run.batter_hull(id, DENTS, [from[0], from[2]], true);
            }
            return;
        }
        let hit = |[x, y, z]: [f64; 3]| {
            let along =
                ((x - from[0]) * line[0] + (z - from[2]) * line[2]) / max(0.01, line[0] * line[0] + line[2] * line[2]);
            let past = clamp(along, 0., 1.);
            let level = from[1] + line[1] * past;
            let off = hypot(&[from[0] + line[0] * past - x, from[2] + line[2] * past - z]);
            off < NEAR && level < y + 0.35 && level > y - 1.7
        };
        match crew.mark {
            Some(Mark::Soldier(id)) if luck < LUCK * (1. - 0.5 * far / sight(Frame::Panther)) => {
                let target = self.soldiers(run, crew.side.other()).find(|foe| foe.id == id);
                if target.is_some_and(|foe| hit([foe.x, run.soles(foe) + 1.6, foe.z])) {
                    self.cut_down(run, crew.side, id, CUTS, mark);
                }
            }
            Some(Mark::Squad(_)) => {
                if let Some((slot, _)) = run.afoot().into_iter().find(|&(_, at)| hit(at)) {
                    run.stand_in(slot);
                    run.harm(Cause::Gunfire, from[0], from[2], ROUND);
                    run.stand_back();
                }
            }
            _ => {}
        }
    }

    /// Nearest intersection for rifles, turrets and shells, in ray lengths, with the struck vehicle if any.
    pub(crate) fn first_hit(run: &Run, source: Option<u32>, from: [f64; 3], line: [f64; 3]) -> (f64, Option<u32>) {
        let mut stop = 1.;
        if let Some(land) = run.land.as_deref() {
            stop = min(stop, run.land_reach(land, from, line, max(0.1, hypot(&line))));
            stop = land.field.nearest(from, line, stop).map_or(stop, |(_, at)| at);
        }
        run.first_hull(source, from, line, stop).map_or((stop, None), |(at, id)| (at, Some(id)))
    }

    /// The operation is detached from the run during crew turns. Test its field works here,
    /// up to the nearest terrain or hull. Shells demolish cover on impact, not on launch.
    pub(super) fn field_round(
        &mut self,
        run: &mut Run,
        source: Option<u32>,
        from: [f64; 3],
        line: [f64; 3],
        force: u8,
    ) -> (f64, Option<u32>) {
        let hit = Self::first_hit(run, source, from, line);
        let Some((index, stop)) = self.barrier_hit(from, line, hit.0) else { return hit };
        self.strike_barrier(run, index, force);
        (stop, None)
    }

    /// A soldier of the other side from `side` is hit by something nobody of the squad fired.
    pub(crate) fn cut_down(&mut self, run: &mut Run, side: Side, id: u32, damage: f64, at: [f64; 3]) {
        self.against(run, side, |run, _| run.struck_by_army(id, damage, &["blast", "cross", "back"], at));
    }

    /// Present only the opposing army to the shared projectile and casualty paths. The firing side stays
    /// on the round after a takeover or destruction, even if it lands several ticks later.
    pub(crate) fn against<T>(&mut self, run: &mut Run, side: Side, act: impl FnOnce(&mut Run, &mut Self) -> T) -> T {
        if side == Side::Theirs {
            core::mem::swap(&mut self.friends, &mut run.host);
        }
        let result = act(run, self);
        if side == Side::Theirs {
            core::mem::swap(&mut self.friends, &mut run.host);
        }
        result
    }

    /// A tank's shell on its way to a point, or to the first thing before it.
    pub(crate) fn lob(&mut self, run: &mut Run, id: u32, from: [f64; 3], to: [f64; 3], seat: Option<usize>) {
        let Some(car) = run.car(id) else { return };
        car.shove(-1.2, 0.);
        let side = if car.hostile { Side::Theirs } else { Side::Ours };
        run.sound_at("cannon", from[0], from[2]);
        run.shake = max(run.shake, 0.3 * (1. - unit(run.near(from[0], from[2]) / 40.)));
        let line: [f64; 3] = core::array::from_fn(|i| to[i] - from[i]);
        let (stop, _) = self.field_round(run, Some(id), from, line, 0);
        let to = core::array::from_fn(|i| from[i] + line[i] * stop);
        let lands = run.t + max(0.1, hypot(&line) * stop / FLIGHT);
        self.armour.shells.push(Shell { from, to, born: run.t, lands, rise: 0., side, seat });
    }

    /// A reported target can be behind a ridge. Sample the rising and descending legs of the
    /// artillery arc, stopping at the first roof, hillside or hull it meets.
    pub(super) fn loft(&mut self, run: &mut Run, id: u32, side: Side, from: [f64; 3], target: [f64; 3]) {
        let mut to = from;
        let mut fraction = 0.;
        for n in 1..=12 {
            let share = f64::from(n) / 12.;
            let mut next: [f64; 3] = core::array::from_fn(|i| from[i] + (target[i] - from[i]) * share);
            next[1] += 4. * share * (1. - share) * 38.;
            let ray = core::array::from_fn(|i| next[i] - to[i]);
            let (stop, _) = self.field_round(run, Some(id), to, ray, 0);
            to = core::array::from_fn(|i| to[i] + ray[i] * stop);
            fraction = (f64::from(n - 1) + stop) / 12.;
            if stop < 1. {
                break;
            }
        }
        run.sound_at("cannon", from[0], from[2]);
        if let Some(car) = run.car(id) {
            car.shove(-1.2, 0.);
        }
        let lands = run.t + max(0.1, 2.45 * fraction);
        self.armour.shells.push(Shell {
            from,
            to,
            born: run.t,
            lands,
            rise: 38. * fraction * fraction,
            side,
            seat: None,
        });
    }

    pub(super) fn shells_land(&mut self, run: &mut Run) {
        let now = run.t;
        let landed: Vec<Shell> = self.armour.shells.iter().filter(|shell| shell.lands <= now).copied().collect();
        self.armour.shells.retain(|shell| shell.lands > now);
        for shell in landed {
            self.shell_bursts(run, shell);
        }
    }

    fn shell_bursts(&mut self, run: &mut Run, shell: Shell) {
        let [x, y, z] = shell.to;
        let ground = run.grade(x, z);
        run.sound_at("shellBurst", x, z);
        run.burst([x, max(y, ground + 0.4), z], "#ffb054", 22, 7.);
        if y < ground + 1.5 {
            run.stain(x, z, Stain::Scorch, 2.2);
        }
        self.shell_damage(shell.to);
        run.blast_cover(x, z, y);
        run.pummel(shell.to, CANNON);
        let shakes = |run: &mut Run| run.shake = max(run.shake, 0.5 * (1. - unit(run.near(x, z) / 32.)));
        shakes(run);
        run.others_too(shakes);
        let share = |far: f64| 1. - unit(far / REACH);
        let sees = |run: &Run, at: [f64; 3]| {
            run.land.as_deref().is_none_or(|land: &Land| land.sees(&run.damage, [x, max(y, ground + 0.6), z], at))
        };
        // Measure to the body, including the vertical gap on roofs, in craters and under airbursts.
        let distance = |[sx, sy, sz]: [f64; 3]| hypot(&[x - sx, max(0., (y - sy).abs() - 1.), z - sz]);
        let struck: Vec<_> = self
            .soldiers(run, shell.side.other())
            .map(|foe| {
                let at = [foe.x, run.soles(foe) + 1., foe.z];
                (foe.id, at, distance(at))
            })
            .filter(|&(_, at, far)| far < REACH && sees(run, at))
            .collect();
        let harm = |run: &Run, at: [f64; 3]| {
            let far = distance(at);
            if far < REACH && sees(run, at) { KILLS * share(far) } else { 0. }
        };
        self.shell_sections(run, shell.side, shell.to, REACH, &|at| harm(run, at));
        let swarm = |run: &Run, foe: &Enemy| harm(run, [foe.x, run.soles(foe) + 1., foe.z]);
        match shell.seat {
            Some(seat) => run.as_commander(seat, |run| {
                self.strike_lattice(run, true, &swarm);
                for (id, _, far) in struck {
                    if let Some(index) = run.host.iter().position(|foe| foe.id == id) {
                        (run.hit, run.hit_kind) = (1., HitKind::Hit);
                        run.splash_soldier(index, far, KILLS * share(far), crate::casualty::Blast::Local);
                    }
                }
                run.blast_hulls(shell.to, REACH * 0.7, HOLES);
            }),
            None => {
                self.strike_lattice(run, false, &swarm);
                for (id, at, far) in struck {
                    self.cut_down(run, shell.side, id, KILLS * share(far), at);
                }
                let foes = run.vehicles.iter().filter(|car| car.alive() && car.hostile == (shell.side == Side::Ours));
                let hulls: Vec<_> =
                    foes.map(|car| (car.id, car.blast_gap(shell.to))).filter(|hull| hull.1 < REACH * 0.7).collect();
                for (id, gap) in hulls {
                    let from = [shell.from[0], shell.from[2]];
                    run.batter_hull(id, HOLES * (1. - 0.7 * unit(gap / (REACH * 0.7))), from, false);
                }
            }
        }
        if shell.side == Side::Theirs {
            for (slot, at) in run.afoot() {
                let far = distance([at[0], at[1] - 0.7, at[2]]);
                if far < REACH && sees(run, at) {
                    run.stand_in(slot);
                    run.harm(Cause::Blast, shell.from[0], shell.from[2], HURTS * share(far));
                    run.stand_back();
                }
            }
        }
    }
}

impl Run {
    /// Something nobody of the squad fired takes this much of a vehicle's hull, or what its armour lets in of it.
    /// Whoever of the squad has its gun is shaken by it.
    pub(crate) fn batter_hull(&mut self, id: u32, amount: f64, from: [f64; 2], shuts: bool) {
        let now = self.t;
        let Some(car) = self.car(id) else { return };
        let share = if shuts { car.plate } else { 1. };
        car.hp = max(0., car.hp - amount * share);
        car.struck = Some(now);
        let (place, lost) = (car.local(from[0], from[1]), amount * share / car.full);
        car.hit_from = place;
        if let Some(roam) = &mut car.roam {
            roam.condition.shot(place, car.frame, lost);
        }
        let (loss, at) = (100. * amount * share / car.full, [car.x, car.z]);
        self.sound_at(if share < 0.5 { "hullGuard" } else { "hullHit" }, at[0], at[1]);
        for (seat, gunner) in self.gunners() {
            if gunner.car == id {
                self.as_commander(seat, |run| {
                    run.shake = max(run.shake, min(0.5, 0.06 + loss * 0.012));
                    run.hurt = max(run.hurt, 0.6);
                    run.felt(from, loss);
                });
            }
        }
    }
}
