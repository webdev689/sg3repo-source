//! The mind behind a WebAssembly door, for the accounts, where commanders live between missions, and for the rooms,
//! which send them down. Whoever holds a mind tells it what happened and asks it what it expects, what it would do and
//! why. The module imports nothing, so an empty import object loads it.
//!
//! Words go in and words come out, a space between them (`say`), and a mind that is open is a number until it is shut.
//! Numbers are whole, a part of something in hundred-thousandths, so that no reader of numbers comes along.
#![allow(unsafe_code, reason = "the WebAssembly door hands raw memory between JavaScript and Rust")]

use mind::{Came, INSTINCT, KINDS, MISSED, Mind, Nature, PEOPLE, PLAIN, Party};
use std::cell::RefCell;
use std::fmt::Write;
use std::str::Split;

const PARTS: f64 = 1e5;
/// Four draws of a unit's width each come this many times nearer nought than one of a size around one.
const SPREAD: f64 = 1.732;
/// The most minds open at once: whoever forgets to shut them finds out.
const MOST: usize = 64;

thread_local! {
    /// The minds that are open, by number. WebAssembly here has one thread, so these are the module's own.
    static OPEN: RefCell<Vec<Option<(Mind, Nature)>>> = const { RefCell::new(Vec::new()) };
}

type Open = Vec<Option<(Mind, Nature)>>;

/// The words after the first.
struct Words<'a>(Split<'a, char>);

impl<'a> Words<'a> {
    fn word(&mut self) -> Option<&'a str> {
        self.0.next()
    }

    fn whole<T: TryFrom<i64>>(&mut self) -> Option<T> {
        T::try_from(self.word()?.parse().ok()?).ok()
    }

    fn part(&mut self) -> Option<f64> {
        Some(self.whole::<i64>()? as f64 / PARTS)
    }

    fn came(&mut self) -> Option<Came> {
        const { assert!(KINDS == 3, "a consequence is said as three numbers") };
        Some([self.part()?, self.part()?, self.part()?])
    }

    /// What is so, with a comma between, or a dash for nothing in particular.
    fn cues(&mut self) -> Option<Vec<u16>> {
        let said = self.word()?;
        if said == "-" {
            return Some(Vec::new());
        }
        said.split(',').map(|cue| cue.parse().ok()).collect()
    }

    /// People by their numbers, a dash for a seat with nobody anybody knows in it.
    fn people<const N: usize>(&mut self) -> Option<[Option<u16>; N]> {
        let mut all = [None; N];
        for (one, said) in all.iter_mut().zip(self.word()?.split(',')) {
            *one = if said == "-" { None } else { Some(said.parse().ok()?) };
        }
        Some(all)
    }

    fn party(&mut self) -> Option<Party> {
        Some(Party { seats: self.people()?, gone: self.people::<MISSED>()? })
    }

    fn open<'b>(&mut self, all: &'b mut Open) -> Option<&'b mut (Mind, Nature)> {
        all.get_mut(self.whole::<usize>()?)?.as_mut()
    }
}

fn parts(value: f64) -> i64 {
    let value = value * PARTS;
    (if value < 0. { value - 0.5 } else { value + 0.5 }) as i64
}

/// Numbers with a space between, one row of them.
fn row(out: &mut String, numbers: impl IntoIterator<Item = i64>) {
    for (at, number) in numbers.into_iter().enumerate() {
        let _ = write!(out, "{}{number}", if at == 0 { "" } else { " " });
    }
}

fn rows<T>(all: &[T], numbers: impl Fn(&T) -> Vec<i64>) -> String {
    let mut out = String::new();
    for one in all {
        if !out.is_empty() {
            out.push('\n');
        }
        row(&mut out, numbers(one));
    }
    out
}

fn line(numbers: impl IntoIterator<Item = i64>) -> String {
    let mut out = String::new();
    row(&mut out, numbers);
    out
}

/// The same numbers around nought every time, for a mind that is stirred as it is born.
fn draws(seed: u32) -> impl FnMut() -> f64 {
    let mut state = u64::from(seed) << 1 | 1;
    let mut half = move || {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        (state >> 11) as f64 / (1_u64 << 53) as f64 - 0.5
    };
    move || (0..4).map(|_| half()).sum::<f64>() * SPREAD
}

/// Opens a mind: one written down, or a dash for what everybody is born with, or `new` for one that knows nothing.
fn open(all: &mut Open, mut words: Words<'_>) -> Option<String> {
    let mind = match words.word()? {
        "-" => Mind::read(INSTINCT.trim()).unwrap_or_default(),
        "new" => Mind::default(),
        text => Mind::read(text)?,
    };
    let nature = match words.word()? {
        "-" => PLAIN,
        text => Nature::read(text)?,
    };
    let at = all.iter().position(Option::is_none).or_else(|| {
        all.push(None);
        Some(all.len() - 1).filter(|&at| at < MOST)
    })?;
    all[at] = Some((mind, nature));
    Some(at.to_string())
}

/// What one mind tells another, as far as the other trusts it.
fn teach(all: &mut Open, mut words: Words<'_>) -> Option<String> {
    let (from, to, trust) = (words.whole::<usize>()?, words.whole::<usize>()?, words.part()?);
    let teacher = all.get(from)?.as_ref()?.0.clone();
    let (pupil, nature) = all.get_mut(to)?.as_mut()?;
    teacher.teach(pupil, nature, trust);
    Some(String::new())
}

/// A person who is gone, or who is back: what it expected of them it goes on expecting.
fn turn(mind: &mut Mind, person: u16, from: u16, to: u16) {
    let (from, to) = (PEOPLE + person * 3 + from, PEOPLE + person * 3 + to);
    mind.rename(|cue| Some(if cue == from { to } else { cue }));
}

/// Asks an open mind for something, or tells it something.
fn ask(all: &mut Open, what: &str, mut words: Words<'_>) -> Option<String> {
    if what == "shut" {
        let at = words.whole::<usize>()?;
        return all.get_mut(at)?.take().map(|_| String::new());
    }
    let (mind, nature) = words.open(all)?;
    let said = match what {
        "write" => mind.write(),
        "learn" => {
            let (when, act, came, cues) = (words.whole()?, words.whole()?, words.came()?, words.cues()?);
            let surprise = mind.learn(nature, when, &cues, act, &came);
            line([surprise.size, surprise.turn].map(parts))
        }
        "see" => {
            let (act, came, cues) = (words.whole()?, words.came()?, words.cues()?);
            let surprise = mind.see(nature, &cues, act, &came);
            line([surprise.size, surprise.turn].map(parts))
        }
        "expect" => {
            let (act, cues) = (words.whole()?, words.cues()?);
            let guess = mind.expect(nature, &cues, act);
            line(guess.worth.into_iter().chain([guess.doubt, guess.usual]).map(parts))
        }
        "choose" => {
            let may = words.word()?.split(',').map(|one| {
                let (act, lean) = one.split_once(':')?;
                Some((act.parse().ok()?, lean.parse::<i64>().ok()? as f64 / PARTS))
            });
            let may = may.collect::<Option<Vec<(u16, f64)>>>()?;
            let choice = mind.choose(nature, &words.cues()?, &may)?;
            line([choice.act, choice.over.map_or(0, |(act, _)| act)].map(i64::from))
        }
        "why" => {
            let (act, over, cues) = (words.whole()?, words.whole::<u16>()?, words.cues()?);
            let why = mind.why(nature, &cues, act, Some(over).filter(|&over| over > 0));
            rows(&why, |&(cue, says)| vec![i64::from(cue), parts(says)])
        }
        "rest" => {
            for _ in 0..words.whole::<u8>()? {
                mind.rest(nature);
            }
            String::new()
        }
        "stir" => {
            mind.stir(draws(words.whole()?));
            String::new()
        }
        "forget" => {
            let first = PEOPLE + words.whole::<u16>().filter(|&person| person < mind::MOST_PEOPLE)? * 3;
            (first..first + 3).for_each(|cue| mind.forget(cue));
            String::new()
        }
        "lose" | "find" => {
            let person = words.whole::<u16>().filter(|&person| person < mind::MOST_PEOPLE)?;
            if what == "lose" {
                turn(mind, person, 0, 1)
            } else {
                turn(mind, person, 1, 0)
            }
            String::new()
        }
        "sent" => mind.sent(&words.party()?).write(),
        "bring" => {
            let (back, when, party) = (Mind::read(words.word()?)?, words.whole()?, words.party()?);
            mind.bring(back, nature, when, &party);
            String::new()
        }
        "mood" => line([parts(mind.mood())]),
        "times" => line([i64::from(mind.times(words.whole()?))]),
        "links" => rows(mind.links(), |link| {
            let worth = link.worth.into_iter().chain([link.doubt, link.usual]).map(parts);
            [link.act, link.cue].map(i64::from).into_iter().chain(worth).collect()
        }),
        "ideas" => rows(mind.ideas(), |idea| [idea.act, idea.pair[0], idea.pair[1]].map(i64::from).into()),
        "scenes" => rows(mind.scenes(), |scene| {
            let came = scene.came.into_iter().chain([scene.turn, scene.mark]).map(parts);
            let first = [i64::from(scene.when), i64::from(scene.act), i64::from(scene.nights)];
            first.into_iter().chain(came).chain(scene.cues.iter().map(|&cue| i64::from(cue))).collect()
        }),
        _ => return None,
    };
    Some(said)
}

/// What comes of a few words; `None` for words nobody can make anything of, and for a mind nobody can read.
pub fn say(words: &str) -> Option<String> {
    let mut words = Words(words.split(' '));
    let what = words.word()?;
    let said = OPEN.try_with(|all| {
        let mut all = all.try_borrow_mut().ok()?;
        match what {
            "open" => open(&mut all, words),
            "teach" => teach(&mut all, words),
            _ => ask(&mut all, what, words),
        }
    });
    said.ok().flatten()
}

/// `length` zeroed bytes for the host to write its words into, kept until it releases them.
#[unsafe(no_mangle)]
pub extern "C" fn reserve(length: usize) -> *mut u8 {
    door::reserve(length)
}

/// Gives back bytes from `reserve` or an answer.
///
/// # Safety
/// `address` and `length` must be exactly what `reserve` returned or what an answer's number held, released once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn release(address: *mut u8, length: usize) {
    // SAFETY: the caller's promise is `door::release`'s.
    unsafe { door::release(address, length) }
}

/// What comes of the words in the `length` bytes at `address` (`say`), handed over with a `=` before it; 0 for nothing.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mind_say(address: *const u8, length: usize) -> u64 {
    // SAFETY: the caller's promise is `door::bytes_at`'s.
    let words = unsafe { door::bytes_at(address, length) };
    let said = core::str::from_utf8(words).ok().and_then(say);
    said.map_or(0, |said| door::hand_over(["=", &said].concat().into_bytes()))
}

#[cfg(test)]
#[path = "door_tests.rs"]
mod tests;
