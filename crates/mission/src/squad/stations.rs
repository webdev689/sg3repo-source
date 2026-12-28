//! Expedition controls use the same sight and deck test as field supplies.
use super::{Player, Run, SEATS, apart};
use crate::Input;
use crate::operation::Operation;
use crate::traversal::Travel;

impl Run {
    pub(super) fn release_switches(&mut self, inputs: [Option<&Input>; SEATS]) {
        if let Some(Operation::Expedition(job)) = self.operation.as_deref_mut() {
            job.release_hands(inputs.map(|input| input.is_some_and(|sample| sample.held.interact)));
        }
    }

    // A recruit may defend the relay, and so may the soldier of a commander who lost their connection. Operating a
    // second switch needs that exact commander.
    pub(crate) fn at_station(&self, at: [f64; 2], reach: f64, seat: Option<usize>) -> Option<&'static str> {
        let close = |body: &Player, id: Option<usize>| {
            seat.is_none_or(|seat| id == Some(seat) && self.squad.as_ref().is_none_or(|squad| !squad.is_away(seat)))
                && apart([body.x, body.z], at) < reach
                && self.reaches_from(body, [at[0], self.soil(at[0], at[1]), at[1]])
        };
        if !self.dead && !self.fallen() && close(&self.player, Some(self.seat)) {
            return Some("self");
        }
        self.squad
            .iter()
            .flat_map(|squad| &squad.mates)
            .any(|mate| mate.up() && close(&mate.body, mate.own.as_ref().map(|owner| owner.seat)))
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
