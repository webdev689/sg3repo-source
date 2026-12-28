//! How a soldier chooses a target, checks the firing lane and finds a chance to reload.

use super::{CHEST, Conquest, MUZZLE, March, Rifle, Side, TOGETHER, apart};
use crate::conquest::post::CIRCLE;
use crate::parts::{Enemy, Status};
use crate::rank::Class;
use crate::run::Run;

/// He keeps the one he shoots at until another is this much nearer.
const KEEPS: f64 = 0.7;

impl Conquest {
    /// Between the armies every hull blocks, including the one occupied by the current commander.
    pub(super) fn infantry_sight(run: &Run, from: [f64; 3], to: [f64; 3]) -> bool {
        Self::sight_past(run, from, to, None)
    }

    /// A tank can be the observer's target, but no other hull can be seen through.
    pub(crate) fn sight_past(run: &Run, from: [f64; 3], to: [f64; 3], target: Option<u32>) -> bool {
        let ray = core::array::from_fn(|i| to[i] - from[i]);
        run.land.as_deref().is_some_and(|land| land.sees(&run.damage, from, to))
            && run.vehicles.iter().all(|car| Some(car.id) == target || car.intercept(from, ray, 1.).is_none())
    }

    /// Hold fire when a friendly soldier steps across the line. Test the height of the actual
    /// segment, so troops in the street can fire underneath a friendly observer on a roof.
    pub(in crate::conquest) fn masked(&self, run: &Run, side: Side, id: u32, from: [f64; 3], to: [f64; 3]) -> bool {
        let ray = core::array::from_fn(|i| to[i] - from[i]);
        self.soldiers(run, side).any(|peer| peer.id != id && run.blocks_round(peer, from, ray, 1.))
    }

    /// Consider soldiers contesting the assigned flag and those firing first, inside actual sight range.
    pub(super) fn look(&self, run: &Run, foe: &Enemy, class: Class, march: &mut March) {
        let at = [foe.x, foe.z];
        let (_, post, _) = self.bound(march.side, march.section);
        let weapon = foe.rifle.as_ref().filter(|gun| gun.issued());
        let issue = weapon.map_or_else(|| class.issue(), Rifle::issue);
        let range = |other: &Enemy| {
            run.land
                .as_ref()
                .map_or_else(|| apart(at, [other.x, other.z]), |land| super::fighting_distance(land, foe, other))
        };
        let score = |other: &Enemy| {
            let gap = range(other);
            if gap >= issue.sight {
                return f64::INFINITY;
            }
            let taking = apart(post, [other.x, other.z]) < CIRCLE;
            let firing = other.status == Status::Attack
                || other.rifle.and_then(|gun| gun.fired).is_some_and(|time| run.t - time < 0.55);
            // Covering rifles cut down advancing troops. A Scout counters another gunner.
            // Prefer a shot inside effective range to a distant gun outside it.
            let priority = match (weapon.is_some(), class) {
                (true, _) if gap > issue.range => 1.65,
                (true, Class::Scout) if firing && other.rifle.is_some_and(|gun| gun.class != Class::Light) => 0.68,
                (true, Class::Heavy) if other.status == Status::Walk => 0.80,
                (true, Class::Light) if taking => 0.86,
                _ => 1.,
            };
            gap * priority
                * if firing { 0.82 } else { 1. }
                * if taking { 0.78 } else { 1. }
                * if march.mark == Some(other.id) { KEEPS } else { 1. }
        };
        let mut near = [(f64::INFINITY, None); 5];
        for other in self.soldiers(run, march.side.other()) {
            let value = score(other);
            if let Some(i) = near.iter().position(|&(far, _)| value < far) {
                near[i..].rotate_right(1);
                near[i] = (value, Some(other));
            }
        }
        let eye = [foe.x, run.soles(foe) + MUZZLE, foe.z];
        let visible = |other: &Enemy| {
            let to = [other.x, run.soles(other) + CHEST, other.z];
            !self.obscured(eye, to)
                && Self::infantry_sight(run, eye, to)
                && (weapon.is_none() || !self.masked(run, march.side, foe.id, eye, to))
        };
        let mut seen = near.into_iter().filter_map(|(_, other)| other).find(|other| visible(other));
        // A squad behind a wall must not hide an exposed flanker from the search.
        // Keep the common case cheap by looking past the shortlist only if all five are obscured.
        if seen.is_none() && near[4].1.is_some() {
            let mut best = f64::INFINITY;
            for other in self.soldiers(run, march.side.other()) {
                let value = score(other);
                if value < best
                    && !near.iter().any(|(_, known)| known.is_some_and(|soldier| soldier.id == other.id))
                    && visible(other)
                {
                    best = value;
                    seen = Some(other);
                }
            }
        }
        march.mark = seen.map(|other| other.id);
        march.gap = seen.map_or(f64::INFINITY, range);
        if let Some(other) = seen {
            march.report = Some(([other.x, other.z], run.t));
        }
    }

    /// A short magazine is worth changing in a lull or under a partner's gun. Only one
    /// soldier in a nearby section changes early at a time. A medic keeps both hands free.
    pub(super) fn can_reload(&self, run: &Run, foe: &Enemy, gun: &Rifle, march: &March) -> bool {
        if !gun.needs_magazine()
            || march.patient.is_some()
            || foe.status == Status::Attack
            || gun.fired.is_some_and(|time| run.t - time < 0.28)
        {
            return false;
        }
        let at = [foe.x, foe.z];
        let contact = march.report.filter(|(_, when)| run.t - when < 1.6);
        if contact.is_some_and(|(point, _)| apart(at, point) < 12.) {
            return false;
        }
        let mut covering = false;
        for peer in self.soldiers(run, march.side) {
            let (Some(member), Some(weapon)) = (&peer.march, &peer.rifle) else { continue };
            if peer.id == foe.id || member.section != march.section || apart(at, [peer.x, peer.z]) > TOGETHER {
                continue;
            }
            if weapon.reloading {
                return false;
            }
            covering |= member.patient.is_none()
                && !member.escaping
                && weapon.suppressed <= 0.
                && (peer.status == Status::Attack && !weapon.blade
                    || peer.status == Status::Idle
                        && peer.cool <= 0.4
                        && member.mark.is_some()
                        && member.gap < weapon.issue().range);
        }
        covering || contact.is_none() && march.mark.is_none()
    }
}
