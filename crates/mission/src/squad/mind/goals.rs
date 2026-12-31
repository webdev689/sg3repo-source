//! Where a squadmate means to go this tick: by the player who leads them, where their order holds them, to somebody
//! who is down, or to the way out.

use super::super::{MOST, Order, Squad, apart};
use super::RUNS;
use super::steer::ROOM;
use crate::extraction::{CIRCLE, Phase as Exit};
use crate::foes::navigation::RADIUS;
use crate::operation::Operation;
use crate::run::Run;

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
pub(in crate::squad) fn beside(run: &Run, [x, feet, z]: [f64; 3], heading: f64, n: usize) -> Option<[f64; 2]> {
    let land = run.land.as_deref()?;
    let places = PLACES[n.min(MOST - 1)].iter().map(|&(turn, out)| {
        let bearing = heading + turn;
        [x + out * libm::sin(bearing), z - out * libm::cos(bearing)]
    });
    let room = |&[east, south]: &[f64; 2]| {
        land.past(east, south).is_none()
            && land.free(east, south, 0.4)
            && land.straight([x, z], [east, south], ROOM)
            && !run.crosses_works([x, z], [east, south], feet)
            && !run.hulled([east, south], land.floor_at(east, south, feet, RADIUS))
    };
    places.into_iter().find(room)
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
                self.mates[at].order = Order::Follow;
                let place = self.place_of(run, at);
                let heading = self.heading[pad as usize];
                let feet = self.feet(run, pad).unwrap_or_default();
                let spot = beside(run, [me[0], feet, me[1]], heading, place);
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
