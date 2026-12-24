//! What a mission does to each of the squad, by the pad they went down by, which is theirs for good. Their crew's
//! debrief goes by it once the mission is over (`shared/crew/sortie.ts`). Nobody on the mission is shown any of it, so
//! it is no part of the state.

use super::{MOST, Mate, Squad};
use crate::extraction::Phase;
use crate::json::{Text, Writer};
use crate::operation::Operation;
use crate::run::Run;
use alloc::string::String;
use rules::recovery::{Recovery, State};

/// What hurts a soldier.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Harm {
    Claws,
    Blade,
    Gunfire,
    Plasma,
    Fire,
    Explosion,
}

impl Harm {
    const fn name(self) -> &'static str {
        match self {
            Self::Claws => "Claws",
            Self::Blade => "Blade",
            Self::Gunfire => "Gunfire",
            Self::Plasma => "Plasma",
            Self::Fire => "Fire",
            Self::Explosion => "Explosion",
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Toll {
    /// All the health they lost, healed since or not, and what took the last of it.
    lost: f64,
    by: Option<Harm>,
    downs: u32,
    kills: u32,
    /// Whom they brought round, by pad, and who last had them over their shoulders.
    raised: [bool; MOST + 1],
    bearer: Option<u32>,
    /// They were the last of several on their feet.
    alone: bool,
}

impl Squad {
    pub(super) fn raised(&mut self, slot: u32, by: u32) {
        self.tolls[by as usize].raised[slot as usize] = true;
    }

    /// Who has somebody over their shoulders now.
    pub(super) fn borne(&mut self, slot: u32, fall: &Recovery<u32>) {
        if fall.state() == State::Carry {
            self.tolls[slot as usize].bearer = fall.helper();
        }
    }

    /// Somebody went down, which may leave one on their feet.
    pub(super) fn downed(&mut self, slot: u32) {
        self.tolls[slot as usize].downs += 1;
        let me = (self.down.is_none() && slot != self.me).then_some(self.me);
        let mut up = self.mates.iter().filter(|mate| mate.up()).map(|mate| mate.slot).chain(me);
        if let (Some(last), None) = (up.next(), up.next()) {
            self.tolls[last as usize].alone = true;
        }
    }
}

impl Run {
    /// Whoever is in the player's place lost this much health.
    pub(crate) fn suffer(&mut self, lost: f64, by: Harm) {
        let double = self.double();
        let Some(squad) = &mut self.squad else { return };
        let slot = double.map_or(squad.me, |at| squad.mates[at].slot);
        let toll = &mut squad.tolls[slot as usize];
        (toll.lost, toll.by) = (toll.lost + lost, Some(by));
    }

    /// An enemy is dead by the hand of whoever is acting.
    pub(crate) fn slew(&mut self) {
        let slot = self.doer();
        if let Some(squad) = &mut self.squad {
            squad.tolls[slot as usize].kills += 1;
        }
    }

    /// What the mission has done to everyone on it, by pad, as if it ended now: whoever was not in the circle as the
    /// way out went is left behind. `null` on a run with no mission.
    #[must_use]
    pub fn aftermath(&self) -> String {
        let mut text = Text::default();
        let mut out = Writer::new(&mut text);
        let (Some(squad), Some(operation)) = (&self.squad, self.operation.as_deref()) else { return "null".into() };
        let me = (self.soldier, squad.out, squad.down);
        let of = |mate: &Mate| (mate.soldier, mate.out, mate.fall);
        let gone = |slot: u32| if slot == squad.me { Some(me) } else { squad.mate(slot).map(of) };
        out.open("", "{");
        out.flag("primary", Operation::exit(operation).phase != Phase::Locked);
        out.open("team", "[");
        for (slot, toll) in (0..).zip(&squad.tolls) {
            let Some((soldier, aboard, fall)) = gone(slot) else { continue };
            out.open("", "{");
            out.text(
                "status",
                if !aboard {
                    "left"
                } else if fall.is_some() {
                    "carried"
                } else {
                    "standing"
                },
            );
            out.number("maxHp", soldier.max_hp());
            out.number("damage", toll.lost);
            out.whole("downs", toll.downs);
            out.whole("kills", toll.kills);
            out.open("rescued", "[");
            for (other, theirs) in (0..).zip(&squad.tolls) {
                let carried =
                    theirs.bearer == Some(slot) && gone(other).is_some_and(|(_, out, fall)| out && fall.is_some());
                if toll.raised[other as usize] || carried {
                    out.whole("", other);
                }
            }
            out.close("]");
            out.flag("lastStand", toll.alone);
            out.text("cause", toll.by.map_or("", Harm::name));
            out.close("}");
        }
        out.close("]");
        out.close("}");
        text.0
    }
}
