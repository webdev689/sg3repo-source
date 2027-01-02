//! What an AI commander does about the mission by their own decision: which of its work they take, where they stand to
//! do it, what they search on the way, and when they call everybody out. Their hands work by a player's own rules, from
//! their own seat (`Operation::work`), so they can do nothing here that a player could not.

#[cfg(test)]
mod tests;

use super::super::arms::exposed;
use super::super::{Mate, Order, Squad, apart};
use super::goals::Goal;
use super::steer::ROOM;
use super::{RUNS, STOPPED};
use crate::chores::Chore;
use crate::extraction::{CIRCLE, Phase as Exit, Transmitter};
use crate::json::Writer;
use crate::operation::Operation;
use crate::run::Run;
use crate::soldier::Tactics;
use crate::tables::Kind;
use alloc::vec::Vec;

/// Seconds between two looks at what there is to do.
const PLANS: f64 = 0.25;
/// Two places this near each other are one piece of work, metres: a survivor moves about a little.
const SAME: f64 = 3.;
/// How much nearer other work must be for them to leave what they are at, metres.
const KEEPS: f64 = 15.;
/// How far they go for what can wait, and out of their way for something to search, metres.
const ERRANDS: f64 = 80.;
const DETOUR: f64 = 10.;
/// An enemy this near keeps their hands off everything, metres, and where creatures press in without end.
const CALM: f64 = 9.;
const PRESSED: f64 = 3.5;
/// Seconds they stand somewhere to no purpose before they try another side, how many sides, and how long they then
/// leave it alone.
const WAITS: f64 = 1.5;
const SIDES: usize = 6;
const LEAVES: f64 = 30.;
/// Seconds of a way that brings them no nearer before they try another side.
const LOST: f64 = 20.;
/// Seconds they take to get to something to search before they give it up.
const SEARCHES: f64 = 20.;
/// With the work done: how far about them and for how many seconds they still search.
const SWEEPS: f64 = 60.;
const SWEEP: f64 = 75.;
/// They call the way out once every player is this near it, metres, or this many seconds after the work was done if
/// every player can still be there in time.
const GATHERED: f64 = 25.;
const PATIENCE: f64 = 90.;
/// How much further than a straight line a way is taken to be, and how fast a player runs it, metres a second.
const ROUND: f64 = 1.35;
const PACE: f64 = 6.;

/// What they pick up or search: what an enemy let fall, or something of the place's own.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Goods {
    Drop(u32),
    Find(usize),
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(in crate::squad) struct Duty {
    /// When they next look.
    next: f64,
    chore: Option<Chore>,
    /// Where they go for it, or for what they search.
    spot: Option<[f64; 3]>,
    /// Which side of it they try, and the seconds they have stood there to no purpose.
    side: usize,
    idle: f64,
    /// The nearest they have been to it, metres, and the seconds since they got any nearer.
    nearest: f64,
    late: f64,
    /// What they gave up on, and until when.
    barred: Option<([f64; 2], f64)>,
    /// What they go to search and since when, and what they never got to.
    search: Option<(Goods, f64)>,
    skips: Vec<Goods>,
    /// Their hands are on something. Finished, they let go before they begin again.
    works: bool,
    rests: bool,
    /// A drill has them elsewhere.
    drills: bool,
    /// Since when the way out has stood ready.
    open: Option<f64>,
    calls: bool,
}

impl Duty {
    pub(super) fn write(&self, out: &mut Writer<'_>) {
        if let Some(chore) = self.chore {
            out.list("chore", &chore.at);
        }
        if let Some(spot) = self.spot {
            out.list("spot", &spot);
        }
        if let Some((_, since)) = self.search {
            out.number("searchSince", since);
        }
        out.flag("works", self.works);
        out.flag("calls", self.calls);
        out.number("idle", self.idle);
    }
}

impl Mate {
    /// Whether their hands are on something of the mission's.
    pub(in crate::squad) const fn works(&self) -> bool {
        self.mind.duty.works
    }

    pub(super) const fn drills(&mut self, drills: bool) {
        self.mind.duty.drills = drills;
    }

    /// Whether they are badly off, with nothing of their own left for it.
    fn needs(&self) -> bool {
        self.body.hp < super::HURT && self.patches == 0
    }

    /// On their own feet, with nobody to see to.
    fn at_leisure(&self) -> bool {
        self.up() && !self.out && self.seat.is_none() && self.errand.is_none()
    }
}

impl Run {
    /// A tick of what an AI commander does about the mission.
    pub(in crate::squad) fn attend_duty(&mut self, at: usize, dt: f64) {
        let Some(squad) = &self.squad else { return };
        if squad.hands_of(&squad.mates[at]).is_none() {
            return;
        }
        if self.t >= squad.mates[at].mind.duty.next
            && let Some(duty) = self.plan(at)
            && let Some(squad) = &mut self.squad
        {
            squad.mates[at].mind.duty = duty;
        }
        self.work_duty(at, dt);
    }

    /// Whether an enemy is so near somebody that they keep their hands free.
    fn beset(&self, mate: &Mate) -> bool {
        let far = if matches!(self.operation.as_deref(), Some(Operation::Hold(_))) { PRESSED } else { CALM };
        self.host.iter().any(|foe| {
            exposed(foe)
                && foe.kind != Kind::Nest
                && apart(mate.at(), [foe.x, foe.z]) < far
                && (foe.lift - mate.body.motion.height).abs() < 3.
        })
    }

    /// Their hands for a tick: E held where they came to hold it, and a cell put down by whoever must fight or help.
    fn work_duty(&mut self, at: usize, dt: f64) {
        let (Some(squad), Some(work)) = (&self.squad, &self.operation) else { return };
        let mate = &squad.mates[at];
        let Some(seat) = squad.hands_of(mate) else { return };
        let (duty, slot) = (&mate.mind.duty, mate.slot);
        let free = mate.at_leisure() && !squad.carries(slot) && !squad.busy(slot) && !self.held_slot(slot);
        let there = duty.chore.is_some_and(|chore| !chore.watch)
            && duty.search.is_none()
            && duty.spot.is_some_and(|[x, _, z]| apart(mate.at(), [x, z]) < 1.);
        let (laden, works) = (work.laden(seat), duty.works);
        if !laden && !works && !there && !duty.rests {
            return;
        }
        // They see to who shoots at them first, and to whoever is in sight where that ever ends.
        let bold = duty.calls || matches!(self.operation.as_deref(), Some(Operation::Hold(_)));
        let quiet = bold || mate.hurt == 0. && (works || laden || mate.mind.target.is_none());
        let clear = free && quiet && !self.beset(mate);
        let holds = there && clear && !duty.rests && !duty.drills && !mate.sprint && mate.mind.mending.is_none();
        let (calls, needs, drops) = (duty.calls, mate.needs(), laden && (!clear || duty.chore.is_none()));
        let done = self.as_visitor(at, |run| {
            if drops {
                run.lay_down();
            }
            run.work_visit(holds, calls, needs, dt)
        });
        if let (Some(squad), Some((works, done))) = (&mut self.squad, done) {
            let duty = &mut squad.mates[at].mind.duty;
            (duty.works, duty.rests) = (works && !done, works && done);
        }
    }

    /// E held, or not, by the AI commander the run is played from: whether it is on something, and that is done.
    fn work_visit(&mut self, holds: bool, calls: bool, needs: bool, dt: f64) -> (bool, bool) {
        if holds && self.supplies_near().is_some() {
            return (true, self.collect_supplies());
        }
        let army = self.work_front(holds, dt) && holds;
        let (mut works, seat) = (army, self.seat);
        let mut done = self.front.as_ref().is_some_and(|front| front.done(seat));
        self.with_operation(|operation, run| {
            let held = holds && !army && operation.wants(run, calls, needs);
            operation.work(run, held, dt);
            works |= held;
            done |= operation.done(seat);
        });
        (works, done)
    }

    /// A cell in the hands of somebody whose soldier another is about to play lies where they stood.
    pub(in crate::squad) fn empty_hands(&mut self, at: usize) {
        self.as_visitor(at, Self::lay_down);
    }

    /// What they go about next. Their own side of it is kept for as long as it is the same work.
    fn plan(&self, at: usize) -> Option<Duty> {
        let (squad, work) = (self.squad.as_deref()?, self.operation.as_deref()?);
        let mate = &squad.mates[at];
        let (seat, here, exit) = (squad.hands_of(mate)?, mate.at(), work.exit());
        let before = &mate.mind.duty;
        let mut duty = Duty { next: self.t + PLANS, chore: None, spot: None, search: None, ..before.clone() };
        if !mate.at_leisure() || squad.carries(mate.slot) || !matches!(exit.phase, Exit::Locked | Exit::Ready) {
            return Some(duty);
        }
        if exit.phase == Exit::Ready {
            duty.open.get_or_insert(self.t);
        }
        duty.barred = duty.barred.filter(|&(_, until)| self.t < until);
        let laden = work.laden(seat);
        let guard = work.guard().filter(|&(place, near)| squad.keeps(self, at, place, near));
        let needs = mate.needs();
        let mut chores = if guard.is_some() { Vec::new() } else { work.chores(self, seat, needs) };
        if needs && mate.own.is_some() {
            chores.extend(self.shares(seat).map(|place| Chore::at(place, 0.)));
        }
        let mut next = squad.choose(at, chores, &duty, before.chore);
        duty.calls = exit.phase == Exit::Ready && next.is_none() && self.leaves(squad, at, exit, duty.open);
        if duty.calls {
            next = Some(Chore::at([exit.x, exit.z], 0.));
        }
        next = next.or_else(|| guard.map(|(place, _)| Chore::watch(place, 0.)));
        if let Some(chore) = next {
            self.take_side(mate, before, &mut duty, chore);
        }
        if !laden && !duty.calls && mate.mind.target.is_none() && self.t >= squad.hot {
            let far = duty.chore.map(|chore| apart(here, chore.at));
            let round = match (guard, far) {
                (Some(round), _) => Some(round),
                (_, Some(far)) => (far > DETOUR).then_some((here, DETOUR)),
                _ if duty.open.is_some() => duty.open.filter(|open| self.t - open < SWEEP).map(|_| (here, SWEEPS)),
                _ => {
                    let bold = mate.soldier.tactics.map_or(1., Tactics::reach);
                    Some((work.post(here).unwrap_or(here), work.roams() * bold))
                }
            };
            self.search(mate, before, &mut duty, round);
        }
        Some(duty)
    }

    /// Where they stand for a piece of work, and another side of it where this one came to nothing.
    fn take_side(&self, mate: &Mate, before: &Duty, duty: &mut Duty, chore: Chore) {
        let moved = before.chore.map_or(f64::INFINITY, |old| apart(old.at, chore.at));
        let gap = before.spot.filter(|_| before.search.is_none()).map(|[x, _, z]| apart(mate.at(), [x, z]));
        let stands = gap.is_some_and(|gap| gap < 1.);
        if moved > SAME {
            duty.side = 0;
        }
        if moved > SAME || before.works || mate.mind.target.is_some() || gap.is_none_or(|gap| gap < duty.nearest - 1.) {
            (duty.nearest, duty.late) = (gap.unwrap_or(f64::INFINITY), 0.);
        } else if !stands {
            duty.late += PLANS;
        }
        if moved > SAME {
            duty.idle = 0.;
        } else if stands && !chore.watch && !before.works && !before.rests && !self.beset(mate) {
            duty.idle += PLANS;
        } else {
            duty.idle = 0.;
        }
        let tries = duty.idle > WAITS || duty.late > LOST;
        if tries {
            (duty.side, duty.idle) = (duty.side + 1, 0.);
            (duty.nearest, duty.late) = (f64::INFINITY, 0.);
        }
        let keeps = before.spot.filter(|_| moved < 0.3 && !tries && before.search.is_none());
        let spot = keeps.or_else(|| self.side_of(chore, mate.at(), duty.side));
        if duty.side < SIDES && spot.is_some() {
            (duty.chore, duty.spot) = (Some(chore), spot);
        } else {
            (duty.side, duty.barred) = (0, Some((chore.at, self.t + LEAVES)));
        }
    }

    /// Somewhere free to stand at a piece of work, the sides nearest to them first.
    fn side_of(&self, chore: Chore, [x, z]: [f64; 2], side: usize) -> Option<[f64; 3]> {
        let land = self.land.as_deref()?;
        let [cx, cz] = chore.at;
        let toward = libm::atan2(x - cx, z - cz);
        let rings = if chore.clear > 0. { [0.5, 1., 0.1] } else { [0., 1., 1.8] };
        rings
            .into_iter()
            .flat_map(|more| (0..8).map(move |n| (more, n)))
            .filter(|&(more, n)| chore.clear + more > 0. || n == 0)
            .map(|(more, n)| {
                let turn = f64::from((n + 1) / 2) * if n % 2 == 0 { -1. } else { 1. } * core::f64::consts::FRAC_PI_4;
                let out = chore.clear + more;
                [cx + out * libm::sin(toward + turn), cz + out * libm::cos(toward + turn)]
            })
            .filter(|&spot @ [x, z]| {
                land.past(x, z).is_none()
                    && land.reaches(x, z)
                    && land.free(x, z, ROOM)
                    && !self.hulled(spot, land.height(x, z))
            })
            .nth(side)
            .map(|[x, z]| [x, land.height(x, z), z])
    }

    /// Something of theirs to pick up or to search, within so far of a place.
    fn search(&self, mate: &Mate, before: &Duty, duty: &mut Duty, round: Option<([f64; 2], f64)>) {
        let (Some(round), Some(work)) = (round, &self.operation) else { return };
        let (finds, pad) = (work.finds(), mate.slot as usize);
        duty.skips.extend(before.search.filter(|(_, since)| self.t - since > SEARCHES).map(|(goods, _)| goods));
        let skips = |goods: Goods| duty.skips.contains(&goods);
        // A guest with no seat of their own has no share of what falls.
        let loot = mate.own.as_ref().filter(|_| finds.has_room(pad)).map(|own| &own.loot);
        let dropped = loot.and_then(|loot| loot.nearest(mate.at(), DETOUR, |id| skips(Goods::Drop(id))));
        let dropped = dropped.map(|(id, at)| (Goods::Drop(id), at));
        let source = || finds.seek(self, &mate.body, pad, round, |id| skips(Goods::Find(id)));
        let found = dropped.or_else(|| source().map(|(id, at)| (Goods::Find(id), at)));
        if let Some((goods, at)) = found {
            let since = before.search.filter(|(old, _)| *old == goods).map_or(self.t, |(_, since)| since);
            (duty.search, duty.spot) = (Some((goods, since)), Some(at));
        }
    }

    /// Whether it is time to call everybody out: no AI is still at something, nobody lies who could be brought back or
    /// carried here, and every player is by the way out, or has had their time and can still be there when it goes.
    fn leaves(&self, squad: &Squad, at: usize, exit: &Transmitter, open: Option<f64>) -> bool {
        let waited = open.is_some_and(|open| self.t - open > PATIENCE);
        let far = |place: [f64; 2]| apart(place, [exit.x, exit.z]);
        let busy = |mate: &Mate| {
            let duty = &mate.mind.duty;
            mate.errand.is_some() || squad.carries(mate.slot) || duty.chore.is_some() || duty.search.is_some()
        };
        let me = (squad.down.is_none(), true, [self.player.x, self.player.z]);
        let others = squad.mates.iter().filter(|mate| !mate.out);
        let all = others.map(|mate| (mate.up(), squad.played(mate), mate.at())).chain([me]);
        let free = |(n, mate): (usize, &Mate)| n == at || !mate.up() || squad.hands_of(mate).is_none() || !busy(mate);
        squad.mates.iter().enumerate().all(free)
            && all.into_iter().all(|(up, player, place)| match (up, player) {
                (false, _) => far(place) < CIRCLE || waited,
                (true, true) => far(place) < GATHERED || waited && far(place) * ROUND / PACE < exit.wait() * 0.8,
                (true, false) => true,
            })
    }
}

impl Squad {
    /// Whether they have a cell in their hands.
    pub(super) fn hauls(&self, run: &Run, at: usize) -> bool {
        let seat = self.hands_of(&self.mates[at]);
        run.operation.as_ref().zip(seat).is_some_and(|(work, seat)| work.laden(seat))
    }

    /// Where their duty takes them. Nobody works on the move.
    pub(super) fn duty_goal(&self, run: &Run, at: usize) -> Option<Goal> {
        let mate = &self.mates[at];
        let duty = &mate.mind.duty;
        if duty.works {
            return Some(mate.stay());
        }
        let [x, feet, z] = duty.spot?;
        let bent = duty.calls || matches!(run.operation.as_deref(), Some(Operation::Hold(_)));
        let runs = (bent || mate.mind.target.is_none()) && !self.hauls(run, at);
        let hurry = runs && apart(mate.at(), [x, z]) > RUNS;
        Some(Goal { pad: None, at: [x, z], slack: 0.5, hurry, bent, feet: Some(feet) })
    }

    /// Where squadmates stand stopped on their way to somebody who is down, to the player who called them back, to
    /// what an AI commander has in mind, or out once the way out `closes`. A crowd slides about at a gate and never
    /// stands, so then it is whoever walks.
    pub(crate) fn stopped(&self, closes: bool) -> impl Iterator<Item = [f64; 2]> {
        let sent = |mate: &Mate| mate.errand.is_some() || mate.order == Order::Regroup || self.hands_of(mate).is_some();
        let late = move |mate: &Mate| mate.mind.stuck > STOPPED && sent(mate);
        let stands = move |mate: &&Mate| closes && mate.mind.moving || late(mate);
        self.mates.iter().filter(|mate| mate.up() && !self.played(mate)).filter(stands).map(Mate::at)
    }

    /// Whether they are the one who stays by something that only goes on with somebody there: the nearest AI, unless
    /// a player is.
    fn keeps(&self, run: &Run, at: usize, place: [f64; 2], near: f64) -> bool {
        let far = |mate: &Mate| apart(mate.at(), place);
        let player = self.down.is_none() && apart([run.player.x, run.player.z], place) < near;
        let players = self.mates.iter().any(|mate| mate.up() && self.played(mate) && far(mate) < near);
        let laden = |seat: usize| run.operation.as_ref().is_some_and(|work| work.laden(seat));
        let free = |mate: &&Mate| mate.at_leisure() && self.hands_of(mate).is_some() && !self.carries(mate.slot);
        let free = |mate: &&Mate| free(mate) && self.hands_of(mate).is_some_and(|seat| !laden(seat));
        let nearest = self.mates.iter().filter(free).min_by(|a, b| far(a).total_cmp(&far(b)));
        !player && !players && nearest.is_some_and(|mate| mate.slot == self.mates[at].slot)
    }

    /// The nearest work no other AI has taken, what can wait being taken as further off than it is.
    fn choose(&self, at: usize, chores: Vec<Chore>, duty: &Duty, had: Option<Chore>) -> Option<Chore> {
        let same = |one: Option<Chore>, place: [f64; 2]| one.is_some_and(|one| apart(one.at, place) < SAME);
        let taken = |place: [f64; 2]| {
            let others = self.mates.iter().enumerate().filter(|(n, mate)| *n != at && mate.up());
            others.into_iter().any(|(_, mate)| same(mate.mind.duty.chore, place))
        };
        let here = self.mates[at].at();
        chores
            .into_iter()
            .filter(|chore| duty.barred.is_none_or(|(place, _)| apart(place, chore.at) > SAME))
            .filter_map(|chore| {
                let (mine, far) = (same(had, chore.at), apart(here, chore.at));
                let open = mine || !taken(chore.at) && (chore.cost < 30. || far < ERRANDS);
                open.then_some((far + chore.cost - if mine { KEEPS } else { 0. }, chore))
            })
            .min_by(|a, b| a.0.total_cmp(&b.0))
            .map(|(_, chore)| chore)
    }
}
