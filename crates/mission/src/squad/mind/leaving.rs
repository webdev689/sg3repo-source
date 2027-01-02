//! When an AI commander calls everybody out, and whom they keep by until then. The way out takes its time to come, and
//! whoever is not there when it goes is left behind. So they count the seconds before they call it.

use super::super::arms::exposed;
use super::super::{Mate, Squad, apart};
use super::LADEN;
use crate::extraction::{CIRCLE, Phase, Transmitter};
use crate::operation::Operation;
use crate::run::Run;

/// They call it once every player is this near it, metres, or this many seconds after the work was done.
const GATHERED: f64 = 25.;
const PATIENCE: f64 = 90.;
/// An enemy this near a player is a fight they are in, metres.
const FIGHTS: f64 = 25.;
/// The share of the wait they count on, for whoever has a way to go.
const COUNTS_ON: f64 = 0.8;
/// How much further than a straight line a way is taken to be, and how fast a player runs it, metres a second.
const ROUND: f64 = 1.35;
const PACE: f64 = 6.;

impl Transmitter {
    fn from(&self, place: [f64; 2]) -> f64 {
        apart(place, [self.x, self.z])
    }

    /// The seconds after the call that whoever is not there yet may take to get there.
    fn spare(&self) -> f64 {
        self.wait() * COUNTS_ON
    }
}

impl Run {
    /// Whether it is time for one of them to go and call everybody out. Somebody nearer does it if there is anybody.
    /// Whoever is down or at something, and every player, has to be there in time. A player who is in no fight has all
    /// the time they like first, as far as patience goes.
    pub(super) fn leaves(&self, squad: &Squad, at: usize, exit: &Transmitter, open: Option<f64>) -> bool {
        let waited = open.is_some_and(|open| self.t - open > PATIENCE);
        let fights =
            |place: [f64; 2]| self.host.iter().any(|foe| exposed(foe) && apart(place, [foe.x, foe.z]) < FIGHTS);
        let mine = exit.from(squad.mates[at].at());
        let nearer = |n: usize, mate: &Mate| (exit.from(mate.at()), n) < (mine, at) && mate.at_leisure();
        let ready = |(n, mate): (usize, &Mate)| {
            if n == at || !mate.up() || mate.out || squad.hands_of(mate).is_none() {
                return true;
            }
            if squad.carries(mate.slot) {
                return exit.from(mate.at()) * ROUND / mate.soldier.carrying(LADEN) < exit.spare();
            }
            if let Some(patient) = mate.errand.and_then(|slot| squad.place(self, slot)) {
                return squad.in_time(exit, mate.at(), patient, exit.spare());
            }
            !nearer(n, mate) && (self.t < squad.hot || !mate.occupied())
        };
        let me = (squad.down.is_none() && !squad.out, [self.player.x, self.player.z]);
        let others = squad.mates.iter().filter(|mate| !mate.out && squad.played(mate));
        let players = others.map(|mate| (mate.up(), mate.at())).chain([me]).filter(|(up, _)| *up);
        let comes = |place: [f64; 2]| {
            let far = exit.from(place);
            far < GATHERED || (waited || fights(place)) && far * ROUND / PACE < exit.spare()
        };
        squad.mates.iter().enumerate().all(ready)
            && players.into_iter().all(|(_, place)| comes(place))
            && (waited || squad.fetches_all(self, exit, exit.spare()))
    }

    /// The player they keep by on the way out, for as long as it is not called: whoever has furthest to go. Only the
    /// one nearest to it goes on ahead, to be there when it is time.
    pub(super) fn straggler(&self, squad: &Squad, at: usize) -> Option<[f64; 2]> {
        let exit = self.operation.as_deref().map(Operation::exit).filter(|exit| exit.phase == Phase::Ready)?;
        let open = squad.mates[at].mind.duty.open?;
        let hands = squad.mates.iter().filter(|mate| mate.at_leisure() && squad.hands_of(mate).is_some());
        let first = hands.min_by(|a, b| exit.from(a.at()).total_cmp(&exit.from(b.at())))?;
        if first.slot == squad.mates[at].slot {
            return None;
        }
        let me = (squad.down.is_none(), [self.player.x, self.player.z]);
        let others = squad.mates.iter().filter(|mate| squad.played(mate)).map(|mate| (mate.up(), mate.at()));
        let far = others.chain([me]).filter(|&(up, place)| up && exit.from(place) > GATHERED).map(|(_, place)| place);
        far.max_by(|a, b| exit.from(*a).total_cmp(&exit.from(*b))).filter(|_| self.t - open < PATIENCE)
    }
}

impl Squad {
    /// Whether somebody who calls it has the time to fetch everybody who lies about by then, one after another.
    pub(in crate::squad) fn fetches_all(&self, run: &Run, exit: &Transmitter, within: f64) -> bool {
        let lies = |slot: &u32| self.lies(*slot) && !self.attended(*slot);
        let places = (0..4).filter(lies).filter_map(|slot| self.place(run, slot));
        let trips = places.filter(|&place| exit.from(place) > CIRCLE * 0.8);
        trips.map(|place| self.trip(exit, [exit.x, exit.z], place)).sum::<f64>() < within
    }

    /// Whether the last one with their hands free calls it before they go to anybody.
    pub(in crate::squad) fn calls_first(&self, run: &Run, exit: &Transmitter, hands: usize) -> bool {
        hands == 1 && self.fetches_all(run, exit, exit.spare())
    }
}
