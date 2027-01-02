//! What an AI commander can tell of a fight at a glance, in the numbers their mind keeps it under. They know what a
//! soldier standing there would: what they see, how they are, and who is by them.

use super::super::arms::{comes, exposed};
use super::super::{MOST, Squad, apart};
use super::Call;
use crate::extraction::Phase;
use crate::foes::siege::Quarry;
use crate::operation::Operation;
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

/// What may be so. What is learned outlives a mission, so a number is never given to anything else.
pub(in crate::squad) mod cue {
    pub(crate) const HURT: u16 = 1;
    pub(crate) const BADLY: u16 = 2;
    /// Little left in the magazine.
    pub(crate) const LOW: u16 = 3;
    /// No Medpatch left.
    pub(crate) const BARE: u16 = 4;
    /// Just hit, by somebody they can see.
    pub(crate) const PINNED: u16 = 5;
    pub(crate) const ALONE: u16 = 6;
    pub(crate) const BESIDE: u16 = 7;
    /// Far from where the mission wants them.
    pub(crate) const AFIELD: u16 = 8;
    /// An enemy is after them.
    pub(crate) const HUNTED: u16 = 9;
    /// The nearest enemy is further off than their gun is any good.
    pub(crate) const BEYOND: u16 = 10;
    pub(crate) const CLOSE: u16 = 16;
    pub(crate) const NEAR: u16 = 17;
    pub(crate) const FEW: u16 = 18;
    pub(crate) const MANY: u16 = 19;
    pub(crate) const UNSEEN: u16 = 20;
    /// And what the nearest of them is, by `contact_class`, 1 to 7.
    pub(crate) const KIND: u16 = 20;
    pub(crate) const DEFENSE: u16 = 32;
    pub(crate) const CONQUEST: u16 = 33;
    pub(crate) const EXPEDITION: u16 = 34;
    pub(crate) const HARD: u16 = 35;
    /// The work is done, and the way out open.
    pub(crate) const EXIT: u16 = 36;
    /// No revive is left.
    pub(crate) const LAST: u16 = 37;
    /// Somebody in particular, by pad: that they are about, and that they lie there. And two who were always there and
    /// are gone.
    pub(crate) use ::mind::{GONE, LIES, WHO};
    /// Somebody lies on the ground.
    pub(crate) const DOWN: u16 = 56;
    /// They expect whoever is nearest to go at the enemy, or to give ground.
    pub(crate) const PUSHES: u16 = 57;
    pub(crate) const YIELDS: u16 = 58;
    /// They expect somebody to go to whoever lies there, or nobody.
    pub(crate) const COUNTED: u16 = 59;
    pub(crate) const LEFT: u16 = 60;
    /// It was they themselves who lay there.
    pub(crate) const MINE: u16 = 61;
    /// Whoever lies there is a few steps off.
    pub(crate) const BY: u16 = 62;
    /// The way out has been called, and will not wait.
    pub(crate) const GOING: u16 = 63;
    /// The squad is closing up, and after it: going at the enemy, and giving ground.
    pub(crate) const CALLED: u16 = 64;
}

/// What kind of mission it is.
pub(super) fn work(operation: Option<&Operation>) -> Vec<u16> {
    let Some(work) = operation else { return Vec::new() };
    let (kind, level) = match work {
        Operation::Hold(hold) => (Some(cue::DEFENSE), hold.level),
        Operation::Conquest(fight) => (Some(cue::CONQUEST), fight.level),
        Operation::Expedition(site) => (Some(cue::EXPEDITION), site.level),
        Operation::Sortie(sortie) => (None, sortie.level),
    };
    kind.into_iter().chain((level >= 3).then_some(cue::HARD)).collect()
}

/// How far off an enemy is their concern, and how far off one is close and is near, metres.
const CONCERN: f64 = 35.;
const CLOSE: f64 = 6.;
const NEAR: f64 = 14.;
/// So many within the near distance are few, and so many are many.
const FEW: usize = 2;
const MANY: usize = 6;
/// Somebody this near is beside them, and nobody within this is alone, metres.
const BESIDE: f64 = 8.;
const ALONE: f64 = 20.;
/// This far from the work is afield, metres.
const AFIELD: f64 = 18.;

/// A fight as one of them has it before them.
pub(super) struct Sensed {
    pub(super) cues: Vec<u16>,
    /// Where the nearest enemy is.
    pub(super) foe: [f64; 2],
    pub(super) gap: f64,
}

impl Squad {
    /// The nearest enemy that comes for anybody, and how many are near.
    pub(super) fn threat(&self, run: &Run, at: [f64; 2]) -> Option<(usize, f64, usize)> {
        let hot = run.t < self.hot;
        let (mut nearest, mut near) = (None, 0);
        for (index, foe) in run.host.iter().enumerate() {
            if foe.kind == Kind::Nest || !exposed(foe) || !hot && !comes(foe) {
                continue;
            }
            let gap = apart(at, [foe.x, foe.z]);
            near += usize::from(gap < NEAR);
            if gap < nearest.map_or(CONCERN, |(_, gap)| gap) {
                nearest = Some((index, gap));
            }
        }
        nearest.map(|(index, gap)| (index, gap, near))
    }

    /// Everything one of them can tell right now, or nothing where no enemy is about.
    pub(super) fn sense(&self, run: &Run, at: usize) -> Option<Sensed> {
        let mate = &self.mates[at];
        let (here, slot) = (mate.at(), mate.slot);
        let (index, gap, near) = self.threat(run, here)?;
        let foe = &run.host[index];
        let mut cues = Vec::with_capacity(16);
        let mut so = |cue: u16, is: bool| {
            if is {
                cues.push(cue);
            }
        };
        let health = mate.body.hp / mate.soldier.max_hp();
        so(cue::HURT, (0.3..0.6).contains(&health));
        so(cue::BADLY, health < 0.3);
        so(cue::LOW, mate.rounds * 4 < mate.kit.arms().mag);
        so(cue::BARE, mate.patches == 0);
        so(cue::PINNED, mate.pinned());
        so(cue::HUNTED, run.host.iter().any(|foe| foe.hp > 0. && foe.after == Quarry::Player && foe.prey == slot));
        so(cue::BEYOND, gap > mate.kit.reach());
        so(cue::CLOSE, gap < CLOSE);
        so(cue::NEAR, (CLOSE..NEAR).contains(&gap));
        so(cue::FEW, near <= FEW);
        so(cue::MANY, near >= MANY);
        so(cue::UNSEEN, mate.mind.target.is_none());
        so(cue::KIND + u16::from(foe.contact_class()), true);
        if let Some(work) = run.operation.as_deref() {
            let exit = work.exit().phase;
            so(cue::EXIT, exit != Phase::Locked);
            so(cue::GOING, matches!(exit, Phase::Arriving | Phase::Closing));
            so(cue::AFIELD, work.post(here).is_some_and(|post| apart(post, here) > AFIELD));
        }
        so(cue::LAST, self.last_stand());
        cues.extend(self::work(run.operation.as_deref()));
        self.beside_them(run, at, [foe.x, foe.z], &mut cues);
        cues.extend(self.call.as_ref().and_then(Call::cue));
        Some(Sensed { cues, foe: [foe.x, foe.z], gap })
    }

    /// Who is by them, and what they expect of them.
    fn beside_them(&self, run: &Run, at: usize, foe: [f64; 2], cues: &mut Vec<u16>) {
        let mate = &self.mates[at];
        let gaps = (0..=MOST as u32).filter(|&pad| pad != mate.slot).filter_map(|pad| {
            let up = if pad == self.me { self.down.is_none() } else { self.mate(pad)?.up() };
            Some((pad, up, apart(self.place(run, pad)?, mate.at())))
        });
        let (mut nearest, mut down) = (None, None::<(u32, f64)>);
        for (pad, up, gap) in gaps {
            if !up {
                if gap < down.map_or(super::super::HEARS, |(_, near)| near) {
                    down = Some((pad, gap));
                }
            } else if gap < nearest.map_or(f64::INFINITY, |(_, near)| near) {
                nearest = Some((pad, gap));
            }
        }
        match nearest {
            Some((pad, gap)) if gap < ALONE => {
                cues.push(cue::WHO + pad as u16);
                if gap < BESIDE {
                    cues.push(cue::BESIDE);
                }
                cues.extend(self.foretells(run, mate.slot, pad, foe));
            }
            _ => cues.push(cue::ALONE),
        }
        if let Some((pad, gap)) = down {
            cues.extend([cue::DOWN, cue::LIES + pad as u16]);
            cues.extend((gap < BESIDE).then_some(cue::BY));
            cues.push(if self.counts_on(run, mate.slot, pad) { cue::COUNTED } else { cue::LEFT });
        }
    }
}
