//! What a player holds, and the way a weapon comes to hand: a weapon asked for while another is held puts that one
//! away first, its holster played, and then draws the new one, its draw played. Both weapons are always carried, so
//! one not in hand hangs where it is stowed. A click with the hands empty draws the last weapon held, and a click while
//! a weapon comes to hand is kept and swings or fires as it arrives, as No Shores' drawing click and swap click do.

use crate::aim::Aim;
use crate::blade::Blade;
use crate::rifle::Rifle;

/// A weapon every player carries, by its number.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Weapon {
    Blade = 1,
    Rifle = 2,
}

/// How many ticks each frame of a draw or a holster shows: a tenth of a second. A placeholder, not game design: the
/// owner has not said how fast a weapon comes to hand.
pub const PLACEHOLDER_DRAW_FRAME_TICKS: u32 = 6;
/// The frames the forge draws of each weapon's draw, and of its holster, the draw played backward
/// (`tools/forge/weapon_moves.py`).
pub const BLADE_DRAW_FRAMES: u32 = 8;
pub const RIFLE_DRAW_FRAMES: u32 = 5;

impl Weapon {
    pub const ALL: [Weapon; 2] = [Weapon::Blade, Weapon::Rifle];

    /// How many ticks its draw takes, and its holster.
    #[must_use]
    pub const fn draw_ticks(self) -> u32 {
        let frames = match self {
            Weapon::Blade => BLADE_DRAW_FRAMES,
            Weapon::Rifle => RIFLE_DRAW_FRAMES,
        };
        frames * PLACEHOLDER_DRAW_FRAME_TICKS
    }
}

/// What the player asks of their weapons in a tick: nothing; a weapon's own key, which draws it, or puts it away if it
/// is the one wanted already; the ready key, which puts the weapon wanted away or draws the last one held; or a weapon,
/// or empty hands, wanted outright, as the testground's panel asks.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Ask {
    #[default]
    Nothing,
    Key(Weapon),
    Ready,
    Want(Option<Weapon>),
}

impl Ask {
    /// Every ask, in the order of the number each crosses as.
    pub const ALL: [Ask; 7] = [
        Ask::Nothing,
        Ask::Key(Weapon::Blade),
        Ask::Key(Weapon::Rifle),
        Ask::Ready,
        Ask::Want(None),
        Ask::Want(Some(Weapon::Blade)),
        Ask::Want(Some(Weapon::Rifle)),
    ];

    /// The number it crosses as.
    #[must_use]
    pub fn number(self) -> u8 {
        Self::ALL.iter().position(|ask| *ask == self).map_or(0, |at| at as u8)
    }

    /// The ask a number crosses as; one no page sends asks nothing, as the controls come from a player's machine.
    #[must_use]
    pub fn of(number: u8) -> Self {
        Self::ALL.get(usize::from(number)).copied().unwrap_or_default()
    }
}

/// A button in a tick: pressed since the tick before, and held.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Button {
    pub pressed: bool,
    pub held: bool,
}

/// What the player does with their weapons in a tick: the ask, the swing's and the fire's buttons, the aim held, the
/// reload pressed, and how far down the look tilts (negative up); its bearing is the walker's.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct ArmsControls {
    pub ask: Ask,
    pub swing: Button,
    pub fire: Button,
    pub aim: bool,
    pub reload: bool,
    pub pitch: f64,
}

impl ArmsControls {
    /// Nothing asked, pressed or held.
    pub const IDLE: ArmsControls = ArmsControls {
        ask: Ask::Nothing,
        swing: Button { pressed: false, held: false },
        fire: Button { pressed: false, held: false },
        aim: false,
        reload: false,
        pitch: 0.0,
    };
}

/// A draw or a holster under way: of which weapon, whether a draw, and how many ticks in, fewer than it takes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Moving {
    pub weapon: Weapon,
    pub draw: bool,
    pub ticks: u32,
}

/// A click kept while a weapon comes to hand, by its number.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Click {
    Swing = 1,
    Fire = 2,
}

/// What the arms did in a tick, for what shows it and for the room to judge: a blow landed, a round's shot showed,
/// the trigger let a round go. Who a blow or a shot reaches is the room's to ask.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Did {
    pub landed: bool,
    pub shot: bool,
    pub pulled: bool,
}

/// A player's arms: the weapon wanted, the one last drawn, the one in hand, a draw or a holster under way, a click
/// kept through it, each weapon's own state and the aim's, and what the last tick did.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Arms {
    pub wanted: Option<Weapon>,
    pub last: Weapon,
    pub hand: Option<Weapon>,
    pub moving: Option<Moving>,
    pub kept: Option<Click>,
    pub blade: Blade,
    pub rifle: Rifle,
    pub aim: Aim,
    pub did: Did,
}

impl Arms {
    /// Empty hands, both weapons stowed, the rifle loaded, the blade the one the ready key draws first.
    pub const STOWED: Arms = Arms {
        wanted: None,
        last: Weapon::Blade,
        hand: None,
        moving: None,
        kept: None,
        blade: Blade::REST,
        rifle: Rifle::LOADED,
        aim: Aim::DOWN,
        did: Did { landed: false, shot: false, pulled: false },
    };

    /// The weapon in hand and ready: drawn, with no draw or holster under way.
    #[must_use]
    pub const fn ready(&self) -> Option<Weapon> {
        if self.moving.is_some() { None } else { self.hand }
    }

    /// The arms one tick on under `controls`, the body `running` or not, the look's bearing `yaw`: the ask and the
    /// reload, the draw or the holster, the kept click, the blade, the rifle and then the aim, in the order the
    /// testground played them.
    #[must_use]
    pub fn step(&self, controls: &ArmsControls, running: bool, yaw: f64) -> Arms {
        let mut arms = *self;
        arms.asked(controls.ask);
        if controls.reload && arms.ready() == Some(Weapon::Rifle) {
            arms.rifle.reload();
        }
        arms.hands();
        let ready = arms.ready();
        let mut pulled = arms.clicked(controls, ready);
        let blade = ready == Some(Weapon::Blade);
        if !blade {
            arms.blade.cancel();
        }
        let landed = arms.blade.update(blade && controls.swing.pressed, blade && controls.swing.held);
        let rifle = ready == Some(Weapon::Rifle);
        let fired = controls.fire.pressed || (controls.fire.held && arms.rifle.ready());
        if rifle && fired && arms.rifle.fire() {
            pulled = true;
        }
        let shot = arms.rifle.step();
        arms.aim.step(controls.aim, rifle, arms.rifle.reloading(), running);
        arms.aim.look(yaw, controls.pitch);
        arms.did = Did { landed, shot, pulled };
        arms
    }

    fn asked(&mut self, ask: Ask) {
        self.wanted = match ask {
            Ask::Nothing => self.wanted,
            Ask::Key(weapon) => (self.wanted != Some(weapon)).then_some(weapon),
            Ask::Ready => {
                if self.wanted.is_none() {
                    Some(self.last)
                } else {
                    None
                }
            }
            Ask::Want(wanted) => wanted,
        };
    }

    /// Moves the draw or the holster under way on a tick, and begins the next one what is wanted needs: the leftover
    /// of a tick that ends one runs on into the next.
    fn hands(&mut self) {
        let mut left = 1;
        loop {
            if let Some(moving) = &mut self.moving {
                let takes = moving.weapon.draw_ticks();
                let used = left.min(takes.saturating_sub(moving.ticks));
                moving.ticks += used;
                left -= used;
                if moving.ticks < takes {
                    return;
                }
                self.hand = moving.draw.then_some(moving.weapon);
                self.moving = None;
            }
            let (weapon, draw) = match (self.hand, self.wanted) {
                _ if self.hand == self.wanted => return,
                (Some(held), _) => (held, false),
                (None, Some(wanted)) => (wanted, true),
                (None, None) => return,
            };
            if draw {
                self.last = weapon;
            }
            self.moving = Some(Moving { weapon, draw, ticks: 0 });
        }
    }

    /// A click with the hands empty draws the last weapon held, and is kept; a click kept swings the blade or fires
    /// the rifle as it is ready. Answers whether it let a round go.
    fn clicked(&mut self, controls: &ArmsControls, ready: Option<Weapon>) -> bool {
        let click = if controls.swing.pressed {
            Some(Click::Swing)
        } else if controls.fire.pressed {
            Some(Click::Fire)
        } else {
            None
        };
        if click.is_some() && ready.is_none() {
            self.wanted = self.wanted.or(Some(self.last));
            self.kept = click;
        }
        let (Some(ready), Some(kept)) = (ready, self.kept) else { return false };
        self.kept = None;
        match (kept, ready) {
            (Click::Swing, Weapon::Blade) => {
                self.blade.swing();
                false
            }
            (Click::Fire, Weapon::Rifle) => self.rifle.fire(),
            _ => false,
        }
    }
}
