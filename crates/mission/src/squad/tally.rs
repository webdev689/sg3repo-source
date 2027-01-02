//! What a mission did to each of its soldiers, by the pad they went down by and whoever played them, and how it came
//! out: what the room that ran it pays, and what the crew's debrief is told (`shared/crew/sortie.ts`).

use super::{MOST, Mate, Squad, apart};
use crate::extraction::Phase as Exit;
use crate::json::{Text, Writer};
use crate::maths::max;

use crate::operation::Operation;
use crate::run::Run;
use alloc::string::String;
use rules::recovery::{Recovery, State};

/// How near an enemy is, metres, that nobody simply walks away from as everyone leaves: as far as a guard sees.
const BESET: f64 = 30.;

/// What hurt a soldier, as their debrief and the memorial name it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Cause {
    Claws,
    Shockwave,
    Gunfire,
    Blade,
    Beam,
    Blast,
    Fire,
    Crash,
    Fall,
    Boundary,
}

impl Cause {
    const fn name(self) -> &'static str {
        match self {
            Self::Claws => "Claws",
            Self::Shockwave => "Shockwave",
            Self::Gunfire => "Gunfire",
            Self::Blade => "Blade",
            Self::Beam => "Plasma beam",
            Self::Blast => "Blast",
            Self::Fire => "Fire",
            Self::Crash => "Crash",
            Self::Fall => "Fall",
            Self::Boundary => "Out of bounds",
        }
    }
}

/// One soldier's.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Tally {
    /// All the health they lost, healed since or not, and how often they went down.
    pub(super) damage: f64,
    downs: u32,
    /// The harm their own rounds did, in what an enemy's health is counted in.
    pub(super) dealt: f64,
    pub(super) shots: u32,
    pub(super) secondary_shots: u32,
    /// What last hit them.
    cause: Option<Cause>,
    /// Whom they brought back to their feet, a bit for each pad.
    raised: u8,
    /// Who last had them over their shoulders.
    bearer: Option<u32>,
    /// Whether they were for a time the only one on their feet.
    alone: bool,
    /// A rule was selected while this pad was under autonomous control.
    pub(super) drilled: bool,
    pub(super) trial: super::mind::Trial,
    pub(super) sample: u32,
    pub(super) contact: (u32, f64),
    pub(super) split_until: Option<f64>,
    pub(super) regrouped: Option<bool>,
    pub(super) regroup: (u32, f64),
}

impl Tally {
    pub(super) const fn falls(&self) -> u32 {
        self.downs
    }

    /// How many they have brought back to their feet.
    pub(super) const fn raises(&self) -> u32 {
        self.raised.count_ones()
    }
}

impl Squad {
    fn tally(&mut self, slot: u32) -> &mut Tally {
        &mut self.tallies[slot as usize]
    }

    /// Whoever is down has come to this, with whoever sees to them.
    pub(super) fn count_aid(&mut self, slot: u32, by: Option<u32>, state: State, revived: bool) {
        // An army's own medic is none of the squad, and nobody counts what he does.
        let Some(by) = by.filter(|&by| by as usize <= MOST) else { return };
        if state == State::Carry {
            self.tally(slot).bearer = Some(by);
        }
        if revived {
            self.tally(by).raised |= 1 << slot;
        }
    }

    /// Someone went down: whether that leaves one alone on their feet.
    fn count_down(&mut self, slot: u32, me: bool) {
        self.tally(slot).downs += 1;
        let mates = self.mates.iter().filter(|mate| mate.up()).map(|mate| mate.slot);
        let mut up = me.then_some(self.me).into_iter().chain(mates);
        if let (Some(last), None) = (up.next(), up.next()) {
            self.tally(last).alone = true;
        }
    }
}

impl Run {
    /// Only committed firearm rounds earn experience, on the copy that fired them.
    pub(crate) fn count_round(&mut self, mate: Option<usize>) {
        let Some(squad) = &mut self.squad else { return };
        let slot = mate.map_or(squad.me, |at| squad.mates[at].slot);
        let tally = squad.tally(slot);
        if mate.is_none() && self.other.is_some_and(|other| other.secondary_active) {
            tally.secondary_shots += 1;
        } else {
            tally.shots += 1;
        }
    }

    /// Harm one of the squad did an enemy.
    pub(super) fn count_dealt(&mut self, at: usize, harm: f64) {
        if let Some(squad) = &mut self.squad {
            squad.tally(squad.mates[at].slot).dealt += max(0., harm);
        }
    }

    /// Health one of the squad lost, by their place in `mates`, or the player.
    pub(crate) fn count_harm(&mut self, mate: Option<usize>, loss: f64, cause: Cause) {
        let Some(squad) = &mut self.squad else { return };
        let slot = mate.map_or(squad.me, |at| squad.mates[at].slot);
        let tally = squad.tally(slot);
        (tally.damage, tally.cause) = (tally.damage + loss, Some(cause));
    }

    /// One of the squad has just gone down, and is on the ground by now unless nobody is left to stand.
    pub(super) fn count_fall(&mut self, slot: u32) {
        let stands = !self.fallen() && self.player.hp > 0.;
        if let Some(squad) = &mut self.squad {
            let autonomous = if squad.me == slot {
                squad.is_away(self.seat)
            } else {
                squad.mate(slot).is_some_and(|mate| !squad.played(mate))
            };
            squad.tally(slot).interrupted(self.t, autonomous);
            squad.count_down(slot, stands);
        }
    }

    pub(crate) fn own_pack(&self, pad: usize) -> bool {
        // A reinforcement follows the sponsoring seat's orders without acquiring access to that crew's cargo.
        let Some(squad) = self.squad.as_ref() else { return pad == 0 };
        let soldier = squad.mate(pad as u32).map_or(self.soldier, |mate| mate.soldier);
        squad.owners[pad] == self.seat && soldier.role.is_none()
    }

    /// The pack of what falls to whoever the run is played from: an AI commander's own, too.
    pub(crate) fn loot_pad(&self) -> Option<usize> {
        let squad = self.squad.as_ref();
        let ai = squad.filter(|squad| self.soldier.role.is_some() && squad.is_away(self.seat));
        self.pack_pad().or_else(|| ai.map(|squad| squad.me as usize))
    }

    /// Last Stand can put a commander in somebody else's body, never in their inventory.
    pub(crate) fn pack_pad(&self) -> Option<usize> {
        let pad = self.squad.as_ref().map_or(0, |squad| squad.me as usize);
        self.own_pack(pad).then_some(pad)
    }

    /// How the mission came out, the contents of every pack, and of each soldier, by pad,
    /// whose roster they are of and what became of them.
    /// While it still goes on, it is as when all have gone: whoever is down is left behind, and those on their feet get
    /// back, but as badly as if they were carried where an enemy is near them. So leaving a fight is no way out of it.
    #[must_use]
    pub fn result_json(&self) -> String {
        let mut text = Text::default();
        self.write_result(&mut Writer::new(&mut text));
        text.0
    }

    fn write_result(&self, out: &mut Writer<'_>) {
        let (Some(squad), Some(operation)) = (&self.squad, self.operation.as_deref()) else { return out.null("") };
        let ended = self.ended();
        let finds = operation.finds();
        out.open("", "{");
        out.flag("primary", operation.exit().phase != Exit::Locked);
        out.flag("won", ended == Some(true));
        let mut drilled = 0;
        for (pad, tally) in squad.tallies.iter().enumerate() {
            if tally.drilled {
                drilled |= 1 << pad;
            }
        }
        if drilled != 0 {
            out.whole("drilled", drilled);
        }
        if ended.is_none() && operation.exit().phase == Exit::Locked && !squad.last_stand() {
            let mut joinable = 0;
            for mate in &squad.mates {
                if mate.soldier.role.is_some()
                    && mate.own.as_ref().is_some_and(|own| own.seat == mate.slot as usize && squad.is_away(own.seat))
                    && mate.up()
                    && !mate.out
                    && mate.seat.is_none()
                    && mate.errand.is_none()
                    && !squad.busy(mate.slot)
                    && !squad.carries(mate.slot)
                {
                    joinable |= 1 << mate.slot;
                }
            }
            if joinable != 0 {
                out.whole("joinable", joinable);
            }
        }
        match operation {
            Operation::Hold(hold) => out.flag("machineLost", hold.machine_lost()),
            Operation::Sortie(sortie) => {
                out.flag("targetKilled", sortie.target_killed());
                out.flag("engineers", self.front.as_deref().is_some_and(crate::front::Front::engineers_rescued));
            }
            Operation::Expedition(inside) => inside.write_evidence(out),
            Operation::Conquest(fight) => {
                out.whole("heldPosts", fight.held_posts());
                if let Some(report) = fight.field_report() {
                    out.whole("fieldReport", report);
                }
            }
        }
        finds.result(out, squad.mates.len() + 1);
        out.open("team", "[");
        let beset = |at| self.host.iter().any(|foe| foe.hp > 0. && foe.t >= 0. && apart([foe.x, foe.z], at) < BESET);
        for slot in 0..=squad.mates.len() as u32 {
            let mate = squad.mates.iter().find(|mate| mate.slot == slot);
            let (soldier, kills, fall, aboard) = match mate {
                Some(Mate { soldier, kills, fall, out, .. }) => (soldier, *kills, fall, *out),
                None => (&self.soldier, self.kills, &squad.down, squad.out),
            };
            let up = fall.is_none() && (mate.is_some() || self.player.hp > 0.);
            let at = mate.map_or([self.player.x, self.player.z], Mate::at);
            let status = match (ended.is_none() || aboard, up) {
                (true, true) if ended.is_none() && beset(at) => "carried",
                (true, true) => "standing",
                (true, false) if aboard => "carried",
                _ => "left",
            };
            out.open("", "{");
            out.whole("owner", squad.owners[slot as usize] as u32);
            out.text("status", status);
            out.number("maxHp", soldier.max_hp());
            squad.write_tally(out, self, slot, kills);
            out.close("}");
        }
        out.close("]");
        out.close("}");
    }
}

impl Squad {
    fn write_tally(&self, out: &mut Writer<'_>, run: &Run, slot: u32, kills: u32) {
        let tally = &self.tallies[slot as usize];
        if let Some(success) = tally.regrouped {
            out.flag("regrouped", success);
        }
        if tally.sample != 0 {
            out.whole("sample", tally.sample);
        }
        out.number("damage", tally.damage);
        out.whole("downs", tally.downs);
        out.whole("kills", kills);
        out.whole("shots", tally.shots);
        if tally.secondary_shots > 0 {
            out.whole("secondaryShots", tally.secondary_shots);
        }
        out.flag("lastStand", tally.alone);
        if let Some(mind) = self.mind_of(run, slot) {
            out.text("mind", &mind);
        }
        out.text("cause", tally.cause.map_or("", Cause::name));
        out.open("rescued", "[");
        for other in (0..=MOST as u32).filter(|&other| other != slot) {
            // Whoever carried them to the way out got them out.
            let aboard = |fall: Option<&Recovery<u32>>, out: bool| fall.is_some() && out;
            let carried = if other == self.me {
                aboard(self.down.as_ref(), self.out)
            } else {
                self.mate(other).is_some_and(|mate| aboard(mate.fall.as_ref(), mate.out))
            };
            if tally.raised >> other & 1 == 1 || carried && self.tallies[other as usize].bearer == Some(slot) {
                out.whole("", other);
            }
        }
        out.close("]");
    }
}

/// The finds of whichever mission it is.
impl Operation {
    pub(crate) const fn finds(&self) -> &crate::spoils::Finds {
        match self {
            Self::Hold(hold) => &hold.finds,
            Self::Sortie(sortie) => &sortie.finds,
            Self::Conquest(conquest) => &conquest.finds,
            Self::Expedition(expedition) => &expedition.finds,
        }
    }

    pub(crate) const fn finds_mut(&mut self) -> &mut crate::spoils::Finds {
        match self {
            Self::Hold(hold) => &mut hold.finds,
            Self::Sortie(sortie) => &mut sortie.finds,
            Self::Conquest(conquest) => &mut conquest.finds,
            Self::Expedition(expedition) => &mut expedition.finds,
        }
    }
}
