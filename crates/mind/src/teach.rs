//! How what one mind has found passes to another, and how a mind lets go of somebody.

use crate::{IDEAS, Link, MOST_IDEAS, MOST_LINKS, Mind, Nature};
use alloc::vec::Vec;

impl Mind {
    /// Tells another what it has found. Told is not lived: the other takes it on as far as it trusts the one who tells
    /// it, and stays unsure of it. The lesson passes on, and the memory does not.
    pub fn teach(&self, other: &mut Self, nature: &Nature, trust: f64) {
        let known = self.ideas.iter().map(|idea| self.hand_idea(other, idea.act, idea.pair)).collect::<Vec<_>>();
        for link in &self.links {
            let cue = match link.cue.checked_sub(IDEAS) {
                None => Some(link.cue),
                Some(at) => known.get(usize::from(at)).copied().flatten(),
            };
            if let Some(cue) = cue {
                other.hear(nature, Link { cue, ..*link }, trust);
            }
        }
    }

    /// Makes one that is born a little unlike everybody else: whatever it holds is nudged by about as much as it is
    /// unsure of it. `draw` gives a number around nought, of a size around one.
    pub fn stir(&mut self, mut draw: impl FnMut() -> f64) {
        for link in &mut self.links {
            let most = roots::sqrt(link.doubt);
            for worth in &mut link.worth {
                *worth += most * draw();
            }
        }
    }

    /// The other's own number for an idea of this mind's, which it takes up if it has room.
    pub(crate) fn hand_idea(&self, other: &mut Self, act: u16, pair: [u16; 2]) -> Option<u16> {
        let mut theirs = [0; 2];
        for (own, cue) in theirs.iter_mut().zip(pair) {
            *own = match cue.checked_sub(IDEAS) {
                None => cue,
                Some(at) => {
                    let idea = self.ideas.get(usize::from(at))?;
                    self.hand_idea(other, idea.act, idea.pair)?
                }
            };
        }
        theirs.sort_unstable();
        other.idea_of(act, theirs).or_else(|| {
            if other.ideas.len() >= MOST_IDEAS {
                return None;
            }
            other.ideas.push(crate::Idea { act, pair: theirs });
            Some(IDEAS + (other.ideas.len() - 1) as u16)
        })
    }

    /// The other's own number for an idea of this mind's, if it has it.
    pub(crate) fn same_idea(&self, other: &Self, act: u16, pair: [u16; 2]) -> Option<u16> {
        let mut theirs = [0; 2];
        for (own, cue) in theirs.iter_mut().zip(pair) {
            *own = match cue.checked_sub(IDEAS) {
                None => cue,
                Some(at) => {
                    let idea = self.ideas.get(usize::from(at))?;
                    self.same_idea(other, idea.act, idea.pair)?
                }
            };
        }
        theirs.sort_unstable();
        other.idea_of(act, theirs)
    }

    fn idea_of(&self, act: u16, pair: [u16; 2]) -> Option<u16> {
        let at = self.ideas.iter().position(|idea| idea.act == act && idea.pair == pair)?;
        Some(IDEAS + at as u16)
    }

    fn hear(&mut self, nature: &Nature, told: Link, trust: f64) {
        let sure = 1. - told.doubt / nature.open;
        if sure <= 0. {
            return;
        }
        match self.find(told.act, told.cue) {
            Ok(at) => {
                let own = &mut self.links[at];
                let take = trust * sure * (own.doubt / nature.open);
                for (own, theirs) in own.worth.iter_mut().zip(told.worth) {
                    *own += take * (theirs - *own);
                }
            }
            Err(at) if self.links.len() < MOST_LINKS => {
                let take = trust * sure;
                let (worth, doubt) = (told.worth.map(|worth| worth * take), nature.open * (1. - 0.5 * take));
                self.links.insert(at, Link { worth, doubt, ..told });
            }
            Err(_) => {}
        }
    }

    /// Lets go of everything it holds of a cue: what it promised, the ideas built on it, and the moments it was in.
    pub fn forget(&mut self, cue: u16) {
        let mut at = self.ideas.len();
        while at > 0 {
            at -= 1;
            if self.rests_on(at, &|half| half == cue) {
                self.drop_idea(at);
            }
        }
        self.links.retain(|link| link.cue != cue);
        self.hunches.retain(|hunch| !hunch.pair.contains(&cue));
        self.scenes.retain(|scene| !scene.cues.contains(&cue));
    }

    /// Calls cues by other names, as where a person stands for a seat on one mission. What `name` has none for goes.
    pub fn rename(&mut self, name: impl Fn(u16) -> Option<u16>) {
        let told = |cue: u16| if cue >= IDEAS { Some(cue) } else { name(cue) };
        let mut lost: Vec<u16> = self
            .links
            .iter()
            .map(|link| link.cue)
            .chain(self.ideas.iter().flat_map(|idea| idea.pair))
            .chain(self.hunches.iter().flat_map(|hunch| hunch.pair))
            .chain(self.scenes.iter().flat_map(|scene| scene.cues.iter().copied()))
            .filter(|&cue| told(cue).is_none())
            .collect();
        lost.sort_unstable();
        lost.dedup();
        for cue in lost {
            self.forget(cue);
        }
        let called = |cue: u16| told(cue).unwrap_or(cue);
        for link in &mut self.links {
            link.cue = called(link.cue);
        }
        self.links.sort_by_key(|link| (link.act, link.cue));
        self.links.dedup_by_key(|link| (link.act, link.cue));
        let pairs = self.ideas.iter_mut().map(|idea| &mut idea.pair);
        for pair in pairs.chain(self.hunches.iter_mut().map(|hunch| &mut hunch.pair)) {
            *pair = pair.map(called);
            pair.sort_unstable();
        }
        for cue in self.scenes.iter_mut().flat_map(|scene| &mut scene.cues) {
            *cue = called(*cue);
        }
    }
}
