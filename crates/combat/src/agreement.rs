//! What combat agrees on wherever it runs: a scripted run of a fighter on open ground through every way its arms move,
//! drawn, swung, fired, reloaded, aimed, put away and asked for outright. Its fingerprint, over every fighter of the
//! run with what each tick did, is pinned in `crates/combat/agreed.txt`, checked by combat's own test and through its
//! WebAssembly door by the page's.

use crate::arms::{ArmsControls, Ask, Button, Weapon};
use crate::layout::fingerprint as fingerprint_of;
use crate::{Controls, Fighter, step};
use alloc::vec::Vec;

/// Where the run starts: the walker's own start, empty-handed.
pub const START: Fighter = Fighter::standing(walker::agreement::START);

/// Ticks, then the controls held for them.
pub type Phase = (u32, Controls);

const PRESS: Button = Button { pressed: true, held: true };
const HOLD: Button = Button { pressed: false, held: true };
const STILL: walker::Controls =
    walker::Controls { forward: 0.0, sideways: 0.0, yaw: 0.0, run: false, crouch: false, jump: false };
const RUN: walker::Controls = walker::Controls { forward: 1.0, run: true, ..STILL };
/// The look turned past a half turn, which the aim wraps.
const TURNED: walker::Controls = walker::Controls { yaw: 4.0, ..STILL };
const IDLE: ArmsControls = ArmsControls::IDLE;
const AIM: ArmsControls = ArmsControls { aim: true, ..IDLE };

const fn on(ticks: u32, arms: ArmsControls) -> Phase {
    (ticks, Controls { walker: STILL, arms })
}

const fn asking(ticks: u32, ask: Ask) -> Phase {
    on(ticks, ArmsControls { ask, ..IDLE })
}

const fn swinging(ticks: u32, swing: Button) -> Phase {
    on(ticks, ArmsControls { swing, ..IDLE })
}

const fn firing(ticks: u32, fire: Button) -> Phase {
    on(ticks, ArmsControls { fire, ..IDLE })
}

/// Stowed, a click draws the blade and swings it as it comes; held, the swings chain round, and rest; a press in a
/// swing's follow-through swings again. With the blade in hand a fire and an aim do nothing. The rifle's key holsters
/// the blade, a swing and then a fire clicked as it comes, the fire kept; clicks every tick, most refused; a reload
/// asked mid-shot; the fire held until the magazine is spent and changed and on again. The aim raised with the look
/// turned and tilted up, run out of with the look tilted past its limit, raised, dropped by a reload; the ready key
/// puts the rifle away and draws it again; then each weapon wanted outright, the blade's own key putting it away, and a
/// mind changed in the middle of a draw.
pub const SCRIPT: [Phase; 40] = [
    on(10, IDLE),
    swinging(1, PRESS),
    on(80, IDLE),
    swinging(1, PRESS),
    swinging(140, HOLD),
    on(80, IDLE),
    swinging(1, PRESS),
    on(30, IDLE),
    swinging(1, PRESS),
    on(60, IDLE),
    firing(1, PRESS),
    on(1, AIM),
    asking(1, Ask::Key(Weapon::Rifle)),
    on(10, IDLE),
    swinging(1, PRESS),
    firing(1, PRESS),
    on(90, IDLE),
    firing(30, PRESS),
    on(40, IDLE),
    firing(1, PRESS),
    on(10, IDLE),
    on(1, ArmsControls { reload: true, ..IDLE }),
    on(150, IDLE),
    firing(1, PRESS),
    firing(450, HOLD),
    (40, Controls { walker: TURNED, arms: ArmsControls { pitch: -0.3, ..AIM } }),
    (30, Controls { walker: RUN, arms: ArmsControls { pitch: 2.0, ..AIM } }),
    on(30, AIM),
    on(1, ArmsControls { reload: true, ..AIM }),
    on(150, AIM),
    asking(1, Ask::Ready),
    on(40, IDLE),
    asking(1, Ask::Ready),
    on(40, IDLE),
    asking(1, Ask::Want(Some(Weapon::Blade))),
    on(90, IDLE),
    asking(1, Ask::Key(Weapon::Blade)),
    on(60, IDLE),
    asking(5, Ask::Want(Some(Weapon::Rifle))),
    asking(60, Ask::Want(None)),
];

/// The fighter after each tick of the script, on open ground.
#[must_use]
pub fn run() -> Vec<Fighter> {
    let mut fighter = START;
    let mut run = Vec::new();
    for (ticks, controls) in &SCRIPT {
        for _ in 0..*ticks {
            fighter = step(&fighter, controls, &[]);
            run.push(fighter);
        }
    }
    run
}

/// The fingerprint of the agreement: every fighter of the run, tick after tick, its numbers in the layout's order.
#[must_use]
pub fn fingerprint() -> u64 {
    let floats: Vec<f64> = run().iter().flat_map(Fighter::to_floats).collect();
    fingerprint_of(&floats)
}
