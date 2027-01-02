//! What an AI commander does of their own accord, and how they learn by it. They go down with a mind of their own
//! (the `mind` crate): it guesses what would come of each thing they could do as things are, they do what looks best,
//! and what then comes of it changes what it guesses next time.
//!
//! It has a say where no order has: in a fight, over whether to go to whoever lies there now or to fight first, and
//! over what to do with the seconds until the way out goes (`mind/goals.rs`). One who goes down with no mind does as
//! they did before there were any.

use super::mind::{Goal, RUNS};
use super::{MOST, Squad, apart};
use crate::json::{Value, Writer};
use crate::run::Run;
use crate::tick::DT;
use ::mind::{Came, GAIN, HARM, KIN, Mind, Nature, PLAIN, Surprise};
use alloc::boxed::Box;
use alloc::sync::Arc;
use alloc::vec::Vec;

#[cfg(test)]
mod academy_tests;
mod call;
mod cues;
mod home;
#[cfg(test)]
mod lives_tests;
mod others;
mod places;
#[cfg(test)]
mod school_tests;
#[cfg(test)]
mod tests;

pub(super) use call::Call;
#[cfg(test)]
use school_tests::scale;
#[cfg(not(test))]
const fn scale(_: usize, plain: f64) -> f64 {
    plain
}
use cues::Sensed;
use others::Others;

/// What they may do, by the numbers their minds keep it under. What is learned outlives a mission, so a number is
/// never given to anything else.
pub(super) mod act {
    /// Go on with the mission's work, or stand where it wants somebody.
    pub(crate) const WORK: u16 = 1;
    /// Go at the enemy, as near as their gun likes it.
    pub(crate) const PRESS: u16 = 2;
    /// Give ground, towards the others where they can.
    pub(crate) const BACK: u16 = 3;
    /// Get a wall between them and the enemy.
    pub(crate) const COVER: u16 = 4;
    /// Come at the enemy from the side.
    pub(crate) const FLANK: u16 = 5;
    /// Close up with whoever is nearest.
    pub(crate) const CLOSE: u16 = 6;
    /// Stand and fight where they are.
    pub(crate) const GUARD: u16 = 7;
    /// Go to whoever lies there and see to them, or go on with them over their shoulders.
    pub(crate) const HELP: u16 = 8;
    /// Put down whoever is over their shoulders, to fight.
    pub(crate) const DROP: u16 = 9;
    /// Stand between an enemy and whoever it is after.
    pub(crate) const SHIELD: u16 = 10;
}

/// What has a claim on them while an enemy is about.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Task {
    /// The mission's work, or a place it wants somebody.
    Work,
    /// Somebody who lies there, by pad, whom they were sent to.
    Aid(u32),
    /// Whoever is over their shoulders, by pad.
    Load(u32),
}

/// Seconds they see one thing through before they think again.
pub(super) const BEAT: f64 = 2.;
/// Seconds between two looks for an enemy while there is none.
const LOOKS: f64 = 0.3;
/// How near a place they have got to it, metres.
const THERE: f64 = 0.9;
/// Seconds they may put off somebody who lies there. From then on they go, whatever comes of it.
const PUTS_OFF: f64 = 8.;
/// The harm done to enemies that is worth as much as a task of the mission's.
const WORTH: f64 = 30.;
/// How much of what befalls the others near them is theirs to feel.
const SHARE: f64 = 0.5;
/// What it is to see somebody lie there for as long as they do one thing.
const PITY: f64 = 0.05;
/// What belonging is worth: how much better something looks when it is what the squad is about.
const BOND: f64 = 0.015;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Wits {
    // A page copies the run many times a second, and a mind changes once in two seconds.
    mind: Arc<Mind>,
    nature: Nature,
    beat: Option<Beat>,
    /// When they next look for an enemy.
    next: f64,
    /// Whom they were sent to, and when they go at the latest.
    owes: Option<(u32, f64)>,
    others: Others,
    /// Tells two minds apart that have not learned the same.
    stamp: u32,
    #[cfg(test)]
    school: school_tests::Seat,
}

/// What they are trying, what was so when they began, and how things stood.
#[derive(Clone, Debug, PartialEq)]
struct Beat {
    act: u16,
    task: Task,
    cues: Vec<u16>,
    /// Where it takes them, and whether they have got there.
    spot: Option<[f64; 3]>,
    there: bool,
    began: f64,
    /// When they were last free to go on with it.
    kept: f64,
    stood: Stood,
}

/// How things stand with one of the squad and those near them, so that what comes of a while can be told.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Stood {
    harm: f64,
    dealt: f64,
    raised: u32,
    work: f64,
    others: [f64; MOST + 1],
    /// Who is near enough for what befalls them to be their concern, a bit for each pad.
    near: u8,
    /// How many lie on the ground.
    lying: u32,
}

/// The minds of those who go down with one, by pad.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Minds(pub(super) [Option<Box<Wits>>; MOST + 1]);

impl Minds {
    /// Those that `"soldiers"` names. A mind nobody can read stays at home, and its soldier does as they did before
    /// there were any.
    pub(super) fn read(said: &Value) -> Self {
        let Some(Value::Array(all)) = said.get("soldiers") else { return Self::default() };
        Self(core::array::from_fn(|pad| {
            let one = all.get(pad)?;
            let mind = Mind::read(one.get("mind")?.text()?)?;
            let nature = one.get("nature").and_then(Value::text).and_then(Nature::read).unwrap_or(PLAIN);
            Some(Box::new(Wits::new(mind, nature)))
        }))
    }
}

impl Wits {
    pub(super) fn new(mind: Mind, nature: Nature) -> Self {
        Self {
            mind: Arc::new(mind),
            nature,
            beat: None,
            next: 0.,
            owes: None,
            others: Others::default(),
            stamp: 0,
            #[cfg(test)]
            school: school_tests::Seat::default(),
        }
    }

    /// Something they did, or saw somebody do, has come to this.
    fn learn(&mut self, now: f64, cues: &[u16], act: u16, came: &Came) {
        #[cfg(test)]
        if self.school.notes(cues, act, came) {
            return;
        }
        let surprise = Arc::make_mut(&mut self.mind).learn(&self.nature, now as u32, cues, act, came);
        self.mark(act, &surprise);
    }

    /// Two minds that have not learned the same things have not the same stamp.
    fn mark(&mut self, act: u16, surprise: &Surprise) {
        self.stamp = self.stamp.rotate_left(5) ^ (surprise.turn.to_bits() >> 20) as u32 ^ u32::from(act);
    }

    /// Somebody else has their soldier now, or they have just got them back. What was done in between teaches nothing.
    pub(super) fn let_go(&mut self) {
        (self.beat, self.owes, self.others) = (None, None, Others::default());
    }

    /// Their commander has told them to see to somebody, which is not for them to put off.
    pub(super) fn told(&mut self, patient: u32) {
        self.owes = Some((patient, 0.));
    }

    /// How sure they are that somebody will do something, from 0 to 1.
    fn expects(&self, cues: &[u16], act: u16) -> f64 {
        self.mind.expect(&self.nature, cues, act).worth[GAIN].clamp(0., 1.)
    }

    /// What a page and a room must agree on.
    pub(super) fn write(&self, out: &mut Writer<'_>) {
        out.whole("wits", self.stamp);
        if let Some(beat) = &self.beat {
            out.whole("tries", u32::from(beat.act));
            out.number("began", beat.began);
            if let Some(spot) = beat.spot {
                out.list("bent", &spot);
            }
        }
    }
}

impl Stood {
    fn came(&self, now: &Self) -> Came {
        let mut came = [0.; 3];
        came[HARM] = now.harm - self.harm;
        came[GAIN] = (now.dealt - self.dealt) / scale(0, WORTH) + now.work - self.work;
        let others = (0..=MOST).filter(|pad| self.near >> pad & 1 == 1);
        let felt: f64 = others.map(|pad| now.others[pad] - self.others[pad]).sum();
        let pity = scale(2, PITY) * f64::from(now.lying);
        came[KIN] = f64::from(now.raised.saturating_sub(self.raised)) - scale(1, SHARE) * felt - pity;
        came
    }
}

impl Squad {
    /// Whether they think for themselves now: one with a mind, whom nobody plays.
    fn thinks(&self, pad: u32) -> bool {
        self.wits[pad as usize].is_some() && self.mate(pad).is_some_and(|mate| !self.played(mate))
    }

    /// All the harm somebody has met: one is a whole life, and going down is as bad as that again.
    fn harm_to(&self, run: &Run, pad: u32) -> f64 {
        let full = self.mate(pad).map_or(run.soldier, |mate| mate.soldier).max_hp();
        let tally = &self.tallies[pad as usize];
        tally.damage / full + f64::from(tally.falls())
    }

    fn stood(&self, run: &Run, at: usize) -> Stood {
        let mate = &self.mates[at];
        let mut near = 0;
        let others = core::array::from_fn(|pad| {
            let pad = pad as u32;
            let close = self.place(run, pad).is_some_and(|place| apart(place, mate.at()) < super::HEARS);
            near |= u8::from(close && pad != mate.slot) << pad;
            self.harm_to(run, pad)
        });
        let tally = &self.tallies[mate.slot as usize];
        Stood {
            harm: self.harm_to(run, mate.slot),
            dealt: tally.dealt,
            raised: tally.raises(),
            work: run.operation.as_deref().map_or(0., crate::operation::Operation::progress),
            others,
            near,
            lying: (0..=MOST as u32).filter(|&pad| pad != mate.slot && self.lies(pad)).count() as u32,
        }
    }

    /// What they were about came to an end before they had thought again: they fell, or something else had a claim on
    /// them. And what they see of the others goes on whatever they do.
    pub(super) fn look_back(&mut self, run: &Run, at: usize) {
        let slot = self.mates[at].slot;
        if !self.thinks(slot) {
            return;
        }
        self.look_round(run, at);
        // With their hands on somebody they are still about it.
        let kneels = self.busy(slot);
        let Some(beat) = self.wits[slot as usize].as_mut().and_then(|wits| wits.beat.as_mut()) else { return };
        if kneels {
            beat.kept = run.t;
        } else if run.t - beat.kept > DT * 1.5 {
            self.close(run, at, None);
        }
    }

    /// What came of what they tried, with what they now see ahead of them.
    fn close(&mut self, run: &Run, at: usize, ahead: Option<(&[u16], &[u16])>) {
        let (slot, up) = (self.mates[at].slot as usize, self.mates[at].up());
        let now = self.stood(run, at);
        let Some(wits) = &mut self.wits[slot] else { return };
        let Some(beat) = wits.beat.take() else { return };
        let mut came = beat.stood.came(&now);
        if let Some((cues, may)) = ahead.filter(|_| up) {
            let next = wits.mind.foresee(&wits.nature, cues, may);
            for (came, next) in came.iter_mut().zip(next) {
                *came += wits.nature.sight * next;
            }
        }
        wits.learn(run.t, &beat.cues, beat.act, &came);
    }

    /// Where their own choice takes them: nowhere while no enemy is about, and where they choose to go on with what has
    /// a claim on them.
    pub(super) fn by_choice(&mut self, run: &Run, at: usize, task: Task) -> Option<Goal> {
        let slot = self.mates[at].slot as usize;
        let wits = self.wits[slot].as_ref()?;
        let going = wits.beat.as_ref().is_some_and(|beat| beat.task == task && run.t - beat.began < BEAT);
        if !going && (wits.beat.is_some() || run.t >= wits.next) {
            self.decide(run, at, task);
        }
        let beat = self.wits[slot].as_mut()?.beat.as_mut()?;
        beat.kept = run.t;
        if beat.act == act::DROP {
            // Nobody holds on to somebody they were not sent for.
            self.mates[at].errand = None;
            return Some(self.mates[at].stay());
        }
        let (act, [x, feet, z]) = (beat.act, beat.spot?);
        // Whoever keeps away from somebody of their own accord is not stuck on the way there.
        self.mates[at].mind.balked = 0.;
        let gap = apart(self.mates[at].at(), [x, z]);
        beat.there |= gap < THERE;
        // Once there they fight as anybody does where they belong. On the way there they only step out of harm's way.
        let (bent, pad) = (!beat.there, (!beat.there).then_some(slot as u32));
        let hurry = matches!(act, act::CLOSE | act::SHIELD) && gap > RUNS * 1.5;
        Some(Goal { pad, at: [x, z], slack: THERE, hurry, bent, feet: Some(feet) })
    }

    /// Closes what they were about and takes up what now looks best.
    fn decide(&mut self, run: &Run, at: usize, task: Task) {
        let slot = self.mates[at].slot as usize;
        let Some(sensed) = self.sense(run, at) else {
            self.close(run, at, None);
            if let Some(wits) = &mut self.wits[slot] {
                wits.next = run.t + LOOKS;
            }
            return;
        };
        let spots = self.choices(run, at, task, &sensed);
        let may: Vec<u16> = spots.iter().map(|&(act, _)| act).collect();
        let last = self.wits[slot].as_ref().and_then(|wits| wits.beat.as_ref()).map(|beat| beat.act);
        self.close(run, at, Some((&sensed.cues, &may)));
        let call = self.call.as_ref().map(Call::act);
        let Some(wits) = &self.wits[slot] else { return };
        let Nature { habit, needs, .. } = wits.nature;
        let suits = |act| call.is_some_and(|call| call::suits(call, act));
        let lean = |act| {
            f64::from(u8::from(suits(act))) * scale(3, BOND) * needs[KIN] + if last == Some(act) { habit } else { 0. }
        };
        let may: Vec<(u16, f64)> = may.iter().map(|&act| (act, lean(act))).collect();
        let Some(choice) = wits.mind.choose(&wits.nature, &sensed.cues, &may) else { return };
        #[cfg(test)]
        let choice = wits.school.instead(choice, &may);
        let (act, cues, stood) = (choice.act, sensed.cues, self.stood(run, at));
        let spot = spots.iter().find(|(of, _)| *of == act).and_then(|&(_, spot)| spot);
        if let Some(wits) = &mut self.wits[slot] {
            wits.beat = Some(Beat { act, task, cues, spot, there: false, began: run.t, kept: run.t, stood });
        }
    }

    /// What they may do about it, and where each takes them. Going on with what has a claim on them is always among it,
    /// and all there is once they have put somebody off for long enough.
    fn choices(&mut self, run: &Run, at: usize, task: Task, sensed: &Sensed) -> Vec<(u16, Option<[f64; 3]>)> {
        let Task::Aid(patient) = task else {
            return if task == Task::Work {
                self.spots(run, at, sensed)
            } else {
                [act::HELP, act::DROP].map(|act| (act, None)).into()
            };
        };
        let Some(wits) = &mut self.wits[self.mates[at].slot as usize] else { return Vec::new() };
        let (_, until) =
            *wits.owes.insert(wits.owes.filter(|(pad, _)| *pad == patient).unwrap_or((patient, run.t + PUTS_OFF)));
        if run.t > until {
            return [(act::HELP, None)].into();
        }
        let mut spots = self.spots(run, at, sensed);
        for (act, _) in &mut spots {
            if *act == act::WORK {
                *act = act::HELP;
            }
        }
        spots
    }
}
