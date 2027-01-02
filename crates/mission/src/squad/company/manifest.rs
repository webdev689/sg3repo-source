//! Who goes down with a Company, as the room tells it.

use super::super::state::soldiers;
use super::super::wits::Minds;
use super::SEATS;
use crate::armory::Loadout;
use crate::events::{options, whole};
use crate::json::{Value, parse};
use crate::parts::Options;
use crate::profile::{Profile, normalize};
use crate::soldier::Soldier;
use crate::worlds::Worlds;
use alloc::vec::Vec;

/// A commander as they go down: their file, their settings, and the gun of the soldier they chose, unless it is the
/// one in the file.
#[derive(Clone, Debug, PartialEq)]
pub struct Commander {
    pub profile: Profile,
    pub options: Options,
    pub kit: Option<Loadout>,
}

/// Everyone who goes down: the commanders by seat, and then the squadmates, each with whose roster they are of.
#[derive(Clone, Debug, PartialEq)]
pub struct Manifest {
    pub commanders: Vec<Commander>,
    pub mates: Vec<(usize, Loadout)>,
    /// Who each of them is, in the same order. One it does not name is nobody in particular.
    pub soldiers: Vec<Soldier>,
    pub minds: Minds,
    pub worlds: Worlds,
    pub cargo: Option<Value>,
}

impl Manifest {
    /// Who `{"commanders":[{"saved":…,"options":{…},"kit":…}],"mates":[{"owner":0,"kit":{…}}]}` names, a file and a
    /// gun as an account keeps them, with what their planets send as `"perks"`, or nothing for anything else and for
    /// more than a mission takes.
    #[must_use]
    pub fn read(bytes: &[u8]) -> Option<Self> {
        let said = parse(core::str::from_utf8(bytes).ok()?)?;
        let (Some(Value::Array(commanders)), Some(Value::Array(mates))) = (said.get("commanders"), said.get("mates"))
        else {
            return None;
        };
        let commander = |raw: &Value| {
            let kit = match raw.get("kit") {
                None | Some(Value::Null) => None,
                Some(kit) => Some(Loadout::parse(kit)?),
            };
            Some(Commander { profile: normalize(raw.get("saved")?)?, options: options(raw.get("options")?)?, kit })
        };
        let mate =
            |raw: &Value| Some((whole(raw.get("owner"), SEATS as u32 - 1)? as usize, Loadout::parse(raw.get("kit")?)?));
        let read = Self {
            commanders: commanders.iter().map(commander).collect::<Option<_>>()?,
            mates: mates.iter().map(mate).collect::<Option<_>>()?,
            soldiers: soldiers(&said)?,
            minds: Minds::read(&said),
            worlds: Worlds::read(said.get("perks"))?,
            cargo: said.get("cargo").cloned(),
        };
        read.stands().then_some(read)
    }

    /// Whether a mission takes them: one commander at least, four soldiers at most, each squadmate somebody's.
    pub(super) fn stands(&self) -> bool {
        let seats = self.commanders.len();
        seats > 0 && seats + self.mates.len() <= SEATS && self.mates.iter().all(|&(owner, _)| owner < seats)
    }
}
