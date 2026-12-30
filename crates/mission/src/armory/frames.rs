//! Firing profile is independent of the model, sight, animation and sound keys. A copy without
//! an archetype has exactly its original R5 performance. Only issued copies bring tuning.
use crate::events::whole;
use crate::json::{Value, Writer};

use Archetype::{Burst, High, Low, Medium};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Under {
    Grip,
    Laser,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Feed {
    Extended,
    Light,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Archetype {
    Low,
    Medium,
    High,
    Burst,
}

impl Archetype {
    const fn name(self) -> &'static str {
        match self {
            Low => "low",
            Medium => "medium",
            High => "high",
            Burst => "burst",
        }
    }
}

/// The room derives these percentages from the issued serial, never from a fitting command.
/// Hot paths keep a small fixed-size copy. Reload is speed, spread and recoil are reductions.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) struct Tuning {
    damage: u8,
    rpm: u8,
    range: u8,
    reload: u8,
    mag: u8,
    capacity: u8,
    spread: u8,
    recoil: u8,
}

impl Tuning {
    pub(super) fn read(value: Option<&Value>) -> Option<Self> {
        let mut tune = Self::default();
        let Some(value) = value else { return Some(tune) };
        let Value::Object(pairs) = value else { return None };
        for (name, bonus) in pairs {
            let (field, limit) = match name.as_str() {
                "damage" => (&mut tune.damage, 70),
                "rpm" => (&mut tune.rpm, 30),
                "range" => (&mut tune.range, 50),
                "reload" => (&mut tune.reload, 60),
                "mag" => (&mut tune.mag, 80),
                "capacity" => (&mut tune.capacity, 65),
                "spread" => (&mut tune.spread, 40),
                "recoil" => (&mut tune.recoil, 40),
                _ => return None,
            };
            *field = whole(Some(bonus), limit)? as u8;
        }
        Some(tune)
    }

    pub(super) fn write(self, out: &mut Writer<'_>) {
        out.open("tuning", "{");
        for (name, bonus) in [
            ("damage", self.damage),
            ("rpm", self.rpm),
            ("range", self.range),
            ("reload", self.reload),
            ("mag", self.mag),
            ("capacity", self.capacity),
            ("spread", self.spread),
            ("recoil", self.recoil),
        ] {
            if bonus > 0 {
                out.whole(name, u32::from(bonus));
            }
        }
        out.close("}");
    }
}

#[derive(Clone, Copy, Debug)]
pub(super) struct Variant {
    pub damage: f64,
    pub rpm: f64,
    pub range: f64,
    pub reload: f64,
    pub mag: u32,
    pub capacity: u32,
}

const fn frame(damage: u32, rpm: u32, range: u32, reload: f64, mag: u32, capacity: u32) -> Variant {
    Variant { damage: damage as f64, rpm: rpm as f64, range: range as f64, reload, mag, capacity }
}

impl Variant {
    fn tuned(self, tuning: Tuning) -> Self {
        if tuning == Tuning::default() {
            return self;
        }
        let increase = |amount: f64, boost: u8| amount * (100. + f64::from(boost)) / 100.;
        let rounds = |count: u32, boost: u8| (count * (100 + u32::from(boost)) + 50) / 100;
        Self {
            damage: increase(self.damage, tuning.damage),
            rpm: increase(self.rpm, tuning.rpm),
            range: increase(self.range, tuning.range),
            reload: self.reload / (1. + f64::from(tuning.reload) / 100.),
            mag: rounds(self.mag, tuning.mag),
            capacity: rounds(self.capacity, tuning.capacity),
        }
    }
}

// Preserve the ten art keys in their original order, including the wall rack.
pub(super) const VARIANTS: [(Archetype, Variant); 10] = [
    (High, frame(10, 780, 18, 1.50, 36, 600)),
    (Burst, frame(20, 350, 35, 1.52, 24, 300)),
    (Medium, frame(30, 240, 40, 1.80, 24, 200)),
    (High, frame(12, 750, 20, 2.40, 48, 500)),
    (Low, frame(120, 60, 90, 1.50, 4, 50)),
    (Medium, frame(75, 96, 55, 2.00, 10, 80)),
    (Low, frame(100, 78, 34, 1.50, 5, 60)),
    (Medium, frame(60, 150, 12, 1.80, 8, 100)),
    (Low, frame(75, 100, 31, 1.80, 6, 80)),
    (High, frame(50, 150, 22, 1.50, 9, 120)),
];

// One new cadence for each family, indexed by variant / 2.
const EXTRA: [(u32, Archetype, Variant); 5] = [
    (0, Medium, frame(14, 540, 26, 1.50, 30, 400)),
    (2, Burst, frame(25, 330, 34, 2.00, 30, 250)),
    (5, Burst, frame(48, 138, 60, 2.00, 12, 100)),
    (7, High, frame(38, 228, 10, 2.00, 12, 150)),
    (9, Burst, frame(28, 270, 21, 1.50, 12, 150)),
];

impl super::Loadout {
    /// The serial can have either R5 key of its family. Resolve the art key with the same
    /// mapping as variantFor, so a burst always uses the matching fire and reload sheets.
    pub(super) fn choose_cadence(&mut self, raw: &Value) -> Option<()> {
        let id = raw.text()?;
        let family = (self.variant / 2) as usize;
        let (extra_key, extra, _) = EXTRA[family];
        for key in [self.variant, self.variant ^ 1] {
            let legacy = VARIANTS[key as usize].0;
            if id == legacy.name() {
                (self.variant, self.archetype) = (key, legacy);
                return Some(());
            }
        }
        if id != extra.name() {
            return None;
        }
        (self.variant, self.archetype) = (extra_key, extra);
        Some(())
    }

    // Keep the shared stat calculation out of each caller in the two browser modules.
    pub(super) fn stats(self) -> Variant {
        let (legacy, base) = VARIANTS[self.variant as usize];
        let stats = if self.archetype == legacy { base } else { EXTRA[(self.variant / 2) as usize].2 };
        let mut stats = self.tuning.map_or(stats, |tuning| stats.tuned(tuning));
        if self.paired {
            // The magazine stays full. A Crimson vent is heat, so all its charge is reserve.
            let loaded = if self.foundry == crate::tables::Gun::Crimson { 0 } else { stats.mag };
            stats.capacity = loaded + (stats.capacity - loaded) * 3 / 4;
        }
        stats
    }

    pub(crate) fn is_burst(self) -> bool {
        self.archetype == Burst
    }

    pub(crate) fn spread(self) -> f64 {
        self.tuning.map_or(1., |tuning| 1. - f64::from(tuning.spread) / 100.)
    }

    pub(crate) fn recoil(self) -> f64 {
        self.tuning.map_or(1., |tuning| 1. - f64::from(tuning.recoil) / 100.)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Skin {
    Dusk,
    Glacier,
    Solar,
    Nebula,
    Faultline,
    Undertow,
}

impl Skin {
    pub(super) fn read(raw: &Value) -> Option<Self> {
        match raw.text()? {
            "dusk" => Some(Self::Dusk),
            "glacier" => Some(Self::Glacier),
            "solar" => Some(Self::Solar),
            "nebula" => Some(Self::Nebula),
            "faultline" => Some(Self::Faultline),
            "undertow" => Some(Self::Undertow),
            _ => None,
        }
    }

    fn name(self) -> &'static str {
        match self {
            Self::Dusk => "dusk",
            Self::Glacier => "glacier",
            Self::Solar => "solar",
            Self::Nebula => "nebula",
            Self::Faultline => "faultline",
            Self::Undertow => "undertow",
        }
    }
}

impl super::Loadout {
    /// Only a live issued kit exposes upgrades. A profile remembers a plain frame and its sight.
    pub(super) fn write_gear(self, out: &mut Writer<'_>) {
        if let Some(tuning) = self.tuning {
            out.text("archetype", self.archetype.name());
            tuning.write(out);
            if let Some(under) = self.under {
                out.text(
                    "under",
                    match under {
                        Under::Grip => "grip",
                        Under::Laser => "laser",
                    },
                );
            }
            if let Some(feed) = self.feed {
                out.text(
                    "feed",
                    match feed {
                        Feed::Extended => "extended",
                        Feed::Light => "light",
                    },
                );
            }
        }
        if let Some(skin) = self.skin {
            out.text("skin", skin.name());
        }
    }
}

#[cfg(test)]
#[path = "frames_tests.rs"]
mod tests;
