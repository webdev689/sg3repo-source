//! What each difficulty changes of an open mission, for a soldier alone. Stand-ins, every one the owner's to decide:
//! they start from what players have measured of Helldivers 2, and were brought down until a plain program that plays
//! alone, with no cover and no support, wins over half of Normal and a fifth of Hard. Brutal and Grim are for a squad.

/// Easy to Grim.
pub(crate) const LEVELS: [Level; 5] = [
    Level {
        guards: [2, 3, 4, 6],
        patrol: 230.,
        pack: 2,
        called: 4,
        most: 14,
        hatch: 14.,
        lessers: 0.6,
        majors: 0.,
        flickers: 0.,
        wait: 200.,
    },
    Level {
        guards: [2, 4, 5, 7],
        patrol: 200.,
        pack: 3,
        called: 5,
        most: 17,
        hatch: 12.,
        lessers: 0.45,
        majors: 0.04,
        flickers: 0.04,
        wait: 180.,
    },
    Level {
        guards: [3, 4, 6, 8],
        patrol: 170.,
        pack: 4,
        called: 6,
        most: 20,
        hatch: 11.,
        lessers: 0.35,
        majors: 0.08,
        flickers: 0.06,
        wait: 165.,
    },
    Level {
        guards: [3, 5, 7, 10],
        patrol: 145.,
        pack: 5,
        called: 8,
        most: 24,
        hatch: 10.,
        lessers: 0.25,
        majors: 0.14,
        flickers: 0.1,
        wait: 150.,
    },
    Level {
        guards: [4, 5, 8, 11],
        patrol: 125.,
        pack: 6,
        called: 9,
        most: 26,
        hatch: 9.5,
        lessers: 0.18,
        majors: 0.2,
        flickers: 0.12,
        wait: 135.,
    },
];

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Level {
    /// How many stand at a post, and at a light, a medium and a heavy camp.
    pub guards: [u32; 4],
    /// Seconds between two patrols where nothing draws them.
    pub patrol: f64,
    /// How many walk in one, and how many answer a call for help.
    pub pack: u32,
    pub called: u32,
    /// The most alive at once, nests aside.
    pub most: usize,
    /// Seconds a nest that is awake takes to hatch one more.
    pub hatch: f64,
    /// Of all that come, the share that are Lessers, Majors and Flickers.
    pub lessers: f64,
    pub majors: f64,
    pub flickers: f64,
    /// Seconds from one call for help until any other can be made.
    pub wait: f64,
}
