//! One recovery per incapacitated teammate. The room chooses a standing helper and a legal drop
//! point. Player and AI helpers advance the same action once per simulation tick.
use crate::TICK_HZ;

pub const REACH: f64 = 1.65;
pub const LIFT_TICKS: u32 = 126;
pub const LOWER_TICKS: u32 = 114;
pub const REVIVE_TICKS: u32 = 3 * TICK_HZ;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum State {
    Down,
    Lift,
    Carry,
    Lower,
    Revive,
    Recovered,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Event {
    Lifted,
    SetDown,
    Dropped,
    Revived,
    Attempted,
}

/// The same pool is borrowed for every teammate in a tick. An attempt on a scripted casualty
/// can finish the interaction without spending a charge or putting the casualty back in play.
#[derive(Debug)]
pub enum Treatment<'a> {
    Shared(&'a mut u32),
    AttemptOnly,
}

#[derive(Clone, Copy, Debug)]
pub struct Helper<Id> {
    pub id: Id,
    pub distance: f64,
    pub holding: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Recovery<Id> {
    state: State,
    ticks: u32,
    helper: Option<Id>,
}

impl<Id: Copy + Eq> Recovery<Id> {
    pub const fn down() -> Self {
        Self { state: State::Down, ticks: 0, helper: None }
    }

    pub const fn state(&self) -> State {
        self.state
    }

    pub const fn ticks(&self) -> u32 {
        self.ticks
    }

    pub const fn helper(&self) -> Option<Id> {
        self.helper
    }

    fn begin(&mut self, state: State, helper: Option<Id>) {
        *self = Self { state, helper, ticks: 0 };
    }

    /// A carry request never needs a revive charge, even during Last Stand.
    pub fn lift(&mut self, id: Id, distance: f64) -> bool {
        if self.state == State::Down && (0.0..=REACH).contains(&distance) {
            self.begin(State::Lift, Some(id));
            return true;
        }
        false
    }

    /// Call only after validating the set-down location in the mission.
    pub fn lower(&mut self, id: Id) -> bool {
        if self.state == State::Carry && self.helper == Some(id) {
            self.begin(State::Lower, Some(id));
            return true;
        }
        false
    }

    /// Sample after movement. Pass None when the helper goes down, leaves or changes targets.
    /// Position follows the carrier through transit. A dropped or set-down teammate stays down.
    pub fn tick(&mut self, helper: Option<Helper<Id>>, treatment: Treatment<'_>) -> Option<Event> {
        if matches!(self.state, State::Lift | State::Carry | State::Lower) {
            if helper.map(|actor| actor.id) != self.helper {
                *self = Self::down();
                return Some(Event::Dropped);
            }
            self.ticks = self.ticks.saturating_add(1);
            match self.state {
                State::Lift if self.ticks == LIFT_TICKS => {
                    self.begin(State::Carry, self.helper);
                    return Some(Event::Lifted);
                }
                State::Lower if self.ticks == LOWER_TICKS => {
                    *self = Self::down();
                    return Some(Event::SetDown);
                }
                _ => return None,
            }
        }
        if self.state == State::Recovered {
            return None;
        }
        let available = !matches!(&treatment, Treatment::Shared(left) if **left == 0);
        let owner = helper
            .filter(|actor| available && actor.holding && (0.0..=REACH).contains(&actor.distance))
            .map(|actor| actor.id);
        if self.helper != owner {
            self.begin(if owner.is_some() { State::Revive } else { State::Down }, owner);
        }
        self.ticks = self.ticks.saturating_add(1);
        if self.state != State::Revive || self.ticks != REVIVE_TICKS {
            return None;
        }
        match treatment {
            Treatment::Shared(left) => {
                *left -= 1;
                self.begin(State::Recovered, None);
                Some(Event::Revived)
            }
            Treatment::AttemptOnly => {
                *self = Self::down();
                Some(Event::Attempted)
            }
        }
    }
}
