//! The room owns the timing a warning advertises. A wind-up always precedes the first
//! contact, even if the attack was chosen in response to a soldier turning away.
use crate::foes::steps::{CONTACT_CLOSE, RECOVER_CLOSE, harm, reach, rest};

#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Spec {
    /// Seconds until first contact, duration of the attack and the opening left after it.
    pub(crate) wind: f64,
    pub(crate) active: f64,
    pub(crate) recovery: f64,
    /// Metres on either side of a line, or from the centre of a circle.
    pub(crate) radius: f64,
    /// Base damage per contact. Support actions still need one beat to apply their effect.
    pub(crate) damage: f64,
    pub(crate) hits: u8,
    pub(crate) cooldown: f64,
    /// Starting distance to the chosen target, in metres.
    pub(crate) min: f64,
    pub(crate) max: f64,
}

const fn attack(
    [wind, active, recovery]: [f64; 3],
    hits: u8,
    damage: f64,
    radius: f64,
    [min, max]: [f64; 2],
    cooldown: f64,
) -> Spec {
    Spec { wind, active, recovery, radius, damage, hits, cooldown, min, max }
}

// Bite and swipe are resolved by the ordinary claw code. Only divide its remaining
// animation into contact and follow-through here, without changing its duration.
const fn claw(bug: bool) -> Spec {
    let active = 0.12;
    let time = [CONTACT_CLOSE, active, RECOVER_CLOSE - CONTACT_CLOSE - active];
    attack(time, 1, harm(bug), reach(bug), [0., reach(bug)], rest(bug))
}

// One row defines the move, its wire name, its timing and its entry in the full list.
macro_rules! attacks {
    ($($kind:ident $name:literal => $spec:expr;)+) => {
        #[repr(u8)]
        #[derive(Clone, Copy, Debug, PartialEq, Eq)]
        pub(crate) enum Move { $($kind),+ }

        pub(crate) const ALL: &[Move] = &[$(Move::$kind),+];

        impl Move {
            pub(crate) const fn name(self) -> &'static str {
                match self { $(Self::$kind => $name),+ }
            }

            // The same expansion fixes both the discriminants and the table order.
            // Borrow one immutable row across decisions, movement, impacts and snapshots.
            pub(crate) const fn spec(self) -> &'static Spec {
                const SPECS: &[Spec] = &[$($spec),+];
                &SPECS[self as usize]
            }
        }
    };
}

attacks! {
    //                             wind, active, recovery   hits  damage  radius   range     cooldown
    Bite          "bite"          => claw(true);
    Pounce        "pounce"        => attack([0.72, 0.26, 0.72], 1, 11., 0.82, [2.0, 6.5], 3.9);
    Rake          "rake"          => attack([0.52, 0.60, 0.57], 2,  5., 0.84, [0.0, 1.6], 3.2);
    Latch         "latch"         => attack([0.85, 1.20, 0.76], 3,  3., 0.80, [0.0, 1.4], 7.5);
    Ambush        "ambush"        => attack([1.05, 0.32, 0.96], 1, 13., 0.96, [2.5, 8.0], 6.2);

    Swipe         "swipe"         => claw(false);
    Flurry        "flurry"        => attack([0.66, 1.05, 0.85], 3,  7., 2.15, [0.0, 2.1], 4.6);
    Slam          "slam"          => attack([1.08, 0.20, 1.05], 1, 19., 1.65, [0.0, 2.8], 5.5);
    Grab          "grab"          => attack([1.02, 0.88, 1.12], 1,  9., 0.86, [0.0, 1.8], 8.5);
    Charge        "charge"        => attack([0.92, 0.42, 1.08], 1, 17., 1.06, [2.8, 9.5], 5.9);
    Desperation   "desperation"   => attack([0.66, 0.28, 1.24], 1, 18., 1.34, [0.0, 2.3], 7.0);

    Sweep         "sweep"         => attack([1.22, 1.20, 0.96], 5,  6., 0.63, [4.0, 21.], 5.8);
    Pulse         "pulse"         => attack([1.04, 1.32, 0.84], 3,  7., 0.50, [5.0, 26.], 4.8);
    Eruption      "eruption"      => attack([1.38, 1.23, 1.14], 3, 10., 1.38, [4.0, 23.], 6.7);
    Discharge     "discharge"     => attack([1.20, 0.24, 1.22], 1, 15., 3.65, [0.0, 3.6], 6.6);
    FlankShot     "flankShot"     => attack([1.18, 0.22, 0.92], 1, 18., 0.58, [6.0, 28.], 6.1);

    Throw         "throw"         => attack([1.20, 1.00, 1.35], 1, 21., 0.98, [0.0, 4.5], 5.8);
    Stomp         "stomp"         => attack([1.05, 0.28, 1.20], 1, 21., 4.20, [0.0, 4.2], 5.2);
    Debris        "debris"        => attack([1.60, 1.65, 1.42], 3, 12., 1.70, [3.0, 22.], 8.0);

    ChainRush     "chainRush"     => attack([1.20, 1.60, 1.32], 2, 16., 1.12, [3.0, 15.], 6.4);
    WallRebound   "wallRebound"   => attack([1.35, 1.80, 1.42], 2, 17., 1.08, [3.0, 15.], 7.2);
    Execution     "execution"     => attack([1.18, 0.36, 1.55], 1, 31., 1.88, [2.0, 9.0], 6.9);

    Tendril       "tendril"       => attack([1.15, 0.45, 1.28], 1, 16., 0.91, [2.0, 17.], 6.4);
    Detonate      "detonate"      => attack([1.52, 1.80, 1.56], 3, 13., 1.85, [0.0, 19.], 7.8);
    Corruption    "corruption"    => attack([1.28, 2.40, 1.04], 4,  7., 2.35, [2.5, 19.], 8.2);

    Order         "order"         => attack([1.14, 0.60, 1.28], 1,  0., 8.00, [0.0, 22.], 8.8);
    Barrage       "barrage"       => attack([1.45, 2.00, 1.35], 4, 10., 1.35, [2.0, 24.], 7.3);
    Guard         "guard"         => attack([0.82, 2.10, 1.32], 1,  0., 6.00, [0.0, 18.], 9.0);

    Whip          "whip"          => attack([0.82, 0.26, 0.92], 1, 12., 0.82, [0.0, 5.0], 4.6);
    Hatch         "hatch"         => attack([1.60, 0.44, 1.36], 1,  0., 2.80, [0.0, 19.], 9.5);
    Rupture       "rupture"       => attack([1.24, 0.36, 1.32], 1, 18., 3.80, [0.0, 3.8], 7.4);

    Grenade       "grenade"       => attack([1.52, 0.20, 0.90], 1, 17., 2.15, [5.0, 22.], 8.5);
    Advance       "advance"       => attack([0.86, 0.96, 0.70], 3,  4., 0.48, [9.0, 25.], 5.8);
    Flank         "flank"         => attack([1.04, 0.96, 0.76], 3,  4., 0.52, [5.0, 23.], 6.1);
    Roll          "roll"          => attack([0.34, 0.50, 0.52], 1,  0., 0.50, [1.0, 23.], 5.4);

    Suppress      "suppress"      => attack([1.04, 1.54, 0.86], 7,  3., 0.72, [6.0, 28.], 6.0);
    Brace         "brace"         => attack([1.24, 1.20, 1.06], 5,  4., 0.52, [5.0, 30.], 6.5);
    Bash          "bash"          => attack([0.88, 0.28, 0.84], 1, 14., 0.94, [0.0, 2.0], 5.2);
    Breach        "breach"        => attack([1.16, 0.36, 1.08], 1, 17., 1.14, [2.0, 7.5], 7.0);

    Relocate      "relocate"      => attack([0.52, 0.84, 0.68], 1,  0., 0.50, [1.0, 40.], 6.2);
    Mark          "mark"          => attack([1.40, 0.60, 0.88], 1,  0., 1.00, [6.0, 40.], 9.0);
    Predict       "predict"       => attack([1.55, 0.20, 1.24], 1, 19., 0.48, [7.0, 43.], 6.8);
    Trap          "trap"          => attack([1.50, 4.00, 1.03], 1, 14., 1.50, [2.0, 12.], 8.5);

    Photon        "photon"        => attack([1.40, 0.96, 0.95], 3,  6., 0.58, [4.0, 29.], 7.6);
    Torrent       "torrent"       => attack([1.40, 1.20, 1.05], 3,  5., 0.80, [3.0, 21.], 7.8);
    Lance         "lance"         => attack([1.50, 0.30, 1.20], 1, 20., 0.52, [6.0, 34.], 7.9);
    Salvo         "salvo"         => attack([1.50, 1.50, 1.18], 3,  8., 1.42, [6.0, 25.], 8.4);
}

// Catch a zero-duration warning, an unreachable move or more than one strike per
// simulation tick before it can be sent to a room or a page.
const _: () = {
    let mut index = 0;
    while index < ALL.len() {
        let spec = ALL[index].spec();
        assert!(spec.wind > 0. && spec.recovery > 0. && spec.cooldown > 0.);
        assert!(spec.hits > 0 && spec.active >= spec.hits as f64 * crate::tick::DT);
        assert!(spec.damage >= 0. && spec.radius > 0. && spec.min >= 0. && spec.max > spec.min);
        index += 1;
    }
};
