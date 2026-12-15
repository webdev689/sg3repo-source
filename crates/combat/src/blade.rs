//! The blade's swing, as No Shores' first person swings a sword: a press swings once, holding the button swings again
//! as each blow ends, and the player's swings chain, the side cut, the overhead and the thrust, starting over after a
//! second without a swing. A swing lasts three quarters of a second over five strike frames, and its blow lands as the
//! third begins.

/// A swing's ticks (three quarters of a second), its strike frames, and the frame its blow lands on.
pub const SWING_TICKS: u32 = 45;
pub const STRIKE_FRAMES: u32 = 5;
pub const HIT_FRAME: u32 = 2;
/// The tick into a swing its blow lands on, and the one its follow-through begins on, where a press swings again.
pub const LANDS_TICKS: u32 = HIT_FRAME * SWING_TICKS / STRIKE_FRAMES;
const FOLLOW_TICKS: u32 = (HIT_FRAME + 1) * SWING_TICKS / STRIKE_FRAMES;
/// How many ticks without a swing start the chain over: a second (No Shores' `CHAIN_RESTS`).
pub const CHAIN_RESTS: u32 = 60;

/// The way a swing comes, by its place in the chain the player's swings run through (No Shores' `CHAIN`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Way {
    Left = 0,
    Down = 1,
    Up = 2,
}

impl Way {
    pub const CHAIN: [Way; 3] = [Way::Left, Way::Down, Way::Up];

    /// The way after `last` in the chain, from its first with none.
    const fn after(last: Option<Way>) -> Way {
        match last {
            None | Some(Way::Up) => Way::Left,
            Some(Way::Left) => Way::Down,
            Some(Way::Down) => Way::Up,
        }
    }
}

/// The blade: the way of the swing under way or of the last, how many ticks into the swing under way (none at rest),
/// the ticks since a swing was under way (held at `CHAIN_RESTS` once the chain has rested), and how many swings have
/// begun, wrapping, each its own arc.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Blade {
    pub way: Way,
    pub swinging: Option<u32>,
    pub rested: u32,
    pub swings: u32,
}

impl Blade {
    pub const REST: Blade = Blade { way: Way::Left, swinging: None, rested: CHAIN_RESTS, swings: 0 };

    /// Ends a swing at once: the blade went from the hand.
    pub fn cancel(&mut self) {
        self.swinging = None;
    }

    /// Swings at once if no swing is under way: a click kept through a draw, the swing starting as it ends.
    pub fn swing(&mut self) {
        if self.swinging.is_none() {
            self.begin();
        }
    }

    /// Moves the swing on a tick, the swing button `pressed` since the tick before or `held`. Answers whether a blow
    /// landed. A press once its blow has landed swings again at once; held, the next swing begins as this one ends.
    pub fn update(&mut self, pressed: bool, held: bool) -> bool {
        let mut landed = false;
        match self.swinging {
            Some(ticks) => {
                let now = ticks + 1;
                landed = now == LANDS_TICKS;
                // The chain rests from the swing's end.
                (self.swinging, self.rested) = if now >= SWING_TICKS { (None, 0) } else { (Some(now), self.rested) };
            }
            None => self.rested = (self.rested + 1).min(CHAIN_RESTS),
        }
        let following_through = self.swinging.is_some_and(|ticks| ticks >= FOLLOW_TICKS);
        if (following_through && pressed) || (self.swinging.is_none() && (pressed || held)) {
            self.begin();
        }
        landed
    }

    fn begin(&mut self) {
        self.way = Way::after((self.rested < CHAIN_RESTS).then_some(self.way));
        self.swinging = Some(0);
        self.rested = 0;
        self.swings = self.swings.wrapping_add(1);
    }
}
