//! What one cue alone cannot account for may take two. A mind keeps its eye on pairs that were so when it was wrong,
//! and a pair that keeps leaning one way becomes an idea of its own, which counts like any other cue and may be half of
//! the next idea.

use crate::law::square;
use crate::{ALWAYS, Hunch, IDEAS, Idea, MOST_HUNCHES, MOST_IDEAS, Mind, Nature};

/// How often a pair must come up, and how hard it must lean, to become an idea.
const TIMES: f64 = 8.;
const LEANS: f64 = 3.;
/// Past this many times it half forgets the older ones, so that what a pair says now still counts.
pub(crate) const RECENT: f64 = 400.;
/// An idea that says less than this after a night's sleep is let go, unless it is still new.
const SAYS: f64 = 0.0009;

impl Hunch {
    pub(crate) fn strength(&self) -> f64 {
        self.lean.abs() / roots::sqrt(self.times)
    }
}

impl Mind {
    /// `off` is how wrong it was, for better or worse, where one is as wrong as it thought it might be.
    pub(crate) fn wonder_why(&mut self, so: &[u16], act: u16, off: f64) {
        let lean = off.clamp(-3., 3.);
        for (i, &a) in so.iter().enumerate() {
            for &b in &so[i + 1..] {
                let pair = if a < b { [a, b] } else { [b, a] };
                if !self.ideas.iter().any(|idea| idea.act == act && idea.pair == pair) {
                    self.suspect(act, pair, lean);
                }
            }
        }
        let ripe = |hunch: &Hunch| hunch.times >= TIMES && hunch.strength() > LEANS;
        let best = (0..self.hunches.len())
            .filter(|&at| ripe(&self.hunches[at]))
            .max_by(|&a, &b| self.hunches[a].strength().total_cmp(&self.hunches[b].strength()));
        if self.ideas.len() < MOST_IDEAS
            && let Some(at) = best
        {
            let Hunch { act, pair, .. } = self.hunches.remove(at);
            self.ideas.push(Idea { act, pair });
            // The new idea may account for what the others leaned on.
            for hunch in self.hunches.iter_mut().filter(|hunch| hunch.act == act) {
                hunch.lean *= 0.5;
            }
        }
    }

    fn suspect(&mut self, act: u16, pair: [u16; 2], lean: f64) {
        if let Some(hunch) = self.hunches.iter_mut().find(|hunch| hunch.act == act && hunch.pair == pair) {
            (hunch.times, hunch.lean) = (hunch.times + 1., hunch.lean + lean);
            if hunch.times > RECENT {
                (hunch.times, hunch.lean) = (hunch.times * 0.5, hunch.lean * 0.5);
            }
            return;
        }
        let new = Hunch { act, pair, times: 1., lean };
        if self.hunches.len() < MOST_HUNCHES {
            self.hunches.push(new);
            return;
        }
        // A pair that explains nothing makes room, a little at a time.
        if let Some(weakest) = self.hunches.iter_mut().min_by(|a, b| a.strength().total_cmp(&b.strength())) {
            weakest.lean *= 0.7;
            if weakest.strength() < lean.abs() * 0.5 {
                *weakest = new;
            }
        }
    }

    /// Lets go of the ideas that turned out to say nothing. What others were built on stays.
    pub(crate) fn tidy(&mut self, nature: &Nature) {
        let mut at = self.ideas.len();
        while at > 0 {
            at -= 1;
            let (idea, cue) = (self.ideas[at], IDEAS + at as u16);
            let empty = self.find(idea.act, cue).is_ok_and(|link| {
                let link = self.links[link];
                square(&link.worth) < SAYS && link.doubt < nature.open * 0.5
            });
            if empty && !self.ideas.iter().any(|other| other.pair.contains(&cue)) {
                self.drop_idea(at);
            }
        }
    }

    /// Takes an idea out, and moves the ones after it up, wherever they are spoken of.
    pub(crate) fn drop_idea(&mut self, at: usize) {
        let gone = IDEAS + at as u16;
        self.ideas.remove(at);
        let moved = |cue: u16| if cue > gone { cue - 1 } else { cue };
        self.links.retain(|link| link.cue != gone);
        self.hunches.retain(|hunch| !hunch.pair.contains(&gone));
        for link in &mut self.links {
            link.cue = moved(link.cue);
        }
        for pair in
            self.ideas.iter_mut().map(|idea| &mut idea.pair).chain(self.hunches.iter_mut().map(|hunch| &mut hunch.pair))
        {
            *pair = pair.map(moved);
        }
        debug_assert!(self.links.iter().all(|link| link.cue == ALWAYS || link.cue != gone || at < self.ideas.len()));
    }
}
