//! The squad as one mind, whose thoughts are its soldiers'. It has nothing of its own to remember with: what it guesses
//! is what they guess between them, whoever is surest counting most, and what comes of it each of them learns.

use super::super::{MOST, Squad, apart};
use super::cues::cue;
use super::{WORTH, act};
use crate::extraction::Phase;
use crate::maths::max;
use crate::operation::Operation;
use crate::run::Run;
use ::mind::{Came, GAIN, HARM, KIN, Nature};
use alloc::vec::Vec;

/// What the squad may be about, by the numbers its soldiers keep it under.
pub(super) const WORK: u16 = 16;
/// Close up.
const GATHER: u16 = 17;
/// Go at the enemy.
const PRESS: u16 = 18;
/// Give ground.
const GIVE: u16 = 19;
pub(super) const ALL: [u16; 4] = [WORK, GATHER, PRESS, GIVE];

/// Seconds a squad sees one thing through, and between two looks for an enemy.
const BEAT: f64 = 6.;
const LOOKS: f64 = 0.5;
/// How much better something else must look for it to change its mind.
const HABIT: f64 = 0.01;
/// Further apart than this they are scattered, metres.
const SCATTERED: f64 = 15.;

#[derive(Clone, Debug, PartialEq)]
pub(in crate::squad) struct Call {
    act: u16,
    pub(super) cues: Vec<u16>,
    /// Who was there when it began, a bit for each pad.
    who: u8,
    /// The harm all of them had met, the harm they had done, and the work they had got through.
    stood: [f64; 3],
}

impl Call {
    pub(super) const fn act(&self) -> u16 {
        self.act
    }

    pub(super) fn cue(&self) -> Option<u16> {
        (self.act != WORK).then(|| cue::CALLED + self.act - GATHER)
    }
}

/// Whether something one of them might do is what the squad is about.
pub(super) const fn suits(call: u16, does: u16) -> bool {
    match call {
        GATHER => does == act::CLOSE,
        PRESS => matches!(does, act::PRESS | act::FLANK),
        GIVE => matches!(does, act::BACK | act::COVER),
        _ => matches!(does, act::WORK | act::GUARD),
    }
}

impl Squad {
    /// The soldiers who make up its mind, by pad.
    pub(super) fn members(&self) -> Vec<u32> {
        let thinks = |&pad: &u32| self.thinks(pad) && self.mate(pad).is_some_and(|mate| mate.up() && !mate.out);
        (0..=MOST as u32).filter(thinks).collect()
    }

    /// Once in a while, in a fight, they settle what they are about together. Nobody is bound by it.
    pub(in crate::squad) fn consult(&mut self, run: &Run) {
        if run.t < self.confers {
            return;
        }
        let members = self.members();
        let cues = if members.len() > 1 { self.sense_all(run, &members) } else { None };
        self.confers = run.t + if cues.is_some() { BEAT } else { LOOKS };
        self.look_back_together(run, cues.as_deref());
        // What they settled for one fight ends with it.
        let last = self.call.take().map(|call| call.act);
        let Some(cues) = cues else { return };
        let mut best = (f64::NEG_INFINITY, WORK);
        for act in ALL {
            let score = self.guess_together(&members, &cues, act) + if last == Some(act) { HABIT } else { 0. };
            if score > best.0 {
                best = (score, act);
            }
        }
        #[cfg(test)]
        let best = (best.0, self.wits[members[0] as usize].as_ref().map_or(best.1, |wits| wits.school.called(best.1)));
        self.call = Some(Call { act: best.1, cues, who: self.minded(), stood: self.sum_up(run) });
    }

    /// What they guess between them: the surer one of them is, the more it counts.
    fn guess_together(&self, members: &[u32], cues: &[u16], act: u16) -> f64 {
        let (mut sum, mut sure) = (0., 0.);
        for wits in members.iter().filter_map(|&pad| self.wits[pad as usize].as_ref()) {
            let guess = wits.mind.expect(&wits.nature, cues, act);
            let share = 1. / (0.02 + guess.doubt);
            sum += share * worth(&wits.nature, &guess.worth);
            sure += share;
        }
        if sure > 0. { sum / sure } else { 0. }
    }

    /// Who has a mind of their own and nobody to play them, a bit for each pad.
    fn minded(&self) -> u8 {
        (0..=MOST as u32).filter(|&pad| self.thinks(pad)).fold(0, |all, pad| all | 1 << pad)
    }

    /// What came of what they settled together, to each of them alike. Nobody can tell where somebody has joined them
    /// or gone since.
    pub(super) fn settled(&self, run: &Run) -> Option<(u16, Vec<u16>, Came)> {
        let call = self.call.as_ref().filter(|call| call.who == self.minded())?;
        let (now, heads) = (self.sum_up(run), f64::from(call.who.count_ones()));
        let [harm, dealt, work] = core::array::from_fn(|n| now[n] - call.stood[n]);
        let mut came: Came = [0.; 3];
        (came[HARM], came[GAIN]) = (harm / heads, dealt / heads / super::scale(0, WORTH) + work);
        Some((call.act, call.cues.clone(), came))
    }

    /// Each of them learns it, and whoever fell by it learns it too.
    fn look_back_together(&mut self, run: &Run, ahead: Option<&[u16]>) {
        let Some((act, cues, came)) = self.settled(run) else { return };
        for pad in (0..=MOST).filter(|&pad| self.thinks(pad as u32)).collect::<Vec<_>>() {
            let Some(wits) = &mut self.wits[pad] else { continue };
            let next = ahead.map(|cues| wits.mind.foresee(&wits.nature, cues, &ALL)).unwrap_or_default();
            let came = core::array::from_fn(|kind| came[kind] + wits.nature.sight * next[kind]);
            wits.learn(run.t, &cues, act, &came);
        }
    }

    fn sum_up(&self, run: &Run) -> [f64; 3] {
        let pads = || (0..=MOST as u32).filter(|&pad| self.thinks(pad));
        let harm = pads().map(|pad| self.harm_to(run, pad)).sum();
        let dealt = pads().map(|pad| self.tallies[pad as usize].dealt).sum();
        [harm, dealt, run.operation.as_deref().map_or(0., Operation::progress)]
    }

    /// What is so for all of them together, or nothing where no enemy is about.
    pub(super) fn sense_all(&self, run: &Run, members: &[u32]) -> Option<Vec<u16>> {
        let places: Vec<[f64; 2]> = members.iter().filter_map(|&pad| self.place(run, pad)).collect();
        let threats = places.iter().filter_map(|&at| self.threat(run, at));
        let (_, gap, near) = threats.min_by(|a, b| a.1.total_cmp(&b.1))?;
        let health = members.iter().filter_map(|&pad| self.mate(pad));
        let health: f64 = health.map(|mate| mate.body.hp / mate.soldier.max_hp()).sum::<f64>() / members.len() as f64;
        let spread = places.iter().flat_map(|&a| places.iter().map(move |&b| apart(a, b))).fold(0., max);
        let down = self.down.is_some() || self.mates.iter().any(|mate| !mate.up() && !mate.out);
        let mut cues = Vec::with_capacity(10);
        let mut so = |cue: u16, is: bool| {
            if is {
                cues.push(cue);
            }
        };
        so(cue::HURT, health < 0.6);
        so(cue::AFIELD, spread > SCATTERED);
        so(cue::CLOSE, gap < 6.);
        so(cue::NEAR, (6. ..14.).contains(&gap));
        so(cue::FEW, near <= 2);
        so(cue::MANY, near >= 6);
        so(cue::DOWN, down);
        so(cue::LAST, self.last_stand());
        if let Some(work) = run.operation.as_deref() {
            so(cue::DEFENSE, matches!(work, Operation::Hold(_)));
            so(cue::CONQUEST, matches!(work, Operation::Conquest(_)));
            so(cue::EXPEDITION, matches!(work, Operation::Expedition(_)));
            so(cue::EXIT, work.exit().phase != Phase::Locked);
        }
        Some(cues)
    }
}

fn worth(nature: &Nature, came: &Came) -> f64 {
    nature.needs[HARM] * came[HARM] + nature.needs[GAIN] * came[GAIN] + nature.needs[KIN] * came[KIN]
}
