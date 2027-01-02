//! Whole missions fought natively and fast, for measuring how squads fare: real grounds saved to a folder, AI
//! commanders on every pad but one, and a stand-in for the person on that one.
//! `ACADEMY=<folder> cargo test --release -p mission academy -- --ignored --nocapture`
use super::super::{Manifest, Mate, SEATS, apart};
use super::Wits;
use crate::events::{Act, Command, Held, Input};
use crate::land::Land;
use crate::maths::{angle, clamp, max};
use crate::operation::Operation;
use crate::parts::{Action, Player};
use crate::run::Run;
use crate::tables::Kind;
use ::mind::{Mind, Nature, PLAIN};
use alloc::boxed::Box;
use std::path::{Path, PathBuf};
use std::string::{String, ToString};
use std::sync::Mutex;
use std::{format, println, vec};

/// One saved mission: its ground, its orders and who goes down.
pub(super) struct Pack {
    pub(super) name: String,
    land: std::vec::Vec<u8>,
    orders: std::vec::Vec<u8>,
    pub(super) party: std::vec::Vec<u8>,
}

/// Everything saved in a folder whose name holds `only`.
pub(super) fn packs(folder: &Path, only: &str) -> std::vec::Vec<Pack> {
    let mut names: std::vec::Vec<PathBuf> = std::fs::read_dir(folder)
        .expect("the saved missions")
        .filter_map(|entry| Some(entry.ok()?.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "land"))
        .filter(|path| path.to_string_lossy().contains(only))
        .collect();
    names.sort();
    let read = |path: &Path, ext: &str| std::fs::read(path.with_extension(ext)).expect("a whole pack");
    names
        .iter()
        .map(|path| Pack {
            name: path.file_stem().expect("a name").to_string_lossy().to_string(),
            land: read(path, "land"),
            orders: read(path, "orders"),
            party: read(path, "json"),
        })
        .collect()
}

impl Pack {
    pub(super) fn open(&self, seed: u32) -> Run {
        let (mut land, party) =
            (Land::read(&self.land).expect("ground"), Manifest::read(&self.party).expect("a party"));
        let operation = Operation::read(&self.orders, &mut land).expect("orders");
        Run::company(land, operation, &party, seed).expect("a mission")
    }
}

/// Who stands in for the person: how well they shoot, how far ahead of the squad they go, and whom they stop for.
#[derive(Clone, Copy, Debug)]
pub(super) struct Habits {
    pub(super) aim: f64,
    pub(super) bold: f64,
    pub(super) kind: bool,
}

/// The person's controls from one tick to the next.
#[derive(Clone)]
pub(super) struct Person {
    habits: Habits,
    trail: std::vec::Vec<[f64; 2]>,
    leg: usize,
    planned: f64,
    seen: Option<(u32, f64)>,
    wobble: u32,
}

impl Person {
    pub(super) fn new(habits: Habits) -> Self {
        Self { habits, trail: vec![], leg: 0, planned: -9., seen: None, wobble: 7 }
    }

    fn draw(&mut self) -> f64 {
        self.wobble = self.wobble.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        f64::from(self.wobble >> 8) / f64::from(1_u32 << 24) - 0.5
    }

    /// The nearest enemy they can see.
    fn spots(run: &Run) -> Option<usize> {
        let me = &run.player;
        let eye = [me.x, me.y, me.z];
        let mut near: std::vec::Vec<_> = run
            .host
            .iter()
            .enumerate()
            .filter(|(_, foe)| crate::squad::arms::exposed(foe) && foe.kind != Kind::Nest)
            .map(|(n, foe)| (apart([me.x, me.z], [foe.x, foe.z]), n))
            .filter(|(far, _)| *far < 42.)
            .collect();
        near.sort_by(|a, b| a.0.total_cmp(&b.0));
        let land = run.land.as_deref()?;
        near.into_iter().take(6).map(|(_, n)| n).find(|&n| {
            let foe = &run.host[n];
            land.sees(&run.damage, eye, [foe.x, run.soles(foe) + foe.size() * 0.6, foe.z])
        })
    }

    /// Where they want to be: by somebody they help, out, or on the way to what the mission wants.
    fn wants(&self, run: &Run) -> Option<([f64; 2], f64, bool)> {
        let squad = run.squad.as_deref()?;
        let me = [run.player.x, run.player.z];
        let exit = run.operation.as_deref()?.exit();
        if matches!(exit.phase, crate::extraction::Phase::Arriving | crate::extraction::Phase::Closing) {
            return Some(([exit.x, exit.z], 4., false));
        }
        if self.habits.kind {
            let lies = |mate: &&Mate| mate.fall.is_some() && !mate.out;
            let down = squad.mates.iter().filter(lies).map(Mate::at);
            let near = down.filter(|&at| apart(at, me) < 35.).min_by(|a, b| apart(*a, me).total_cmp(&apart(*b, me)));
            if let Some(at) = near {
                return Some((at, 1., true));
            }
        }
        let post = run.operation.as_deref()?.post(me)?;
        let standing: std::vec::Vec<_> = squad.mates.iter().filter(|mate| mate.up()).map(Mate::at).collect();
        let Some(near) = standing.iter().copied().min_by(|a, b| apart(*a, me).total_cmp(&apart(*b, me))) else {
            return Some((post, 5., false));
        };
        // The bold go ahead to the work. The careful keep by whoever is nearest.
        Some(if self.habits.bold > 0.5 || apart(near, me) < 6. { (post, 5., false) } else { (near, 4., false) })
    }

    pub(super) fn input(&mut self, run: &Run) -> Input {
        let mut input = Input::default();
        if run.squad.as_ref().is_some_and(|squad| squad.down.is_some()) {
            return input;
        }
        let me: Player = run.player;
        let here = [me.x, me.z];
        let near = Self::spots(run);
        let id = near.map(|n| run.host[n].id);
        self.seen = id.map(|id| match self.seen {
            Some((old, since)) if old == id => (id, since),
            _ => (id, run.t),
        });
        let mut held = Held::default();
        if let Some(n) = near {
            let foe = &run.host[n];
            let chest = run.soles(foe) + foe.size() * 0.6;
            let far = apart(here, [foe.x, foe.z]);
            let miss = (1. - self.habits.aim) * 0.12;
            let yaw = libm::atan2(foe.x - me.x, me.z - foe.z) + self.draw() * miss;
            let pitch = libm::atan2(chest - me.y, far) + self.draw() * miss * 0.6;
            let turn = angle(yaw - me.yaw);
            input.look = Some((me.yaw + clamp(turn, -0.12, 0.12), pitch));
            let steady = self.seen.is_some_and(|(_, since)| run.t - since > 0.25);
            held.aim = far > 7.;
            held.fire = steady && turn.abs() < 0.1 && far < 38. && (run.t * 1.6) % 1. < 0.7;
        }
        let gun = run.gun;
        if gun.and_then(|gun| run.rounds(gun)) == Some(0) && run.action == Action::Idle {
            input.acts.push(Act::Command(Command::Reload));
        }
        let calm = near.is_none_or(|n| apart(here, [run.host[n].x, run.host[n].z]) > 11.);
        if me.hp < 50. && calm && run.patch.is_none() && run.action == Action::Idle {
            input.acts.push(Act::Command(Command::Utility));
        }
        if let Some((goal, slack, helps)) = self.wants(run) {
            let gap = apart(here, goal);
            held.interact = helps && gap < 2.2;
            let pressed = near.filter(|&n| apart(here, [run.host[n].x, run.host[n].z]) < 5.);
            let toward = if let Some(n) = pressed.filter(|_| !helps) {
                // Out of its reach, and towards where they are going if that is not past it.
                let foe = &run.host[n];
                let unit = |x: f64, z: f64| {
                    let far = max(apart([0.; 2], [x, z]), 0.01);
                    [x / far, z / far]
                };
                let away = unit(me.x - foe.x, me.z - foe.z);
                let on = self.step(run, goal).map_or([0.; 2], |[x, z]| unit(x - me.x, z - me.z));
                let on = if gap > slack && away[0] * on[0] + away[1] * on[1] > -0.5 { on } else { [0.; 2] };
                Some([me.x + away[0] + on[0], me.z + away[1] + on[1]])
            } else if gap > slack && (near.is_none() || gap > 9. || helps) {
                self.step(run, goal)
            } else {
                None
            };
            if let Some([x, z]) = toward {
                let far = max(apart(here, [x, z]), 0.01);
                let (east, south) = ((x - me.x) / far, (z - me.z) / far);
                if near.is_none() {
                    let yaw = libm::atan2(east, -south);
                    input.look = Some((me.yaw + clamp(angle(yaw - me.yaw), -0.12, 0.12), -0.04));
                }
                let yaw = input.look.map_or(me.yaw, |(yaw, _)| yaw);
                let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
                (held.x, held.z) = (east * cos + south * sin, east * sin - south * cos);
                held.sprint = near.is_none() && gap > 8.;
            }
        }
        input.held = held;
        input
    }

    /// The next point of their way there.
    fn step(&mut self, run: &Run, goal: [f64; 2]) -> Option<[f64; 2]> {
        let land = run.land.as_deref()?;
        let here = [run.player.x, run.player.z];
        if land.straight(here, goal, 0.6) && apart(here, goal) < 30. {
            return Some(goal);
        }
        let stale = self.trail.last().is_none_or(|&end| apart(end, goal) > 5.);
        if (stale || run.t - self.planned > 6.) && run.t - self.planned > 1. {
            (self.planned, self.leg) = (run.t, 0);
            self.trail = land.trek(here, goal).unwrap_or_default();
        }
        while self.trail.get(self.leg).is_some_and(|&point| apart(point, here) < 1.4) {
            self.leg += 1;
        }
        self.trail.get(self.leg).copied()
    }
}

/// How a mission went for everybody who was no person.
#[derive(Clone, Copy, Debug, Default)]
pub(super) struct Fared {
    pub(super) flights: f64,
    pub(super) done: f64,
    pub(super) won: f64,
    pub(super) minutes: f64,
    pub(super) downs: f64,
    pub(super) left: f64,
    pub(super) harm: f64,
    pub(super) kills: f64,
    pub(super) person: f64,
    pub(super) ticks: f64,
    /// Lost with the machine, with everybody down, and still out there when the time was up.
    pub(super) lost: [f64; 3],
    /// Seconds the person lay there while somebody could bring them round, and how much of the fighting nobody was by
    /// them for.
    pub(super) lay: f64,
    pub(super) alone: f64,
}

impl Fared {
    pub(super) fn add(&mut self, other: &Self) {
        let sum = |mine: &mut f64, theirs: f64| *mine += theirs;
        sum(&mut self.flights, other.flights);
        sum(&mut self.done, other.done);
        sum(&mut self.won, other.won);
        sum(&mut self.minutes, other.minutes);
        sum(&mut self.downs, other.downs);
        sum(&mut self.left, other.left);
        sum(&mut self.harm, other.harm);
        sum(&mut self.kills, other.kills);
        sum(&mut self.person, other.person);
        sum(&mut self.ticks, other.ticks);
        sum(&mut self.lay, other.lay);
        sum(&mut self.alone, other.alone);
        for (mine, theirs) in self.lost.iter_mut().zip(other.lost) {
            sum(mine, theirs);
        }
    }

    pub(super) fn line(&self) -> String {
        let n = max(self.flights, 1.);
        let (done, won, minutes) = (100. * self.done / n, 100. * self.won / n, self.minutes / n);
        let (downs, left, harm) = (self.downs / n, self.left / n, self.harm / n);
        let (kills, person) = (self.kills / n, self.person / n);
        let [machine, all, late] = self.lost.map(|lost| 100. * lost / n);
        let (lay, alone, score) = (self.lay / n, 100. * self.alone / n, self.score());
        format!("{n:>4} flights  work done {done:>3.0}%  out alive {won:>3.0}%  {minutes:>4.1} min  downs {downs:>4.2}")
            + &format!("  left {left:>4.2}  harm {harm:>4.0}  kills {kills:>5.1}  person down {person:>4.2}")
            + &format!(" {lay:>3.0} s alone {alone:>2.0}%  lost {machine:.0}/{all:.0}/{late:.0}%  score {score:.2}")
    }

    /// What somebody who plays with them would make of it: the work done and everybody home, nobody left lying, and
    /// company in a fight.
    pub(super) fn score(&self) -> f64 {
        let n = max(self.flights, 1.);
        (self.done + 2. * self.won - self.left - 0.5 * self.downs - 0.25 * self.person - self.alone) / n
            - self.lay / n / 120.
            - self.minutes / n / 20.
    }
}

/// Gives every AI commander on a mission the same mind to begin with.
pub(super) fn endow(run: &mut Run, mind: &Mind, nature: Nature) {
    let squad = run.squad.as_mut().expect("a squad");
    for mate in squad.mates.iter().filter(|mate| mate.soldier.role.is_some()) {
        squad.wits[mate.slot as usize] = Some(Box::new(Wits::new(mind.clone(), nature)));
    }
}

/// A number as a mind writes it, in base 36.
fn base(mut number: u16) -> String {
    let mut digits = vec![];
    while number > 0 || digits.is_empty() {
        digits.push(char::from_digit(u32::from(number % 36), 36).expect("a digit"));
        number /= 36;
    }
    digits.iter().rev().collect()
}

/// One tick of a mission, with a person on the first pad.
pub(super) fn step(run: &mut Run, person: &mut Person) {
    let input = person.input(run);
    let mut seats = [None; SEATS];
    seats[0] = Some(&input);
    run.tick_company(seats);
    run.drain();
}

/// Flies one mission to its end, or for so many minutes, with somebody looking on before every tick.
pub(super) fn fly(run: &mut Run, person: &mut Person, minutes: f64, mut look: impl FnMut(&Run, &Person)) -> Fared {
    let most = (minutes * 3600.) as u32;
    let (mut ticks, mut lay, mut fights, mut alone) = (0, 0., 0., 0.);
    while ticks < most && run.ended().is_none() {
        look(run, person);
        step(run, person);
        ticks += 1;
        if ticks % 30 == 0 {
            let squad = run.squad.as_ref().expect("a squad");
            let me = [run.player.x, run.player.z];
            let lies = squad.down.is_some() && !squad.last_stand();
            let fight = run.host.iter().any(|foe| foe.hp > 0. && apart(me, [foe.x, foe.z]) < 14.);
            let by = squad.mates.iter().any(|mate| mate.up() && apart(mate.at(), me) < 20.);
            lay += f64::from(u8::from(lies)) / 2.;
            fights += f64::from(u8::from(fight));
            alone += f64::from(u8::from(fight && !by));
        }
    }
    let squad = run.squad.as_ref().expect("a squad");
    let out = run.ended() == Some(true);
    let crews = || squad.mates.iter().filter(|mate| mate.soldier.role.is_some());
    let heads = crews().count().max(1) as f64;
    Fared {
        flights: 1.,
        done: f64::from(u8::from(
            run.operation.as_ref().is_some_and(|work| work.exit().phase != crate::extraction::Phase::Locked),
        )),
        won: f64::from(u8::from(out)),
        minutes: f64::from(ticks) / 3600.,
        downs: crews().map(|mate| f64::from(squad.tallies[mate.slot as usize].falls())).sum::<f64>() / heads,
        left: if out { crews().filter(|mate| !mate.out).count() as f64 / heads } else { 1. },
        harm: crews().map(|mate| squad.tallies[mate.slot as usize].damage).sum::<f64>() / heads,
        kills: crews().map(|mate| f64::from(mate.kills)).sum::<f64>() / heads,
        person: f64::from(squad.tallies[0].falls()),
        ticks: f64::from(ticks),
        lay,
        alone: alone / max(1., fights),
        lost: match run.ended() {
            Some(true) => [0.; 3],
            None => [0., 0., 1.],
            Some(false) => {
                let machine = matches!(run.operation.as_deref(), Some(Operation::Hold(hold)) if hold.machine_lost());
                if machine { [1., 0., 0.] } else { [0., 1., 0.] }
            }
        },
    }
}

/// The mind that `MIND` names: a number is an act they always prefer, and anything else a file with a mind in it.
pub(super) fn named() -> Option<Mind> {
    let text = std::env::var("MIND").ok()?;
    Some(text.parse::<u16>().map_or_else(
        |_| Mind::read(std::fs::read_to_string(&text).expect("a mind").trim()).expect("a mind"),
        |act| Mind::read(&format!("a.1.{}.0.0.{}.0.0.0.0.0.0.0.", base(act), base(50_000))).expect("a mind"),
    ))
}

/// The people who stand in, in turn.
pub(super) const PEOPLE: [Habits; 4] = [
    Habits { aim: 0.8, bold: 0.9, kind: true },
    Habits { aim: 0.5, bold: 0.3, kind: true },
    Habits { aim: 0.7, bold: 0.8, kind: false },
    Habits { aim: 0.3, bold: 0.2, kind: false },
];

/// Runs every job on a few threads at once.
pub(super) fn spread<J: Sync, R: Send>(jobs: &[J], threads: usize, work: impl Fn(&J) -> R + Sync) -> std::vec::Vec<R> {
    let next = std::sync::atomic::AtomicUsize::new(0);
    let done = Mutex::new(std::vec::Vec::new());
    std::thread::scope(|scope| {
        for _ in 0..threads {
            scope.spawn(|| {
                loop {
                    let n = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                    let Some(job) = jobs.get(n) else { break };
                    let result = work(job);
                    done.lock().expect("no panic").push((n, result));
                }
            });
        }
    });
    let mut done = done.into_inner().expect("no panic");
    done.sort_by_key(|(n, _)| *n);
    done.into_iter().map(|(_, result)| result).collect()
}

pub(super) fn setting(name: &str, otherwise: f64) -> f64 {
    std::env::var(name).ok().and_then(|text| text.parse().ok()).unwrap_or(otherwise)
}

#[test]
#[ignore = "a measurement over saved missions, which a checkout does not hold"]
#[expect(clippy::print_stdout, clippy::disallowed_methods, reason = "its reader reads them off the terminal")]
fn academy_baseline() {
    let folder = PathBuf::from(std::env::var_os("ACADEMY").expect("ACADEMY"));
    let only = std::env::var("ONLY").unwrap_or_default();
    let (seeds, threads, minutes) =
        (setting("SEEDS", 1.) as u32, setting("THREADS", 3.) as usize, setting("MINUTES", 12.));
    let packs = packs(&folder, &only);
    let jobs: std::vec::Vec<_> = (0..seeds).flat_map(|seed| packs.iter().map(move |pack| (pack, seed))).collect();
    let began = std::time::Instant::now();
    let mind = named();
    let fared = spread(&jobs, threads, |(pack, seed)| {
        let mut run = pack.open(4242 + seed * 7919);
        if let Some(mind) = &mind {
            endow(&mut run, mind, PLAIN);
        }
        let mut person = Person::new(PEOPLE[*seed as usize % PEOPLE.len()]);
        (pack.name.clone(), fly(&mut run, &mut person, minutes, |_, _| ()))
    });
    let mut kinds: std::collections::BTreeMap<String, Fared> = std::collections::BTreeMap::new();
    let mut all = Fared::default();
    for (name, one) in &fared {
        let kind: String = name.splitn(3, '-').take(2).collect::<std::vec::Vec<_>>().join("-");
        kinds.entry(kind).or_default().add(one);
        all.add(one);
    }
    for (kind, sum) in &kinds {
        println!("{kind:<14}{}", sum.line());
    }
    let spent = began.elapsed().as_secs_f64();
    println!("{:<14}{}", "all", all.line());
    println!("{spent:.1} s, {:.1} us a tick on {threads} threads", spent * 1e6 * threads as f64 / all.ticks);
}

/// Flies a list of missions, each with a mind of its own: a line for each in `JOBS`, the mission's name, a seed and the
/// mind, or `-` for none. Answers each with what came of it, in the same order.
#[test]
#[ignore = "a measurement over saved missions, which a checkout does not hold"]
#[expect(clippy::print_stdout, reason = "its reader reads them off the terminal")]
fn academy_league() {
    let packs = packs(&PathBuf::from(std::env::var_os("ACADEMY").expect("ACADEMY")), "");
    let jobs = std::fs::read_to_string(std::env::var_os("JOBS").expect("JOBS")).expect("a list");
    let jobs: std::vec::Vec<std::vec::Vec<&str>> = jobs.lines().map(|line| line.split(' ').collect()).collect();
    let rows = spread(&jobs, setting("THREADS", 3.) as usize, |job| {
        let [name, seed, mind] = job[..] else { panic!("a mission, a seed and a mind") };
        let seed: u32 = seed.parse().expect("a seed");
        let pack = packs.iter().find(|pack| pack.name == name).expect("a mission");
        let mut run = pack.open(4242 + seed * 7919);
        if mind != "-" {
            endow(&mut run, &Mind::read(mind).expect("a mind"), PLAIN);
        }
        let mut person = Person::new(PEOPLE[seed as usize % PEOPLE.len()]);
        let went = fly(&mut run, &mut person, 12., |_, _| ());
        let Fared { done, won, minutes, downs, left, harm, kills, person, lay, alone, .. } = went;
        let work = run.operation.as_deref().map_or(0., Operation::progress);
        let parts = [done, won, minutes, downs, left, harm, kills, person, lay, alone, work, went.score()];
        format!("{name} {seed} {}", parts.map(|part| format!("{part:.3}")).join(" "))
    });
    rows.iter().for_each(|row| println!("{row}"));
}

/// How one mission went, every five seconds: `ONLY=<name>` and `SEED=<n>` say which.
#[test]
#[ignore = "a look at saved missions, which a checkout does not hold"]
#[expect(clippy::print_stdout, reason = "its reader reads them off the terminal")]
fn academy_trace() {
    let folder = PathBuf::from(std::env::var_os("ACADEMY").expect("ACADEMY"));
    let only = std::env::var("ONLY").unwrap_or_default();
    let seed = setting("SEED", 0.) as u32;
    for pack in packs(&folder, &only) {
        let mut run = pack.open(4242 + seed * 7919);
        if let Some(mind) = named() {
            endow(&mut run, &mind, PLAIN);
        }
        let mut person = Person::new(PEOPLE[seed as usize % PEOPLE.len()]);
        println!("== {}", pack.name);
        let mut fell = None;
        while run.ended().is_none() && run.t < 720. {
            let from = run.t;
            while run.ended().is_none() && run.t < from + 5. {
                step(&mut run, &mut person);
                let squad = run.squad.as_deref().expect("a squad");
                let me = [run.player.x, run.player.z];
                match (fell, squad.down.is_some()) {
                    (None, true) => {
                        let far: std::vec::Vec<_> = squad
                            .mates
                            .iter()
                            .map(|mate| format!("{:.0}{}", apart(mate.at(), me), if mate.up() { "" } else { "D" }))
                            .collect();
                        println!("   {:.0} down, last stand {}, others {}", run.t, squad.last_stand(), far.join(" "));
                        fell = Some(run.t);
                    }
                    (Some(since), false) => {
                        println!("   {:.0} up again after {:.0} s", run.t, run.t - since);
                        fell = None;
                    }
                    _ => {}
                }
            }
            let Some(squad) = run.squad.as_deref() else { break };
            let Some(work) = run.operation.as_deref() else { break };
            let exit = work.exit();
            let out = |at: [f64; 2]| apart(at, [exit.x, exit.z]);
            let post = work.post([run.player.x, run.player.z]);
            let near = run.host.iter().filter(|foe| foe.hp > 0.);
            let near = near.filter(|foe| post.is_some_and(|post| apart(post, [foe.x, foe.z]) < 40.)).count();
            let me = [run.player.x, run.player.z];
            let mut line = format!(
                "{:>5.0} {:<8} work {:>4.1} near {near:>3} | you {:>3.0}{} exit {:>3.0}",
                run.t,
                format!("{:?}", exit.phase),
                work.progress(),
                run.player.hp,
                if squad.down.is_some() { "D" } else { " " },
                out(me),
            );
            for mate in &squad.mates {
                let tally = &squad.tallies[mate.slot as usize];
                line += &format!(
                    " | {} {:>3.0}{} exit {:>3.0} k{:<3} f{} a{:<2}",
                    mate.slot,
                    mate.body.hp,
                    if mate.fall.is_some() {
                        "D"
                    } else if mate.errand.is_some() {
                        "h"
                    } else {
                        " "
                    },
                    out(mate.at()),
                    mate.kills,
                    tally.falls(),
                    squad.wits[mate.slot as usize]
                        .as_ref()
                        .and_then(|wits| wits.beat.as_ref())
                        .map_or(0, |beat| beat.act),
                );
            }
            println!("{line}");
        }
        println!("ended {:?} at {:.0}", run.ended(), run.t);
    }
}
