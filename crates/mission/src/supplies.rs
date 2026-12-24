//! What a faction's planets send down with a squad, each by its own land (`shared/war/perks.ts` says which a squad
//! has). Every one is small, and is worked in where the rules keep what it changes.

use crate::json::{Value, Writer};
use crate::operation::STACK;
use crate::run::Run;

/// The kinds of planet that send something, by the names the page has for them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum World {
    /// One more revive for the squad.
    Spore,
    /// The vessel's support is ready sooner.
    Frost,
    /// One more Medpatch each.
    Ocean,
    /// The way out arrives sooner.
    Desert,
    /// One more frag each.
    Cinder,
    /// The wrist map knows of enemies further off.
    Crystal,
    /// One more orbital strike each.
    Storm,
}

const WORLDS: [(World, &str); 7] = [
    (World::Spore, "spore"),
    (World::Frost, "frost"),
    (World::Ocean, "ocean"),
    (World::Desert, "desert"),
    (World::Cinder, "cinder"),
    (World::Crystal, "crystal"),
    (World::Storm, "storm"),
];
/// The share of its wait that support still has, and of its arrival that the way out has.
const SOONER: f64 = 0.9;
const NEARER: f64 = 0.8;

/// Those a squad has.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Supplies(u8);

impl Supplies {
    /// Those a list of names gives, or nothing where one is not a planet's. A manifest from before the war has none.
    pub(crate) fn read(raw: Option<&Value>) -> Option<Self> {
        let names = match raw {
            None => return Some(Self::default()),
            Some(Value::Array(names)) => names,
            Some(_) => return None,
        };
        names.iter().try_fold(Self::default(), |all, name| {
            let Value::Text(name) = name else { return None };
            let (world, _) = WORLDS.iter().find(|(_, known)| known == name)?;
            Some(all.with(*world))
        })
    }

    #[must_use]
    pub const fn with(self, world: World) -> Self {
        Self(self.0 | 1 << world as u8)
    }

    pub(crate) const fn has(self, world: World) -> bool {
        self.0 & 1 << world as u8 != 0
    }

    const fn more(self, world: World) -> u32 {
        if self.has(world) { 1 } else { 0 }
    }

    pub(crate) const fn revives(self) -> u32 {
        self.more(World::Spore)
    }

    pub(crate) const fn patches(self) -> u32 {
        STACK + self.more(World::Ocean)
    }

    pub(crate) const fn frags(self) -> u32 {
        2 + self.more(World::Cinder)
    }

    pub(crate) const fn strikes(self) -> u32 {
        self.more(World::Storm)
    }

    /// What is left of a wait for the vessel's support.
    pub(crate) const fn wait(self) -> f64 {
        if self.has(World::Frost) { SOONER } else { 1. }
    }

    /// What is left of the way out's arrival.
    pub(crate) const fn arrival(self) -> f64 {
        if self.has(World::Desert) { NEARER } else { 1. }
    }
}

impl Run {
    pub(crate) fn write_supplies(&self, out: &mut Writer<'_>) {
        if self.operation.is_none() {
            return;
        }
        out.open("supplies", "[");
        for (_, name) in WORLDS.iter().filter(|(world, _)| self.supplies.has(*world)) {
            out.text("", name);
        }
        out.close("]");
    }
}
