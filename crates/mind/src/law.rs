//! The law: guess, be surprised, change.

use crate::{ALWAYS, Came, Guess, IDEAS, KINDS, Link, MOST_LINKS, MOST_TRADES, Mind, Nature, Surprise, Trade, weigh};
use alloc::vec;
use alloc::vec::Vec;

/// How wrong a guess is taken to be before there is any telling, and the least it is ever taken to be.
const FIRST_USUAL: f64 = 0.1;
const LEAST_USUAL: f64 = 0.01;
/// How slowly what is usual follows what comes at the least, and how much of one shock it takes in.
const SETTLES: f64 = 0.05;
const SHOCK: f64 = 6.;
/// Nothing is ever past doubt.
const LEAST_DOUBT: f64 = 1e-5;
/// So many times as wrong as it ever is startles it. What it was sure of it then doubts again before it changes, by so
/// much at the most, and what it took for easy to tell it takes for harder from then on, by so much of how wrong it
/// was.
const STARTLES: f64 = 25.;
pub(crate) const SHAKES: f64 = 0.05;
const STRANGER: f64 = 0.2;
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

    /// What it guesses will come of an act as things are. It is as right about it as whatever it can best tell by.
    #[must_use]
    pub fn expect(&self, nature: &Nature, cues: &[u16], act: u16) -> Guess {
        let mut guess = Guess { worth: [0.; KINDS], doubt: 0., usual: f64::INFINITY };
        for cue in self.so(cues, act) {
            match self.find(act, cue) {
                Ok(at) => {
                    let link = &self.links[at];
                    for (sum, worth) in guess.worth.iter_mut().zip(link.worth) {
                        *sum += worth;
                    }
                    guess.doubt += link.doubt;
                    guess.usual = if link.usual < guess.usual { link.usual } else { guess.usual };
                }
                Err(_) => guess.doubt += nature.open,
            }
        }
        guess.usual = if guess.usual.is_finite() { guess.usual } else { FIRST_USUAL };
        guess
    }

    /// How much something would surprise it, without changing it.
    #[must_use]
    pub fn surprise(&self, nature: &Nature, cues: &[u16], act: u16, came: &Came) -> Surprise {
        let guess = self.expect(nature, cues, act);
        let wrong = apart(came, &guess.worth);
        Surprise { size: square(&wrong) / (guess.doubt + guess.usual), turn: weigh(&nature.needs, &wrong) }
    }

    /// What came of an act, or of something it watched: it is surprised by it, changes, and may remember it.
    pub fn learn(&mut self, nature: &Nature, when: u32, cues: &[u16], act: u16, came: &Came) -> Surprise {
        let surprise = self.change(nature, cues, act, came, 1., SHAKES);
        self.keep(when, cues, act, came, surprise);
        self.mood += MOODS * (surprise.turn - self.mood);
        surprise
    }

    /// Something small it only saw. It changes by it like anything else, and neither remembers it nor feels it: where
    /// somebody always stood it goes on looking for them the longer, the longer they stood there.
    pub fn see(&mut self, nature: &Nature, cues: &[u16], act: u16, came: &Came) -> Surprise {
        self.change(nature, cues, act, came, 1., 0.)
    }

    /// `heed` is how much of a lesson it is, one where it happened and less where it only goes over it, and `shakes`
    /// how much it can shake it.
    pub(crate) fn change(
        &mut self,
        nature: &Nature,
        cues: &[u16],
        act: u16,
        came: &Came,
        heed: f64,
        shakes: f64,
    ) -> Surprise {
        let guess @ Guess { usual, .. } = self.expect(nature, cues, act);
        let wrong = apart(came, &guess.worth);
        let off = square(&wrong);
        let size = off / (guess.doubt + usual);
        let turn = weigh(&nature.needs, &wrong);
        let all = self.so(cues, act);
        self.wonder_why(&all[1..], act, turn / roots::sqrt(guess.doubt + usual));
        // Whoever never let it down shakes it when they do, and whoever always did hardly at all.
        let shock = if shakes > 0. { (off / usual / STARTLES - 1.).clamp(0., 1.) } else { 0. };
        let opens = 1. + shakes * heed * shock / guess.doubt;
        let spread = guess.doubt * opens + usual;
        for &cue in &all {
            let at = self.find(act, cue).unwrap_or_else(|at| self.add(nature, at, act, cue, usual));
            let link = &mut self.links[at];
            // Whatever was least sure takes most of the blame.
            let share = link.doubt * opens / spread;
            for (worth, wrong) in link.worth.iter_mut().zip(wrong) {
                *worth += heed * share * wrong;
            }
            let doubt = link.doubt * opens * (1. - heed * share);
            // Not `clamp`, which would bring the printing of fractions into the WebAssembly for a fault nobody can
            // make.
            let doubt = if doubt < nature.open { doubt } else { nature.open };
            link.doubt = if doubt > LEAST_DOUBT { doubt } else { LEAST_DOUBT };
            if heed == 1. {
                // One shock does not make shocks usual.
                let most = SHOCK * link.usual;
                let met = if off < most { off } else { most };
                let usual = link.usual + if share > SETTLES { share } else { SETTLES } * (met - link.usual);
                let least = LEAST_USUAL + STRANGER * off * shock;
                link.usual = if usual > least { usual } else { least };
            }
        }
        if heed == 1. {
            self.count(act);
        }
        Surprise { size, turn }
    }

    fn count(&mut self, act: u16) {
        match self.trades.iter_mut().find(|trade| trade.act == act) {
            Some(trade) => trade.times = trade.times.saturating_add(1),
            None => {
                // What it has done least it forgets the count of first.
                let rarest = (0..self.trades.len()).min_by_key(|&at| self.trades[at].times);
                if let Some(at) = rarest.filter(|_| self.trades.len() >= MOST_TRADES) {
                    self.trades.remove(at);
                }
                self.trades.push(Trade { act, times: 1 });
            }
        }
    }

    /// A new link, in its place. A full mind first lets go of the one that says least.
    pub(crate) fn add(&mut self, nature: &Nature, mut at: usize, act: u16, cue: u16, usual: f64) -> usize {
        if self.links.len() >= MOST_LINKS
            && let Some(least) = self.least(nature, act)
        {
            self.links.remove(least);
            at -= usize::from(least < at);
        }
        self.links.insert(at, Link { act, cue, worth: [0.; KINDS], doubt: nature.open, usual });
        at
    }

    /// The link that says least: small in what it promises, and unsure of it. Of this act, and of what is always so,
    /// only where there is nothing else to let go of.
    fn least(&self, nature: &Nature, act: u16) -> Option<usize> {
        let says = |link: &Link| square(&link.worth) * (1. - link.doubt / nature.open);
        let rank = |at: usize| {
            let link = &self.links[at];
            (link.cue == ALWAYS, link.act == act, says(link))
        };
        (0..self.links.len()).min_by(|&a, &b| {
            let (a, b) = (rank(a), rank(b));
            (a.0, a.1).cmp(&(b.0, b.1)).then(a.2.total_cmp(&b.2))
        })
    }
}

fn apart(came: &Came, guess: &Came) -> Came {
    core::array::from_fn(|kind| came[kind] - guess[kind])
}

pub(crate) fn square(came: &Came) -> f64 {
    came.iter().map(|part| part * part).sum()
}
