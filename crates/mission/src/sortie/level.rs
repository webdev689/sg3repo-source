//! Lattice numbers and ranks. A crossing costs fresh travel. A guarded site counts the soldiers
//! approaching it once, when the site wakes, before adding its supporting detail.

use crate::rank::Rank;
use crate::tables::Kind;

/// Of how many that come together the last is a husk, and the rest skitterlings.
pub(crate) const HUSK: u32 = 4;

/// Easy to Grim.
pub(crate) const LEVELS: [Level; 5] = [
    Level {
        guards: [3, 7, 10, 14],
        garrison: 5,
        spacing: 300.,
        pack: 7,
        called: 14,
        mouths: 1,
        most: 36,
        hatch: 11.,
        clutch: 2,
        lessers: 0.8,
        majors: 0.,
        flickers: 0.,
        wait: 200.,
    },
    Level {
        guards: [5, 10, 14, 19],
        garrison: 8,
        spacing: 245.,
        pack: 9,
        called: 21,
        mouths: 1,
        most: 48,
        hatch: 10.,
        clutch: 2,
        lessers: 0.72,
        majors: 0.015,
        flickers: 0.008,
        wait: 180.,
    },
    Level {
        guards: [6, 12, 17, 23],
        garrison: 10,
        spacing: 225.,
        pack: 11,
        called: 27,
        mouths: 2,
        most: 58,
        hatch: 9.,
        clutch: 3,
        lessers: 0.66,
        majors: 0.03,
        flickers: 0.013,
        wait: 165.,
    },
    Level {
        guards: [6, 13, 19, 26],
        garrison: 12,
        spacing: 210.,
        pack: 12,
        called: 30,
        mouths: 2,
        most: 65,
        hatch: 8.5,
        clutch: 3,
        lessers: 0.62,
        majors: 0.04,
        flickers: 0.017,
        wait: 155.,
    },
    Level {
        guards: [7, 14, 20, 28],
        garrison: 14,
        spacing: 200.,
        pack: 13,
        called: 33,
        mouths: 3,
        most: 72,
        hatch: 8.,
        clutch: 3,
        lessers: 0.58,
        majors: 0.05,
        flickers: 0.02,
        wait: 145.,
    },
];

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Level {
    /// How many stand at a post, and at a light, a medium and a heavy camp.
    pub guards: [u32; 4],
    /// How many hold a job's own place.
    pub garrison: u32,
    /// Metres between opportunities to cross an exposed route.
    pub spacing: f64,
    /// How many come for a soldier in one pack, how many answer a call for help, and out of how many mouths.
    pub pack: u32,
    pub called: u32,
    pub mouths: u32,
    /// The most after the squad at once, nests aside.
    pub most: usize,
    /// Seconds a nest that is awake takes to hatch more, and how many.
    pub hatch: f64,
    pub clutch: u32,
    /// Of all that come, the share that are Lessers, Majors and Flickers.
    pub lessers: f64,
    pub majors: f64,
    pub flickers: f64,
    /// Seconds from one call for help until any other can be made.
    pub wait: f64,
}

impl Level {
    /// Expedition reserves this many places for the base of a relay wave.
    /// Its room and extraction limits depend on keeping that reservation stable.
    pub(crate) const fn patrol(&self) -> u32 {
        self.pack * 2 / 3
    }

    /// Only outdoor crossings gain the extra rear pair on Normal and above.
    pub(crate) const fn crossing(&self) -> u32 {
        self.patrol() + if self.pack >= 9 { 2 } else { 0 }
    }

    /// The `n`th of any who come together, as `draw` has it, from 0 to 1.
    pub(crate) fn recruit(&self, n: u32, draw: f64) -> (Kind, Rank) {
        let kind = if n % HUSK == HUSK - 1 { Kind::Husk } else { Kind::Skitter };
        let rank = if draw < self.lessers {
            Rank::Lesser
        } else if kind == Kind::Husk && draw > 1. - self.majors * f64::from(HUSK) {
            Rank::Major
        } else {
            Rank::Minor
        };
        (kind, rank)
    }
}
