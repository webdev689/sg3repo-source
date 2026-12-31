//! The pressure the mission already owns and the separate patrols feeding the line.
use super::placement::Arrival;
use super::{Band, Run, Sortie, State, apart};
use crate::front::Front;
use crate::sortie::Task;

impl Sortie {
    pub(crate) fn engaged(&self) -> bool {
        self.breach.is_some()
            || self.call.is_some()
            || self.carrying.iter().any(Option::is_some)
            || self.jobs.iter().any(|j| j.state == State::Running)
    }

    pub(crate) fn satellite(&self) -> Option<[f64; 2]> {
        self.camps
            .iter()
            .enumerate()
            .find(|(i, camp)| {
                camp.holds.is_none() && camp.lives() && !self.jobs.iter().any(|j| j.task == Task::Nest && j.camp == *i)
            })
            .map(|(_, camp)| [camp.x, camp.z])
    }
    pub(crate) fn silenced(&self, at: [f64; 2]) -> bool {
        self.camps.iter().any(|camp| [camp.x, camp.z] == at && camp.cleared.is_some())
    }

    /// A sortie against an actual outpost, on the approach from the nearest surviving nest.
    /// Leave space for mission-critical raids even when several patrols are engaged.
    pub(crate) fn intercept(&mut self, run: &mut Run, goal: [f64; 2], region: usize, front: &Front) {
        if self.engaged() || !self.raids.is_empty() || !self.flanks.is_empty() || self.outcome.is_some() {
            return;
        }
        let room = self.room(run).saturating_sub(self.rules().pack);
        if room < 3 {
            return;
        }
        let Some(source) = self
            .camps
            .iter()
            .filter(|camp| camp.lives())
            .map(|camp| [camp.x, camp.z])
            .filter(|&at| self.available(at) >= 3)
            .min_by(|&a, &b| apart(a, goal).total_cmp(&apart(b, goal)))
        else {
            return;
        };
        let eye = [goal[0], run.grade(goal[0], goal[1]) + 1.45, goal[1]];
        // The front is borrowed out of the run while it dispatches the interception.
        let arrival = Arrival::Post(front);
        let Some(at) = run.cover_where(
            &mut self.random,
            eye,
            [32., 55.],
            Some(source),
            Some((super::RADIUS, arrival.clearance())),
        ) else {
            return;
        };
        let count = room.min(4 + region as u32 + self.level as u32).min(self.available(source));
        let before = run.host.len();
        self.arrive(run, at, count, Band { assault: true, next: alloc::vec![source], ..Band::new(goal) }, arrival);
        // A refused flank costs no reserves. Count only bodies that actually found room.
        self.spend(source, (run.host.len() - before) as u32);
    }
}
