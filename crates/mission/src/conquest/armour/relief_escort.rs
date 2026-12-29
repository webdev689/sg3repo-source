//! A recruit borrows the field driver's navigation and gunner, never a second hull or a second crew.
use super::{Frame, Mark, Run, Team, Vehicle, Writer};
use crate::operation::Operation;

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Escort(Team);

impl Escort {
    pub(crate) fn new(car: &Vehicle, now: f64) -> Self {
        Self(Team::new(car, now, false))
    }

    pub(crate) fn id(&self) -> u32 {
        self.0.crew.id
    }

    pub(crate) fn waiting(&self, now: f64) -> bool {
        now - self.0.crew.since < 15.
    }

    /// Pending assignments and a gunner's next action affect lockstep before the hull moves.
    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        let crew = &self.0.crew;
        out.unseen(|out| {
            out.whole("escort", crew.id);
            out.number("assigned", crew.since);
            out.text("duty", crew.duty.name());
            out.number("age", crew.age);
            out.number("cool", crew.cool);
            out.number("looks", crew.looks);
            out.whole("rounds", crew.rounds);
            out.list("aim", &crew.aim);
            match crew.mark {
                Some(Mark::Hull(id)) => out.whole("hull", id),
                Some(Mark::Soldier(id)) => out.whole("soldier", id),
                Some(Mark::Squad(id)) => out.whole("pad", id),
                None => out.null("mark"),
            }
        });
    }

    /// Called once in place of the parking brake. Only the one-seat vehicles share a trigger with the pilot.
    pub(crate) fn drive(&mut self, run: &mut Run, car: &Vehicle, dt: f64, goal: [f64; 2]) {
        let team = &mut self.0;
        let controls = team.crew.relief_orders(run, car, dt, goal, None);
        run.roams(car.id, controls, false, dt);
        if car.frame == Frame::Panther {
            return;
        }
        let Some(now) = run.vehicle(car.id).filter(|car| car.intact()).copied() else { return };
        if now.roam.is_some_and(|gear| gear.tumbles()) {
            team.cease();
            if let Some(gun) = run.car(car.id) {
                gun.cycle(dt);
            }
        } else if matches!(run.operation.as_deref(), Some(Operation::Conquest(_))) {
            // On a battlefield, use the army's visibility, friendly-fire and barrier checks.
            run.with_operation(|op, run| {
                if let Operation::Conquest(fight) = op {
                    fight.crew_fires(run, &mut team.crew, dt);
                }
            });
        } else {
            team.engage(run, &now, dt, false);
        }
    }
}
