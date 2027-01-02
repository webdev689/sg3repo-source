//! The school: practice missions by the hundred, flown in the real rules, and what came of everything anybody tried in
//! them, learned by one mind. What is left of it is what everybody is born with (`instinct.txt`).
//! `ACADEMY=<folder> TO=<folder> cargo test --release -p mission school -- --ignored --nocapture`
use super::academy_tests::{Fared, PEOPLE, Pack, Person, endow, fly, packs, setting, spread, step};
use super::others::deed;
use super::{BEAT, Beat, MOST, Stood, Wits, act, call};
use crate::run::Run;
use crate::tick::DT;
use ::mind::{Came, Choice, KINDS, Mind, Nature, PLAIN};
use alloc::vec::Vec;
use std::path::PathBuf;
use std::string::String;
use std::{format, println};

/// What the teacher has somebody try instead of what they would, and the squad they belong to. Whoever sits still
/// learns nothing by what they do themselves, and what they saw the others do is written down.
#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Seat {
    told: Option<u16>,
    called: Option<u16>,
    still: bool,
    saw: Vec<(Vec<u16>, u16, Came)>,
}

impl Seat {
    /// Whether that is all there is to it.
    pub(super) fn notes(&mut self, cues: &[u16], act: u16, came: &Came) -> bool {
        let others = act >= deed::COMES;
        if self.still && others {
            self.saw.push((cues.to_vec(), act, *came));
        }
        self.still && !others
    }

    pub(super) fn instead(&self, choice: Choice, may: &[(u16, f64)]) -> Choice {
        let told = self.told.filter(|told| may.iter().any(|(act, _)| act == told));
        Choice { act: told.unwrap_or(choice.act), ..choice }
    }

    pub(super) fn called(&self, call: u16) -> u16 {
        self.called.unwrap_or(call)
    }
}

/// A weight as the league has it, `SCALES=worth,share,pity,bond`, or as the game does.
pub(super) fn scale(which: usize, plain: f64) -> f64 {
    static ALL: std::sync::OnceLock<Vec<Option<f64>>> = std::sync::OnceLock::new();
    let all = ALL.get_or_init(|| {
        let said = std::env::var("SCALES").unwrap_or_default();
        said.split(',').map(|one| one.parse().ok()).collect()
    });
    all.get(which).copied().flatten().unwrap_or(plain)
}

/// What one step of the way came to: the harm they met, the harm they did, the work done, whom they got back on their
/// feet, what befell those near them, and how many lay there. The weights come later.
type Step = [f64; 6];

/// One thing tried out: what was so, what it was, what each step after it came to, and how the mission ended for them
/// if it did.
struct Told {
    cues: Vec<u16>,
    act: u16,
    steps: Vec<Step>,
    end: Option<Came>,
}

/// Numbers from nought to one, and the same ones every time.
fn chances(mut seed: u32) -> impl FnMut() -> f64 {
    move || {
        seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        f64::from(seed >> 8) / f64::from(1_u32 << 24)
    }
}

/// How many steps ahead they look when they try something out in their mind's eye, each as long as a beat.
const AHEAD: f64 = 8.;

fn wits_of(run: &mut Run, pad: usize) -> Option<&mut Wits> {
    run.squad.as_mut()?.wits[pad].as_deref_mut()
}

fn beat_of(run: &Run, pad: usize) -> Option<&Beat> {
    run.squad.as_ref()?.wits[pad].as_ref()?.beat.as_ref()
}

/// The next while for those on these pads, to each of them alike, with everybody doing their best.
fn lived(run: &mut Run, person: &mut Person, pads: &[u32], (cues, act): (Vec<u16>, u16)) -> Option<Told> {
    let stand = |run: &Run| -> Option<Vec<Stood>> {
        let squad = run.squad.as_deref()?;
        let at = |pad: u32| squad.mates.iter().position(|mate| mate.slot == pad);
        pads.iter().map(|&pad| Some(squad.stood(run, at(pad)?))).collect()
    };
    let each = 1. / pads.len() as f64;
    let (mut stood, mut steps) = (stand(run)?, Vec::new());
    for _ in 0..setting("AHEAD", AHEAD) as usize {
        let until = run.t + BEAT - DT / 2.;
        while run.t < until && run.ended().is_none() {
            step(run, person);
        }
        let now = stand(run)?;
        let mut sum: Step = [0.; 6];
        for (was, now) in stood.iter().zip(&now) {
            let near = (0..=MOST).filter(|pad| was.near >> pad & 1 == 1);
            let felt: f64 = near.map(|pad| now.others[pad] - was.others[pad]).sum();
            let raised = f64::from(now.raised.saturating_sub(was.raised));
            let parts =
                [now.harm - was.harm, now.dealt - was.dealt, now.work - was.work, raised, felt, f64::from(now.lying)];
            sum.iter_mut().zip(parts).for_each(|(sum, part)| *sum += each * part);
        }
        steps.push(sum);
        stood = now;
        if run.ended().is_some() {
            let mut came: Came = [0.; KINDS];
            for end in pads.iter().filter_map(|&pad| run.squad.as_deref()?.end_for(run, pad)) {
                came.iter_mut().zip(end).for_each(|(came, end)| *came += each * end);
            }
            return Some(Told { cues, act, steps, end: Some(came) });
        }
    }
    Some(Told { cues, act, steps, end: None })
}

/// The same moment once more.
fn again(run: &Run, person: &Person) -> (Run, Person) {
    let mut run = run.clone();
    for pad in 0..=MOST {
        if let Some(wits) = wits_of(&mut run, pad) {
            wits.school.saw.clear();
        }
    }
    (run, person.clone())
}

/// What each thing somebody could do now would come to. Every one of them is tried out in the real rules from this same
/// moment.
fn imagine(run: &Run, person: &Person, pad: usize) -> Vec<Told> {
    let was = beat_of(run, pad).map(|beat| beat.began);
    let all = (act::WORK..=act::SHIELD).filter_map(|act| {
        let (mut run, mut person) = again(run, person);
        wits_of(&mut run, pad)?.school.told = Some(act);
        // They settle it within a few ticks, or something else has come up.
        let new = |run: &Run| beat_of(run, pad).is_some_and(|beat| Some(beat.began) != was);
        for _ in 0..4 {
            if !new(&run) {
                step(&mut run, &mut person);
            }
        }
        let cues = beat_of(&run, pad).filter(|beat| new(&run) && beat.act == act)?.cues.clone();
        wits_of(&mut run, pad)?.school.told = None;
        lived(&mut run, &mut person, &[pad as u32], (cues, act))
    });
    all.collect()
}

/// The same for what the squad could settle together, if it is about to.
fn imagine_together(run: &Run, person: &Person) -> Vec<Told> {
    let all = call::ALL.into_iter().filter_map(|call| {
        let (mut run, mut person) = again(run, person);
        let tell = |run: &mut Run, called: Option<u16>| {
            for pad in 0..=MOST {
                if let Some(wits) = wits_of(run, pad) {
                    wits.school.called = called;
                }
            }
        };
        tell(&mut run, Some(call));
        step(&mut run, &mut person);
        let squad = run.squad.as_deref()?;
        let (pads, cues) = (squad.members(), squad.call.as_ref()?.cues.clone());
        tell(&mut run, None);
        lived(&mut run, &mut person, &pads, (cues, call))
    });
    all.collect()
}

/// A moment written down, a line for each thing that was tried out. One thing alone says nothing of what would have
/// been better.
fn write(out: &mut String, head: &str, all: &[Told]) {
    if all.len() < 2 {
        return;
    }
    out.push_str(&format!("= {head}\n"));
    for Told { cues, act, steps, end } in all {
        let steps = steps.iter().map(|step| list(step)).collect::<Vec<_>>().join(";");
        out.push_str(&format!("{act} {} {steps} {}\n", list(cues), end.map_or_else(|| "-".into(), |end| list(&end))));
    }
}

fn list<T: Copy + Into<f64>>(all: &[T]) -> String {
    all.iter().map(|&one| format!("{:.4}", one.into())).collect::<Vec<_>>().join(",").replace(".0000", "")
}

/// A flight with pupils on every pad but the person's, who do what the mind says and nothing else. At `share` of their
/// moments everything they could do is tried out.
fn dream_flight(pack: &Pack, seed: u32, mind: &Mind, share: f64) -> (Fared, String) {
    let mut run = pack.open(4242 + seed * 7919);
    endow(&mut run, mind, Nature { wonder: 0., ..PLAIN });
    let name = pack.name.bytes().fold(seed * 31, |sum, byte| sum * 31 % 1_000_003 + u32::from(byte));
    let mut person = Person::new(PEOPLE[name as usize % PEOPLE.len()]);
    let (mut dreams, mut chance) = (String::new(), chances(name));
    (0..=MOST).for_each(|pad| wits_of(&mut run, pad).into_iter().for_each(|wits| wits.school.still = true));
    let fared = fly(&mut run, &mut person, 12., |run, person| {
        let head = |who: &str| format!("{} {seed} {:.0} {who}", pack.name, run.t);
        for pad in 0..=MOST {
            let due = beat_of(run, pad).is_some_and(|beat| (run.t - beat.began - BEAT + DT).abs() < DT / 2.);
            if due && chance() < share {
                write(&mut dreams, &head(&format!("{pad}")), &imagine(run, person, pad));
            }
        }
        let squad = run.squad.as_deref().expect("a squad");
        if squad.call.is_some() && run.t + DT * 1.5 > squad.confers && chance() < share {
            write(&mut dreams, &head("all"), &imagine_together(run, person));
        }
    });
    // Most of what they see of the others is where they move, and a little of that goes a long way.
    for pad in 0..=MOST {
        for (cues, act, came) in
            wits_of(&mut run, pad).into_iter().flat_map(|wits| core::mem::take(&mut wits.school.saw))
        {
            if !matches!(act, deed::PUSHES | deed::YIELDS) || chance() < 0.04 {
                dreams.push_str(&format!("~ {act} {} {}\n", list(&cues), list(&came)));
            }
        }
    }
    (fared, dreams)
}

/// Everybody flies with what a mind knows, and at `DREAMS` of their moments everything they could do is tried out and
/// written down.
#[test]
#[ignore = "an hour over saved missions, which a checkout does not hold"]
#[expect(clippy::print_stdout, clippy::disallowed_methods, reason = "its reader reads them off the terminal")]
fn school_dreams() {
    let folder = PathBuf::from(std::env::var_os("ACADEMY").expect("ACADEMY"));
    let to = PathBuf::from(std::env::var_os("TO").expect("TO"));
    let only = std::env::var("ONLY").unwrap_or_default();
    let (first, rounds) = (setting("FIRST", 0.) as u32, setting("ROUNDS", 1.) as u32);
    let mind = std::env::var("MIND").map_or_else(
        |_| Mind::default(),
        |path| Mind::read(std::fs::read_to_string(path).expect("a mind").trim()).expect("a mind"),
    );
    let packs = packs(&folder, &only);
    std::fs::create_dir_all(&to).expect("a folder");
    for round in first..first + rounds {
        let (began, mut all) = (std::time::Instant::now(), Fared::default());
        let flown = spread(&packs, setting("THREADS", 3.) as usize, |pack| {
            let (fared, dreams) = dream_flight(pack, round, &mind, setting("DREAMS", 0.08));
            std::fs::write(to.join(format!("{}-{round}.txt", pack.name)), dreams).expect("room");
            fared
        });
        flown.iter().for_each(|fared| all.add(fared));
        println!("round {round:>2} {} {:.0} s", all.line(), began.elapsed().as_secs_f64());
    }
}
