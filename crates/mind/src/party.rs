//! How a mind goes on a mission with some of the people it knows, and comes home to what it holds of the rest.
//!
//! At home every person has a number of their own. On a mission there are seats, so that nobody who reads what a mind
//! went down with learns whom else it knows: what it holds of anybody who is not there waits at home.

use crate::ideas::RECENT;
use crate::{Hunch, IDEAS, MOST_HUNCHES, MOST_SCENES, Mind, Nature};
use alloc::vec::Vec;
use core::mem::take;

/// How many go on a mission together, and how many of those who are gone they may still miss there.
pub const SEATS: usize = 4;
pub const MISSED: usize = 2;
/// Whoever has a seat, by seat: that they are about, and that they lie there. And somebody who is gone.
pub const WHO: u16 = 48;
pub const LIES: u16 = 68;
pub const GONE: u16 = 52;
/// At home a person has three cues from here on: they are about, they are gone, and they lie there.
pub const PEOPLE: u16 = 256;
/// The most people there are numbers for.
pub const MOST_PEOPLE: u16 = (IDEAS - PEOPLE) / 3;

/// Who has which seat on a mission, and who is missed there, by their numbers at home.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Party {
    pub seats: [Option<u16>; SEATS],
    pub gone: [Option<u16>; MISSED],
}

impl Party {
    /// What something known at home is called there, if it is there.
    fn away(&self, cue: u16) -> Option<u16> {
        let Some(at) = cue.checked_sub(PEOPLE) else {
            return Some(cue).filter(|&cue| !seated(cue));
        };
        let (person, role) = (at / 3, at % 3);
        let place = |all: &[Option<u16>]| all.iter().position(|&one| one == Some(person)).map(|at| at as u16);
        match role {
            0 => place(&self.seats).map(|seat| WHO + seat),
            1 => place(&self.gone).map(|at| GONE + at),
            _ => place(&self.seats).map(|seat| LIES + seat),
        }
    }

    /// What something met there is called at home. Somebody nobody knows by any number has no name there.
    fn home(&self, cue: u16) -> Option<u16> {
        let whose = |all: &[Option<u16>], from: u16, role: u16| {
            let person = all.get(usize::from(cue.checked_sub(from)?)).copied()?;
            Some(person.filter(|&person| person < MOST_PEOPLE).map(|person| PEOPLE + person * 3 + role))
        };
        let seat = whose(&self.seats, WHO, 0).or_else(|| whose(&self.seats, LIES, 2));
        seat.or_else(|| whose(&self.gone, GONE, 1)).unwrap_or(Some(cue).filter(|&cue| cue < PEOPLE))
    }
}

/// Whether a cue speaks of a seat, or of somebody missed there.
const fn seated(cue: u16) -> bool {
    matches!(cue, WHO..=55 | LIES..=71)
}

impl Mind {
    /// What it takes along: what it has come to expect, of whoever is there and of the world, and nobody else. What it
    /// remembers stays at home.
    #[must_use]
    pub fn sent(&self, party: &Party) -> Self {
        let mut away = self.clone();
        (away.scenes, away.hunches) = (Vec::new(), Vec::new());
        away.rename(|cue| party.away(cue));
        away
    }

    /// Brings home what it made of a mission. What came back is how it sees things now, what it holds of whoever was
    /// not there has waited for it, and what it remembers of either is kept. The mission was at `when`.
    pub fn bring(&mut self, mut back: Self, nature: &Nature, when: u32, party: &Party) {
        back.rename(|cue| party.home(cue));
        let home = take(self);
        for scene in &mut back.scenes {
            scene.when = when;
        }
        back.scenes.extend(home.scenes.iter().cloned());
        back.scenes.sort_by(|a, b| b.mark.total_cmp(&a.mark));
        back.scenes.truncate(MOST_SCENES);
        // What it goes by at home for each idea, where it still has it, and every idea of somebody who was not there.
        let stayed = |cue: u16| cue < IDEAS && party.away(cue).is_none();
        let known: Vec<Option<u16>> = (0..home.ideas.len())
            .map(|at| {
                let idea = home.ideas[at];
                if home.rests_on(at, &stayed) {
                    home.hand_idea(&mut back, idea.act, idea.pair)
                } else {
                    home.same_idea(&back, idea.act, idea.pair)
                }
            })
            .collect();
        let called = |cue: u16| match cue.checked_sub(IDEAS) {
            None => Some(cue),
            Some(at) => known.get(usize::from(at)).copied().flatten(),
        };
        for link in &home.links {
            let waited = match link.cue.checked_sub(IDEAS) {
                None => stayed(link.cue),
                Some(at) => home.rests_on(usize::from(at), &stayed),
            };
            if let Some(cue) = called(link.cue).filter(|_| waited)
                && let Err(at) = back.find(link.act, cue)
            {
                let at = back.add(nature, at, link.act, cue, link.usual);
                (back.links[at].worth, back.links[at].doubt) = (link.worth, link.doubt);
            }
        }
        for hunch in &home.hunches {
            if let [Some(a), Some(b)] = hunch.pair.map(called) {
                back.keep_hunch(Hunch { pair: if a < b { [a, b] } else { [b, a] }, ..*hunch });
            }
        }
        *self = back;
    }

    /// An eye it had on a pair before it went, beside the one it may have had there.
    fn keep_hunch(&mut self, hunch: Hunch) {
        if let Some(own) = self.hunches.iter_mut().find(|own| own.act == hunch.act && own.pair == hunch.pair) {
            (own.times, own.lean) = (own.times + hunch.times, own.lean + hunch.lean);
            if own.times > RECENT {
                (own.times, own.lean) = (own.times * 0.5, own.lean * 0.5);
            }
        } else if self.hunches.len() < MOST_HUNCHES {
            self.hunches.push(hunch);
        } else if let Some(weakest) = self.hunches.iter_mut().min_by(|a, b| a.strength().total_cmp(&b.strength()))
            && weakest.strength() < hunch.strength()
        {
            *weakest = hunch;
        }
    }

    /// Whether an idea of its own stands on anything that `so` says yes to, itself or through another idea.
    pub(crate) fn rests_on(&self, at: usize, so: &impl Fn(u16) -> bool) -> bool {
        self.ideas[at].pair.iter().any(|&half| match half.checked_sub(IDEAS) {
            None => so(half),
            Some(at) => self.rests_on(usize::from(at), so),
        })
    }
}
