//! Expedition controls use the same sight and deck test as field supplies.
use super::{Mate, Player, Run, SEATS, Squad, apart};
use crate::Input;
use crate::maths::min;
use crate::operation::Operation;
use crate::traversal::Travel;
use alloc::vec::Vec;

impl Squad {
    /// The seat whose hands an AI commander's are, which no player's are meanwhile. A recruit works nothing by
    /// themselves, and neither does the soldier of a player who lost their connection.
    pub(super) fn hands_of(&self, mate: &Mate) -> Option<usize> {
        mate.soldier.role.filter(|_| !self.played(mate))?;
        Some(mate.own.as_ref().map_or(mate.slot as usize, |own| own.seat))
    }
}

impl Run {
    /// A dressing and Medpatches for an AI with no stores of their own, whose rounds never run out. False where it is
    /// a commander who takes them.
    pub(crate) fn stock_mate(&mut self) -> bool {
        let Some(at) = self.double() else { return false };
        self.heal(min(self.soldier.cartridge(), self.soldier.max_hp() - self.player.hp));
        let most = self.squad.as_ref().map_or(0, |squad| self.slot_patches(squad.me as usize));
        if let Some(squad) = self.squad.as_mut().filter(|_| self.soldier.medkit()) {
            squad.mates[at].patches = squad.mates[at].patches.max(most);
        }
        true
    }

    pub(super) fn release_switches(&mut self, inputs: [Option<&Input>; SEATS]) {
        let mut held = inputs.map(|input| input.is_some_and(|sample| sample.held.interact));
        if let Some(squad) = &self.squad {
            for mate in squad.mates.iter().filter(|mate| mate.works()) {
                if let Some(seat) = squad.hands_of(mate) {
                    held[seat] = true;
                }
            }
        }
        if let Some(Operation::Expedition(job)) = self.operation.as_deref_mut() {
            job.release_hands(held);
        }
    }

    /// The commanders who see to the mission themselves, by the seat of their hands: every player who is there and
    /// every AI commander, while they stand.
    pub(crate) fn attending(&self) -> Vec<(usize, Player)> {
        let Some(squad) = &self.squad else { return self.standing() };
        let players = self.standing().into_iter().filter(|(seat, _)| !squad.is_away(*seat));
        let standing = squad.mates.iter().filter(|mate| mate.up());
        players.chain(standing.filter_map(|mate| Some((squad.hands_of(mate)?, mate.body)))).collect()
    }

    // A recruit may defend the relay, and so may the soldier of a commander who lost their connection. Operating a
    // second switch needs that exact commander, a player or an AI.
    pub(crate) fn at_station(&self, at: [f64; 2], reach: f64, seat: Option<usize>) -> Option<&'static str> {
        let there = |seat: usize, ai: bool| ai || self.squad.as_ref().is_none_or(|squad| !squad.is_away(seat));
        let close = |body: &Player, id: Option<usize>| {
            seat.is_none_or(|seat| id == Some(seat))
                && apart([body.x, body.z], at) < reach
                && self.reaches_from(body, [at[0], self.soil(at[0], at[1]), at[1]])
        };
        let mine = there(self.seat, self.soldier.role.is_some()).then_some(self.seat);
        if !self.dead && !self.fallen() && close(&self.player, mine) {
            return Some("self");
        }
        let hands = |squad: &Squad, mate: &Mate| {
            let player = || mate.own.as_ref().map(|own| own.seat).filter(|&seat| there(seat, false));
            squad.hands_of(mate).or_else(player)
        };
        self.squad
            .iter()
            .flat_map(|squad| squad.mates.iter().map(move |mate| (squad, mate)))
            .any(|(squad, mate)| mate.up() && close(&mate.body, hands(squad, mate)))
            .then_some("mate")
    }

    /// A crouched soldier braces a nearby ledge, including while another carries a casualty.
    pub(crate) fn braced_at(&self, [x, y, z]: [f64; 3]) -> bool {
        if !matches!(self.operation.as_deref(), Some(Operation::Expedition(_))) {
            return false;
        }
        let (Some(squad), Some(land)) = (&self.squad, &self.land) else {
            return false;
        };
        squad.mates.iter().any(|mate| {
            let feet = &mate.body.motion;
            let at = mate.at();
            mate.up()
                && !mate.out
                && feet.kind == Travel::Ground
                && feet.low
                && (mate.own.is_none() || squad.played(mate))
                && !squad.busy(mate.slot)
                && !squad.carries(mate.slot)
                && (feet.height - y).abs() < 0.85
                && (at[0] - x) * (at[0] - x) + (at[1] - z) * (at[1] - z) < 2.5 * 2.5
                && land.sees(&self.damage, [at[0], feet.height + 0.65, at[1]], [x, y + 0.65, z])
        })
    }
}
