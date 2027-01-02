//! How a mission ended, as each of them takes it home.

use super::super::{MOST, Squad};
use super::Wits;
use super::cues::cue;
use super::others::deed;
use crate::run::Run;
use ::mind::{Came, GAIN, HARM, KIN};
use alloc::string::String;

/// What being left behind is worse than, where one is going down for good.
const LEFT: f64 = 1.5;

impl Squad {
    /// Somebody's mind as it goes home, or nothing where they went down with none.
    pub(in crate::squad) fn mind_of(&self, run: &Run, pad: u32) -> Option<String> {
        Some(self.ends(run, pad)?.mind.write())
    }

    /// Everybody else who went down with somebody.
    fn others(&self, run: &Run, pad: u32) -> impl Iterator<Item = u32> {
        (0..=MOST as u32).filter(move |&other| other != pad && self.place(run, other).is_some())
    }

    /// How the mission ended for somebody and for those who were with them, or nothing while it goes on.
    pub(super) fn end_for(&self, run: &Run, pad: u32) -> Option<Came> {
        let won = run.ended()?;
        let out = |pad: u32| won && self.mate(pad).map_or(self.out, |mate| mate.out);
        let mut came: Came = [0.; 3];
        came[if out(pad) { GAIN } else { HARM }] = if out(pad) { 1. } else { LEFT };
        came[KIN] = -(self.others(run, pad).filter(|&other| !out(other)).count() as f64);
        Some(came)
    }

    /// What they were about when the mission ended, and how it ended for them and for those who were with them.
    pub(super) fn ends(&self, run: &Run, pad: u32) -> Option<Wits> {
        let mut wits = self.wits[pad as usize].as_deref()?.clone();
        let Some(at) = self.mates.iter().position(|mate| mate.slot == pad).filter(|_| self.thinks(pad)) else {
            return Some(wits);
        };
        let end = self.end_for(run, pad);
        let own = wits.beat.take().map(|beat| (beat.act, beat.cues, beat.stood.came(&self.stood(run, at))));
        for (act, cues, mut came) in own.into_iter().chain(self.settled(run)) {
            for (came, end) in came.iter_mut().zip(end.unwrap_or_default()) {
                *came += end;
            }
            wits.learn(run.t, &cues, act, &came);
        }
        if let Some(came) = end {
            let mut cues = super::cues::work(run.operation.as_deref());
            cues.extend(self.others(run, pad).map(|other| cue::WHO + other as u16));
            wits.learn(run.t, &cues, deed::HOME, &came);
        }
        Some(wits)
    }
}
