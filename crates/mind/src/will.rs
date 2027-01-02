//! What a mind would do, of what it may, and why.

use crate::{Came, Guess, HARM, Mind, Nature, weigh};
use alloc::vec::Vec;

/// What it settled on, what it guesses will come of it, and the next best.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Choice {
    pub act: u16,
    pub guess: Guess,
    pub over: Option<(u16, Guess)>,
}

impl Mind {
    /// The act it thinks best, of those it may do. It likes to find out what it does not know, but only where the
    /// safest thing it can do is safe, and it stays at what it is doing where there is little in it.
    #[must_use]
    pub fn choose(&self, nature: &Nature, cues: &[u16], may: &[u16], now: Option<u16>) -> Option<Choice> {
        let guesses: Vec<(u16, Guess)> = may.iter().map(|&act| (act, self.expect(nature, cues, act))).collect();
        let fear = guesses.iter().map(|(_, guess)| guess.worth[HARM]).fold(1., |a, b| if b < a { b } else { a });
        let calm = (1. - fear).clamp(0., 1.);
        let score = |act: u16, guess: &Guess| {
            weigh(&nature.needs, &guess.worth)
                + nature.wonder * calm * roots::sqrt(guess.doubt)
                + if Some(act) == now { nature.habit } else { 0. }
        };
        let mut rows: Vec<(f64, u16, Guess)> =
            guesses.into_iter().map(|(act, guess)| (score(act, &guess), act, guess)).collect();
        // Of two as good, the one it was offered first.
        rows.sort_by(|a, b| b.0.total_cmp(&a.0));
        let &(_, act, guess) = rows.first()?;
        Some(Choice { act, guess, over: rows.get(1).map(|&(_, act, guess)| (act, guess)) })
    }

    /// What it thinks will come, doing its best from here.
    #[must_use]
    pub fn foresee(&self, nature: &Nature, cues: &[u16], may: &[u16]) -> Came {
        let best = may.iter().map(|&act| self.expect(nature, cues, act).worth);
        best.reduce(|a, b| if weigh(&nature.needs, &b) > weigh(&nature.needs, &a) { b } else { a }).unwrap_or_default()
    }

    /// What speaks for one act over another, or for it at all, the weightiest first: each cue and how much it says.
    #[must_use]
    pub fn why(&self, nature: &Nature, cues: &[u16], act: u16, over: Option<u16>) -> Vec<(u16, f64)> {
        let says =
            |act: u16, cue: u16| self.find(act, cue).map_or(0., |at| weigh(&nature.needs, &self.links[at].worth));
        let mut reasons: Vec<(u16, f64)> = self
            .so(cues, act)
            .into_iter()
            .map(|cue| (cue, says(act, cue) - over.map_or(0., |other| says(other, cue))))
            .collect();
        reasons.sort_by(|a, b| b.1.abs().total_cmp(&a.1.abs()).then(a.0.cmp(&b.0)));
        reasons
    }
}
