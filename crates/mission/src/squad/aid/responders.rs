//! The dispatcher selects a single responder. It never issues a rescue that the normal
//! muster did not authorize. An incapacitated or controlled pilot cannot assign a helper.
use super::{HEARS, Mate, Run, Squad, apart};
use crate::soldier::{Drill, Responder, Response, Role};

impl Squad {
    pub(super) fn volunteers(&self, run: &Run, mate: &Mate) -> bool {
        mate.up()
            && !mate.out
            && mate.errand.is_none()
            && !self.busy(mate.slot)
            && !self.carries(mate.slot)
            && self.leads(run.seat, mate)
            && !run.held_slot(mate.slot)
    }

    /// The closest trained volunteer with a clear assignment speaks for this incident. If the
    /// requested specialist is far away, prefer someone already at hand. Never wait for a medic.
    pub(super) fn responder(&self, run: &Run, patient: u32) -> Option<(usize, u32, Drill)> {
        let available = |mate: &Mate| mate.free_for_drill() && self.volunteers(run, mate);
        let mut speaker = None;
        let mut nearest = HEARS;
        for mate in &self.mates {
            let Some(rule) = mate.soldier.tactics.and_then(|orders| orders.drill) else { continue };
            if rule.act == Response::Rescue && available(mate) {
                let gap = self.aid_gap(run, mate.slot, patient);
                if gap < nearest {
                    (nearest, speaker) = (gap, Some((mate.slot, rule)));
                }
            }
        }
        let (author, rule) = speaker?;
        if rule.by == Responder::Any {
            let at = self.free_hand(run, self.place(run, patient)?)?;
            return self.mates[at].free_for_drill().then_some((at, author, rule));
        }
        let mut best = None;
        let mut medic = None;
        let mut close = HEARS;
        let mut near_medic = HEARS;
        for (at, mate) in self.mates.iter().enumerate() {
            if !available(mate) {
                continue;
            }
            let gap = self.aid_gap(run, mate.slot, patient);
            if gap < close {
                (close, best) = (gap, Some(at));
            }
            if gap < near_medic && mate.soldier.role == Some(Role::Medic) {
                (near_medic, medic) = (gap, Some(at));
            }
        }
        if rule.by == Responder::Medic && near_medic < close + 5. {
            best = medic.or(best);
        }
        Some((best?, author, rule))
    }

    /// Ordinary automatic relief. Prefer the medic within a step of the nearest helper.
    pub(super) fn free_hand(&self, run: &Run, to: [f64; 2]) -> Option<usize> {
        let hands = self.mates.iter().enumerate().filter(|(_, mate)| self.volunteers(run, mate));
        let riding = |mate: &Mate| mate.seat.is_some() || mate.escort.is_some();
        let cost = |mate: &Mate| {
            let gap = apart(mate.at(), to);
            if gap >= 10. {
                return gap;
            }
            let role = if mate.soldier.role == Some(Role::Medic) { 0.8 } else { 1. };
            // At most a step or two between volunteers. Never veto a sole responder.
            let volunteer = mate.soldier.tactics.map_or(1., |orders| 1.15 - f64::from(orders.rescue) * 0.003);
            gap * role * volunteer
        };
        hands
            .min_by(|(_, a), (_, b)| riding(a).cmp(&riding(b)).then_with(|| cost(a).total_cmp(&cost(b))))
            .map(|(at, _)| at)
    }
}
