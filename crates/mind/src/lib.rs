//! One mind, and the one law it lives by: guess what comes next, be surprised, change.
//!
//! A mind is told what is so right now, its cues, and what it may do, its acts. For each act it guesses what will come
//! of it: what hurts, what is gained, and how its own fare. It does one, and the difference between its guess and what
//! came is its surprise. What surprised it changes what it will guess. What others do is guessed by the same law, as
//! acts it only watches.
//!
//! Nothing in here knows of fear, trust or loss. They are names for what the law does: fear is harm it sees coming,
//! trust is a friend it can foretell, and loss is still expecting somebody who is gone. Whoever gives a mind a body, a
//! soldier's, a squad's or a whole Union's, says what its cues and its acts are. The law is the same for all of them.
#![no_std]

extern crate alloc;

use alloc::vec::Vec;

mod ideas;
mod law;
mod memory;
mod teach;
#[cfg(test)]
mod tests;
mod text;
mod will;

pub use will::Choice;

/// The kinds of consequence a mind tells apart: what hurts it, what it gains, and how its own fare.
pub const KINDS: usize = 3;
pub const HARM: usize = 0;
pub const GAIN: usize = 1;
pub const KIN: usize = 2;
/// What came of something, or is guessed to: one is a life, a task done, or a friend saved.
pub type Came = [f64; KINDS];

/// The cue that is always so: what comes of an act whatever else is true.
pub const ALWAYS: u16 = 0;
/// Cues from here on are ideas of the mind's own: two things that are so at once.
pub const IDEAS: u16 = 1 << 12;

/// The most a mind holds of each. Past it, what says least makes room.
pub const MOST_LINKS: usize = 384;
pub const MOST_IDEAS: usize = 24;
pub const MOST_SCENES: usize = 24;
const MOST_HUNCHES: usize = 48;

/// What a body is born with. None of it is learned.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Nature {
    /// How much each kind of consequence matters to it. Harm counts against.
    pub needs: Came,
    /// How unsure it is of what it has never met.
    pub open: f64,
    /// How fast an old certainty goes soft.
    pub drift: f64,
    /// How much what comes after counts beside what comes now.
    pub sight: f64,
    /// How much it likes to find out.
    pub wonder: f64,
    /// How much it stays at what it is doing.
    pub habit: f64,
}

/// Nobody in particular.
pub const PLAIN: Nature =
    Nature { needs: [-1., 1., 0.6], open: 0.1, drift: 0.00005, sight: 0.7, wonder: 0.3, habit: 0.03 };

/// What one cue has come to promise of one act, and how unsure of it the mind is.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Link {
    pub act: u16,
    pub cue: u16,
    pub worth: Came,
    pub doubt: f64,
}

/// How an act has gone: how often it came up, and how wrong a guess of it usually is.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Trade {
    pub act: u16,
    pub times: u32,
    pub usual: f64,
}

/// Two cues it has found to mean something only together. Either may be an idea itself.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Idea {
    pub act: u16,
    pub pair: [u16; 2],
}

/// A pair it has its eye on.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Hunch {
    act: u16,
    pair: [u16; 2],
    times: f64,
    lean: f64,
}

/// What it remembers of a moment that surprised it.
#[derive(Clone, Debug, PartialEq)]
pub struct Scene {
    /// When it was, by whatever clock its body goes by.
    pub when: u32,
    pub act: u16,
    pub cues: Vec<u16>,
    pub came: Came,
    /// Better or worse than it had guessed, by what matters to it.
    pub turn: f64,
    /// How strongly it is remembered.
    pub mark: f64,
    /// How often it has slept on it.
    pub nights: u32,
}

/// What it guesses will come of an act, and how unsure it is.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Guess {
    pub worth: Came,
    pub doubt: f64,
}

/// How wrong a guess was.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Surprise {
    /// One is as wrong as it thought it might be.
    pub size: f64,
    /// Better or worse than it had guessed, by what matters to it.
    pub turn: f64,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Mind {
    /// By act, then by cue.
    links: Vec<Link>,
    trades: Vec<Trade>,
    ideas: Vec<Idea>,
    hunches: Vec<Hunch>,
    scenes: Vec<Scene>,
    /// Whether life has lately been better or worse than it guessed.
    mood: f64,
}

impl Mind {
    #[must_use]
    pub fn links(&self) -> &[Link] {
        &self.links
    }

    #[must_use]
    pub fn ideas(&self) -> &[Idea] {
        &self.ideas
    }

    #[must_use]
    pub fn scenes(&self) -> &[Scene] {
        &self.scenes
    }

    #[must_use]
    pub const fn mood(&self) -> f64 {
        self.mood
    }

    /// How often it has done something, or seen it done.
    #[must_use]
    pub fn times(&self, act: u16) -> u32 {
        self.trades.iter().find(|trade| trade.act == act).map_or(0, |trade| trade.times)
    }
}

/// How much something that came matters to somebody.
fn weigh(needs: &Came, came: &Came) -> f64 {
    needs.iter().zip(came).map(|(need, came)| need * came).sum()
}
