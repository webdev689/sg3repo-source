//! What a commander holds through a tick, in the few bytes it crosses in, and the turns of a mission's ticks one after
//! another. The page steps its own run with what the bytes say too, not with what its keys said, so nothing is lost
//! between its run and the room's.

use alloc::vec::Vec;
use mission::ordnance::PIECES;
use mission::squad::SEATS;
use mission::{Act, Command, Held, Input, Options};

/// How finely a move or a turn is told: this many steps to one.
const FINE: f64 = 8192.;
/// The most acts a turn holds, two turns taken as one included: far past what hands do in a tick.
const ACTS_MOST: usize = 16;

const SPRINT: u8 = 1;
const AIM: u8 = 2;
const FIRE: u8 = 4;
const INTERACT: u8 = 8;
const BRAKE: u8 = 16;
const MEND: u8 = 32;
const ORBITALS: u8 = 64;

/// What a commander does in a tick.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Turn {
    /// Sideways and forward, and the turn and the tilt.
    axes: [i16; 4],
    keys: u8,
    look: Option<[f32; 2]>,
    acts: Vec<Act>,
}

impl Turn {
    /// An input as it crosses: no finer than a turn tells it, and only the acts a mission others are on takes.
    #[must_use]
    pub fn of(input: &Input) -> Self {
        let Held { x, z, turn, tilt, sprint, aim, fire, interact, brake, mend, orbitals } = input.held;
        let fine = |value: f64| (value * FINE).clamp(f64::from(i16::MIN), f64::from(i16::MAX)) as i16;
        let keys = [
            (sprint, SPRINT),
            (aim, AIM),
            (fire, FIRE),
            (interact, INTERACT),
            (brake, BRAKE),
            (mend, MEND),
            (orbitals, ORBITALS),
        ];
        Self {
            axes: [x, z, turn, tilt].map(fine),
            keys: keys.into_iter().filter(|(held, _)| *held).map(|(_, key)| key).sum(),
            look: input
                .look
                .map(|(yaw, pitch)| [yaw as f32, pitch as f32])
                .filter(|look| look.iter().all(|turn| turn.is_finite())),
            acts: input
                .acts
                .iter()
                .filter(|act| matches!(act, Act::Cargo(1..)) || code(act).is_some())
                .take(ACTS_MOST)
                .cloned()
                .collect(),
        }
    }

    /// What the rules step with.
    pub(crate) fn input(&self) -> Input {
        let [x, z, turn, tilt] = self.axes.map(|axis| f64::from(axis) / FINE);
        let on = |key| self.keys & key != 0;
        Input {
            held: Held {
                x,
                z,
                turn,
                tilt,
                sprint: on(SPRINT),
                aim: on(AIM),
                fire: on(FIRE),
                interact: on(INTERACT),
                brake: on(BRAKE),
                mend: on(MEND),
                orbitals: on(ORBITALS),
            },
            look: self.look.map(|[yaw, pitch]| (f64::from(yaw), f64::from(pitch))),
            acts: self.acts.clone(),
        }
    }

    /// The same held on for another tick, with nothing done anew.
    pub(crate) fn held_on(&self) -> Self {
        Self { axes: self.axes, keys: self.keys, look: None, acts: Vec::new() }
    }

    /// A throw has to follow the tick on which the selection was made, even if both arrive together.
    /// Keep whole turns waiting too where their acts would not fit across the link as one.
    pub(crate) fn can_combine(&self, next: &Self) -> bool {
        let selects = |act: &Act| {
            matches!(
                act,
                Act::Call { .. }
                    | Act::Command(
                        Command::SelectGatling | Command::SelectSupply | Command::SelectStrike | Command::SelectBoost
                    )
            )
        };
        self.acts.len() + next.acts.len() <= ACTS_MOST
            && !(next.acts.contains(&Act::Command(Command::Ordnance)) && self.acts.iter().any(selects))
    }

    /// This turn and the one after it, taken as one: nothing done in either is lost, only a tick of moving.
    pub(crate) fn with(mut self, next: Self) -> Self {
        debug_assert!(self.can_combine(&next));
        self.axes = next.axes;
        self.keys = next.keys | self.keys & (FIRE | INTERACT);
        self.look = next.look.or(self.look);
        self.acts.extend(next.acts);
        self
    }
}

/// An act in two bytes, or nothing for one a shared mission does not take.
fn code(act: &Act) -> Option<[u8; 2]> {
    match act {
        Act::Command(command) => Some([0, Command::ALL.iter().position(|one| one == command)? as u8]),
        Act::Take { slot } => Some([1, u8::try_from(*slot).ok()?]),
        Act::Options(Options { assist, story, steady }) => {
            Some([2, u8::from(*assist) | u8::from(*story) << 1 | u8::from(*steady) << 2])
        }
        Act::Call { piece } => Some([3, u8::try_from(*piece).ok()?]),
        _ => None,
    }
}

fn act([kind, what]: [u8; 2]) -> Option<Act> {
    match kind {
        0 => Command::ALL.get(usize::from(what)).copied().map(Act::Command),
        1 => (usize::from(what) < SEATS).then_some(Act::Take { slot: u32::from(what) }),
        2 => {
            let on = |bit: u8| what & bit != 0;
            (what < 8).then(|| Act::Options(Options { assist: on(1), story: on(2), steady: on(4) }))
        }
        3 => (1..=PIECES).contains(&usize::from(what)).then_some(Act::Call { piece: u32::from(what) }),
        _ => None,
    }
}

/// Reads bytes off the front of what is left, and nothing once they run out.
pub(crate) struct Reader<'a>(pub(crate) &'a [u8]);

impl Reader<'_> {
    pub(crate) fn take<const N: usize>(&mut self) -> Option<[u8; N]> {
        let (taken, rest) = self.0.split_first_chunk::<N>()?;
        self.0 = rest;
        Some(*taken)
    }
    pub(crate) fn byte(&mut self) -> Option<u8> {
        self.take::<1>().map(|[byte]| byte)
    }
    pub(crate) fn number(&mut self) -> Option<u32> {
        self.take().map(u32::from_le_bytes)
    }
}

/// Nobody is there to take a turn.
const AWAY: u8 = 1;
/// The move or the turn differs from the last, and so do the keys.
const AXES: u8 = 2;
const KEYS: u8 = 4;
const LOOK: u8 = 8;
const ACTS: u8 = 16;
/// The turn is the one after the last taken, or one whose number follows. Neither, and the last is held on.
const NEXT: u8 = 32;
const NUMBERED: u8 = 64;

/// A turn the room took, by the number the page gave it.
pub(crate) type Taken = (u32, Turn);
/// Everyone's turns in one tick, by seat, and none of one who is away.
pub(crate) type Frame = [Option<Taken>; SEATS];

/// Writes and reads turns one after another, each by what differs from the one before of the same seat. It starts from
/// nothing, so whatever is written with a new one is read without what came before it.
#[derive(Clone, Debug, Default)]
pub(crate) struct Pen([Taken; SEATS]);

impl Pen {
    pub(crate) fn write(&mut self, out: &mut Vec<u8>, seat: usize, taken: Option<&Taken>) {
        let Some((sequence, turn)) = taken else { return out.push(AWAY) };
        let (last, before) = &mut self.0[seat];
        let mut head = 0;
        let mut mark = |differs: bool, bit: u8| head |= if differs { bit } else { 0 };
        mark(turn.axes != before.axes, AXES);
        mark(turn.keys != before.keys, KEYS);
        mark(turn.look.is_some(), LOOK);
        mark(!turn.acts.is_empty(), ACTS);
        let next = *sequence == last.wrapping_add(1);
        mark(next, NEXT);
        mark(!next && sequence != last, NUMBERED);
        out.push(head);
        if head & NUMBERED != 0 {
            out.extend(sequence.to_le_bytes());
        }
        if head & AXES != 0 {
            out.extend(turn.axes.iter().flat_map(|axis| axis.to_le_bytes()));
        }
        if head & KEYS != 0 {
            out.push(turn.keys);
        }
        out.extend(turn.look.iter().flatten().flat_map(|turn| turn.to_le_bytes()));
        if head & ACTS != 0 {
            out.push(turn.acts.len() as u8);
            for order in &turn.acts {
                if let Act::Cargo(command) = order {
                    out.push(4);
                    out.extend(command.to_le_bytes());
                } else if let Some(pair) = code(order) {
                    out.extend(pair);
                }
            }
        }
        (*last, *before) = (*sequence, turn.held_on());
    }

    /// The next turn of a seat, nothing within for one who is away, and nothing at all where the bytes are not one.
    #[allow(clippy::option_option, reason = "one of them is a turn there is not, the other bytes that are none")]
    pub(crate) fn read(&mut self, from: &mut Reader<'_>, seat: usize) -> Option<Option<Taken>> {
        let head = from.byte()?;
        if head == AWAY {
            return Some(None);
        }
        let on = |bit: u8| head & bit != 0;
        if on(AWAY) || on(NEXT) && on(NUMBERED) || head > 127 {
            return None;
        }
        let (last, before) = &mut self.0[seat];
        let sequence = if on(NUMBERED) { from.number()? } else { last.wrapping_add(u32::from(on(NEXT))) };
        let mut turn = before.held_on();
        if on(AXES) {
            for axis in &mut turn.axes {
                *axis = i16::from_le_bytes(from.take()?);
            }
        }
        if on(KEYS) {
            turn.keys = from.byte()? & (SPRINT | AIM | FIRE | INTERACT | BRAKE | MEND | ORBITALS);
        }
        if on(LOOK) {
            let look = [f32::from_le_bytes(from.take()?), f32::from_le_bytes(from.take()?)];
            turn.look = Some(look).filter(|look| look.iter().all(|turn| turn.is_finite()));
            turn.look?;
        }
        if on(ACTS) {
            let count = usize::from(from.byte()?);
            if count > ACTS_MOST {
                return None;
            }
            for _ in 0..count {
                let kind = from.byte()?;
                let order = if kind == 4 {
                    let command = from.number()?;
                    (command != 0).then_some(Act::Cargo(command))?
                } else {
                    act([kind, from.byte()?])?
                };
                turn.acts.push(order);
            }
        }
        (*last, *before) = (sequence, turn.held_on());
        Some(Some((sequence, turn)))
    }
}

/// The turns `bytes` hold, one page's own, oldest first.
pub(crate) fn turns(bytes: &[u8]) -> Option<Vec<Taken>> {
    let (mut from, mut pen, mut read) = (Reader(bytes), Pen::default(), Vec::new());
    while !from.0.is_empty() {
        read.push(pen.read(&mut from, 0)??);
    }
    Some(read)
}

#[cfg(test)]
#[path = "turn_tests.rs"]
mod tests;
