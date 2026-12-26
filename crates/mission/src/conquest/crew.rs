//! Who has a vehicle's gun where no commander does, and the shells of the tanks. A Panther warns, then fires a burst
//! whose aim is slower than a soldier who runs. A Meerkat stands and lays its gun, holds it still for the last of that,
//! and fires where whoever it is after was; then its breech is open to load. The squad gets the whole warning.

use super::armour::Crew;
use super::{Conquest, Side, apart};
use crate::destruction::collapse::CANNON;
use crate::json::Writer;
use crate::land::Land;
use crate::maths::{clamp, hypot, max, min, unit};
use crate::parts::{HitKind, Stain};
use crate::run::Run;
use crate::squad::Cause;
use crate::vehicle::{Frame, Vehicle};
use alloc::vec::Vec;

/// Seconds between two looks round, and how much nearer than whoever it is on another has to be.
const LOOKS: f64 = 0.25;
const KEEPS: f64 = 0.7;
/// How far each frame's gun sees, metres.
const fn sight(frame: Frame) -> f64 {
    match frame {
        Frame::Panther => 62.,
        Frame::Meerkat | Frame::Mastiff => 84.,
    }
}
/// A Panther's warning, its burst, a round's share of a second, and its rest between two.
const WARN: f64 = 0.95;
const BURST: u32 = 6;
const BEAT: f64 = 0.14;
const REST: f64 = 2.6;
/// How fast its aim follows whoever it fires at, metres a second, and how near a round has to pass one of the squad.
const TRACKS: f64 = 3.;
const NEAR: f64 = 0.55;
/// What a round takes of one of the squad, of a soldier it finds and how often it finds one, and of a hull.
const ROUND: f64 = 6.;
const CUTS: f64 = 1.2;
const LUCK: f64 = 0.4;
const DENTS: f64 = 4.;
/// A Meerkat's warning, the last of it with the gun still, how long its breech is open and how long it takes to shut.
const LAY: f64 = 1.7;
const STILL: f64 = 0.45;
pub(super) const OPEN: f64 = 2.6;
const RELOAD: f64 = 1.8;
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
        out.close("}");
    }
}

impl Crew {
    fn turn(&mut self, duty: Duty) {
        (self.duty, self.age) = (duty, 0.);
    }

    /// How far through its warning it is, 0 to 1.
    pub(super) fn charge(&self, frame: Frame) -> f64 {
        let warning = if frame == Frame::Panther { WARN } else { LAY };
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
        let at = crew.mark.and_then(|mark| self.stands_at(run, crew.side, mark));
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
        let (now, still) =
            (run.t, crew.duty == Duty::Open || tank && crew.duty == Duty::Warn && crew.age > LAY - STILL);
        let Some(held) = run.car(crew.id) else { return };
        held.cycle(dt);
        let off = if still { 0. } else { held.aim(crew.aim, dt) };
        let muzzle = held.muzzle();
        match crew.duty {
            Duty::Hold if at.is_some() && crew.cool <= 0. && off < 0.1 => {
                crew.turn(Duty::Warn);
                run.sound_at(if tank { "tankLay" } else { "raiderLay" }, muzzle[0], muzzle[2]);
            }
            Duty::Warn if crew.age >= if tank { LAY } else { WARN } => {
                crew.turn(Duty::Fire);
                crew.rounds = 0;
                if tank {
                    held.turret.fired = Some(now);
                    let (way, far) = (held.gun().1, hypot(&[crew.aim[0] - muzzle[0], crew.aim[2] - muzzle[2]]));
                    let to = core::array::from_fn(|i| muzzle[i] + way[i] * far);
                    self.lob(run, crew.id, muzzle, to, None);
                    crew.turn(Duty::Open);
                }
            }
            Duty::Fire if crew.age >= f64::from(crew.rounds) * BEAT => {
                crew.rounds += 1;
                held.turret.fired = Some(now);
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

    /// Where whoever a gun is on is hit, while they are there to be.
    fn stands_at(&self, run: &Run, side: Side, mark: Mark) -> Option<[f64; 3]> {
        match mark {
            Mark::Squad(slot) => {
                run.afoot().into_iter().find_map(|(id, [x, y, z])| (id == slot).then_some([x, y - 0.4, z]))
            }
            Mark::Soldier(id) => {
                let foe = self.soldiers(run, side.other()).find(|foe| foe.id == id)?;
                Some([foe.x, foe.lift + 1.1, foe.z])
            }
            Mark::Hull(id) => run.vehicle(id).filter(|car| car.alive()).map(|car| [car.x, car.y + 1.3, car.z]),
        }
    }

    /// Whom a gun goes for: whoever it sees nearest, and another vehicle before anybody on foot.
    fn finds(&self, run: &Run, car: &Vehicle, crew: &Crew) -> Option<Mark> {
        let land = run.land.as_deref()?;
        let tank = car.frame == Frame::Meerkat;
        let mut all: Vec<(f64, Mark)> = Vec::new();
        let mut adds = |share: f64, at: [f64; 2], mark: Mark| {
            let far = apart(at, [car.x, car.z]);
            if far < sight(car.frame) {
                all.push((far * share * if crew.mark == Some(mark) { KEEPS } else { 1. }, mark));
            }
        };
        for other in run.vehicles.iter().filter(|other| other.alive() && other.hostile != car.hostile) {
            adds(0.5, [other.x, other.z], Mark::Hull(other.id));
        }
        for foe in self.soldiers(run, crew.side.other()) {
            adds(1., [foe.x, foe.z], Mark::Soldier(foe.id));
        }
        if crew.side == Side::Theirs {
            for (slot, [x, _, z]) in run.afoot() {
                adds(if tank { 0.7 } else { 0.8 }, [x, z], Mark::Squad(slot));
            }
        }
        all.sort_by(|a, b| a.0.total_cmp(&b.0));
        let eye = car.gun().0;
        let seen = |mark: Mark| self.stands_at(run, crew.side, mark).is_some_and(|at| land.sees(&run.damage, eye, at));
        all.into_iter().take(5).find_map(|(_, mark)| seen(mark).then_some(mark))
    }

    /// One round of a Panther's burst: at whoever of the squad its line passes, and by chance at a soldier.
    fn crew_round(&mut self, run: &mut Run, crew: &Crew, from: [f64; 3]) {
        let [luck, across, up] = [0; 3].map(|_| self.random.draw());
        let far = hypot(&[crew.aim[0] - from[0], crew.aim[2] - from[2]]);
        let wide = 0.012 * far;
        let (dx, dz) = ((crew.aim[0] - from[0]) / max(0.1, far), (crew.aim[2] - from[2]) / max(0.1, far));
        let aside = (across - 0.5) * 2. * wide;
        let to = [crew.aim[0] - dz * aside, crew.aim[1] + (up - 0.5) * wide, crew.aim[2] + dx * aside];
        let line: [f64; 3] = core::array::from_fn(|i| to[i] - from[i]);
        let stop = run.land.as_deref().and_then(|land| land.field.nearest(from, line, 1.)).map(|(_, at)| at);
        let mark = core::array::from_fn(|i| from[i] + line[i] * stop.unwrap_or(1.));
        if let Some(car) = run.car(crew.id) {
            car.turret.mark = mark;
        }
        run.sound_at("raiderShot", from[0], from[2]);
        if stop.is_some() {
            run.burst(mark, "#c7a884", 4, 2.6);
            return;
        }
        match crew.mark {
            Some(Mark::Hull(id)) if luck < 0.8 => {
                run.burst(mark, "#ffc26a", 4, 2.6);
                run.batter_hull(id, DENTS, [from[0], from[2]], true);
            }
            Some(Mark::Soldier(id)) if luck < LUCK * (1. - 0.5 * far / sight(Frame::Panther)) => {
                self.cut_down(run, crew.side, id, CUTS, mark);
            }
            Some(Mark::Squad(_)) => {
                let hit = |&(_, [x, y, z]): &(u32, [f64; 3])| {
                    let past = clamp((x - from[0]) * dx + (z - from[2]) * dz, 0., far + 2.);
                    let level = from[1] + line[1] * past / max(0.1, far);
                    let off = hypot(&[from[0] + dx * past - x, from[2] + dz * past - z]);
                    off < NEAR && level < y + 0.35 && level > y - 1.7
                };
                if let Some((slot, _)) = run.afoot().into_iter().find(hit) {
                    run.stand_in(slot);
                    run.harm(Cause::Gunfire, from[0], from[2], ROUND);
                    run.stand_back();
                }
            }
            _ => {}
        }
    }

    /// A soldier of the other side from `side` is hit by something nobody of the squad fired.
    pub(super) fn cut_down(&mut self, run: &mut Run, side: Side, id: u32, damage: f64, at: [f64; 3]) {
        if side == Side::Theirs {
            core::mem::swap(&mut self.friends, &mut run.host);
        }
        run.struck_by_army(id, damage, &["blast", "cross", "back"], at);
        if side == Side::Theirs {
            core::mem::swap(&mut self.friends, &mut run.host);
        }
    }

    /// A tank's shell on its way to a point, or to the first thing before it.
    pub(crate) fn lob(&mut self, run: &mut Run, id: u32, from: [f64; 3], to: [f64; 3], seat: Option<usize>) {
        let Some(car) = run.car(id) else { return };
        car.shove(-1.2, 0.);
        let side = if car.hostile { Side::Theirs } else { Side::Ours };
        run.sound_at("cannon", from[0], from[2]);
        run.shake = max(run.shake, 0.3 * (1. - unit(run.near(from[0], from[2]) / 40.)));
        let line: [f64; 3] = core::array::from_fn(|i| to[i] - from[i]);
        let mut stop = 1.;
        if let Some(land) = run.land.as_deref() {
            let long = max(0.1, hypot(&line));
            stop = min(stop, run.land_reach(land, from, line, long));
            stop = land.field.nearest(from, line, stop).map_or(stop, |(_, at)| at);
        }
        for car in run.vehicles.iter().filter(|car| car.id != id) {
            stop = car.intercept(from, line, stop).map_or(stop, |contact| contact.at);
        }
        let to = core::array::from_fn(|i| from[i] + line[i] * stop);
        let lands = run.t + max(0.1, hypot(&line) * stop / FLIGHT);
        self.armour.shells.push(Shell { from, to, born: run.t, lands, side, seat });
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
        run.blast_cover(x, z, y);
        run.pummel(shell.to, CANNON);
        let shakes = |run: &mut Run| run.shake = max(run.shake, 0.5 * (1. - unit(run.near(x, z) / 32.)));
        shakes(run);
        run.others_too(shakes);
        let share = |far: f64| 1. - unit(far / REACH);
        let sees = |run: &Run, at: [f64; 3]| {
            run.land.as_deref().is_none_or(|land: &Land| land.sees(&run.damage, [x, max(y, ground + 0.6), z], at))
        };
        let struck: Vec<_> = self
            .soldiers(run, shell.side.other())
            .map(|foe| (foe.id, [foe.x, foe.lift + 1., foe.z]))
            .filter(|&(_, at)| apart([at[0], at[2]], [x, z]) < REACH && sees(run, at))
            .collect();
        match shell.seat {
            Some(seat) => run.as_commander(seat, |run| {
                for (id, at) in struck {
                    let far = apart([at[0], at[2]], [x, z]);
                    if let Some(index) = run.host.iter().position(|foe| foe.id == id) {
                        (run.hit, run.hit_kind) = (1., HitKind::Hit);
                        run.splash_soldier(index, far, KILLS * share(far), crate::casualty::Blast::Local);
                    }
                }
                run.blast_hulls(shell.to, REACH * 0.7, HOLES);
            }),
            None => {
                for (id, at) in struck {
                    let far = apart([at[0], at[2]], [x, z]);
                    self.cut_down(run, shell.side, id, KILLS * share(far), at);
                }
                let foes = run.vehicles.iter().filter(|car| car.alive() && car.hostile == (shell.side == Side::Ours));
                let hulls: Vec<_> =
                    foes.map(|car| (car.id, car.gap(x, z))).filter(|hull| hull.1 < REACH * 0.7).collect();
                for (id, gap) in hulls {
                    let from = [shell.from[0], shell.from[2]];
                    run.batter_hull(id, HOLES * (1. - 0.7 * unit(gap / (REACH * 0.7))), from, false);
                }
            }
        }
        if shell.side == Side::Theirs {
            for (slot, at) in run.afoot() {
                let far = apart([at[0], at[2]], [x, z]);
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
