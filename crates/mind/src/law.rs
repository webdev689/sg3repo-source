//! The law: guess, be surprised, change.

use crate::{ALWAYS, Came, Guess, IDEAS, KINDS, Link, MOST_LINKS, Mind, Nature, Surprise, Trade, weigh};
use alloc::vec;
use alloc::vec::Vec;

/// How wrong a guess is taken to be before there is any telling, and the least it is ever taken to be.
const FIRST_USUAL: f64 = 0.1;
const LEAST_USUAL: f64 = 0.01;
/// How fast what is usual follows what comes, and how much of one shock it takes in.
const SETTLES: f64 = 0.05;
const SHOCK: f64 = 6.;
/// How fast a mood follows how life goes.
const MOODS: f64 = 0.1;

impl Mind {
    pub(crate) fn find(&self, act: u16, cue: u16) -> Result<usize, usize> {
        self.links.binary_search_by_key(&(act, cue), |link| (link.act, link.cue))
    }

    /// Everything that is so for an act: the cue that always is, those it is told, and its own ideas of them.
    pub(crate) fn so(&self, cues: &[u16], act: u16) -> Vec<u16> {
        let mut all = vec![ALWAYS];
        all.extend_from_slice(cues);
        for (at, idea) in self.ideas.iter().enumerate() {
            if idea.act == act && idea.pair.iter().all(|cue| all.contains(cue)) {
                all.push(IDEAS + at as u16);
            }
        }
        all
    }

    fn usual(&self, act: u16) -> f64 {
        self.trades.iter().find(|trade| trade.act == act).map_or(FIRST_USUAL, |trade| trade.usual)
    }

    /// What it guesses will come of an act as things are.
    #[must_use]
    pub fn expect(&self, nature: &Nature, cues: &[u16], act: u16) -> Guess {
        let mut guess = Guess { worth: [0.; KINDS], doubt: 0. };
        for cue in self.so(cues, act) {
            match self.find(act, cue) {
                Ok(at) => {
                    let link = &self.links[at];
                    for (sum, worth) in guess.worth.iter_mut().zip(link.worth) {
                        *sum += worth;
                    }
                    guess.doubt += link.doubt;
                }
                Err(_) => guess.doubt += nature.open,
            }
        }
        guess
    }

    /// How much something would surprise it, without changing it.
    #[must_use]
    pub fn surprise(&self, nature: &Nature, cues: &[u16], act: u16, came: &Came) -> Surprise {
        let guess = self.expect(nature, cues, act);
        let wrong = apart(came, &guess.worth);
        Surprise { size: square(&wrong) / (guess.doubt + self.usual(act)), turn: weigh(&nature.needs, &wrong) }
    }

    /// What came of an act, or of something it watched: it is surprised by it, changes, and may remember it.
    pub fn learn(&mut self, nature: &Nature, when: u32, cues: &[u16], act: u16, came: &Came) -> Surprise {
        let surprise = self.change(nature, cues, act, came, 1.);
        self.keep(when, cues, act, came, surprise);
        self.mood += MOODS * (surprise.turn - self.mood);
        surprise
    }

    /// `heed` is how much of a lesson it is: one where it happened, and less where it only goes over it.
    pub(crate) fn change(&mut self, nature: &Nature, cues: &[u16], act: u16, came: &Came, heed: f64) -> Surprise {
        let guess = self.expect(nature, cues, act);
        let usual = self.usual(act);
        let spread = guess.doubt + usual;
        let wrong = apart(came, &guess.worth);
        let off = square(&wrong);
        let size = off / spread;
        let turn = weigh(&nature.needs, &wrong);
        let all = self.so(cues, act);
        self.wonder_why(&all[1..], act, turn / roots::sqrt(spread));
        for &cue in &all {
            let at = self.find(act, cue).unwrap_or_else(|at| self.add(nature, at, act, cue));
            let link = &mut self.links[at];
            // Whatever was least sure takes most of the blame.
            let share = heed * link.doubt / spread;
            for (worth, wrong) in link.worth.iter_mut().zip(wrong) {
                *worth += share * wrong;
            }
            // One shock shakes it. It takes more of them to make it doubt what it has known for long.
            let shock = if size < SHOCK { size } else { SHOCK };
            let doubt = link.doubt * (1. - share) + nature.drift * (1. + shock);
            link.doubt = if doubt < nature.open { doubt } else { nature.open };
        }
        if heed == 1. {
            // One shock does not make shocks usual.
            let most = SHOCK * usual;
            let met = if off < most { off } else { most };
            self.grow_used(act, met, usual);
        }
        Surprise { size, turn }
    }

    fn grow_used(&mut self, act: u16, met: f64, usual: f64) {
        let next = usual + SETTLES * (met - usual);
        let usual = if next > LEAST_USUAL { next } else { LEAST_USUAL };
        match self.trades.iter_mut().find(|trade| trade.act == act) {
            Some(trade) => (trade.usual, trade.times) = (usual, trade.times.saturating_add(1)),
            None => self.trades.push(Trade { act, times: 1, usual }),
        }
    }

    /// A new link, in its place. A full mind first lets go of the one that says least.
    fn add(&mut self, nature: &Nature, mut at: usize, act: u16, cue: u16) -> usize {
        if self.links.len() >= MOST_LINKS
            && let Some(least) = self.least(nature, act)
        {
            self.links.remove(least);
            at -= usize::from(least < at);
        }
        self.links.insert(at, Link { act, cue, worth: [0.; KINDS], doubt: nature.open });
        at
    }

    /// The link that says least of anything but this act: small in what it promises, and unsure of it.
    fn least(&self, nature: &Nature, act: u16) -> Option<usize> {
        let says = |link: &Link| square(&link.worth) * (1. - link.doubt / nature.open);
        (0..self.links.len())
            .filter(|&at| self.links[at].act != act && self.links[at].cue != ALWAYS)
            .min_by(|&a, &b| says(&self.links[a]).total_cmp(&says(&self.links[b])))
    }
}

fn apart(came: &Came, guess: &Came) -> Came {
    core::array::from_fn(|kind| came[kind] - guess[kind])
}

pub(crate) fn square(came: &Came) -> f64 {
    came.iter().map(|part| part * part).sum()
}
