//! What they make of each other, by the same law as everything else: a mind guesses what somebody will do, sees what
//! they do, and changes. Somebody it can foretell it can count on, and somebody who is gone it goes on expecting: a
//! place beside them stays open until they have stopped looking for who stood there.

use super::super::{HEARS, MOST, Mate, Squad, apart};
use super::cues::cue;
use crate::maths::angle;
use crate::run::Run;
use ::mind::{Came, GAIN};
use alloc::sync::Arc;
use alloc::vec::Vec;
use core::f64::consts::FRAC_PI_3;

/// What they watch for in the others.
pub(in crate::squad) mod deed {
    /// Goes to whoever is down.
    pub(crate) const COMES: u16 = 32;
    /// Goes at the enemy, or gives ground.
    pub(crate) const PUSHES: u16 = 33;
    pub(crate) const YIELDS: u16 = 34;
    /// Stands on this side of where the mission has them: one of six, from straight ahead on round.
    pub(crate) const STANDS: u16 = 40;
    /// Comes home.
    pub(crate) const HOME: u16 = 48;
}

const SIDES: usize = 6;
/// Seconds between two looks at the others.
const LOOKS: f64 = 2.;
/// How far somebody must move in that time to be going at an enemy, or away from it, metres.
const MOVES: f64 = 2.5;
/// What the small things are worth, beside somebody who comes or who does not.
const LITTLE: f64 = 0.25;
/// Seconds somebody lies there before nobody is coming, and how far off somebody could be and still come, metres.
const WAITS: f64 = 12.;
const COMES: f64 = 40.;
/// Everybody this near where the mission has them stands about it, metres, once they have had these seconds.
const ABOUT: f64 = 9.;
const SETTLES: f64 = 6.;
/// Two places this near each other are one post, metres.
const SAME: f64 = 5.;
/// How much they like their own side of a post.
const OWN: f64 = 0.12;
/// How sure they are to find somebody where they used to stand for as long as they look for them there. So it takes
/// them about as long to stop as it took them to get used to it.
const LOOKS_FOR: f64 = 0.5;

/// Where everybody stood, by pad.
type Places = [Option<[f64; 2]>; MOST + 1];

#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Others {
    next: f64,
    /// Where each was at the last look, and the enemy that was nearest then.
    seen: Option<(Places, [f64; 2])>,
    /// Who lies there, since when, and whether they have learned from it.
    lies: Option<(u32, f64, bool)>,
    post: Option<Post>,
}

/// Where the mission has them, the way they came there, and the side of it they took.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Post {
    at: [f64; 2],
    ahead: f64,
    side: usize,
    since: f64,
    told: bool,
}

impl Post {
    fn side_of(&self, [x, z]: [f64; 2]) -> usize {
        let turn = angle(libm::atan2(x - self.at[0], self.at[1] - z) - self.ahead);
        (libm::round(turn / FRAC_PI_3) as i32).rem_euclid(SIDES as i32) as usize
    }

    fn bearing(&self, side: usize) -> f64 {
        self.ahead + side as f64 * FRAC_PI_3
    }
}

const fn who(pad: u32) -> u16 {
    cue::WHO + pad as u16
}

impl super::Wits {
    /// Something somebody else did, or did not do.
    fn see(&mut self, cues: &[u16], act: u16, worth: f64) {
        let mut came: Came = [0.; 3];
        came[GAIN] = worth;
        #[cfg(test)]
        self.school.notes(cues, act, &came);
        let surprise = Arc::make_mut(&mut self.mind).see(&self.nature, cues, act, &came);
        self.mark(act, &surprise);
    }

    /// The side they most expect somebody on.
    fn place_of(&self, whose: u16) -> usize {
        let sure = |side: usize| self.expects(&[whose], deed::STANDS + side as u16);
        (0..SIDES).max_by(|&a, &b| sure(a).total_cmp(&sure(b))).unwrap_or_default()
    }
}

impl Squad {
    /// Whether whoever has that pad is on their feet.
    pub(super) fn stands(&self, pad: u32) -> bool {
        if pad == self.me { self.down.is_none() } else { self.mate(pad).is_some_and(Mate::up) }
    }

    /// Everybody but one of them, by pad: where they are, and whether they stand.
    fn all_but(&self, run: &Run, slot: u32) -> Vec<(u32, [f64; 2], bool)> {
        let others = (0..=MOST as u32).filter(|&pad| pad != slot);
        others.filter_map(|pad| Some((pad, self.place(run, pad)?, self.stands(pad)))).collect()
    }

    /// What somebody else has about them that bears on what they will do.
    fn theirs(&self, run: &Run, pad: u32, foe: [f64; 2]) -> Vec<u16> {
        let mut cues = alloc::vec![who(pad)];
        let (hp, most) = match self.mate(pad) {
            Some(mate) => (mate.body.hp, mate.soldier.max_hp()),
            None => (run.player.hp, run.soldier.max_hp()),
        };
        cues.extend((hp < most * 0.6).then_some(cue::HURT));
        cues.extend(self.place(run, pad).filter(|&at| apart(at, foe) < 6.).map(|_| cue::CLOSE));
        cues
    }

    /// What they expect of whoever is nearest.
    pub(super) fn foretells(&self, run: &Run, slot: u32, pad: u32, foe: [f64; 2]) -> Option<u16> {
        let wits = self.wits[slot as usize].as_ref()?;
        let cues = self.theirs(run, pad, foe);
        let sure = |deed: u16| wits.expects(&cues, deed) > LITTLE * 0.5;
        let push = sure(deed::PUSHES).then_some(cue::PUSHES);
        push.or_else(|| sure(deed::YIELDS).then_some(cue::YIELDS))
    }

    /// How sure they are that somebody would come for whoever is down, or for them themselves.
    pub(super) fn trusts(&self, slot: u32, pad: u32, mine: bool) -> f64 {
        let cues = [who(pad), cue::MINE];
        let cues = if mine { &cues[..] } else { &cues[..1] };
        self.wits[slot as usize].as_ref().map_or(0., |wits| wits.expects(cues, deed::COMES))
    }

    /// Whether they expect anybody to go to somebody who lies there.
    pub(super) fn counts_on(&self, run: &Run, slot: u32, down: u32) -> bool {
        let Some(place) = self.place(run, down) else { return false };
        let others = self.all_but(run, slot);
        let near = others.iter().filter(|&&(pad, at, up)| up && pad != down && apart(at, place) < COMES);
        near.into_iter().any(|&(pad, ..)| self.trusts(slot, pad, false) > 0.5)
    }

    /// A look at the others, to see whether they do what was expected of them.
    pub(super) fn look_round(&mut self, run: &Run, at: usize) {
        let (slot, here) = (self.mates[at].slot, self.mates[at].at());
        let due = |wits: &super::Wits| run.t >= wits.others.next;
        if !self.wits[slot as usize].as_deref().is_some_and(due) {
            return;
        }
        let others = self.all_but(run, slot);
        self.see_moves(run, slot, here, &others);
        self.see_aid(run, slot, here, &others);
        self.see_post(run, slot, &others);
        if let Some(wits) = &mut self.wits[slot as usize] {
            wits.others.next = run.t + LOOKS;
        }
    }

    fn see_moves(&mut self, run: &Run, slot: u32, here: [f64; 2], others: &[(u32, [f64; 2], bool)]) {
        let foe = self.threat(run, here).map(|(index, ..)| [run.host[index].x, run.host[index].z]);
        let before = self.wits[slot as usize].as_ref().and_then(|wits| wits.others.seen);
        let mut now = [None; MOST + 1];
        for &(pad, place, up) in others {
            now[pad as usize] = up.then_some(place);
            let Some((seen, foe)) = before else { continue };
            let Some(was) = seen[pad as usize].filter(|_| up) else { continue };
            let cues = self.theirs(run, pad, foe);
            let moved = apart(was, foe) - apart(place, foe);
            if let Some(wits) = &mut self.wits[slot as usize] {
                wits.see(&cues, deed::PUSHES, if moved > MOVES { LITTLE } else { 0. });
                wits.see(&cues, deed::YIELDS, if moved < -MOVES { LITTLE } else { 0. });
            }
        }
        if let Some(wits) = &mut self.wits[slot as usize] {
            wits.others.seen = foe.map(|foe| (now, foe));
        }
    }

    /// Who goes to whoever is down. They themselves may be the one who lies there.
    fn see_aid(&mut self, run: &Run, slot: u32, here: [f64; 2], others: &[(u32, [f64; 2], bool)]) {
        let me = self.mate(slot).filter(|mate| !mate.up()).map(|_| (slot, here));
        let near = others.iter().filter(|&&(_, at, up)| !up && apart(at, here) < HEARS).map(|&(pad, at, _)| (pad, at));
        let down: Vec<(u32, [f64; 2])> = me.into_iter().chain(near).collect();
        let Some(wits) = &self.wits[slot as usize] else { return };
        let old = wits.others.lies.filter(|(pad, ..)| down.iter().any(|(other, _)| other == pad));
        let lies = old.or_else(|| down.first().map(|&(pad, _)| (pad, run.t, false)));
        let mut lesson = None;
        if let Some((pad, since, false)) = lies {
            let helper = self.helper_of(pad).filter(|&by| by != slot);
            let could = others.iter().filter(|&&(other, _, up)| up && other != pad);
            let place = down.iter().find(|(other, _)| *other == pad).map_or(here, |&(_, at)| at);
            let nearest = could.min_by(|a, b| apart(a.1, place).total_cmp(&apart(b.1, place)));
            lesson = helper.map(|by| (pad, by, 1.)).or_else(|| {
                let &(by, at, _) = nearest.filter(|_| run.t - since > WAITS && self.helper_of(pad).is_none())?;
                (apart(at, place) < COMES).then_some((pad, by, 0.))
            });
        }
        let Some(wits) = &mut self.wits[slot as usize] else { return };
        wits.others.lies = lies.map(|(pad, since, told)| (pad, since, told || lesson.is_some()));
        if let Some((pad, by, worth)) = lesson {
            let mut cues = alloc::vec![who(by)];
            cues.extend((pad == slot).then_some(cue::MINE));
            let mut came: Came = [0.; 3];
            came[GAIN] = worth;
            wits.learn(run.t, &cues, deed::COMES, &came);
        }
    }

    /// Where the others stand, once all have had the time to, and who is missing.
    fn see_post(&mut self, run: &Run, slot: u32, others: &[(u32, [f64; 2], bool)]) {
        let Some(wits) = &mut self.wits[slot as usize] else { return };
        let Some(post) = wits.others.post.filter(|post| !post.told && run.t - post.since > SETTLES) else { return };
        let there: Vec<_> = others.iter().filter(|&&(_, at, up)| up && apart(at, post.at) < ABOUT).collect();
        if there.is_empty() {
            return;
        }
        for &&(pad, at, _) in &there {
            let (stands, looked) = (post.side_of(at), wits.place_of(who(pad)));
            if looked != stands {
                wits.see(&[who(pad)], deed::STANDS + looked as u16, 0.);
            }
            wits.see(&[who(pad)], deed::STANDS + stands as u16, LITTLE);
        }
        // Whoever fell on the way here they look for as they do for whoever was gone before.
        let fell = others.iter().filter(|(.., up)| !up).map(|&(pad, ..)| who(pad));
        for missing in fell.chain([cue::GONE, cue::GONE + 1]) {
            if wits.mind.knows(missing) {
                let looked = wits.place_of(missing);
                wits.see(&[missing], deed::STANDS + looked as u16, 0.);
            }
        }
        if let Some(post) = &mut wits.others.post {
            post.told = true;
        }
    }

    /// Takes a side of wherever the mission has them now: one they expect nobody on, and their own if they can. They
    /// keep it while they are there.
    pub(in crate::squad) fn take_post(&mut self, run: &Run, at: usize, centre: [f64; 2], own: f64) -> Option<f64> {
        let (slot, here) = (self.mates[at].slot, self.mates[at].at());
        let wits = self.wits[slot as usize].as_ref()?;
        let old = wits.others.post;
        if let Some(post) = old.filter(|post| apart(post.at, centre) < SAME) {
            return Some(post.bearing(post.side));
        }
        let [x, z] = old.map_or(here, |post| post.at);
        let ahead = libm::atan2(centre[0] - x, z - centre[1]);
        let mut post = Post { at: centre, ahead, side: 0, since: run.t, told: false };
        let mut taken = [0.; SIDES];
        let mut looks = alloc::vec![cue::GONE, cue::GONE + 1];
        for (pad, place, up) in self.all_but(run, slot) {
            if up && apart(place, centre) < ABOUT {
                taken[post.side_of(place)] += 1.;
            } else {
                looks.push(who(pad));
            }
        }
        for missing in looks.into_iter().filter(|&missing| wits.mind.knows(missing)) {
            for (side, taken) in taken.iter_mut().enumerate() {
                let sure = wits.expects(&[missing], deed::STANDS + side as u16) / LITTLE;
                *taken += if sure > LOOKS_FOR { sure } else { 0. };
            }
        }
        let cost = |side: usize| taken[side] + OWN * angle(post.bearing(side) - own).abs();
        post.side = (0..SIDES).min_by(|&a, &b| cost(a).total_cmp(&cost(b))).unwrap_or_default();
        if let Some(wits) = &mut self.wits[slot as usize] {
            wits.others.post = Some(post);
        }
        Some(post.bearing(post.side))
    }
}
