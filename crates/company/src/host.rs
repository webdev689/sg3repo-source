//! The room's run of a mission: each tick it takes one turn of each commander there, as they came, steps the run and
//! keeps what it took, for the pages now and for one who comes back.

use crate::PRINT_EVERY;
use crate::turn::{Frame, Pen, Taken, Turn, turns};
use alloc::collections::VecDeque;
use alloc::string::String;
use alloc::vec::Vec;
use mission::land::Land;
use mission::operation::Operation;
use mission::squad::{Manifest, SEATS};
use mission::{Input, Run};
use rules::TICK_HZ;

/// The most turns kept waiting of one commander: two seconds of them, as a network may hold up.
const WAITING_MOST: usize = 2 * TICK_HZ as usize;
/// A commander not heard from goes on with what they last held this long, ticks, then stands, and then is away: their
/// soldier is a squadmate until they are heard again: no sooner than their turns, held up on the way, may yet come.
const HOLDS_ON: u32 = TICK_HZ / 5;
const STANDS: u32 = 2 * TICK_HZ;
/// How often the turns waiting are judged, ticks: whatever waited all that while only holds the commander back, but for
/// a few that cover those that come a little late. That is one, one more each time none came in time, up to the most,
/// and one fewer after a while in which they all did.
const JUDGED: u32 = TICK_HZ / 2;
const SPARE: [usize; 2] = [1, 6];
const STEADY: u32 = 10 * TICK_HZ;
/// Past this many a commander is caught up at once.
const BURST: usize = 12;
/// Ticks kept in one piece. A page that comes back is sent whole ones.
const PIECE: u32 = 2 * TICK_HZ;

/// Why a commander's turns were not taken.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refused {
    /// The bytes hold no turns.
    NotTurns,
    /// They skip one.
    OutOfOrder,
}

/// One commander's place in the room.
#[derive(Clone, Debug)]
struct Seat {
    waiting: VecDeque<Taken>,
    /// The newest turn heard, and the one stepped with last.
    received: u32,
    last: Taken,
    /// Ticks since there was a turn of theirs to take.
    quiet: u32,
    /// The fewest that waited after a tick since they were last judged, and how many of them are yet to be taken
    /// beside another.
    least: usize,
    extra: usize,
    /// How many are let wait, and since when a turn has come in time for every tick.
    spare: usize,
    steady: u32,
}

impl Default for Seat {
    fn default() -> Self {
        Self {
            waiting: VecDeque::new(),
            received: 0,
            last: Taken::default(),
            quiet: 0,
            least: 0,
            extra: 0,
            spare: SPARE[0],
            steady: 0,
        }
    }
}

impl Seat {
    /// Their turn this tick, or nothing while they are away.
    fn next(&mut self, clock: u32) -> Option<Taken> {
        let Some((mut sequence, mut turn)) = self.waiting.pop_front() else {
            self.quiet = self.quiet.saturating_add(1);
            (self.least, self.extra, self.steady) = (0, 0, clock);
            if self.quiet == 1 {
                self.spare = (self.spare + 1).min(SPARE[1]);
            }
            self.last.1 = if self.quiet > HOLDS_ON { Turn::default() } else { self.last.1.held_on() };
            return (self.quiet <= STANDS).then(|| self.last.clone());
        };
        self.quiet = 0;
        let burst = self.waiting.len().checked_sub(BURST).map(|_| self.waiting.len() - self.spare);
        let more = burst.unwrap_or(self.extra.min(1));
        for (number, next) in self.waiting.drain(..more.min(self.waiting.len())) {
            (sequence, turn) = (number, turn.with(next));
        }
        self.extra = self.extra.saturating_sub(more);
        self.least = self.least.min(self.waiting.len());
        if clock.is_multiple_of(JUDGED) {
            if clock - self.steady >= STEADY {
                (self.spare, self.steady) = ((self.spare - 1).max(SPARE[0]), clock);
            }
            self.extra = self.least.saturating_sub(self.spare);
            self.least = usize::MAX;
        }
        self.last = (sequence, turn);
        Some(self.last.clone())
    }
}

/// The room's run, and every commander's place in it.
#[derive(Debug)]
pub struct Host {
    pub(crate) run: Run,
    seats: Vec<Seat>,
    clock: u32,
    /// Every turn taken since the start, in pieces.
    pieces: Vec<Vec<u8>>,
    pen: Pen,
    /// What was taken since the pages were last told.
    news: Vec<Frame>,
}

impl Host {
    /// The mission `land` and `orders` give, for those `manifest` names, or nothing where they make none.
    #[must_use]
    pub fn new(land: &[u8], orders: &[u8], manifest: &[u8], seed: u32) -> Option<Self> {
        let (run, seats) = start(land, orders, manifest, seed)?;
        let seats = alloc::vec![Seat::default(); seats];
        Some(Self { run, seats, clock: 0, pieces: Vec::new(), pen: Pen::default(), news: Vec::new() })
    }

    /// Takes a commander's message, their newest turns. One heard already is let be.
    pub fn hear(&mut self, seat: usize, bytes: &[u8]) -> Result<(), Refused> {
        let heard = turns(bytes).ok_or(Refused::NotTurns)?;
        let seat = self.seats.get_mut(seat).ok_or(Refused::NotTurns)?;
        for (sequence, turn) in heard {
            let ahead = sequence.wrapping_sub(seat.received);
            if ahead == 0 || ahead > u32::MAX / 2 {
                continue;
            }
            if ahead > 1 {
                return Err(Refused::OutOfOrder);
            }
            if seat.waiting.len() >= WAITING_MOST {
                seat.waiting.pop_front();
            }
            seat.received = sequence;
            seat.waiting.push_back((sequence, turn));
        }
        Ok(())
    }

    /// The number of a commander's newest turn heard: their page goes on from it.
    #[must_use]
    pub fn received(&self, seat: usize) -> u32 {
        self.seats.get(seat).map_or(0, |seat| seat.received)
    }

    /// A commander's page is gone, so their soldier acts for themselves at once.
    pub fn leave(&mut self, seat: usize) {
        if let Some(seat) = self.seats.get_mut(seat) {
            seat.waiting.clear();
            seat.last.0 = seat.received;
            seat.quiet = STANDS;
        }
    }

    /// Steps the mission a tick.
    pub fn tick(&mut self) {
        self.clock += 1;
        let clock = self.clock;
        let mut frame = Frame::default();
        for (turn, seat) in frame.iter_mut().zip(&mut self.seats) {
            *turn = seat.next(clock);
        }
        step(&mut self.run, &frame);
        // What was said is each page's own to hear.
        self.run.said();
        if clock % PIECE == 1 {
            self.pieces.push(clock.to_le_bytes().into());
            self.pen = Pen::default();
        }
        if let Some(piece) = self.pieces.last_mut() {
            write(&mut self.pen, piece, &frame, self.seats.len());
        }
        self.news.push(frame);
    }

    /// The turns taken since this was last asked, for every page, and the run's fingerprint after them once in a while.
    pub fn news(&mut self) -> Vec<u8> {
        let first = self.clock + 1 - self.news.len() as u32;
        let mut out: Vec<u8> = first.to_le_bytes().into();
        let mut pen = Pen::default();
        for frame in self.news.drain(..) {
            write(&mut pen, &mut out, &frame, self.seats.len());
        }
        if first / PRINT_EVERY != (self.clock + 1) / PRINT_EVERY {
            out.push(PRINT);
            out.extend(self.run.fingerprint().to_le_bytes());
        }
        out
    }

    /// The piece of the mission that holds its tick `from`, or nothing for one yet to come.
    #[must_use]
    pub fn piece(&self, from: u32) -> Option<&[u8]> {
        let piece = self.pieces.get((from.checked_sub(1)? / PIECE) as usize);
        piece.filter(|_| from <= self.clock).map(Vec::as_slice)
    }

    /// Ticks stepped.
    #[must_use]
    pub fn clock(&self) -> u32 {
        self.clock
    }

    /// Whether the squad came out with its work done, once the mission has ended.
    #[must_use]
    pub fn ended(&self) -> Option<bool> {
        self.run.ended()
    }

    /// What it did to everyone on it (`Run::aftermath`).
    #[must_use]
    pub fn aftermath(&self) -> String {
        self.run.aftermath()
    }
}

/// What stands before a fingerprint in the news: no turn begins so.
pub(crate) const PRINT: u8 = 255;

fn write(pen: &mut Pen, out: &mut Vec<u8>, frame: &Frame, seats: usize) {
    for (seat, turn) in frame.iter().enumerate().take(seats) {
        pen.write(out, seat, turn.as_ref());
    }
}

/// The run everyone starts from, and how many commanders are in it.
pub(crate) fn start(land: &[u8], orders: &[u8], manifest: &[u8], seed: u32) -> Option<(Run, usize)> {
    let (mut land, manifest) = (Land::read(land)?, Manifest::read(manifest)?);
    let operation = Operation::read(orders, &mut land)?;
    Some((Run::company(land, operation, &manifest, seed)?, manifest.commanders.len()))
}

/// Steps a run with everyone's turns.
pub(crate) fn step(run: &mut Run, frame: &Frame) {
    let inputs: [Option<Input>; SEATS] =
        core::array::from_fn(|seat| frame[seat].as_ref().map(|(_, turn)| turn.input()));
    run.tick_company(core::array::from_fn(|seat| inputs[seat].as_ref()));
}
