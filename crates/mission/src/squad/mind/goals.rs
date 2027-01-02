//! Recruits form up on their commander. Visiting crews cover the mission, help casualties and extract.

use super::super::wits::{BEAT, Task};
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
pub(in crate::squad) struct Goal {
    pub(in crate::squad) pad: Option<u32>,
    pub(in crate::squad) at: [f64; 2],
    pub(in crate::squad) slack: f64,
    pub(in crate::squad) hurry: bool,
    /// They go there whatever comes at them on the way.
    pub(in crate::squad) bent: bool,
    /// How high the floor is there, where a place they hold says it.
    pub(in crate::squad) feet: Option<f64>,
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

    /// Visiting crews do not take up positions in the player's formation.
    pub(super) fn place_of(&self, run: &Run, at: usize) -> usize {
        let visiting = self.mates[at].soldier.role.is_some();
        self.mates[..at]
            .iter()
            .filter(|mate| mate.soldier.role.is_some() == visiting && self.leads(run.seat, mate))
            .count()
    }

    /// Choose from the live mission markers, independently of which player happens to step this pad, once
    /// nothing wants their hands (`duty`).
    fn mission_goal(&mut self, run: &Run, at: usize, role: Role) -> Option<Goal> {
        let mate = &self.mates[at];
        let work = run.operation.as_deref()?;
        let here = mate.at();
        let centre = run.straggler(self, at).or_else(|| work.post(here))?;
        // Spread around the marker rather than walking into a machine or blocking its controls.
        // Keep everyone within the objective radius, including in a narrow expedition room.
        let radius = match role {
            Role::Medic | Role::Engineer => 2.5,
            Role::Scout => 4.5,
            Role::Gunner => 3.5,
        };
        let reach = if mate.soldier.has(Mark::T2) {
            1.2
        } else if mate.soldier.has(Mark::T1) {
            0.65
        } else {
            1.
        };
        let limit = if matches!(work, Operation::Expedition(_)) { 3. } else { 5. };
        // A defensive pilot's short offset can fall inside a solid machine. Try the outer
        // positions first and keep the closer options for cramped, open-floor markers.
        let out = (radius * reach * mate.soldier.tactics.map_or(1., Tactics::reach)).clamp(3., limit);
        let land = run.land.as_deref()?;
        let file = f64::from(mate.slot) * 2.1;
        let own = mate.soldier.tactics.map_or(file, |plan| plan.formation(file, out).0);
        let free = mate.mind.target.is_none();
        let turn = self.take_post(run, at, centre, own).unwrap_or(own);
        let quarter = core::f64::consts::FRAC_PI_2;
        let point = [
            (turn, out),
            (turn + quarter, out),
            (turn - quarter, out),
            (turn + 2. * quarter, out),
            (turn, 1.5),
            (turn, 0.),
        ]
        .into_iter()
        .map(|(bearing, distance)| {
            [centre[0] + distance * libm::sin(bearing), centre[1] + distance * libm::cos(bearing)]
        })
        .map(|spot| match work {
            Operation::Hold(hold) => hold.aside(centre, spot).unwrap_or(spot),
            _ => spot,
        })
        .find(|&point @ [x, z]| {
            land.past(x, z).is_none()
                && land.reaches(x, z)
                && land.free(x, z, ROOM)
                && !run.hulled(point, land.height(x, z))
        })?;
        // Sprint on a clear approach. Once a target is in sight, advance with the weapon up.
        let hurry = apart(here, point) > RUNS && free;
        Some(Goal { pad: None, at: point, slack: 1.2, hurry, bent: false, feet: None })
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
            let load = self.mates[at].errand.filter(|_| !self.mates[at].evacuate && called.is_none());
            if let Some(goal) = load.and_then(|patient| self.by_choice(run, at, Task::Load(patient))) {
                return goal;
            }
            // Visiting crews can carry to the transmitter as soon as it opens.
            let visiting = self.mates[at].soldier.role.is_some();
            let ready = exit.filter(|exit| visiting && exit.phase == Exit::Ready);
            return match called.or(ready) {
                Some(exit) => Goal { pad: None, at: ring(exit, 2.4), slack: 1.2, hurry: true, bent: true, feet: None },
                None if visiting => self.mates[at].stay(),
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
            let time = called.is_none_or(|exit| self.in_time(exit, self.mates[at].at(), place, exit.left() - BEAT));
            if time
                && !self.mates[at].evacuate
                && let Some(goal) = self.by_choice(run, at, Task::Aid(patient))
            {
                return goal;
            }
            // Even a few centimetres of wall between us means we have not arrived.
            let slack = if self.aid_gap(run, slot, patient).is_infinite() { 0. } else { 1.1 };
            return Goal { pad: Some(patient), at: place, slack, hurry: true, bent: true, feet: None };
        }
        if let Some(exit) = exit.filter(|exit| exit.phase == Exit::Closing) {
            // It goes in fifteen seconds, whatever they were told before.
            if let Some(goal) = self.by_choice(run, at, Task::Work) {
                return goal;
            }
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
                // What they have in their hands is seen through, and a drill before they take up anything else.
                let duty = self.duty_goal(run, at);
                let busy = self.mates[at].works() || self.hauls(run, at);
                let drill = if busy { None } else { self.drill_goal(run, at, pad, me, gap) };
                let drill = drill.or_else(|| if busy { None } else { self.by_choice(run, at, Task::Work) });
                self.mates[at].drills(drill.is_some());
                if let Some(goal) = drill.or(duty) {
                    return goal;
                }
                if let Some(role) = self.mates[at].soldier.role {
                    return self.mission_goal(run, at, role).unwrap_or_else(|| self.mates[at].stay());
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
