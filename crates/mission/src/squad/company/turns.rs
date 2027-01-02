//! Whose turn it is: one commander put in another's place and back, and what is said in each turn, for all who hear it.

use crate::events::Event;
use crate::maths::clamp;
use crate::run::Run;
use alloc::vec::Vec;
use core::mem::swap;

/// Something said in a commander's turn, or in nobody's, and where their soldier was.
#[derive(Clone, Debug, PartialEq)]
pub struct Word {
    event: Event,
    by: Option<usize>,
    at: [f64; 2],
}

/// Sounds in a commander's own ears: their suit's, their hands' and what they are told. The rest of what they do is
/// heard from where they are.
const PRIVATE: [&str; 12] = [
    "equip",
    "comm",
    "hit",
    "trauma",
    "fragDraw",
    "beaconDraw",
    "buzz",
    "utility.start",
    "utility.stop",
    "utility.unclip",
    "utility.supply",
    "utility.ready",
];

impl Word {
    /// Whether a commander's own soldier said it, other than the one at `seat`.
    #[must_use]
    pub fn anothers(&self, seat: usize) -> bool {
        self.by.is_some_and(|by| by != seat)
    }

    /// Whether it says that the mission begins or has ended, which a page acts on however late it hears it: its music
    /// and its controls follow the one, and its end card the other.
    #[must_use]
    pub fn begins_or_ends(&self) -> bool {
        matches!(self.event, Event::Scene { .. } | Event::Finish | Event::Defeat)
    }

    /// Whether two runs said one thing, each on its own guess of how the same moment goes: where it was, and how
    /// hard, may differ.
    #[must_use]
    pub fn is(&self, other: &Self) -> bool {
        self.by == other.by
            && match (&self.event, &other.event) {
                (Event::Fx { name, .. }, Event::Fx { name: said, .. }) => name == said,
                (Event::Damage { id, .. }, Event::Damage { id: hurt, .. }) => id == hurt,
                (Event::Announce { text }, Event::Announce { text: said }) => text == said,
                (Event::Ordnance { what, .. }, Event::Ordnance { what: said, .. }) => what == said,
                (Event::Burst { color, count, .. }, Event::Burst { color: seen, count: sparks, .. }) => {
                    color == seen && count == sparks
                }
                (event, said) => core::mem::discriminant(event) == core::mem::discriminant(said),
            }
    }
}

impl Run {
    /// Puts the commander who is `mates[at]` in the player's place and the player in theirs. Doing it again undoes it.
    pub(super) fn trade(&mut self, at: usize) {
        let Some(mut squad) = self.squad.take() else { return };
        let mirrors =
            !squad.is_away(self.seat) && squad.mates[at].own.as_ref().is_some_and(|own| !squad.is_away(own.seat));
        let mate = &mut squad.mates[at];
        if let Some(own) = &mut mate.own {
            // The one who steps aside stands there for the others to see. One who is away does so of themselves.
            mate.hurt = self.hurt;
            if mirrors {
                (mate.action, mate.act, mate.aim, mate.sprint) = (self.action, self.act, self.aim, self.sprint);
                (mate.trace, mate.kills) = (self.trace, self.kills);
                mate.kit = self.kit().unwrap_or(mate.kit);
                // The primary stays with them while they carry ordnance, even if a squadmate takes over.
                mate.rounds = self.rounds(mate.kit.foundry()).unwrap_or(0);
                mate.edge = self.firearm.edge;
                mate.patches = *self.profile.patches();
            }
            own.trade(self);
            swap(&mut self.player, &mut mate.body);
            swap(&mut self.soldier, &mut mate.soldier);
            swap(&mut squad.me, &mut mate.slot);
            swap(&mut squad.down, &mut mate.fall);
            swap(&mut squad.fresh, &mut mate.fresh);
            swap(&mut squad.out, &mut mate.out);
        }
        self.squad = Some(squad);
    }

    /// Where among the squad a commander is, unless it is their place the run is played from.
    pub(super) fn seated(&self, seat: usize) -> Option<usize> {
        let mates = &self.squad.as_ref()?.mates;
        mates.iter().position(|mate| mate.own.as_ref().is_some_and(|own| own.seat == seat))
    }

    /// Plays something from a commander's place: they are the player while it lasts, and what is said is theirs.
    pub(crate) fn as_commander<T>(&mut self, seat: usize, act: impl FnOnce(&mut Self) -> T) -> T {
        let at = self.seated(seat);
        let before = self.turn(Some(seat));
        if let Some(at) = at {
            self.trade(at);
        }
        let done = act(self);
        self.speak();
        if let Some(at) = at {
            self.trade(at);
        }
        self.turn(before);
        done
    }

    /// Plays something from the place of the AI commander who is `mates[at]`, whose hands are a seat's, as a player's
    /// are. Nothing where there is none. One hired for a solo mission has no seat in the run, and lends the player's
    /// turn a body and a pad for as long as it lasts, and nothing the player owns.
    pub(in crate::squad) fn as_visitor<T>(&mut self, at: usize, act: impl FnOnce(&mut Self) -> T) -> Option<T> {
        let squad = self.squad.as_mut()?;
        let seat = squad.hands_of(&squad.mates[at])?;
        let mate = &mut squad.mates[at];
        let done = if let Some(own) = &mut mate.own {
            // Their Medpatches are the soldier's for as long as nobody plays them.
            *own.profile.patches() = mate.patches;
            let (done, patches) = self.as_commander(seat, |run| (act(run), *run.profile.patches()));
            if let Some(squad) = &mut self.squad {
                squad.mates[at].patches = patches;
            }
            done
        } else {
            let (before, own) = (self.turn(Some(seat)), self.seat);
            let (gunner, blade) = (self.gunner.take(), core::mem::take(&mut self.blade));
            self.seat = seat;
            self.lend(at, Some(at));
            let done = act(self);
            self.lend(at, None);
            (self.seat, self.gunner, self.blade) = (own, gunner, blade);
            self.turn(before);
            done
        };
        Some(done)
    }

    /// Puts a soldier with no seat of their own in the player's place and the player in theirs. Again undoes it.
    fn lend(&mut self, at: usize, stands: Option<usize>) {
        let Some(squad) = &mut self.squad else { return };
        let mate = &mut squad.mates[at];
        swap(&mut self.player, &mut mate.body);
        swap(&mut self.soldier, &mut mate.soldier);
        swap(&mut self.action, &mut mate.action);
        swap(&mut squad.me, &mut mate.slot);
        swap(&mut squad.down, &mut mate.fall);
        squad.stand_in = stands;
    }

    /// Makes it a commander's turn, or nobody's, once what was said in the one before is put to it. Whose that was.
    pub(super) fn turn(&mut self, seat: Option<usize>) -> Option<usize> {
        self.speak();
        let company = self.squad.as_mut()?.company.as_mut()?;
        core::mem::replace(&mut company.turn, seat)
    }

    /// Notes whose turn everything said since was, and where they were.
    pub(super) fn speak(&mut self) {
        let at = [self.player.x, self.player.z];
        if let Some(company) = self.squad.as_mut().and_then(|squad| squad.company.as_mut()) {
            let by = company.turn;
            company.words.extend(self.events.drain(..).map(|event| Word { event, by, at }));
        }
    }

    /// The enemy stands before a commander's own soldier: they are the player until `trade_back`. False where the one
    /// at this place among the squad is no commander.
    pub(crate) fn trade_in(&mut self, at: usize) -> bool {
        let seat = self.squad.as_ref().and_then(|squad| Some(squad.mates[at].own.as_ref()?.seat));
        if seat.is_some() {
            self.turn(seat);
            self.trade(at);
        }
        seat.is_some()
    }

    pub(crate) fn trade_back(&mut self, at: usize) {
        self.speak();
        self.trade(at);
        self.turn(Some(self.seat));
    }

    /// Does the same to every other commander's soldier who is on their feet: what bursts spares none of them.
    pub(crate) fn others_too(&mut self, act: impl Fn(&mut Self)) {
        let up = |at: usize, run: &Self| run.squad.as_ref().is_some_and(|squad| squad.mates[at].up());
        for seat in 0..self.seats() {
            if self.seated(seat).is_some_and(|at| up(at, self)) {
                self.as_commander(seat, &act);
            }
        }
    }

    /// The run as one commander's page plays it, to be read: they are the player while `read` lasts.
    pub fn seen_by<T>(&mut self, seat: usize, read: impl FnOnce(&mut Self) -> T) -> T {
        self.as_commander(seat, read)
    }

    /// All that was said since the last time.
    pub fn said(&mut self) -> Vec<Word> {
        self.speak();
        let company = self.squad.as_mut().and_then(|squad| squad.company.as_mut());
        company.map(|company| core::mem::take(&mut company.words)).unwrap_or_default()
    }

    /// What one commander hears of it.
    pub fn heard_by(&mut self, seat: usize, words: &[Word]) -> Vec<Event> {
        self.as_commander(seat, |run| words.iter().filter_map(|word| run.hears(seat, word.clone())).collect())
    }

    /// One thing said, as the player hears it, or nothing where it is not for them.
    fn hears(&self, seat: usize, Word { event, by, at }: Word) -> Option<Event> {
        let own = by.is_none_or(|by| by == seat);
        match event {
            Event::Fx { name, voice, at: Some([x, z]), .. } => {
                Some(Event::Fx { name, pan: clamp(self.pan(x, z), -1., 1.), voice, at: Some([x, z]) })
            }
            Event::Fx { name, voice, at: None, .. } if !own => (!PRIVATE.contains(&name)).then(|| Event::Fx {
                name,
                pan: clamp(self.pan(at[0], at[1]), -1., 1.),
                voice,
                at: Some(at),
            }),
            Event::Damage { .. } | Event::Announce { .. } | Event::Save { .. } if !own => None,
            event => Some(event),
        }
    }
}
