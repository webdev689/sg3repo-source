//! The rifle, semi-automatic: one shot a click. As No Shores' chain gun runs its pellets' frames round, each shot's
//! first frames (the shot leaving, then its flicker) run round after the last's while clicks keep coming, and the rest
//! settle once they stop. Its magazine changes as the last round goes, or on the reload key, over the reload's frames.

/// How the rifle handles (No Shores' chain gun's numbers): the ticks each of its frames shows (twelve a second), the
/// frame the shot leaves on, the frames from it that run round while clicks keep coming, one shot a round, and its
/// reload, in ticks (1.9 seconds) and in frames.
pub const FRAME_TICKS: u32 = 5;
pub const HIT_FRAME: u32 = 1;
pub const ROUND_FRAMES: u32 = 2;
pub const RELOAD_TICKS: u32 = 114;
pub const RELOAD_FRAMES: u32 = 10;
/// The shot's frames, as the forge draws them for the first person: at rest, the shot, its flicker and three settling.
pub const SHOT_FRAMES: u32 = 6;
/// The rounds a magazine holds. A placeholder, not game design: the owner has not said; the chain gun's ball.
pub const PLACEHOLDER_ROUNDS: u32 = 12;
/// How far a click's tick may lag the next round's frame and still feed it: 0.03 seconds, under two ticks.
const SLACK_TICKS: u32 = 1;

/// What the rifle is doing, by its number.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Idle = 0,
    Firing = 1,
    Reloading = 2,
}

/// The rifle: what it is doing, the ticks into its shot's frames or its reload (0 at rest), the shot's frame the
/// first person shows (0 at rest), the rounds fired in this run of shots and of them seen leaving, the rounds gone from
/// the magazine, and whether the reload key asked for a change as the shot under way settles.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rifle {
    pub action: Action,
    pub clock: u32,
    pub frame: u32,
    pub fed: u32,
    pub left: u32,
    pub spent: u32,
    pub asked: bool,
}

impl Rifle {
    pub const LOADED: Rifle =
        Rifle { action: Action::Idle, clock: 0, frame: 0, fed: 0, left: 0, spent: 0, asked: false };

    /// At rest and loaded: a held button fires again now, as No Shores' held fire does for a gun of one shot.
    #[must_use]
    pub fn ready(&self) -> bool {
        self.action == Action::Idle
    }

    #[must_use]
    pub fn reloading(&self) -> bool {
        self.action == Action::Reloading
    }

    /// A click: true when it fires a round, false while the last round's frames or a reload hold it.
    pub fn fire(&mut self) -> bool {
        let empty = self.spent >= PLACEHOLDER_ROUNDS;
        match self.action {
            Action::Firing => {
                let shows = (HIT_FRAME + self.fed * ROUND_FRAMES) * FRAME_TICKS;
                if self.asked || empty || self.clock + SLACK_TICKS < shows - HIT_FRAME * FRAME_TICKS {
                    return false;
                }
                self.clock = self.clock.min(shows);
                self.fed += 1;
            }
            Action::Idle if !empty => {
                (self.action, self.frame, self.clock) = (Action::Firing, HIT_FRAME, HIT_FRAME * FRAME_TICKS);
                (self.fed, self.left) = (1, 0);
            }
            Action::Idle | Action::Reloading => return false,
        }
        self.spent += 1;
        true
    }

    /// The reload key: a magazine with a round gone changes, now or as the shot under way settles.
    pub fn reload(&mut self) {
        match self.action {
            _ if self.spent == 0 => {}
            Action::Firing => self.asked = true,
            Action::Idle => (self.action, self.clock) = (Action::Reloading, 0),
            Action::Reloading => {}
        }
    }

    /// Moves the rifle on a tick. Answers whether a round's shot showed.
    pub fn step(&mut self) -> bool {
        match self.action {
            Action::Idle => false,
            Action::Reloading => {
                self.clock += 1;
                if self.clock >= RELOAD_TICKS {
                    (self.action, self.clock, self.spent) = (Action::Idle, 0, 0);
                }
                false
            }
            Action::Firing => {
                self.clock += 1;
                let reached = self.clock / FRAME_TICKS;
                let shot = self.left < self.fed && reached >= HIT_FRAME + self.left * ROUND_FRAMES;
                if shot {
                    self.left += 1;
                }
                let fired = self.fed * ROUND_FRAMES;
                let frame = match reached.checked_sub(HIT_FRAME) {
                    None => reached,
                    Some(past) if past < fired => HIT_FRAME + past % ROUND_FRAMES,
                    Some(past) => HIT_FRAME + ROUND_FRAMES + past - fired,
                };
                if frame < SHOT_FRAMES {
                    self.frame = frame;
                } else {
                    let change = self.asked || self.spent >= PLACEHOLDER_ROUNDS;
                    self.action = if change { Action::Reloading } else { Action::Idle };
                    (self.clock, self.frame, self.asked) = (0, 0, false);
                }
                shot
            }
        }
    }
}
