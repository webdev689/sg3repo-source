//! What each difficulty changes of an open mission, for a soldier alone. Stand-ins, every one the owner's to decide:
//! they start from what players have measured of Helldivers 2 and were set by playing them.

/// Easy to Grim.
pub(crate) const LEVELS: [Level; 5] = [
    Level {
        guards: [2, 3, 5, 7],
        patrol: 210.,
        pack: 3,
        called: 5,
        most: 22,
        hatch: 13.,
        lessers: 0.6,
        majors: 0.,
        flickers: 0.,
        wait: 200.,
    },
    Level {
        guards: [3, 4, 7, 9],
        patrol: 170.,
        pack: 4,
        called: 6,
        most: 26,
        hatch: 11.,
        lessers: 0.45,
        majors: 0.05,
        flickers: 0.05,
        wait: 170.,
    },
    Level {
        guards: [4, 5, 8, 11],
        patrol: 140.,
        pack: 5,
        called: 8,
        most: 30,
        hatch: 9.5,
        lessers: 0.3,
        majors: 0.1,
        flickers: 0.08,
        wait: 150.,
    },
    Level {
        guards: [5, 6, 10, 13],
        patrol: 115.,
        pack: 6,
        called: 10,
        most: 34,
        hatch: 8.5,
        lessers: 0.2,
        majors: 0.18,
        flickers: 0.12,
        wait: 135.,
    },
    Level {
        guards: [6, 8, 12, 16],
        patrol: 95.,
        pack: 8,
        called: 12,
        most: 38,
        hatch: 7.5,
        lessers: 0.1,
        majors: 0.28,
        flickers: 0.16,
        wait: 120.,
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
