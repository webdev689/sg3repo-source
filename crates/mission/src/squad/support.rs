//! One radio net for the squad. Each commander's AI recruits share a reserve of that vessel's
//! fitted strikes and Field supplies, and an AI commander calls their own. No one borrows a human's charges or a
//! Conquest loan.

use super::{Mate, Order, SEATS, Squad, apart};
use crate::json::Writer;
use crate::ordnance::{self, ARTILLERY, BARRAGE, BEAM, Caller, Calls, RAILCANNON, STRAFE, WALKING};
use crate::parts::Action;
use crate::run::Run;
use crate::support::{IMPACT_AT, SUPPLY, Support};
use alloc::boxed::Box;

mod marks;
#[cfg(test)]
mod tests;

const SCAN: f64 = 0.8;
const QUIET: f64 = 18.;
const CONFIRM: f64 = 0.65;

#[derive(Clone, Copy, Debug, PartialEq)]
struct Call {
    seat: usize,
    slot: u32,
    piece: u32,
    at: [f64; 2],
    target: Option<u32>,
    seed: u32,
    yaw: f64,
    due: f64,
    ordered: bool,
}

/// Who calls: their pad, where they stand and see from, and whom they were told to shoot.
#[derive(Clone, Copy, Debug)]
pub(super) struct Spotter {
    slot: u32,
    at: [f64; 2],
    eye: [f64; 3],
    focus: Option<(u32, f64)>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Radio {
    scan: [f64; SEATS],
    quiet: f64,
    pending: Option<Call>,
    /// Only while resolving a strike. The slot survives a Last Stand handover.
    firing: Option<u32>,
    reserve: [Option<Box<Calls>>; SEATS],
}

impl Radio {
    /// Never copy the personal waits, optional borrowed pieces or hand state.
    fn issue(run: &Run) -> Calls {
        let own = &run.support.calls;
        let mut calls = Calls::bringing(own.brought, own.ranks);
        calls.worlds = own.worlds;
        calls
    }

    pub(super) fn write(&self, out: &mut Writer<'_>, now: f64) {
        out.list("radioScan", &self.scan);
        out.number("radioQuiet", self.quiet);
        if let Some(call) = self.pending {
            out.whole("owner", call.seat as u32);
            out.whole("spotter", call.slot);
            out.whole("piece", call.piece);
            out.whole("seed", call.seed);
            out.whole("mark", call.target.unwrap_or(u32::MAX));
            out.list("point", &call.at);
            out.number("bearing", call.yaw);
            out.number("due", call.due);
            out.flag("ordered", call.ordered);
        }
        for (seat, reserve) in self.reserve.iter().enumerate() {
            let Some(calls) = reserve else { continue };
            out.whole("radio", seat as u32);
            for piece in calls.brought {
                out.whole("piece", piece);
                out.whole("rank", calls.rank(piece));
                out.number("wait", calls.wait(piece, now));
                if let Some(left) = calls.left(piece) {
                    out.whole("left", left);
                }
            }
        }
    }
}

fn ready(calls: &Calls, piece: u32, now: f64) -> bool {
    (ordnance::strikes(piece) || piece == SUPPLY)
        && calls.brought.contains(&piece)
        && calls.ranks[piece as usize - 1] > 0
        && calls.wait(piece, now) == 0.
        && calls.left(piece) != Some(0)
}

impl Squad {
    /// A recruit who can call for the commander whose turn it is.
    fn spotter(&self, run: &Run, mate: &Mate) -> Option<Spotter> {
        (self.obeys(run.seat, mate) && self.can_call(run, mate)).then(|| mate.spotter())
    }

    fn can_call(&self, run: &Run, mate: &Mate) -> bool {
        mate.up()
            && mate.body.hp > 0.
            && !mate.out
            && mate.order != Order::Regroup
            && mate.seat.is_none()
            && mate.escort.is_none()
            && mate.errand.is_none()
            && !self.busy(mate.slot)
            && !self.carries(mate.slot)
            && !run.held_slot(mate.slot)
            && mate.fresh <= run.t
            && mate.mind.can_spot()
            && !mate.works()
            && matches!(mate.action, Action::Idle | Action::Fire)
    }
}

impl Mate {
    fn spotter(&self) -> Spotter {
        Spotter { slot: self.slot, at: self.at(), eye: self.eye(), focus: self.focus }
    }
}

impl Run {
    /// The spotter may have gone down or changed places in Last Stand since signalling.
    pub(crate) fn as_spotter<T>(&mut self, slot: Option<u32>, act: impl FnOnce(&mut Self) -> T) -> T {
        // Heat can settle inside another shot. Restore the outer source when that happens.
        let Some(squad) = &mut self.squad else { return act(self) };
        let previous = (squad.acting, squad.radio.firing);
        squad.radio.firing = slot;
        squad.acting = slot.and_then(|slot| squad.mates.iter().position(|mate| mate.slot == slot));
        let done = act(self);
        if let Some(squad) = &mut self.squad {
            (squad.acting, squad.radio.firing) = previous;
        }
        done
    }

    pub(crate) fn firing_spotter(&self) -> Option<u32> {
        self.squad.as_ref()?.radio.firing
    }

    pub(super) fn request_support(&mut self, pointed: Option<u32>) {
        if let Err(message) = self.signal(pointed, true, None) {
            self.advise(message);
        }
    }

    /// The common world tick also runs with no connected seats. A rejoining owner
    /// must never resume an old request that no spotter was confirming.
    pub(crate) fn clear_abandoned_support(&mut self) {
        let seats = self.seats();
        let Some(squad) = &mut self.squad else { return };
        let lead = (0..seats).any(|seat| !squad.is_away(seat));
        let theirs = |call: Call| squad.mate(call.slot).is_some_and(|mate| squad.hands_of(mate) == Some(call.seat));
        if squad.radio.pending.is_some_and(|call| squad.is_away(call.seat) && !(lead && theirs(call))) {
            squad.radio.pending = None;
        }
    }

    /// An AI commander calls down what their own vessel brought, by the rules a recruit calls the player's.
    pub(super) fn own_support(&mut self, at: usize) {
        let Some(squad) = self.squad.as_deref() else { return };
        let mate = &squad.mates[at];
        let Some(seat) = squad.hands_of(mate).filter(|_| mate.own.is_some()) else { return };
        let caller = squad.can_call(self, mate).then(|| mate.spotter());
        self.as_commander(seat, |run| run.squad_support(caller));
    }

    /// `caller` is an AI commander who calls for themselves in their own turn.
    pub(super) fn squad_support(&mut self, caller: Option<Spotter>) {
        let Some(squad) = self.squad.as_deref() else { return };
        if let Some(call) = squad.radio.pending {
            if call.seat != self.seat {
                return;
            }
            let caller = caller.or_else(|| squad.spotter(self, squad.mate(call.slot)?));
            let interrupted = squad.down.is_some()
                || squad.out
                || self.dead
                || self.player.hp <= 0.
                || caller.is_none_or(|caller| caller.slot != call.slot);
            if self.t < call.due && !interrupted {
                return;
            }
            if let Some(squad) = &mut self.squad {
                squad.radio.pending = None;
            }
            let confirmed = !interrupted && caller.is_some_and(|caller| self.confirm_support(call, caller));
            if !confirmed && call.ordered {
                self.advise("Support cancelled. No clear mark.");
            }
            return;
        }
        let Some(squad) = &mut self.squad else { return };
        let radio = &mut squad.radio;
        if self.t < radio.quiet || self.t < radio.scan[self.seat] || squad.mates.is_empty() {
            return;
        }
        radio.scan[self.seat] = self.t + SCAN;
        if self.t >= 6. {
            let _ = self.signal(None, false, caller);
        }
    }

    fn signal(&mut self, pointed: Option<u32>, ordered: bool, own: Option<Spotter>) -> Result<(), &'static str> {
        if !self.brings() || self.dead || self.player.hp <= 0. || self.ended().is_some() {
            return Err("Support offline");
        }
        let squad = self.squad.as_deref().ok_or("No squadmates deployed")?;
        if squad.down.is_some() || squad.out || squad.is_away(self.seat) && own.is_none() {
            return Err("Support offline");
        }
        if squad.radio.pending.is_some() || self.support.flight.is_some() || self.support.selected != 0 {
            return Err("Support channel busy");
        }
        if self.t < squad.radio.quiet {
            return Err("Squad radio cooling down");
        }
        let issue = Radio::issue(self);
        let calls = squad.radio.reserve[self.seat].as_deref().unwrap_or(&issue);
        if !calls.brought.iter().any(|&piece| ordnance::strikes(piece) || piece == SUPPLY) {
            return Err("Equip a strike or Field supplies");
        }
        let armed = |piece| ready(calls, piece, self.t);
        let air = calls.brought.iter().any(|&piece| ordnance::strikes(piece) && armed(piece));
        let aimed = ordered && pointed.is_none() && self.aimed_contact();
        let supply = !aimed && armed(SUPPLY) && self.needs_drop(ordered);
        if !air && !supply {
            return Err("No squad support ready");
        }
        let mut any = false;
        let mut drop = None;
        let mut strike = None;
        let recruits = squad.mates.iter().filter(|mate| pointed.is_none_or(|slot| slot == mate.slot));
        for caller in own.into_iter().chain(recruits.filter_map(|mate| squad.spotter(self, mate))) {
            any = true;
            if air && (aimed || pointed.is_some() || !ordered && squad.hot > self.t) {
                strike = self.spot_strike(caller, calls, ordered, pointed.is_none());
            }
            if strike.is_some() {
                break;
            }
            if supply && drop.is_none() {
                drop = self.drop_site(caller, ordered);
            }
        }
        if !any {
            return Err("No free squadmate to call support");
        }
        let call = strike.or(drop).ok_or("No safe target or supply drop")?;
        if let Some(squad) = &mut self.squad {
            squad.radio.pending = Some(call);
            // An AI commander tells nobody what they are about.
            if own.is_none() {
                squad.say(self.t, call.slot, "support");
            }
        }
        self.sound("comm");
        if ordered {
            self.advise(if call.piece == SUPPLY { "Requesting Field supplies" } else { "Confirming target" });
        }
        Ok(())
    }

    fn needs_drop(&self, ordered: bool) -> bool {
        // One left behind or already shared doesn't count, as from the wrist.
        let at_hand = |support: &Support| {
            support.flight.is_some_and(|cast| cast.slot == SUPPLY)
                || !support.had(self.seat) && support.supplies.is_some_and(|[x, z]| self.near(x, z) < 12.)
        };
        if self.gunner.is_some() || self.every_support().any(at_hand) {
            return false;
        }
        let low = self.profile.starter.and_then(|gun| self.supply_left(gun)).is_some_and(|(left, max)| left * 4 < max);
        (ordered || low || self.player.hp <= 0.4 * self.soldier.max_hp()) && self.short_of_supplies()
    }

    fn valid_drop(&self, caller: Spotter, [x, z]: [f64; 2]) -> bool {
        let ground = self.soil(x, z);
        apart(caller.at, [x, z]) <= ordnance::reach(SUPPLY)[1]
            && self.open_drop([x, z], 0.65)
            && self.land.as_ref().is_some_and(|land| land.sees(&self.damage, caller.eye, [x, ground + 1., z]))
            && self.can_reach_item([x, ground, z])
            && !self.hulled([x, z], ground)
    }

    fn drop_site(&self, caller: Spotter, ordered: bool) -> Option<Call> {
        let me = &self.player;
        for angle in [0., core::f64::consts::FRAC_PI_2, -core::f64::consts::FRAC_PI_2, core::f64::consts::PI] {
            let yaw = me.yaw + angle;
            let [x, z] = [me.x + 1.8 * libm::sin(yaw), me.z - 1.8 * libm::cos(yaw)];
            if self.valid_drop(caller, [x, z]) {
                return Some(Call {
                    seat: self.seat,
                    slot: caller.slot,
                    piece: SUPPLY,
                    at: [x, z],
                    target: None,
                    seed: 0,
                    yaw,
                    due: self.t + IMPACT_AT,
                    ordered,
                });
            }
        }
        None
    }

    /// Recheck the live caller, mark and friendly footprint. A failed or interrupted call costs nothing.
    fn confirm_support(&mut self, call: Call, caller: Spotter) -> bool {
        let Some(squad) = self.squad.as_deref() else { return false };
        let issue = Radio::issue(self);
        let calls = squad.radio.reserve[self.seat].as_deref().unwrap_or(&issue);
        if !self.brings()
            || self.ended().is_some()
            || !ready(calls, call.piece, self.t)
            || self.support.flight.is_some()
            || self.support.selected != 0
        {
            return false;
        }
        let [x, z] = call.at;
        if call.piece == SUPPLY {
            if !self.needs_drop(call.ordered) || self.near(x, z) > 8. || !self.valid_drop(caller, call.at) {
                return false;
            }
            (self.support.supplies, self.support.shared) = (Some(call.at), 0);
            self.sound_at("beaconDrop", x, z);
            self.advise("Field supplies on the ground");
        } else {
            if !self.confirm_strike(caller, call) {
                return false;
            }
            let at = [x, self.floor_under(x, z, 24.), z];
            let by = Caller::Squadmate { seat: self.seat, slot: call.slot };
            self.launch(call.piece, at, call.yaw, call.seed, ordnance::LOCK, by);
            self.sound_at("beaconLock", x, z);
            self.advise(match call.piece {
                ARTILLERY => "Artillery Strike inbound",
                STRAFE => "Strafing Run inbound",
                BEAM => "Tactical Beam inbound",
                BARRAGE => "Orbital Barrage inbound",
                WALKING => "Walking Barrage inbound",
                RAILCANNON => "Railcannon locked",
                _ => "Strike inbound",
            });
        }
        if let Some(squad) = &mut self.squad {
            let radio = &mut squad.radio;
            radio.quiet = self.t + QUIET;
            radio.reserve[self.seat].get_or_insert_with(|| Box::new(issue)).spend(call.piece, self.t);
        }
        true
    }
}
