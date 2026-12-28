//! Expedition controls use the same sight and deck test as field supplies.
use super::{Player, Run, SEATS, apart};
use crate::Input;
use crate::operation::Operation;

impl Run {
    pub(super) fn release_switches(&mut self, inputs: [Option<&Input>; SEATS]) {
        if let Some(Operation::Expedition(job)) = self.operation.as_deref_mut() {
            job.release_hands(inputs.map(|input| input.is_some_and(|sample| sample.held.interact)));
        }
    }

    // A recruit may defend the relay. Operating a second switch needs that exact commander.
    pub(crate) fn at_station(&self, at: [f64; 2], reach: f64, seat: Option<usize>) -> Option<&'static str> {
        let close = |body: &Player, id: Option<usize>| {
            (seat.is_none() || seat == id)
                && id.is_none_or(|id| self.squad.as_ref().is_none_or(|squad| !squad.is_away(id)))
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
}
