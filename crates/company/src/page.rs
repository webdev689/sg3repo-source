//! A page's run of a mission it shares: one it steps only with the turns the room took, so it is the room's own, and a
//! copy a moment ahead for the page to show, which has its own commander's newest turns too.

use crate::host::{PRINT, start, step};
use crate::turn::{Frame, Pen, Reader, Taken, Turn};
use alloc::collections::VecDeque;
use alloc::string::String;
use alloc::vec::Vec;
use mission::parts::Mark;
use mission::squad::{Place, Word};
use mission::{Event, Input, Run};
use rules::TICK_HZ;

/// The most turns the copy runs ahead of the room: with that many unanswered the link is down, and the page waits.
const AHEAD_MOST: usize = 3 * TICK_HZ as usize / 2;
/// The most of the room's ticks taken in one of the page's. A page still behind after it takes no more in that frame,
/// so one that comes back to a long mission goes on drawing.
const CAUGHT_UP: usize = 4 * TICK_HZ as usize;
/// What is said in this many of the newest of them is told; of what came before, only that the mission began or ended.
const TOLD_MOST: usize = TICK_HZ as usize / 2;
/// One thing said within this many ticks in two guesses of the same moment is one thing.
const ALIKE: u32 = 12;
/// What is left each tick of how far off a corrected place is drawn, and the farthest that is eased at all, metres.
const EASES: f64 = 0.86;
const JUMPS: f64 = 4.;

/// Something the page has heard its copy say, which the room has yet to.
#[derive(Debug)]
struct Heard {
    word: Word,
    tick: u32,
    /// This guess has said it already.
    met: bool,
}

/// A page's two runs, and what the one said that the other has not.
#[derive(Debug)]
pub struct Page {
    seat: usize,
    /// How many commanders went down.
    seats: usize,
    /// The room's run, as far as the page has been told of it: this many ticks.
    pub(crate) room: Run,
    pub(crate) clock: u32,
    /// The copy the page shows.
    pub(crate) shown: Run,
    /// The room's ticks not taken yet.
    coming: VecDeque<(Frame, Option<u64>)>,
    /// Its own turns the room has not answered for, and the newest one's number.
    pub(crate) own: VecDeque<Taken>,
    sequence: u32,
    /// What everyone last held, which the copy has them hold on.
    held: Frame,
    heard: Vec<Heard>,
    said: Vec<Event>,
    /// How far off where the copy has them everyone is drawn.
    off: Vec<Place>,
    /// The copy has turns the room will never take: it lost the page's.
    stale: bool,
    /// Nothing has been guessed since the page joined, or last had the room's run to catch up with.
    caught_up: bool,
    parted: bool,
}

impl Page {
    /// The page of the commander at `seat`, on the mission the room gave everyone.
    #[must_use]
    pub fn new(land: &[u8], orders: &[u8], manifest: &[u8], seed: u32, seat: usize) -> Option<Self> {
        let (room, seats) = start(land, orders, manifest, seed)?;
        (seat < seats).then(|| Self {
            seat,
            seats,
            shown: room.clone(),
            room,
            clock: 0,
            coming: VecDeque::new(),
            own: VecDeque::new(),
            sequence: 0,
            held: Frame::default(),
            heard: Vec::new(),
            said: Vec::new(),
            off: Vec::new(),
            stale: false,
            caught_up: true,
            parted: false,
        })
    }

    /// The next tick of the room's the page has not been told of.
    #[must_use]
    pub fn wants(&self) -> u32 {
        self.clock + self.coming.len() as u32 + 1
    }

    /// The page has joined the room, which last heard this turn of its commander's.
    pub fn joined(&mut self, received: u32) {
        self.own.clear();
        (self.sequence, self.stale, self.caught_up) = (received, true, true);
    }

    /// Takes in what the room says. False where the bytes are not that, or leave ticks out.
    pub fn hear(&mut self, bytes: &[u8]) -> bool {
        self.read(bytes).is_some()
    }

    fn read(&mut self, bytes: &[u8]) -> Option<()> {
        let mut from = Reader(bytes);
        let (mut tick, mut pen) = (from.number()?, Pen::default());
        if tick == 0 || tick > self.wants() {
            return None;
        }
        while let Some(&head) = from.0.first() {
            if head == PRINT {
                from.byte();
                let print = u64::from_le_bytes(from.take()?);
                if tick == self.wants()
                    && let Some((_, last)) = self.coming.back_mut()
                {
                    *last = Some(print);
                }
                break;
            }
            let mut frame = Frame::default();
            for (seat, turn) in frame.iter_mut().enumerate().take(self.seats) {
                *turn = pen.read(&mut from, seat)?;
            }
            // A piece of the mission starts before what the page has.
            if tick == self.wants() {
                self.coming.push_back((frame, None));
            }
            tick += 1;
        }
        Some(())
    }

    /// A tick of the page, in which its commander does this: what to tell the room, or nothing while the page waits
    /// for it.
    pub fn tick(&mut self, input: &Input) -> Vec<u8> {
        let corrected = self.follow();
        let mut out = Vec::new();
        let waits = self.waits();
        self.caught_up |= corrected && waits;
        if corrected && self.caught_up {
            // There is no guessed motion to ease from. What was replayed before may be several floors away: never blend
            // its place into a live stair.
            self.copy();
            self.off.clear();
        } else if corrected {
            self.guess_again();
        }
        if waits {
            return out;
        }
        self.caught_up = false;
        self.sequence = self.sequence.wrapping_add(1);
        let taken = (self.sequence, Turn::of(input));
        Pen::default().write(&mut out, 0, Some(&taken));
        self.guess(&taken);
        self.own.push_back(taken);
        for place in &mut self.off {
            place.at = place.at.map(|off| off * EASES);
        }
        out
    }

    /// Whether the page has nothing newer to show than the room said: the mission has not begun, the page is catching
    /// up with it, or the link is down.
    #[must_use]
    pub fn waits(&self) -> bool {
        self.clock == 0 || !self.coming.is_empty() || self.own.len() >= AHEAD_MOST
    }

    /// Takes the room's ticks, one after another: whether the copy may now be wrong.
    fn follow(&mut self) -> bool {
        let waiting = self.coming.len();
        let count = waiting.min(CAUGHT_UP);
        if count == 0 {
            return core::mem::take(&mut self.stale);
        }
        for heard in &mut self.heard {
            heard.met = false;
        }
        // A mission of one is stepped with its own turns as they were made, which is what the copy did.
        let mut sure = self.seats == 1 && !self.stale;
        for (at, (frame, print)) in self.coming.drain(..count).enumerate() {
            sure &= self.own.front().is_some_and(|own| frame[self.seat].as_ref() == Some(own));
            self.clock += 1;
            step(&mut self.room, &frame);
            self.parted |= print.is_some_and(|print| print != self.room.fingerprint());
            let words = self.room.said();
            let mut new = unheard(&mut self.heard, words, self.clock, true);
            if waiting - at > TOLD_MOST {
                new.retain(Word::begins_or_ends);
            }
            self.said.extend(self.room.heard_by(self.seat, &new));
            if let Some((taken, _)) = &frame[self.seat] {
                while self.own.front().is_some_and(|(own, _)| taken.wrapping_sub(*own) <= u32::MAX / 2) {
                    self.own.pop_front();
                }
            }
            self.held = frame.map(|taken| taken.map(|(sequence, turn)| (sequence, turn.held_on())));
        }
        let clock = self.clock;
        self.heard.retain(|heard| heard.tick + ALIKE >= clock);
        self.stale = false;
        !sure
    }

    /// The copy made anew from the room's run with the page's turns it has not taken, and everyone eased from where
    /// the old one had them.
    fn guess_again(&mut self) {
        let before = self.shown.places();
        self.copy();
        for taken in &core::mem::take(&mut self.own) {
            self.guess(taken);
            self.own.push_back(taken.clone());
        }
        let drawn = |place: &Place| self.off.iter().find(|off| off.whom == place.whom).map_or([0.; 4], |off| off.at);
        let ease = |place: &Place| {
            let old = before.iter().find(|old| old.whom == place.whom)?;
            let off = drawn(place);
            let mut at: [f64; 4] = core::array::from_fn(|i| old.at[i] + off[i] - place.at[i]);
            // The shorter way round.
            at[3] = mission::maths::angle(at[3]);
            let far = at[..3].iter().any(|off| off.abs() > JUMPS);
            (!far && at.iter().any(|off| off.abs() > 1e-3)).then_some(Place { whom: place.whom, at })
        };
        self.off = self.shown.places().iter().filter_map(ease).collect();
    }

    fn copy(&mut self) {
        self.shown.clone_from(&self.room);
        self.shown.guess_for(self.seat);
    }

    /// Steps the copy with one of the page's own turns.
    fn guess(&mut self, own: &Taken) {
        self.held[self.seat] = Some(own.clone());
        step(&mut self.shown, &self.held);
        let ahead = self.own.len() as u32 + 1;
        // What another does is heard once they have done it.
        let mut words = self.shown.said();
        words.retain(|word| !word.anothers(self.seat));
        let new = unheard(&mut self.heard, words, self.clock + ahead, false);
        self.said.extend(self.shown.heard_by(self.seat, &new));
    }

    /// What was said since this was last asked, each thing once.
    pub fn events(&mut self) -> Vec<Event> {
        core::mem::take(&mut self.said)
    }

    /// What the page shows, as its own player's, but for `marks` where it has them already (`Run::state_after`).
    pub fn state(&mut self, marks: &mut Vec<Mark>) -> String {
        let seat = self.seat;
        let yaw = self.shown.seen_by(seat, |run| run.player.yaw);
        self.shown.eased(&self.off, |run| {
            run.seen_by(seat, |run| {
                // The hand turns the look on from the one it is shown, so that one is never eased.
                run.player.yaw = yaw;
                run.state_after(marks)
            })
        })
    }

    /// Local read-only diagnostics of the predicted world, without presentation easing.
    #[cfg(feature = "director")]
    #[must_use]
    pub fn director(&self) -> String {
        self.shown.director_json()
    }

    /// Whether the page's run came out otherwise than the room's, which it never should: it must begin again.
    #[must_use]
    pub fn parted(&self) -> bool {
        self.parted
    }

    /// How many of the room's ticks wait to be taken.
    #[must_use]
    pub fn behind(&self) -> u32 {
        self.coming.len() as u32
    }
}

/// Those of the words of a tick the page has not heard: the copy's are remembered, and forgotten once the room's `run`
/// says them too.
fn unheard(heard: &mut Vec<Heard>, words: Vec<Word>, tick: u32, room: bool) -> Vec<Word> {
    let mut new = Vec::new();
    for word in words {
        let alike = |heard: &Heard| !heard.met && heard.tick.abs_diff(tick) <= ALIKE && heard.word.is(&word);
        let nearest = (0..heard.len()).filter(|&at| alike(&heard[at])).min_by_key(|&at| heard[at].tick.abs_diff(tick));
        match (nearest, room) {
            (Some(at), true) => drop(heard.swap_remove(at)),
            (Some(at), false) => (heard[at].met, heard[at].tick) = (true, tick),
            (None, _) => {
                if !room {
                    heard.push(Heard { word: word.clone(), tick, met: true });
                }
                new.push(word);
            }
        }
    }
    new
}
