//! Conditional training from an issued crew. Reuse the normal formation, firing, exposure,
//! steering, warning and collision rules. A drill never persists as a player's instruction.
use super::goals::formation;
use super::{Goal, LEASH, Mate, Order, RUNS, Run, Squad, apart};
use crate::extraction::Phase;
use crate::soldier::{Response, Signal, Style};

impl Mate {
    pub(in crate::squad) fn free_for_drill(&self) -> bool {
        self.order == Order::Follow && self.seat.is_none() && self.focus.is_none() && self.escort.is_none()
    }

    pub(in crate::squad) fn pinned(&self) -> bool {
        self.hurt > 0. && self.mind.target.is_some()
    }

    pub(in crate::squad) fn stay(&self) -> Goal {
        Goal {
            pad: Some(self.slot),
            at: self.at(),
            slack: 0.5,
            hurry: false,
            bent: true,
            feet: Some(self.body.motion.height),
        }
    }
}

impl Squad {
    /// Keep the rescuer's gun up for a short burst, or briefly move beside another
    /// standing soldier. Never postpone aid at the patient's side or during an exit.
    pub(super) fn before_aid(&self, run: &Run, at: usize) -> Option<Goal> {
        let mate = &self.mates[at];
        let (first, until) = mate.mind.first?;
        if run.t >= until || mate.evacuate || !mate.free_for_drill() {
            return None;
        }
        if first == Response::Cover {
            return mate.mind.target.map(|_| mate.stay());
        }
        let mut near = LEASH;
        let mut join = None;
        for other in &self.mates {
            if other.slot != mate.slot && other.up() && !other.out && other.seat.is_none() {
                let gap = apart(mate.at(), other.at());
                if gap < near {
                    near = gap;
                    join = Some(Goal {
                        pad: Some(other.slot),
                        at: other.at(),
                        slack: 1.5,
                        hurry: true,
                        bent: false,
                        feet: None,
                    });
                }
            }
        }
        join
    }

    /// Recheck conditions every tick. No rule interrupts boarding, an active rescue, a
    /// direct order, or the closing evacuation. No reaction depends on an unseen enemy.
    pub(super) fn drill_goal(
        &mut self,
        run: &Run,
        at: usize,
        leader: u32,
        mut centre: [f64; 2],
        gap: f64,
    ) -> Option<Goal> {
        let mate = &self.mates[at];
        let mut orders = mate.soldier.tactics?;
        if !mate.free_for_drill() || run.held_slot(mate.slot) || mate.out || self.played(mate) {
            return None;
        }
        let mut pad = Some(leader);
        let slot = mate.slot;
        let leaving = run.operation.as_ref().is_some_and(|job| job.exit().phase != Phase::Locked);
        if leaving && orders.drill.is_some_and(|rule| rule.when == Signal::Separated) {
            return None;
        }
        let (act, trial) = if let Some(drill) = orders.drill {
            match drill.when {
                Signal::Down => {
                    let patient = if self.down.is_some() {
                        self.me
                    } else {
                        self.mates.iter().find(|other| other.fall.is_some() && !other.out)?.slot
                    };
                    // A rescuer who wasn't dispatched covers a helper. An order to actually
                    // spend a charge on a regular AI soldier still belongs to the human.
                    if drill.act == Response::Rescue && !self.attended(patient) {
                        return None;
                    }
                    centre = self.place(run, patient)?;
                    if apart(mate.at(), centre) > crate::squad::HEARS {
                        return None;
                    }
                    pad = Some(patient);
                }
                Signal::Pinned if !mate.pinned() => return None,
                Signal::Separated => {
                    if !self.tallies[slot as usize].split_drill(run.t, gap, drill.act == Response::Regroup) {
                        return None;
                    }
                }
                Signal::Extract => {
                    let door = run.operation.as_ref()?.exit();
                    if door.phase != Phase::Arriving {
                        return None;
                    }
                    centre = [door.x, door.z];
                    pad = None;
                }
                _ => {}
            }
            (drill.act, None)
        } else {
            let (act, trial) = self.begin_move(run, at, gap, orders.plans)?;
            (act, Some(trial))
        };
        let distance = apart(mate.at(), centre);
        let goal = if act == Response::Hold
            && (trial.is_some() || distance <= if pad.is_none() { crate::extraction::CIRCLE * 0.75 } else { LEASH })
        {
            mate.stay()
        } else if act == Response::Regroup {
            Goal { pad, at: centre, slack: 2., hurry: true, bent: false, feet: None }
        } else {
            orders.style = match act {
                Response::Rescue | Response::Cover => Style::Support,
                Response::Flank => Style::Flank,
                Response::Push => Style::Press,
                Response::Hold => Style::Guard,
                Response::Regroup => unreachable!(),
            };
            let feet = pad.and_then(|id| self.feet(run, id)).unwrap_or_else(|| run.floor(centre[0], centre[1]));
            let heading = self.heading[leader as usize];
            let target = formation(run, [centre[0], feet, centre[1]], heading, self.place_of(run, at), Some(orders))?;
            let distance = apart(mate.at(), target);
            // Covering guns can fire from the current lane. Maneuvering soldiers move to their
            // offset under fire unless a threat or a marked impact makes them give ground.
            let hurry = distance > RUNS || matches!(act, Response::Flank | Response::Push) && distance > 1.7;
            Goal { pad, at: target, slack: 1.7, hurry, bent: false, feet: None }
        };
        let tally = &mut self.tallies[slot as usize];
        if let Some(trial) = trial {
            tally.record(trial);
        } else {
            tally.drilled = true;
        }
        Some(goal)
    }
}
