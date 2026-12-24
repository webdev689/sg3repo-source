//! Whoever of the squad is down, and what is done about it: brought back for one of the revives the mission gives, or,
//! with none left, carried out over someone's shoulders. The player and the squadmates do it alike, by the shared
//! recovery's own clock (`rules::recovery`). With none left and the player's own soldier down, the player goes on as
//! one of the squadmates still standing.

use super::mind::LADEN;
use super::{FRESH, Mate, Order, Squad, WAKES, apart};
use crate::armory::Loadout;
use crate::extraction::{CIRCLE, Phase as Exit, Transmitter};
use crate::json::Writer;
use crate::maths::{max, min};
use crate::operation::Operation;
use crate::parts::Action;
use crate::run::Run;
use crate::tables::Gun;
use core::mem::swap;
use rules::recovery::{Event, Helper, LIFT_TICKS, REACH, REVIVE_TICKS, Recovery, State, Treatment};

/// How much further than a straight line a way is taken to be, when they work out whether there is time for it.
const ROUND: f64 = 1.35;
/// How fast one of them runs for somebody, metres a second.
const RUNS: f64 = 6.;
/// How fast whoever lifts somebody steps in over them, metres a second.
const CLOSES: f64 = 1.5;

/// The player's own hands on somebody.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Aid {
    /// E has done what it does, and must be let go before it does more.
    spent: bool,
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
                && apart(mate.at(), me) <= REACH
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

    /// The squadmate with free hands who is nearest to a place.
    fn free_hand(&self, to: [f64; 2]) -> Option<usize> {
        let free =
            |mate: &Mate| mate.up() && mate.errand.is_none() && !self.busy(mate.slot) && !self.carries(mate.slot);
        let hands = self.mates.iter().enumerate().filter(|(_, mate)| free(mate));
        hands.min_by(|(_, a), (_, b)| apart(a.at(), to).total_cmp(&apart(b.at(), to))).map(|(at, _)| at)
    }

    /// Whether anyone is on somebody already, or on their way.
    fn attended(&self, slot: u32) -> bool {
        self.fall(slot).is_some_and(|fall| fall.helper().is_some())
            || self.mates.iter().any(|mate| mate.up() && mate.errand == Some(slot))
    }

    /// Whom they go to without being told: the player's own soldier while a revive is left, and once the way out has
    /// been called whoever there is time for.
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
        for slot in 0..4 {
            if self.fall(slot).is_none() || self.attended(slot) {
                continue;
            }
            let Some(place) = self.place(run, slot) else { continue };
            let Some(at) = self.free_hand(place) else { return };
            let theirs = slot == self.me && !self.last_stand();
            let leaves = exit.is_some_and(|exit| {
                apart(place, [exit.x, exit.z]) > CIRCLE * 0.8 && self.in_time(exit, self.mates[at].at(), place)
            });
            if theirs || leaves {
                self.mates[at].errand = Some(slot);
                self.mates[at].mind.forget();
            }
        }
    }

    /// The order to see to whoever is down: to the squadmate the player looks at, or else the nearest.
    pub(super) fn send_help(&mut self, run: &mut Run, pointed: Option<u32>) {
        let me = [run.player.x, run.player.z];
        let lying = self.mates.iter().filter(|mate| !mate.up() && !self.attended(mate.slot));
        let patient = lying.min_by(|a, b| apart(a.at(), me).total_cmp(&apart(b.at(), me)));
        let Some((slot, place)) = patient.map(|mate| (mate.slot, mate.at())) else { return };
        let chosen = pointed.and_then(|slot| self.mates.iter().position(|mate| mate.slot == slot && mate.up()));
        let Some(at) = chosen.or_else(|| self.free_hand(place)) else { return };
        let what = if self.last_stand() { "carrying" } else { "reviving" };
        let mate = &mut self.mates[at];
        mate.errand = Some(slot);
        mate.mind.forget();
        let slot = mate.slot;
        self.say(run.t, slot, what);
        run.sound("comm");
    }

    /// A tick over everyone on the ground.
    pub(super) fn tend(&mut self, run: &mut Run, held: bool) {
        self.aid.spent &= held;
        let mine = self.offers(run);
        let pressed = held && !self.aid.spent;
        let fights = matches!(run.action, Action::Fire | Action::Throw | Action::Frag) || run.blade.active();
        for slot in 0..4 {
            let Some(mut fall) = self.fall(slot).copied() else { continue };
            let Some(place) = self.place(run, slot) else { continue };
            let my_own = mine.filter(|(whom, _)| *whom == slot).map(|(_, help)| help);
            let me = self.me;
            let gap = |squad: &Self, id: u32| squad.place(run, id).map_or(f64::INFINITY, |at| apart(at, place));
            let sent = self.mates.iter().find(|mate| mate.up() && mate.errand == Some(slot)).map(|mate| mate.slot);
            let up = |squad: &Self, id: u32| squad.fall(id).is_none() && squad.place(run, id).is_some();
            let helper = match fall.state() {
                State::Lift | State::Carry | State::Lower => {
                    let holds = fall.helper().filter(|&id| up(self, id));
                    // Hands that fight have let them go first, and an order calls a squadmate off.
                    if fall.state() == State::Carry {
                        if holds == Some(me) && pressed && fall.lower(me) {
                            self.aid.spent = true;
                        } else if let Some(id) = holds.filter(|&id| id != me && sent != Some(id)) {
                            fall.lower(id);
                        }
                    }
                    holds.filter(|&id| id != me || !fights || fall.state() != State::Carry)
                }
                State::Recovered => None,
                State::Down | State::Revive => {
                    let mine = (my_own.is_some() && pressed).then_some(me);
                    let theirs = sent.filter(|&id| gap(self, id) <= REACH);
                    // Whoever has begun goes on with it.
                    let first = fall.helper().filter(|&id| Some(id) == mine || Some(id) == theirs);
                    first.or(mine).or(theirs)
                }
            };
            if let Some(id) = helper
                && self.last_stand()
                && fall.state() == State::Down
                && fall.lift(id, gap(self, id))
                && id == me
            {
                self.aid.spent = true;
            }
            let helper = helper.map(|id| Helper { id, distance: gap(self, id), holding: true });
            let event = fall.tick(helper, Treatment::Shared(&mut self.charges));
            if let Some(kept) = self.fall_mut(slot) {
                *kept = fall;
            }
            let by = helper.map(|helper| helper.id);
            if matches!(fall.state(), State::Carry | State::Lower) || event == Some(Event::SetDown) {
                self.bring(run, slot, by, f64::INFINITY);
            } else if let Some(id) = by.filter(|_| fall.state() == State::Lift) {
                // They lift them from where they lie.
                self.bring(run, id, Some(slot), CLOSES * crate::tick::DT);
            }
            match event {
                Some(Event::Revived) => self.raise(run, slot),
                Some(Event::SetDown | Event::Dropped) => self.release(slot),
                _ => {}
            }
        }
        self.arrive(run);
    }

    /// Brings one of the squad to where another is, by at most `step` metres.
    fn bring(&mut self, run: &mut Run, slot: u32, to: Option<u32>, step: f64) {
        let Some(to) = to.and_then(|id| self.place(run, id)) else { return };
        let Some(from) = self.place(run, slot) else { return };
        let share = min(1., step / max(1e-6, apart(from, to)));
        let [x, z] = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
        let floor = run.floor(x, z);
        let me = self.me;
        let mate = self.mates.iter_mut().find(|mate| mate.slot == slot);
        let body = if slot == me { Some(&mut run.player) } else { mate.map(|mate| &mut mate.body) };
        if let Some(body) = body {
            (body.x, body.z, body.motion.height) = (x, z, floor);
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
    fn raise(&mut self, run: &mut Run, slot: u32) {
        self.release(slot);
        self.aid.spent = true;
        let until = run.t + FRESH;
        let mut place = None;
        if slot == self.me {
            (self.down, self.fresh) = (None, until);
            (run.player.hp, run.player.lag) = (WAKES, WAKES);
            run.incoming.clear();
        } else if let Some(mate) = self.mates.iter_mut().find(|mate| mate.slot == slot) {
            (mate.fall, mate.fresh, mate.order) = (None, until, Order::Follow);
            (mate.body.hp, mate.body.lag) = (WAKES, WAKES);
            mate.mind.forget();
            place = Some(mate.at());
        }
        self.say(run.t, slot, "up");
        match place {
            Some([x, z]) => run.enemy_sound("heal", x, z),
            None => run.sound("heal"),
        }
    }

    /// A squadmate who has got somebody into the circle puts them down there and has their hands free.
    fn arrive(&mut self, run: &Run) {
        let Some(exit) = run.operation.as_deref().map(Operation::exit) else { return };
        for at in 0..self.mates.len() {
            let mate = &self.mates[at];
            let there = apart(mate.at(), [exit.x, exit.z]) < CIRCLE * 0.5;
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
    /// soldier's own gun and Medpatches. The support is their vessel's, and stays as it was.
    pub(crate) fn take_over(&mut self, slot: u32) {
        let Some(kit) = self.profile.armory.or_else(|| Loadout::new(self.profile.starter?, 0, 0)) else { return };
        let Some(squad) = self.squad.as_mut().filter(|squad| squad.last_stand() && squad.down.is_some()) else {
            return;
        };
        let Some(mate) = squad.mates.iter_mut().find(|mate| mate.slot == slot && mate.up()) else { return };
        let theirs = core::mem::replace(&mut mate.kit, kit);
        swap(&mut self.player, &mut mate.body);
        swap(&mut squad.me, &mut mate.slot);
        swap(&mut squad.fresh, &mut mate.fresh);
        swap(&mut self.kills, &mut mate.kills);
        swap(&mut self.profile.haul.field.medkit[0], &mut mate.patches);
        mate.fall = squad.down.take();
        (mate.errand, mate.action, mate.act, mate.aim) = (None, Action::Idle, 0., 0.);
        (mate.trace, mate.sprint, mate.rounds) = (None, false, kit.arms().mag);
        mate.mind.forget();
        // Whoever carried or was going to somebody goes on doing so: they go by the pad, which each has kept.
        squad.heading = self.player.yaw;
        self.ammo.retain(|(gun, _)| *gun != Gun::Gatling);
        self.outfit(theirs);
        self.frags = 2;
        self.incoming.clear();
        (self.hurt, self.trace, self.aim) = (0., None, 0.);
        self.pose(Action::Equip);
        self.sound("equip");
    }
}
