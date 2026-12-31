//! How strong an enemy is and what a soldier carries. The ranks are No Shores', measured from the Minor, who is
//! each kind as it first stood here. A Lesser and a Minor fill a wave; a Major is met one at a time.

use crate::parts::Enemy;
use crate::run::Run;
use crate::tables::Kind;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Rank {
    Lesser,
    Minor,
    Major,
    Elite,
    Miniboss,
    Boss,
}

impl Rank {
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Lesser => "lesser",
            Self::Minor => "minor",
            Self::Major => "major",
            Self::Elite => "elite",
            Self::Miniboss => "miniboss",
            Self::Boss => "boss",
        }
    }

    /// The Bulwark keeps its organs' own health, so a Boss scales nothing.
    const fn health(self) -> f64 {
        match self {
            Self::Lesser => 0.5,
            Self::Minor | Self::Boss => 1.,
            Self::Major => 5. / 3.,
            Self::Elite => 11. / 3.,
            Self::Miniboss => 20. / 3.,
        }
    }

    /// How hard its blows and shots land.
    pub(crate) const fn might(self) -> f64 {
        match self {
            Self::Lesser => 5. / 6.,
            Self::Minor | Self::Boss => 1.,
            Self::Major => 10. / 9.,
            Self::Elite => 23. / 18.,
            Self::Miniboss => 25. / 18.,
        }
    }

    /// The Bulwark already stands at its own size.
    const fn scale(self) -> f64 {
        if matches!(self, Self::Miniboss) { 1.25 } else { 1. }
    }
}

/// The three soldiers any faction fields.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Class {
    Light,
    Heavy,
    Scout,
}

/// One class's weapon and how it is used. The warning runs from `0` to `ready`; its line stops following at `lock`.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Issue {
    pub ready: f64,
    pub lock: f64,
    pub interval: f64,
    pub burst: u32,
    pub mag: u32,
    pub reload: f64,
    pub damage: f64,
    /// How wide a burst brackets its line, against the carbine's.
    pub spread: f64,
    pub rest: f64,
    pub range: f64,
    pub sight: f64,
    pub pace: f64,
}

const CARBINE: Issue = Issue {
    ready: 0.68,
    lock: 0.,
    interval: 0.32,
    burst: 3,
    mag: 24,
    reload: 1.56,
    damage: 4.,
    spread: 1.,
    rest: 1.18,
    range: 33.,
    sight: 42.,
    pace: 1.,
};

impl Class {
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Light => "light",
            Self::Heavy => "heavy",
            Self::Scout => "scout",
        }
    }

    pub(crate) const fn issue(self) -> Issue {
        match self {
            Self::Light => CARBINE,
            Self::Heavy => Issue {
                ready: 0.95,
                interval: 0.2,
                burst: 9,
                mag: 36,
                reload: 2.1,
                damage: 3.,
                rest: 1.9,
                pace: 0.78,
                ..CARBINE
            },
            // One round, straight down the line. The last 0.45 s of the warning hold still, as a Flicker's do.
            Self::Scout => Issue {
                ready: 1.4,
                lock: 0.95,
                burst: 1,
                mag: 4,
                reload: 1.88,
                damage: 18.,
                spread: 0.,
                rest: 2.6,
                range: 46.,
                sight: 55.,
                ..CARBINE
            },
        }
    }

    const fn health(self) -> f64 {
        if matches!(self, Self::Heavy) { 5. } else { 3. }
    }
}

/// The `i`th soldier of a group: mostly Light, over half of them Lessers. `press` is how far the fight has come,
/// from 0 at the perimeter to 3 in the last wave, and brings on the Majors.
pub(crate) const fn recruit(i: u32, press: u32) -> (Class, Rank) {
    match i % 20 {
        4 if press >= 2 => (Class::Heavy, Rank::Major),
        14 if press >= 1 => (Class::Heavy, Rank::Major),
        4 | 14 => (Class::Heavy, Rank::Minor),
        9 if press >= 3 => (Class::Scout, Rank::Major),
        9 => (Class::Scout, Rank::Minor),
        0 | 3 | 7 | 12 | 17 => (Class::Light, Rank::Minor),
        _ => (Class::Light, Rank::Lesser),
    }
}

impl Enemy {
    /// Its health as a Minor.
    pub(crate) fn base(&self) -> f64 {
        match self.kind {
            Kind::Bulwark => crate::foes::BULWARK_HEALTH.iter().sum(),
            Kind::Husk if self.flicker.is_some() => 7.2,
            Kind::Husk => 5.,
            Kind::Skitter => self.shrike.map_or(2., crate::shrike::Shrike::health),
            Kind::Nest => crate::foes::NEST_HEALTH,
            Kind::Soldier => self.rifle.map_or(3., |gun| gun.class.health()),
        }
    }

    /// Whether it pays the lighter drop. A Lesser pays nothing at all.
    pub(crate) fn pays_light(&self) -> bool {
        self.kind == Kind::Skitter || self.rifle.is_some_and(|gun| gun.class == Class::Light)
    }

    /// Its height as it stands, metres.
    #[must_use]
    pub fn size(&self) -> f64 {
        if self.shrike.is_some() { 0.86 } else { self.kind.size() * self.rank.scale() }
    }

    pub(crate) fn scale(&self) -> f64 {
        self.rank.scale()
    }
}

/// A guardian keeps the Bulwark hit and pose tables. Its form chooses its fighting style and silhouette.
pub(crate) const fn guardian_name(form: u8) -> &'static str {
    match form {
        1 => "ravager",
        2 => "amalgamation",
        3 => "tyrant",
        _ => "bulwark",
    }
}

impl Run {
    /// Like a field sentry, with a full set of sockets and no dependency on a nest.
    pub(crate) fn hatch_guardian(&mut self, form: u8, x: f64, z: f64, delay: f64) {
        let index = self.spawn(Kind::Bulwark, x, z, delay);
        self.host[index].form = form;
        let [px, pz] = self.guard_mark(&self.host[index]).unwrap_or_else(|| self.nearest_soldier([x, z]));
        self.host[index].gait = Some(crate::parts::Gait { bearing: libm::atan2(px - x, pz - z), ..Default::default() });
    }

    pub fn promote(&mut self, index: usize, rank: Rank) {
        let foe = &mut self.host[index];
        foe.rank = rank;
        foe.full = foe.base() * rank.health();
        foe.hp = foe.full;
    }

    /// `spawn` for a soldier of `class` and `rank`.
    pub fn enlist(&mut self, class: Class, rank: Rank, x: f64, z: f64, delay: f64) -> usize {
        let index = self.spawn(Kind::Soldier, x, z, delay);
        let foe = &mut self.host[index];
        foe.rifle = Some(crate::faction::Rifle::new(foe.id, class));
        self.promote(index, rank);
        index
    }

    /// `spawn` for one of the Lattice at `rank`.
    pub(crate) fn hatch(&mut self, kind: Kind, rank: Rank, x: f64, z: f64, delay: f64) -> usize {
        let index = self.spawn(kind, x, z, delay);
        self.promote(index, rank);
        index
    }

    pub(crate) fn hatch_flicker(&mut self, rank: Rank, x: f64, z: f64, delay: f64) {
        let index = self.spawn(Kind::Husk, x, z, delay);
        let foe = &mut self.host[index];
        foe.flicker = Some(crate::flicker::Flicker::new(foe.id ^ 0xa831_f5b3, false));
        self.promote(index, rank);
    }
}
