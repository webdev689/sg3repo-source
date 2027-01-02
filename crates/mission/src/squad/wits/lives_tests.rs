//! Whether a life teaches. The same three commanders fly mission after mission with the same person, take their minds
//! home and out again as they do in the game, and sleep between. Beside them fly three who are born anew for every
//! mission: whoever has lived should do better, and know whom they fly with.
//! `ACADEMY=<folder> MIND=<file> cargo test --release -p mission school_lives -- --ignored --nocapture`
use super::academy_tests::{Fared, PEOPLE, Pack, Person, fly, named, packs, setting, spread};
use super::cues::cue;
use super::others::deed;
use super::{Wits, act};
use ::mind::{GAIN, Mind, Nature, PEOPLE as FIRST, PLAIN, Party};
use alloc::boxed::Box;
use alloc::vec::Vec;
use std::path::PathBuf;
use std::{format, println};

/// The person's number at home. The commanders' are their pads.
const PERSON: u16 = 2000;
const THIRDS: usize = 3;

struct Life {
    /// How each third of it went.
    went: [Fared; THIRDS],
    homes: Vec<Mind>,
}

fn live(packs: &[Pack], life: usize, missions: usize, born: &Mind, nature: Nature, lasts: bool) -> Life {
    let party = Party { seats: [Some(PERSON), Some(1), Some(2), Some(3)], ..Party::default() };
    let mut homes = alloc::vec![born.clone(); 3];
    let mut went: [Fared; THIRDS] = core::array::from_fn(|_| Fared::default());
    for n in 0..missions {
        if !lasts {
            homes.fill(born.clone());
        }
        // Every life has missions of its own, and nobody flies one twice before all of them.
        let pack = &packs[(life * 31 + n * 7) % packs.len()];
        let mut run = pack.open(4242 + (life * missions + n) as u32 * 7919);
        let squad = run.squad.as_mut().expect("a squad");
        for (pad, home) in homes.iter().enumerate() {
            let sent = Mind::read(&home.sent(&party).write()).expect("what it wrote it can read");
            squad.wits[pad + 1] = Some(Box::new(Wits::new(sent, nature)));
        }
        let mut person = Person::new(PEOPLE[life % PEOPLE.len()]);
        went[n * THIRDS / missions].add(&fly(&mut run, &mut person, 12., |_, _| ()));
        let squad = run.squad.as_ref().expect("a squad");
        for (pad, home) in homes.iter_mut().enumerate() {
            let back = squad.mind_of(&run, pad as u32 + 1).expect("they went down with one");
            home.bring(Mind::read(&back).expect("what it wrote it can read"), &nature, n as u32, &party);
            home.rest(&nature);
        }
    }
    Life { went, homes }
}

#[test]
#[ignore = "an hour of lives over saved missions, which a checkout does not hold"]
#[expect(clippy::print_stdout, reason = "its reader reads them off the terminal")]
fn school_lives() {
    let folder = PathBuf::from(std::env::var_os("ACADEMY").expect("ACADEMY"));
    let packs = packs(&folder, &std::env::var("ONLY").unwrap_or_default());
    let (lives, missions, threads) =
        (setting("LIVES", 8.) as usize, setting("MISSIONS", 30.) as usize, setting("THREADS", 3.) as usize);
    let born = named().expect("MIND");
    let nature = Nature { drift: setting("DRIFT", PLAIN.drift), wonder: setting("WONDER", PLAIN.wonder), ..PLAIN };
    let jobs: Vec<(usize, bool)> = (0..lives).flat_map(|life| [(life, true), (life, false)]).collect();
    let all = spread(&jobs, threads, |&(life, lasts)| live(&packs, life, missions, &born, nature, lasts));
    for (kind, lasts) in [("lived", true), ("anew", false)] {
        for third in 0..THIRDS {
            let mut sum = Fared::default();
            for (life, _) in all.iter().zip(&jobs).filter(|(_, job)| job.1 == lasts) {
                sum.add(&life.went[third]);
            }
            println!("{:<9}{}", format!("{kind} {third}"), sum.line());
        }
    }
    for (life, (n, _)) in all.iter().zip(&jobs).filter(|(_, job)| job.1) {
        let person = FIRST + PERSON * 3;
        for (at, home) in life.homes.iter().enumerate() {
            let trust = |who: u16| home.expect(&nature, &[who], deed::COMES);
            let (you, mate) = (trust(person), trust(FIRST + ((at as u16 + 1) % 3 + 1) * 3));
            println!(
                "life {n} kind {}: {} links, {} ideas, mood {:+.2}, you come {:.2} (usually {:.3} off), a mate {:.2} \
                 (usually {:.3} off), presses with many near {:+.2}",
                PEOPLE[n % PEOPLE.len()].kind,
                home.links().len(),
                home.ideas().len(),
                home.mood(),
                you.worth[GAIN],
                you.usual,
                mate.worth[GAIN],
                mate.usual,
                home.expect(&nature, &[cue::NEAR, cue::MANY, cue::BESIDE, 21], act::PRESS).worth[0],
            );
        }
    }
}
