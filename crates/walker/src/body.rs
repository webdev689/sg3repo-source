//! The body, what a player asks of it each tick, how it shows, and every number it moves by: metres, metres a second
//! and ticks. Each number is the game's feel, kept as the owner approved it; the one placeholder is named so.

use rules::TICK_HZ;

/// A walk's pace.
pub const WALK_PACE: f64 = 4.43;
/// A run's pace.
pub const RUN_PACE: f64 = 7.59;
/// A crouch's pace. A placeholder, not game design: half a walk, until the owner sets how fast a crouch goes.
pub const PLACEHOLDER_CROUCH_PACE: f64 = WALK_PACE / 2.0;
/// The speed a jump leaves the ground at, upward.
pub const JUMP_SPEED: f64 = 4.5;
/// How much faster than it moved along the ground a jump carries the body on through the air.
pub const TAKEOFF_CARRY: f64 = 1.05;
/// The pull down, metres a second each second.
pub const GRAVITY: f64 = 20.0;
/// Half the body's width: how near its middle comes to a block's side.
pub const RADIUS: f64 = 0.35;
/// The highest step the feet walk up, and the deepest they follow down without falling.
pub const STEP: f64 = 0.5;
/// The body standing, feet to crown, and its eye over the feet.
pub const HEIGHT: f64 = 1.8;
pub const EYE: f64 = 1.7;
/// The body crouched, feet to crown, and its eye, as far under the crown as standing.
pub const CROUCHED_HEIGHT: f64 = 1.0;
pub const CROUCHED_EYE: f64 = CROUCHED_HEIGHT - (HEIGHT - EYE);
/// The ticks the feet stand after landing before a jump lifts them again: a tenth of a second.
pub const SETTLE_TICKS: u32 = TICK_HZ / 10;
/// How high over the feet a lip is mantled from the ground, and how much higher one is caught in the air.
pub const MANTLE_REACH: f64 = 1.8;
pub const MANTLE_REACH_IN_AIR: f64 = 0.15;
/// The highest lip vaulted rather than mantled, and the deepest block.
pub const VAULT_HEIGHT: f64 = 1.2;
pub const VAULT_DEPTH: f64 = 0.8;
/// A mantle's or a vault's time, seconds: this long, and this much longer for each metre the lip stands over the feet.
pub const OVER_SECONDS: f64 = 0.2625;
pub const OVER_SECONDS_A_METRE: f64 = 0.231;
/// How far past its radius onto a top a mantle sets the body down.
pub const MANTLE_ONTO: f64 = 0.3;
/// A mantle rises this many times faster than it goes along, so it is up before it is over and never cuts the lip.
pub const MANTLE_RISE: f64 = 1.6;
/// How far past a vaulted block's far side, beyond its radius, a vault lands, and how high over the lip it arcs.
pub const VAULT_CLEAR: f64 = 0.2;
pub const VAULT_ARC: f64 = 0.2;
/// How far past its radius a body looks for a wall ahead of it.
pub const LOOK_AHEAD: f64 = 0.15;
/// Faster than this along the ground, a body on its feet shows a run, not a walk.
pub const RUNNING_ABOVE: f64 = 5.5;
/// Moved less than this along the ground in a tick, metres, a body stands still.
pub const STILL_BELOW: f64 = 1e-6;

/// How the body is held: on its feet, in the air, or going over a lip by a mantle or a vault.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    Ground = 0,
    Air = 1,
    Mantle = 2,
    Vault = 3,
}

impl Mode {
    pub const ALL: [Mode; 4] = [Mode::Ground, Mode::Air, Mode::Mantle, Mode::Vault];
}

/// How the body shows, for the figure drawn and the first person's hands, each by a move the forge draws.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pose {
    Standing = 0,
    Walking = 1,
    Running = 2,
    Crouching = 3,
    CrouchWalking = 4,
    Rising = 5,
    Falling = 6,
    Landing = 7,
    Mantling = 8,
    Vaulting = 9,
}

impl Pose {
    pub const ALL: [Pose; 10] = [
        Pose::Standing,
        Pose::Walking,
        Pose::Running,
        Pose::Crouching,
        Pose::CrouchWalking,
        Pose::Rising,
        Pose::Falling,
        Pose::Landing,
        Pose::Mantling,
        Pose::Vaulting,
    ];

    /// The move the forge draws for it, by which the page shows it.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Pose::Standing => "idle",
            Pose::Walking => "walk",
            Pose::Running => "run",
            Pose::Crouching => "crouch",
            Pose::CrouchWalking => "crouch_walk",
            Pose::Rising => "jump",
            Pose::Falling => "fall",
            Pose::Landing => "land",
            Pose::Mantling => "mantle",
            Pose::Vaulting => "vault",
        }
    }
}

/// What the player asks of the body for a tick: to move forward and sideways relative to where it looks (each -1 to
/// 1), the look's bearing in radians clockwise from north, and whether the run, the crouch and the jump are held. A
/// held jump lifts the body each time its feet have settled.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Controls {
    pub forward: f64,
    pub sideways: f64,
    pub yaw: f64,
    pub run: bool,
    pub crouch: bool,
    pub jump: bool,
}

/// A mantle's or a vault's way: where it starts and ends (x, y, z), the lip it goes over, and the ticks it has run of
/// the ticks it takes. Every number is 0 while the body is not going over a lip.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Over {
    pub from: [f64; 3],
    pub to: [f64; 3],
    pub lip: f64,
    pub elapsed: u32,
    pub ticks: u32,
}

/// The body: its feet (x east, y south, z up), its velocity, the way it faces (radians clockwise from north), how it
/// is held, whether it is crouched, the ticks its feet have stood up to `SETTLE_TICKS`, and the way over a lip.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Body {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub vx: f64,
    pub vy: f64,
    pub vz: f64,
    pub facing: f64,
    pub mode: Mode,
    pub crouched: bool,
    pub settled: u32,
    pub over: Over,
}

/// A body standing with its feet at (x, y, z), facing `facing`, settled, so a jump lifts it at once.
#[must_use]
pub const fn standing(x: f64, y: f64, z: f64, facing: f64) -> Body {
    Body {
        x,
        y,
        z,
        vx: 0.0,
        vy: 0.0,
        vz: 0.0,
        facing,
        mode: Mode::Ground,
        crouched: false,
        settled: SETTLE_TICKS,
        over: Over { from: [0.0; 3], to: [0.0; 3], lip: 0.0, elapsed: 0, ticks: 0 },
    }
}

/// The body's height, feet to crown, standing or crouched.
#[must_use]
pub const fn height(crouched: bool) -> f64 {
    if crouched { CROUCHED_HEIGHT } else { HEIGHT }
}

impl Body {
    #[must_use]
    pub fn is_finite(&self) -> bool {
        let over = &self.over;
        [self.x, self.y, self.z, self.vx, self.vy, self.vz, self.facing, over.lip]
            .iter()
            .chain(&over.from)
            .chain(&over.to)
            .all(|number| number.is_finite())
    }

    /// Its speed along the ground.
    #[must_use]
    pub fn speed(&self) -> f64 {
        libm::sqrt(self.vx * self.vx + self.vy * self.vy)
    }

    /// How far it is through a mantle or a vault, 0 to 1; 0 when it goes over none.
    #[must_use]
    pub fn progress(&self) -> f64 {
        match self.mode {
            Mode::Mantle | Mode::Vault if self.over.elapsed >= self.over.ticks => 1.0,
            Mode::Mantle | Mode::Vault => f64::from(self.over.elapsed) / f64::from(self.over.ticks),
            Mode::Ground | Mode::Air => 0.0,
        }
    }

    /// How it shows: on its feet, landing while they settle, else crouched or standing, still or on the move; rising
    /// or falling in the air; or going over a lip.
    #[must_use]
    pub fn pose(&self) -> Pose {
        let moving = self.speed() * rules::TICK_SECONDS > STILL_BELOW;
        match self.mode {
            Mode::Ground if self.settled < SETTLE_TICKS => Pose::Landing,
            Mode::Ground if self.crouched => {
                if moving {
                    Pose::CrouchWalking
                } else {
                    Pose::Crouching
                }
            }
            Mode::Ground if !moving => Pose::Standing,
            Mode::Ground => {
                if self.speed() > RUNNING_ABOVE {
                    Pose::Running
                } else {
                    Pose::Walking
                }
            }
            Mode::Air => {
                if self.vz > 0.0 {
                    Pose::Rising
                } else {
                    Pose::Falling
                }
            }
            Mode::Mantle => Pose::Mantling,
            Mode::Vault => Pose::Vaulting,
        }
    }

    /// Its eye over its feet, crouched or standing.
    #[must_use]
    pub fn eye(&self) -> f64 {
        if self.crouched { CROUCHED_EYE } else { EYE }
    }
}
