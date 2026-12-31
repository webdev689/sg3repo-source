//! Whoever of the squad is down, and what is done about it: brought back for one of the revives the mission gives, or,
//! with none left, carried out over someone's shoulders. The player and the squadmates do it alike, by the shared
//! recovery's own clock (`rules::recovery`). With none left and the player's own soldier down, the player goes on as
//! one of the squadmates still standing.

use super::mind::LADEN;
use super::{FRESH, HEARS, MOST, Mate, Order, Squad, WAKES, apart};
use crate::extraction::{CIRCLE, Phase as Exit, Transmitter};
use crate::json::Writer;
use crate::land::STEP;
use crate::maths::{hypot, max, min};
use crate::operation::Operation;
use crate::parts::Action;
use crate::run::Run;
use alloc::vec::Vec;
use core::mem::swap;
use rules::recovery::{Event, Helper, LIFT_TICKS, REACH, REVIVE_TICKS, Recovery, State, Treatment};

/// Whose hands are on somebody who are none of the squad's: a soldier's of the army beside them.
const MEDIC: u32 = MOST as u32 + 1;
/// How much further than a straight line a way is taken to be, when they work out whether there is time for it.
const ROUND: f64 = 1.35;
/// How fast one of them runs for somebody, metres a second.
const RUNS: f64 = 6.;
/// How fast whoever lifts somebody steps in over them, metres a second.
const CLOSES: f64 = 1.5;
/// Seconds a squadmate may get no nearer to whoever they are sent to, and how many more where stairs lead to either.
/// From then on they reach further with every second, metres, so that nobody is left lying where there is no way.
const BALKS: f64 = 4.;
pub(crate) const BY_STAIRS: f64 = 20.;
const STRETCHES: f64 = 2.5;

/// What a player's own hands are about in a tick: whom they could help and how, whether E is held, and whether they
/// fight.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Hand {
    offer: Option<(u32, Help)>,
    held: bool,
    fights: bool,
}

/// What E does for whoever lies in reach.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Help {
    Revive,
    Carry,
    Lower,
}

impl Squad {
    fn fall(&self, slot: u32) -> Option<&Recovery<u32>> {
        if slot == self.me { self.down.as_ref() } else { self.mate(slot)?.fall.as_ref() }
    }

    fn fall_mut(&mut self, slot: u32) -> Option<&mut Recovery<u32>> {
        if slot == self.me {
            return self.down.as_mut();
        }
        self.mates.iter_mut().find(|mate| mate.slot == slot)?.fall.as_mut()
    }

    /// Where one of the squad is.
    pub(super) fn place(&self, run: &Run, slot: u32) -> Option<[f64; 2]> {
        if slot == self.me { Some([run.player.x, run.player.z]) } else { self.mate(slot).map(Mate::at) }
    }

    pub(super) fn feet(&self, run: &Run, slot: u32) -> Option<f64> {
        if slot == self.me {
            Some(run.player.motion.height)
        } else {
            self.mate(slot).map(|mate| mate.body.motion.height)
        }
    }

    /// How far a squadmate's hands are from whoever lies at `to`, metres. They cannot climb, so what somebody is up on
    /// does not count, but a floor between the two does.
    fn stretch(run: &Run, mate: &Mate, to: [f64; 3]) -> f64 {
        if mate.seat.is_some() {
            return f64::INFINITY;
        }
        let from = [mate.body.x, mate.body.motion.height, mate.body.z];
        let land = run.land.as_deref();
        let mut late = mate.mind.balked - BALKS;
        if late > 0. && land.is_some_and(|land| land.by_stairs(from) || land.by_stairs(to)) {
            late -= BY_STAIRS;
        }
        let (flat, more) = (apart(mate.at(), [to[0], to[2]]), max(0., late) * STRETCHES);
        if flat - more > REACH {
            return flat - more;
        }
        let storeys = land.map_or(f64::INFINITY, |land| (land.storey(from) - land.storey(to)).abs());
        max(0., hypot(&[flat, min(storeys, (from[1] - to[1]).abs())]) - more)
    }

    fn at_work(&self, slot: u32, state: impl Fn(State) -> bool) -> bool {
        let falls = self.mates.iter().filter_map(|mate| mate.fall.as_ref()).chain(&self.down);
        falls.into_iter().any(|fall| fall.helper() == Some(slot) && state(fall.state()))
    }

    /// Whether they have somebody over their shoulders.
    pub(super) fn carries(&self, slot: u32) -> bool {
        self.at_work(slot, |state| state == State::Carry)
    }

    /// Whether they are on one knee over somebody.
    pub(super) fn busy(&self, slot: u32) -> bool {
        self.at_work(slot, |state| matches!(state, State::Lift | State::Lower | State::Revive))
    }

    // Revive, automatic rescue and the closing steps of a lift all need
    // contact at the actual deck height. A narrow gate can separate two
    // soldiers well within arm's reach, including on an upper walkway.
    fn aid_gap(&self, run: &Run, helper: u32, patient: u32) -> f64 {
        let (Some(from), Some(to)) = (self.place(run, helper), self.place(run, patient)) else {
            return f64::INFINITY;
        };
        let low = self.feet(run, helper).unwrap_or_default();
        let high = self.feet(run, patient).unwrap_or_default();
        let distance = hypot(&[apart(from, to), low - high]);
        if distance <= REACH
            && matches!(run.operation.as_deref(), Some(Operation::Expedition(_)))
            && let Some(land) = &run.land
            && !land.sees(&run.damage, [from[0], low + 0.75, from[1]], [to[0], high + 0.48, to[1]])
        {
            return f64::INFINITY;
        }
        distance
    }

    /// Whom the player can see to where they stand, and what they would do.
    fn offers(&self, run: &Run) -> Option<(u32, Help)> {
        if self.down.is_some() || run.dead || run.player.motion.climbing() || run.laden() {
            return None;
        }
        let me = [run.player.x, run.player.z];
        let carried = |mate: &&Mate| {
            mate.fall.as_ref().is_some_and(|fall| fall.helper() == Some(self.me) && fall.state() != State::Revive)
        };
        if let Some(mate) = self.mates.iter().find(carried) {
            return Some((mate.slot, Help::Lower));
        }
        let open = |mate: &&Mate| {
            mate.fall.as_ref().is_some_and(|fall| fall.helper().is_none_or(|slot| slot == self.me))
                && self.aid_gap(run, self.me, mate.slot) <= REACH
        };
        let nearest = self.mates.iter().filter(open).min_by(|a, b| apart(a.at(), me).total_cmp(&apart(b.at(), me)));
        nearest.map(|mate| (mate.slot, if self.last_stand() { Help::Carry } else { Help::Revive }))
    }

    /// Whether one of them could still get somebody to the way out before it goes.
    fn in_time(&self, exit: &Transmitter, from: [f64; 2], patient: [f64; 2]) -> bool {
        let (work, pace) = if self.last_stand() { (LIFT_TICKS, LADEN) } else { (REVIVE_TICKS, RUNS) };
        let out = apart(patient, [exit.x, exit.z]) - CIRCLE * 0.6;
        let needs = apart(from, patient) * ROUND / RUNS + f64::from(work) * crate::tick::DT + out * ROUND / pace;
        needs < exit.left()
    }

    /// The squadmate with free hands who is nearest to a place, of those a commander leads.
    fn free_hand(&self, seat: usize, to: [f64; 2]) -> Option<usize> {
        let free = |mate: &Mate| {
            let idle = mate.up() && mate.errand.is_none() && !self.busy(mate.slot) && !self.carries(mate.slot);
            idle && self.leads(seat, mate)
        };
        let hands = self.mates.iter().enumerate().filter(|(_, mate)| free(mate));
        hands.min_by(|(_, a), (_, b)| apart(a.at(), to).total_cmp(&apart(b.at(), to))).map(|(at, _)| at)
    }

    /// Whether anyone is on somebody already, or on their way.
    fn attended(&self, slot: u32) -> bool {
        self.fall(slot).is_some_and(|fall| fall.helper().is_some())
            || self.mates.iter().any(|mate| mate.up() && mate.errand == Some(slot))
    }

    /// Whoever lies with nobody of the squad on them or on their way from near by, and where.
    pub(super) fn untended(&self, run: &Run) -> Vec<(u32, [f64; 2])> {
        let ours = |slot: u32| {
            let near = |mate: &Mate| self.place(run, slot).is_some_and(|place| apart(mate.at(), place) < HEARS);
            let coming = || self.mates.iter().any(|mate| mate.up() && mate.errand == Some(slot) && near(mate));
            // A medic who has begun goes on with it.
            self.fall(slot).and_then(Recovery::helper).map_or_else(coming, |id| id != MEDIC)
        };
        // The army may spend the Company's charges automatically on a commander's soldier, even during
        // a reconnect. Leave the rest to direct aid, the Revive order and the squad's evacuation drill.
        let lies = |&slot: &u32| {
            self.fall(slot).is_some()
                && (slot == self.me || self.mate(slot).is_some_and(|mate| mate.own.is_some()))
                && !ours(slot)
        };
        (0..MEDIC).filter(lies).filter_map(|slot| Some((slot, self.place(run, slot)?))).collect()
    }

    /// Whether another commander is there and on their feet.
    fn others_stand(&self) -> bool {
        self.mates.iter().any(|mate| mate.up() && self.played(mate))
    }

    /// Whom they go to without being told: the player's own soldier, then another commander's near them, and once the
    /// way out has been called whoever there is time for. With no revive left and nobody else to go on, the player goes
    /// on as one of them instead.
    pub(super) fn muster(&mut self, run: &Run) {
        for at in 0..self.mates.len() {
            let gone = self.mates[at].errand.is_some_and(|slot| self.fall(slot).is_none());
            if gone {
                self.mates[at].errand = None;
                self.mates[at].mind.forget();
            }
        }
        let exit = run.operation.as_deref().map(Operation::exit);
        let exit = exit.filter(|exit| matches!(exit.phase, Exit::Arriving | Exit::Closing));
        for n in 0..4 {
            // Their own commander before anybody else's.
            let slot = if self.company.is_some() { (self.me + n) % 4 } else { n };
            if self.fall(slot).is_none() {
                continue;
            }
            let Some(place) = self.place(run, slot) else { continue };
            if self.attended(slot) {
                self.relieve(run, slot, place);
                continue;
            }
            let Some(at) = self.free_hand(run.seat, place) else { return };
            let near = |mate: &Mate| mate.own.is_some() && apart(self.mates[at].at(), place) < HEARS;
            let theirs = if slot == self.me {
                !self.last_stand() || self.others_stand()
            } else {
                self.mate(slot).is_some_and(near)
            };
            let leaves = exit.is_some_and(|exit| {
                apart(place, [exit.x, exit.z]) > CIRCLE * 0.8 && self.in_time(exit, self.mates[at].at(), place)
            });
            if theirs || leaves {
                self.mates[at].errand = Some(slot);
                self.mates[at].mind.forget();
            }
        }
    }

    /// A squadmate with free hands who is by somebody already takes over from the one on their way to them.
    fn relieve(&mut self, run: &Run, slot: u32, place: [f64; 2]) {
        let lies = [place[0], self.feet(run, slot).unwrap_or_default(), place[1]];
        let there = |at: &usize| Self::stretch(run, &self.mates[*at], lies) <= REACH;
        let sent = self.mates.iter().position(|mate| mate.up() && mate.errand == Some(slot));
        let Some(sent) = sent.filter(|at| !there(at)) else { return };
        let Some(by) = self.free_hand(run.seat, place).filter(there) else { return };
        for (at, errand) in [(sent, None), (by, Some(slot))] {
            self.mates[at].errand = errand;
            self.mates[at].mind.forget();
        }
    }

    /// The order to see to whoever is down: to the squadmate the player looks at, or else the nearest.
    pub(super) fn send_help(&mut self, run: &mut Run, pointed: Option<u32>) {
        let me = [run.player.x, run.player.z];
        let lying = self.mates.iter().filter(|mate| !mate.up() && !self.attended(mate.slot));
        let patient = lying.min_by(|a, b| apart(a.at(), me).total_cmp(&apart(b.at(), me)));
        let Some((slot, place)) = patient.map(|mate| (mate.slot, mate.at())) else { return };
        let chosen = pointed.and_then(|slot| self.mates.iter().position(|mate| mate.slot == slot && mate.up()));
        let Some(at) = chosen.or_else(|| self.free_hand(run.seat, place)) else { return };
        let what = if self.last_stand() { "carrying" } else { "reviving" };
        let mate = &mut self.mates[at];
        mate.errand = Some(slot);
        mate.mind.forget();
        let slot = mate.slot;
        self.say(run.t, slot, what);
        run.sound("comm");
    }

    /// What the player's own hands are about this tick, for `tend` to act on once everyone's are known.
    pub(super) fn lay_hands(&mut self, run: &Run, held: bool) {
        let me = self.me as usize;
        self.spent[me] &= held;
        let fights = matches!(run.action, Action::Fire | Action::Throw | Action::Frag) || run.blade.active();
        self.hands[me] = Some(Hand { offer: self.offers(run), held, fights });
    }

    /// A tick over everyone on the ground.
    pub(super) fn tend(&mut self, run: &mut Run) {
        let hands = core::mem::take(&mut self.hands);
        // A player's hands, and nothing for a squadmate's.
        let of = |id: u32| hands.get(id as usize).copied().flatten();
        for slot in 0..4 {
            let Some(mut fall) = self.fall(slot).copied() else { continue };
            let Some(place) = self.place(run, slot) else { continue };
            let medic = if self.last_stand() { None } else { run.medic(slot) };
            let floor = self.feet(run, slot).unwrap_or_default();
            let lies = [place[0], floor, place[1]];
            let off = |squad: &Self, id: u32| squad.aid_gap(run, id, slot);
            let gap = |squad: &Self, id: u32| match squad.mate(id).filter(|_| of(id).is_none()) {
                _ if id == MEDIC => medic.map_or(f64::INFINITY, |at| apart(at, place)),
                // Whoever has long found no way round reaches past what stands between, so that nobody is left lying.
                Some(mate) if mate.mind.balked <= BALKS && off(squad, id).is_infinite() => f64::INFINITY,
                Some(mate) => Self::stretch(run, mate, lies),
                None => off(squad, id),
            };
            let sent = self.mates.iter().position(|mate| mate.up() && mate.errand == Some(slot));
            let sent = sent.map(|at| {
                let (id, from) = (self.mates[at].slot, self.mates[at].at());
                let walk = run.land.as_deref().map_or(f64::INFINITY, |land| land.walk_to(slot, from));
                let gaps = [off(self, id), min(walk, self.mates[at].mind.left(from))];
                self.mates[at].mind.nears(gaps);
                id
            });
            let up = |squad: &Self, id: u32| squad.fall(id).is_none() && squad.place(run, id).is_some();
            let helper = match fall.state() {
                State::Lift | State::Carry | State::Lower => {
                    let holds = fall.helper().filter(|&id| {
                        up(self, id)
                            && (fall.state() != State::Lift
                                || !matches!(run.operation.as_deref(), Some(Operation::Expedition(_)))
                                || gap(self, id) <= REACH)
                    });
                    // Hands that fight have let them go first, and an order calls a squadmate off.
                    if let Some(id) = holds.filter(|_| fall.state() == State::Carry) {
                        let pressed = of(id).map(|hand| hand.held && !self.spent[id as usize]);
                        if pressed.unwrap_or(sent != Some(id)) && fall.lower(id) && pressed.is_some() {
                            self.spent[id as usize] = true;
                        }
                    }
                    holds.filter(|&id| of(id).is_none_or(|hand| !hand.fights) || fall.state() != State::Carry)
                }
                State::Recovered => None,
                State::Down | State::Revive => {
                    let pressed = |id: u32| {
                        let on_it = |hand: Hand| hand.held && hand.offer.is_some_and(|(whom, _)| whom == slot);
                        of(id).is_some_and(on_it) && !self.spent[id as usize]
                    };
                    let theirs = sent.filter(|&id| gap(self, id) <= REACH);
                    // Whoever has begun goes on with it, and a player comes before a squadmate.
                    let first = fall.helper().filter(|&id| pressed(id) || Some(id) == theirs);
                    let ours = first.or_else(|| (0..4).find(|&id| pressed(id))).or(theirs);
                    ours.or_else(|| (gap(self, MEDIC) <= REACH).then_some(MEDIC))
                }
            };
            if let Some(id) = helper
                && self.last_stand()
                && fall.state() == State::Down
                && fall.lift(id, gap(self, id))
            {
                self.spent[id as usize] = true;
            }
            let helper = helper.map(|id| Helper { id, distance: gap(self, id), holding: true });
            let mut event = fall.tick(helper, Treatment::Shared(&mut self.charges));
            // Whoever is a tenth quicker about it gets a tick for nothing with every nine.
            if event.is_none()
                && fall.ticks() % 10 == 9
                && helper.is_some_and(|helper| self.quick(run, helper.id, fall.state()))
            {
                event = fall.tick(helper, Treatment::Shared(&mut self.charges));
            }
            if let Some(kept) = self.fall_mut(slot) {
                *kept = fall;
            }
            let by = helper.map(|helper| helper.id);
            if matches!(fall.state(), State::Carry | State::Lower) || event == Some(Event::SetDown) {
                self.bring(run, slot, by, f64::INFINITY);
            } else if let Some(id) = by.filter(|_| fall.state() == State::Lift) {
                let up = run.land.as_deref().is_some_and(|land| land.storey(lies) < floor - STEP);
                if of(id).is_none() && (up || off(self, id) > REACH) {
                    // A squadmate takes them down, who could not get off again with them.
                    self.bring(run, slot, by, f64::INFINITY);
                } else {
                    // They lift them from where they lie.
                    self.bring(run, id, Some(slot), CLOSES * crate::tick::DT);
                }
            }
            self.count_aid(slot, by.filter(|&id| id != MEDIC), fall.state(), event == Some(Event::Revived));
            if let Some(id) = by.filter(|_| matches!(event, Some(Event::Revived | Event::SetDown))) {
                self.aided(run, id, event == Some(Event::Revived));
            }
            match event {
                Some(Event::Revived) => self.raise(run, slot, by),
                Some(Event::SetDown | Event::Dropped) => {
                    self.recover_inside(run, slot);
                    self.release(slot);
                }
                _ => {}
            }
        }
        self.arrive(run);
    }

    /// Whether one of the squad does this for another in less than the usual time.
    fn quick(&self, run: &Run, slot: u32, state: State) -> bool {
        let soldier = if slot == self.me { Some(run.soldier) } else { self.mate(slot).map(|mate| mate.soldier) };
        soldier.is_some_and(|soldier| match state {
            State::Revive => soldier.revive_time() < 1.,
            State::Lift => soldier.lift_time() < 1.,
            _ => false,
        })
    }

    /// One of the squad has seen another through, which a commander's own gun and hands may be the quicker for.
    fn aided(&mut self, run: &mut Run, slot: u32, revived: bool) {
        if slot == self.me {
            return run.aided(revived);
        }
        let Some(mate) = self.mates.iter_mut().find(|mate| mate.slot == slot) else { return };
        mate.edge.aided(run.t, revived);
        if let Some(own) = &mut mate.own {
            own.firearm.aided(run.t, revived);
            own.service.aided(mate.soldier, run.t);
        }
    }

    /// Brings one of the squad to where another is, by at most `step` metres.
    fn bring(&mut self, run: &mut Run, slot: u32, to: Option<u32>, step: f64) {
        let feet = to.and_then(|id| self.feet(run, id));
        let Some(to) = to.and_then(|id| self.place(run, id)) else { return };
        let Some(from) = self.place(run, slot) else { return };
        let share = min(1., step / max(1e-6, apart(from, to)));
        let [x, z] = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
        let floor = match (run.land.as_deref(), feet) {
            (Some(land), Some(y)) => land.floor_at(x, z, y, 0.),
            _ => run.floor(x, z),
        };
        self.move_body(run, slot, x, z, floor);
    }

    fn move_body(&mut self, run: &mut Run, slot: u32, x: f64, z: f64, floor: f64) {
        let me = self.me;
        let mate = self.mates.iter_mut().find(|mate| mate.slot == slot);
        let body = if slot == me { Some(&mut run.player) } else { mate.map(|mate| &mut mate.body) };
        if let Some(body) = body {
            body.y += floor - body.motion.height;
            (body.x, body.z, body.motion.height) = (x, z, floor);
        }
    }

    /// A casualty may have crossed in a vehicle or on another soldier's shoulders.
    pub(super) fn recover_inside(&mut self, run: &mut Run, slot: u32) {
        if let Some([x, z]) = self.place(run, slot).and_then(|at| run.inside_position_at(at, Some(self))) {
            self.move_body(run, slot, x, z, run.soil(x, z));
        }
    }

    /// Whoever had to do with somebody is free again.
    fn release(&mut self, slot: u32) {
        for mate in self.mates.iter_mut().filter(|mate| mate.errand == Some(slot)) {
            mate.errand = None;
            mate.mind.forget();
        }
    }

    /// Back on their feet, with the enemy off them for a moment.
    fn raise(&mut self, run: &mut Run, slot: u32, by: Option<u32>) {
        self.release(slot);
        for id in by.into_iter().chain([slot]).filter(|&id| id != MEDIC) {
            self.spent[id as usize] = true;
        }
        let until = run.t + FRESH;
        let place = self.place(run, slot);
        if slot == self.me {
            (self.down, self.fresh) = (None, until);
            (run.player.hp, run.player.lag) = (WAKES, WAKES);
            run.incoming.clear();
        } else if let Some(mate) = self.mates.iter_mut().find(|mate| mate.slot == slot) {
            (mate.fall, mate.fresh, mate.order) = (None, until, Order::Follow);
            (mate.body.hp, mate.body.lag) = (WAKES, WAKES);
            mate.mind.forget();
            if let Some(own) = &mut mate.own {
                own.incoming.clear();
            }
        }
        self.say(run.t, slot, "up");
        if let Some([x, z]) = place {
            run.enemy_sound("heal", x, z);
        }
    }

    /// A squadmate who has got somebody into the circle puts them down there and has their hands free.
    fn arrive(&mut self, run: &Run) {
        let Some(exit) = run.operation.as_deref().map(Operation::exit) else { return };
        for at in 0..self.mates.len() {
            let mate = &self.mates[at];
            let there = apart(mate.at(), [exit.x, exit.z]) < CIRCLE * 0.5
                && mate.body.motion.height - run.floor(exit.x, exit.z) < 2.;
            if there && exit.phase != Exit::Ready && exit.phase != Exit::Locked && self.carries(mate.slot) {
                self.mates[at].errand = None;
            }
        }
    }

    /// Who the player has over their shoulders, and what E does for whoever lies in reach.
    pub(super) fn write_aid(&self, out: &mut Writer<'_>, run: &Run) {
        let Some((slot, help)) = self.offers(run) else { return out.null("aid") };
        out.open("aid", "{");
        out.text(
            "does",
            match help {
                Help::Revive => "revive",
                Help::Carry => "carry",
                Help::Lower => "lower",
            },
        );
        out.whole("slot", slot);
        let held = self.fall(slot).filter(|fall| fall.state() == State::Revive).map_or(0, Recovery::ticks);
        out.number("held", f64::from(held) * crate::tick::DT);
        out.number("seconds", if help == Help::Revive { f64::from(REVIVE_TICKS) * crate::tick::DT } else { 0. });
        out.close("}");
    }
}

impl Run {
    /// During aid the squad is lent to the caller. Check its live positions, including every casualty
    /// already placed this tick, even when the run temporarily has no squad.
    pub(crate) fn vacant_with(&self, squad: Option<&Squad>, spot: [f64; 2]) -> bool {
        apart([self.player.x, self.player.z], spot) > 0.8
            && squad.is_none_or(|squad| squad.mates.iter().all(|mate| apart(mate.at(), spot) > 0.8))
    }

    /// Whether somebody of the squad lies in the player's reach, or over their shoulders: E is for them first.
    pub(crate) fn attends(&self) -> bool {
        self.squad.as_ref().is_some_and(|squad| squad.offers(self).is_some())
    }

    /// Whether the player has somebody over their shoulders.
    pub(crate) fn hauls(&self) -> bool {
        self.squad.as_ref().is_some_and(|squad| squad.carries(squad.me))
    }

    /// Whether the player is on one knee over somebody.
    pub(crate) fn kneels(&self) -> bool {
        self.squad.as_ref().is_some_and(|squad| squad.busy(squad.me))
    }

    /// Last Stand: with no revive left and their own soldier down, the player goes on as one still standing, with that
    /// soldier's own gun and utility. The support is their vessel's, and stays as it was.
    pub(crate) fn take_over(&mut self, slot: u32) {
        let Some(kit) = self.kit() else { return };
        let last =
            |squad: &&mut alloc::boxed::Box<Squad>| squad.last_stand() && squad.down.is_some() && !squad.others_stand();
        let Some(squad) = self.squad.as_mut().filter(last) else { return };
        if squad.held_for(self.seat, slot, self.t) != Some(0.) {
            return;
        }
        // Out of any seat first, to go on from there on foot.
        if let Some(at) = squad.mates.iter().position(|mate| mate.slot == slot) {
            self.get_out(at);
        }
        let Some(squad) = &mut self.squad else { return };
        let Some(mate) = squad.mates.iter_mut().find(|mate| mate.slot == slot) else { return };
        let theirs = core::mem::replace(&mut mate.kit, kit);
        mate.edge = crate::armory::Edge::default();
        swap(&mut self.player, &mut mate.body);
        swap(&mut self.soldier, &mut mate.soldier);
        // A disconnected commander can have a drone still flying over the soldier we take.
        // Its stock and flight belong to that soldier. The casualty leaves neither behind.
        self.drone = mate.own.as_mut().and_then(|own| {
            own.patched = -5.;
            own.drone.take()
        });
        (self.service, self.wind) = (self.service.handed_over(), crate::second_wind::SecondWind::default());
        swap(&mut squad.me, &mut mate.slot);
        swap(&mut squad.fresh, &mut mate.fresh);
        squad.spent[squad.me as usize] = squad.spent[mate.slot as usize];
        swap(&mut self.kills, &mut mate.kills);
        swap(self.profile.patches(), &mut mate.patches);
        mate.fall = squad.down.take();
        (mate.errand, mate.action, mate.act, mate.aim) = (None, Action::Idle, 0., 0.);
        (mate.trace, mate.sprint, mate.rounds) = (None, false, kit.arms().mag);
        mate.mind.forget();
        // Whoever carried or was going to somebody goes on doing so: they go by the pad, which each has kept.
        squad.heading[squad.me as usize] = self.player.yaw;
        // An ordnance weapon and its pack stay with the soldier who had them.
        self.ammo.retain(|(gun, _)| !gun.ordnance());
        self.heavy = crate::ordnance::heavy::Heavy::default();
        self.patched = -5.;
        self.outfit(theirs);
        self.fill_slot();
        self.frags = self.issued_frags();
        self.incoming.clear();
        (self.hurt, self.trace, self.aim) = (0., None, 0.);
        self.pose(Action::Equip);
        self.sound("equip");
    }
}
