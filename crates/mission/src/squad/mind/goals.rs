//! Where a squadmate means to go this tick: by the player who leads them, where their order holds them, to somebody
//! who is down, or to the way out.

use super::super::{MOST, Order, Squad, apart};
use super::RUNS;
use super::steer::ROOM;
use crate::extraction::{CIRCLE, Phase as Exit};
use crate::foes::navigation::RADIUS;
use crate::operation::Operation;
use crate::run::Run;
use crate::soldier::{Mark, Role, Tactics};

/// Where a squadmate wants to be, how near is near enough, and whether they hurry.
#[derive(Clone, Copy, Debug)]
pub(super) struct Goal {
    pub(super) pad: Option<u32>,
    pub(super) at: [f64; 2],
    pub(super) slack: f64,
    pub(super) hurry: bool,
    /// They go there whatever comes at them on the way.
    pub(super) bent: bool,
    /// How high the floor is there, where a place they hold says it.
    pub(super) feet: Option<f64>,
}

/// Where each belongs by the player, turned from the way the player goes and so far off: one ahead on either side,
/// where the player sees them and does not shoot past them, and one at the back. Then where they go when there is no
/// room.
const PLACES: [[(f64, f64); 4]; MOST] = [
    [(0.66, 5.2), (1.05, 3.6), (2.3, 3.2), (-2.6, 5.)],
    [(-0.72, 4.7), (-1.05, 3.6), (-2.3, 3.2), (2.6, 5.)],
    [(2.7, 3.8), (-2.7, 3.8), (2.1, 4.6), (-2.1, 4.6)],
];

/// The first of their places by whoever stands at `x`, `feet`, `z` that there is room at, `n` of those who follow.
pub(in crate::squad) fn beside(run: &Run, origin: [f64; 3], heading: f64, n: usize) -> Option<[f64; 2]> {
    formation(run, origin, heading, n, None)
}

pub(super) fn formation(
    run: &Run,
    [x, feet, z]: [f64; 3],
    heading: f64,
    n: usize,
    tactics: Option<Tactics>,
) -> Option<[f64; 2]> {
    let land = run.land.as_deref()?;
    let file = &PLACES[n.min(MOST - 1)];
    // Try the pilot's preferred offset first. Every candidate uses the same clearance checks.
    let mut preferred = tactics.map(|orders| orders.formation(file[0].0, file[0].1));
    let mut places = file.iter().copied();
    while let Some((turn, out)) = preferred.take().or_else(|| places.next()) {
        let bearing = heading + turn;
        let east = x + out * libm::sin(bearing);
        let south = z - out * libm::cos(bearing);
        if land.past(east, south).is_none()
            && land.free(east, south, 0.4)
            && land.straight([x, z], [east, south], ROOM)
            && !run.crosses_works([x, z], [east, south], feet)
            && !run.hulled([east, south], land.floor_at(east, south, feet, RADIUS))
        {
            return Some([east, south]);
        }
    }
    None
}

impl Squad {
    /// Whom one of them keeps by, by pad, and where that is: the player who leads them, or once that one is down the
    /// nearest commander still standing.
    pub(super) fn leader(&self, run: &Run, at: usize) -> (u32, [f64; 2]) {
        let from = self.mates[at].at();
        let me = (self.me, [run.player.x, run.player.z]);
        let others = self.mates.iter().filter(|mate| self.down.is_some() && mate.own.is_some() && mate.up());
        let nearest = others.min_by(|a, b| apart(a.at(), from).total_cmp(&apart(b.at(), from)));
        nearest.map_or(me, |mate| (mate.slot, mate.at()))
    }

    /// Which of those the player leads one is, from 0.
    pub(super) fn place_of(&self, run: &Run, at: usize) -> usize {
        self.mates[..at].iter().filter(|mate| self.leads(run.seat, mate)).count()
    }

    /// A visiting soldier can break formation to support a nearby objective while the leader stays in reach.
    /// The ordinary navigation, firing and dodge rules still decide how to reach the site.
    fn support_goal(&self, run: &Run, at: usize, leader: [f64; 2]) -> Option<Goal> {
        let mate = &self.mates[at];
        let role = mate.soldier.role?;
        let work = run.operation.as_deref()?;
        if work.exit().phase != Exit::Locked || run.player.motion.low || self.down.is_some() || mate.focus.is_some() {
            return None;
        }
        let reach = match role {
            Role::Medic => return None,
            Role::Scout => 32.,
            Role::Gunner => 24.,
            Role::Engineer => 19.,
        };
        let reach = if mate.soldier.has(Mark::T2) {
            reach + 6.
        } else if mate.soldier.has(Mark::T1) {
            reach * 0.65
        } else {
            reach
        };
        let reach = reach * mate.soldier.tactics.map_or(1., Tactics::reach);
        let centre = match work {
            Operation::Conquest(battle) => battle.relief_post(leader, reach)?,
            Operation::Hold(hold) if role == Role::Engineer && hold.assault() => hold.core(),
            _ => return None,
        };
        if apart(leader, centre) > reach {
            return None;
        }
        let land = run.land.as_deref()?;
        let turn = f64::from(mate.slot) * 2.1;
        let point @ [x, z] = [centre[0] + 4. * libm::sin(turn), centre[1] + 4. * libm::cos(turn)];
        if land.past(x, z).is_some() || !land.free(x, z, ROOM) || run.hulled(point, land.height(x, z)) {
            return None;
        }
        let hurry = apart(mate.at(), point) > RUNS;
        Some(Goal { pad: None, at: point, slack: 1.8, hurry, bent: false, feet: None })
    }

    /// What their order, their errand and the way out make of this tick.
    /// `door` is where they get in beside a player who sits in a vehicle.
    pub(super) fn goal(&mut self, run: &Run, at: usize, door: Option<[f64; 2]>) -> Goal {
        let exit = run.operation.as_deref().map(Operation::exit);
        let slot = self.mates[at].slot;
        let ring = |exit: &crate::extraction::Transmitter, out: f64| {
            let turn = f64::from(slot) * 2.1;
            [exit.x + out * libm::sin(turn), exit.z + out * libm::cos(turn)]
        };
        let called = exit.filter(|exit| matches!(exit.phase, Exit::Arriving | Exit::Closing));
        if self.carries(slot) {
            // To the way out once it is called. Until then they stay by the player with whoever they carry.
            return match called {
                Some(exit) => Goal { pad: None, at: ring(exit, 2.4), slack: 1.2, hurry: true, bent: true, feet: None },
                None => {
                    let (pad, at) = self.leader(run, at);
                    Goal { pad: Some(pad), at, slack: 3., hurry: false, bent: true, feet: None }
                }
            };
        }
        if let Some(patient) = self.mates[at].errand
            && let Some(place) = self.place(run, patient)
        {
            if called.is_none()
                && let Some(goal) = self.before_aid(run, at)
            {
                return goal;
            }
            // Even a few centimetres of wall between us means we have not arrived.
            let slack = if self.aid_gap(run, slot, patient).is_infinite() { 0. } else { 1.1 };
            return Goal { pad: Some(patient), at: place, slack, hurry: true, bent: true, feet: None };
        }
        if let Some(exit) = exit.filter(|exit| exit.phase == Exit::Closing) {
            // It goes in fifteen seconds, whatever they were told before.
            return Goal { pad: None, at: ring(exit, CIRCLE * 0.45), slack: 1.6, hurry: true, bent: true, feet: None };
        }
        if let Some(at) = door {
            return Goal { pad: None, at, slack: 0.7, hurry: true, bent: true, feet: None };
        }
        let (pad, me) = self.leader(run, at);
        let gap = apart(self.mates[at].at(), me);
        match self.mates[at].order {
            Order::Hold([x, feet, z]) => {
                Goal { pad: Some(slot), at: [x, z], slack: 0.9, hurry: false, bent: true, feet: Some(feet) }
            }
            Order::Regroup if gap > 5. => {
                Goal { pad: Some(pad), at: me, slack: 4., hurry: true, bent: true, feet: None }
            }
            _ => {
                if let Some(goal) = self.drill_goal(run, at, pad, me, gap) {
                    return goal;
                }
                if self.mates[at].order == Order::Follow
                    && let Some(goal) = self.support_goal(run, at, me)
                {
                    return goal;
                }
                self.mates[at].order = Order::Follow;
                let place = self.place_of(run, at);
                let heading = self.heading[pad as usize];
                let feet = self.feet(run, pad).unwrap_or_default();
                let spot = formation(run, [me[0], feet, me[1]], heading, place, self.mates[at].soldier.tactics);
                // With no room anywhere they keep near, and out of the player's face.
                let (at, slack) = spot.map_or((me, 4.), |spot| (spot, 1.7));
                let aside = match run.operation.as_deref() {
                    Some(Operation::Hold(hold)) => hold.aside(me, at),
                    _ => None,
                };
                let (at, slack) = aside.map_or((at, slack), |spot| (spot, 1.7));
                Goal { pad: Some(pad), at, slack, hurry: gap > RUNS, bent: false, feet: None }
            }
        }
    }
}
