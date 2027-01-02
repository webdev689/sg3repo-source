//! A mind written down, and read back the same. Numbers are whole, so what one machine writes another reads to the
//! bit: a promise in thousandths, a doubt in hundred-thousandths. Every reader takes a mind whole or not at all.

use crate::{
    Came, GAIN, HARM, Hunch, IDEAS, Idea, KIN, KINDS, Link, MOST_HUNCHES, MOST_IDEAS, MOST_LINKS, MOST_SCENES, Mind,
    Nature, Scene, Trade,
};
use alloc::string::String;
use alloc::vec::Vec;

/// The first letter of a mind written down, which changes when its form does.
const FORM: &str = "a";
/// Base 36, lower case.
const DIGITS: &[u8; 36] = b"0123456789abcdefghijklmnopqrstuvwxyz";
const WORTH: f64 = 1e3;
const DOUBT: f64 = 1e5;
const MOST_CUES: usize = 32;
const MOST_TRADES: usize = 128;
/// No promise, turn or mark is past this.
const FAR: f64 = 1e4;

/// Writes numbers in base 36, a dot after each.
struct Pen(String);

impl Pen {
    fn whole(&mut self, value: i64) {
        if value < 0 {
            self.0.push('-');
        }
        let mut rest = value.unsigned_abs();
        let mut digits = [0_u8; 13];
        let mut count = 0;
        loop {
            digits[count] = DIGITS[(rest % 36) as usize];
            (rest, count) = (rest / 36, count + 1);
            if rest == 0 {
                break;
            }
        }
        self.0.extend(digits[..count].iter().rev().map(|&digit| char::from(digit)));
        self.0.push('.');
    }

    fn part(&mut self, value: f64, scale: f64) {
        self.whole(nearest(value * scale));
    }

    fn came(&mut self, came: &Came) {
        for &part in came {
            self.part(part, WORTH);
        }
    }
}

/// The nearest whole number, halves away from nought: the same everywhere, with no help from the platform.
fn nearest(value: f64) -> i64 {
    (if value < 0. { value - 0.5 } else { value + 0.5 }) as i64
}

/// Reads what a `Pen` wrote.
struct Eye<'a>(core::str::Split<'a, char>);

impl Eye<'_> {
    fn whole(&mut self) -> Option<i64> {
        i64::from_str_radix(self.0.next()?, 36).ok()
    }

    fn count(&mut self, most: usize) -> Option<usize> {
        usize::try_from(self.whole()?).ok().filter(|&count| count <= most)
    }

    fn cue(&mut self) -> Option<u16> {
        u16::try_from(self.whole()?).ok()
    }

    fn number(&mut self) -> Option<u32> {
        u32::try_from(self.whole()?).ok()
    }

    fn part(&mut self, scale: f64) -> Option<f64> {
        let value = self.whole()? as f64 / scale;
        (value.abs() <= FAR).then_some(value)
    }

    fn came(&mut self) -> Option<Came> {
        Some([self.part(WORTH)?, self.part(WORTH)?, self.part(WORTH)?])
    }

    fn ends(mut self) -> bool {
        self.0.next() == Some("") && self.0.next().is_none()
    }
}

impl Nature {
    #[must_use]
    pub fn write(&self) -> String {
        let mut pen = Pen(String::new());
        pen.came(&self.needs);
        for part in [self.open, self.drift, self.sight, self.wonder, self.habit] {
            pen.part(part, DOUBT);
        }
        pen.0
    }

    /// Nobody is born caring for harm, or sure of everything.
    #[must_use]
    pub fn read(text: &str) -> Option<Self> {
        let mut eye = Eye(text.split('.'));
        let needs = eye.came()?;
        let mut part = || eye.part(DOUBT);
        let nature = Self { needs, open: part()?, drift: part()?, sight: part()?, wonder: part()?, habit: part()? };
        let within = |value: f64, most: f64| (0. ..=most).contains(&value);
        let sound = needs[HARM] <= 0.
            && needs[GAIN] >= 0.
            && needs[KIN] >= 0.
            && needs.iter().all(|need| need.abs() <= 10.)
            && nature.open >= 0.001
            && within(nature.open, 10.)
            && within(nature.drift, 0.1)
            && within(nature.sight, 0.99)
            && within(nature.wonder, 10.)
            && within(nature.habit, 10.);
        (eye.ends() && sound).then_some(nature)
    }
}

impl Mind {
    /// What it has come to expect, and nothing of where that came from: no moment it remembers, and no hunch.
    #[must_use]
    pub fn write_lessons(&self) -> String {
        self.pen(false)
    }

    #[must_use]
    pub fn write(&self) -> String {
        self.pen(true)
    }

    fn pen(&self, whole: bool) -> String {
        let mut pen = Pen(String::from(FORM));
        pen.0.push('.');
        pen.whole(self.links.len() as i64);
        for link in &self.links {
            pen.whole(link.act.into());
            pen.whole(link.cue.into());
            pen.came(&link.worth);
            pen.part(link.doubt, DOUBT);
        }
        pen.whole(self.trades.len() as i64);
        for trade in &self.trades {
            pen.whole(trade.act.into());
            pen.whole(trade.times.into());
            pen.part(trade.usual, DOUBT);
        }
        pen.whole(self.ideas.len() as i64);
        for idea in &self.ideas {
            for id in [idea.act, idea.pair[0], idea.pair[1]] {
                pen.whole(id.into());
            }
        }
        let (hunches, scenes) = if whole { (&self.hunches[..], &self.scenes[..]) } else { (&[][..], &[][..]) };
        pen.whole(hunches.len() as i64);
        for hunch in hunches {
            for id in [hunch.act, hunch.pair[0], hunch.pair[1]] {
                pen.whole(id.into());
            }
            pen.part(hunch.times, WORTH);
            pen.part(hunch.lean, WORTH);
        }
        pen.whole(scenes.len() as i64);
        for scene in scenes {
            for id in [scene.when, scene.act.into(), scene.nights, scene.cues.len() as u32] {
                pen.whole(id.into());
            }
            for &cue in &scene.cues {
                pen.whole(cue.into());
            }
            pen.came(&scene.came);
            pen.part(scene.turn, WORTH);
            pen.part(scene.mark, WORTH);
        }
        pen.part(self.mood, WORTH);
        pen.0
    }

    #[must_use]
    pub fn read(text: &str) -> Option<Self> {
        let mut eye = Eye(text.strip_prefix(FORM)?.strip_prefix('.')?.split('.'));
        let mut mind = Self::default();
        for _ in 0..eye.count(MOST_LINKS)? {
            let (act, cue, worth, doubt) = (eye.cue()?, eye.cue()?, eye.came()?, eye.part(DOUBT)?);
            let after = mind.links.last().is_none_or(|last: &Link| (last.act, last.cue) < (act, cue));
            if !after || doubt < 0. {
                return None;
            }
            mind.links.push(Link { act, cue, worth, doubt });
        }
        for _ in 0..eye.count(MOST_TRADES)? {
            let trade = Trade { act: eye.cue()?, times: eye.number()?, usual: eye.part(DOUBT)? };
            if trade.usual <= 0. || mind.trades.iter().any(|other| other.act == trade.act) {
                return None;
            }
            mind.trades.push(trade);
        }
        for at in 0..eye.count(MOST_IDEAS)? {
            let idea = Idea { act: eye.cue()?, pair: [eye.cue()?, eye.cue()?] };
            // An idea stands only on what was there before it.
            if idea.pair.iter().any(|&half| half >= IDEAS + at as u16) {
                return None;
            }
            mind.ideas.push(idea);
        }
        for _ in 0..eye.count(MOST_HUNCHES)? {
            let hunch = Hunch {
                act: eye.cue()?,
                pair: [eye.cue()?, eye.cue()?],
                times: eye.part(WORTH)?,
                lean: eye.part(WORTH)?,
            };
            if hunch.times <= 0. {
                return None;
            }
            mind.hunches.push(hunch);
        }
        for _ in 0..eye.count(MOST_SCENES)? {
            let (when, act, nights, count) = (eye.number()?, eye.cue()?, eye.number()?, eye.count(MOST_CUES)?);
            let cues = (0..count).map(|_| eye.cue()).collect::<Option<Vec<u16>>>()?;
            let (came, turn, mark) = (eye.came()?, eye.part(WORTH)?, eye.part(WORTH)?);
            mind.scenes.push(Scene { when, act, cues, came, turn, mark, nights });
        }
        mind.mood = eye.part(WORTH)?;
        const { assert!(KINDS == 3, "a consequence is written as three numbers") };
        eye.ends().then_some(mind)
    }
}
