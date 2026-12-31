//! Short moves during a fight. Leave the actual order and navigation trail intact so that dodging a
//! strike never cancels a position. Only test alternatives on a soldier's staggered observation tick.

use super::{BACKS, ELBOW, Goal, LEASH, Mate, Order, RADIUS, Squad, apart};
use crate::conquest::{Conquest, Side};
use crate::maths::{hypot, max};
use crate::operation::Operation;
use crate::parts::{Action, Enemy};
use crate::run::Run;
use crate::vehicle::turret::way;

type Place = [f64; 2];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Purpose {
    Dodge,
    Cover,
    Sidestep,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Bound {
    pub(super) to: Place,
    pub(super) until: f64,
    pub(super) why: Purpose,
}

impl Mate {
    /// Do not walk across the commander's sights. Test the height too, for a squad on two floors.
    fn screens(&self, run: &Run, spot: Place) -> bool {
        if run.aim < 0.45 && run.action != Action::Fire {
            return false;
        }
        let me = &run.player;
        let [dx, dy, dz] = way(me.yaw, me.pitch);
        let (x, z) = (spot[0] - me.x, spot[1] - me.z);
        let along = (x * dx + z * dz) / max(0.01, dx * dx + dz * dz);
        let height = me.y + dy * along - self.body.motion.height;
        (0. ..12.).contains(&along)
            && (0. ..crate::land::BODY).contains(&height)
            && hypot(&[x - dx * along, z - dz * along]) < 0.82
    }
}

impl Squad {
    /// When somebody nearby is already changing magazines, keep one gun up. Empty always reloads.
    pub(super) fn change_magazine(&self, run: &Run, at: usize, target: Option<usize>, laden: bool) -> bool {
        let mate = &self.mates[at];
        if laden || mate.mind.mending.is_some() || mate.action == Action::Reload {
            return false;
        }
        if mate.rounds == 0 {
            return true;
        }
        if mate.action != Action::Idle || mate.errand.is_some() || mate.rounds * 2 >= mate.kit.arms().mag {
            return false;
        }
        let mut covering = false;
        for other in &self.mates {
            if other.slot == mate.slot || !other.up() || self.played(other) || apart(mate.at(), other.at()) > 15. {
                continue;
            }
            if other.action == Action::Reload {
                return false;
            }
            covering |= other.mind.target.is_some()
                && other.rounds > 0
                && !other.sprint
                && other.errand.is_none()
                && other.mind.mending.is_none()
                && !self.busy(other.slot);
        }
        target.is_none_or(|id| {
            let foe = &run.host[id];
            mate.rounds * 4 <= mate.kit.arms().mag
                && covering
                && apart(mate.at(), [foe.x, foe.z]) > 12.
                && mate.mind.rests > run.t
                && mate.mind.pull == 0
        })
    }

    pub(super) fn bounds(
        &mut self,
        run: &Run,
        at: usize,
        goal: Goal,
        target: Option<usize>,
        look: bool,
        laden: bool,
    ) -> Option<Bound> {
        let mate = &self.mates[at];
        let hold = matches!(mate.order, Order::Hold(_)) && goal.pad == Some(mate.slot);
        let here = mate.at();
        let distance = apart(here, goal.at);
        let existing = mate.mind.bound;
        let current = if laden || !hold && (goal.bent || distance > LEASH) {
            // Rescue, boarding, extraction, regroup and perimeter recovery are time critical.
            None
        } else if !look {
            existing
        } else if let Some(escape) = self.dodge(run, at) {
            Some(escape)
        } else if matches!(run.operation.as_deref(), Some(Operation::Conquest(fight))
            if fight.incoming(Side::Ours, here).is_none() && fight.incoming(Side::Ours, goal.at).is_some())
        {
            // Wait outside an enemy battery's marked area while it still covers the post.
            Some(Bound { to: here, until: run.t + super::LOOKS + crate::tick::DT, why: Purpose::Dodge })
        } else {
            let foe = target.map(|id| &run.host[id]);
            let pressed = foe.is_some_and(|foe| apart(here, [foe.x, foe.z]) < BACKS);
            existing.filter(|step| step.why == Purpose::Dodge || !pressed && !goal.hurry).or_else(|| {
                if hold || pressed || goal.hurry {
                    return None;
                }
                self.reposition(run, at, goal, foe)
            })
        };
        self.mates[at].mind.bound = current;
        current
    }

    /// No imaginary cover. The whole step must be open, on the ground and clear of friendly bodies.
    fn room_for(&self, run: &Run, at: usize, to @ [x, z]: Place) -> bool {
        let mate = &self.mates[at];
        let Some(land) = &run.land else { return false };
        let free = |other: &Mate| {
            other.slot == mate.slot
                || apart(to, other.at()) > ELBOW
                    && other.mind.bound.is_none_or(|step| step.until <= run.t || apart(to, step.to) > ELBOW)
        };
        land.past(x, z).is_none()
            && land.free(x, z, RADIUS)
            && apart(to, [run.player.x, run.player.z]) > ELBOW
            && self.mates.iter().all(free)
            && land.straight(mate.at(), to, RADIUS)
            && !run.hulled(to, land.height(x, z))
            && !run.crosses_works(mate.at(), to, mate.body.motion.height)
    }

    /// Respect the actual warning area. Only marked strikes or committed attacks can pull a guard off post.
    fn dodge(&self, run: &Run, at: usize) -> Option<Bound> {
        let mate = &self.mates[at];
        let here = mate.at();
        let land = run.land.as_deref()?;

        let hit = |foe: &Enemy, spot: Place, height: f64, pad: f64| {
            foe.volley
                .as_ref()
                .is_some_and(|lane| lane.finish > run.t && lane.warns(spot, pad) && run.guard_reaches(foe, spot))
                || foe.intent.cast.as_ref().is_some_and(|cast| {
                    cast.danger_ends() > run.t && cast.threatens(run, mate.slot, [spot[0], height, spot[1]])
                })
        };
        // Find the live warning at our feet once. Check a fixed number of simultaneous attacks
        // at each proposed exit, never a full scan of the enemy force for each possible step.
        let mut others = [None; 8];
        let mut count = 0;
        let mut danger = None;
        for foe in &run.host {
            if foe.hp <= 0. || foe.volley.is_none() && !foe.committed() {
                continue;
            }
            if danger.is_none() && hit(foe, here, mate.body.motion.height, 0.) {
                danger = Some(foe);
            } else if count < others.len() {
                others[count] = Some(foe);
                count += 1;
            } else if danger.is_some() {
                break;
            }
        }
        let safe = |to: Place| {
            let feet = run.soil(to[0], to[1]);
            !danger.is_some_and(|foe| hit(foe, to, feet, 0.45))
                && !others[..count].iter().flatten().any(|foe| hit(foe, to, feet, 0.45))
        };
        let fight = match run.operation.as_deref() {
            Some(Operation::Conquest(fight)) => Some(fight),
            _ => None,
        };
        let blast = |place| fight.and_then(|battle| battle.incoming(Side::Ours, place));
        let artillery = blast(here);
        if artillery.is_none() && danger.is_none() {
            return None;
        }
        // Finish the planned dodge when it is still safe. Replanning relative to the moving
        // soldier every observation would push the destination farther away each time.
        if let Some(step) = mate.mind.bound
            && step.why == Purpose::Dodge
            && blast(step.to).is_none()
            && safe(step.to)
            && self.room_for(run, at, step.to)
        {
            return Some(step);
        }
        if let Some(circle) = artillery
            && let Some(to) = Conquest::escape_blast(run, land, here, mate.slot, circle)
            && safe(to)
            && self.room_for(run, at, to)
        {
            return Some(Bound { to, until: run.t + 0.55, why: Purpose::Dodge });
        }
        let foe = danger?;
        let until = foe
            .volley
            .as_ref()
            .filter(|hit| hit.finish > run.t)
            .map(|hit| hit.finish)
            .or_else(|| foe.intent.cast.as_ref().map(|cast| cast.danger_ends()))?;
        let toward = libm::atan2(foe.x - here[0], foe.z - here[1]);
        let side = if mate.slot.is_multiple_of(2) { 1. } else { -1. };
        let quarter = core::f64::consts::FRAC_PI_4;
        for turn in [2., -2., 4., 3., -3., 1., -1., 0.] {
            let angle = toward + turn * side * quarter;
            let (east, south) = (libm::sin(angle), libm::cos(angle));
            for length in [2.6, 4.2] {
                let to = [here[0] + east * length, here[1] + south * length];
                if blast(to).is_none() && safe(to) && self.room_for(run, at, to) {
                    return Some(Bound { to, until: until + 0.1, why: Purpose::Dodge });
                }
            }
        }
        None
    }

    /// During a reload or field treatment, get a wall between the soldier and the shooter. Otherwise
    /// leave the commander's line, or take a second angle on the only enemy a friend screens.
    fn reposition(&self, run: &Run, at: usize, goal: Goal, foe: Option<&Enemy>) -> Option<Bound> {
        let mate = &self.mates[at];
        let here = mate.at();
        let point = foe.and_then(|foe| self.mark(run, at, foe)).map(|(aim, _)| aim);
        let safe = |to: Place| {
            apart(to, goal.at) < LEASH
                && !mate.screens(run, to)
                && !matches!(run.operation.as_deref(), Some(Operation::Conquest(fight)) if fight.incoming(Side::Ours, to).is_some())
                && self.room_for(run, at, to)
        };
        if let (Some(foe), Some(aim)) = (foe, point)
            && (mate.mind.mending.is_some() || mate.action == Action::Reload || mate.hurt > 0. && mate.body.hp < 45.)
            && (foe.rifle.is_some() || foe.flicker.is_some())
        {
            let spots = Conquest::walls(run.land.as_deref()?, here, [foe.x, foe.z]);
            // A rifle can peek around either corner. For a reload also try the wall's protected centre.
            let centres = spots.chunks_exact(3).filter_map(|face| {
                let (a, b) = (face[1]?, face[2]?);
                Some([(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5])
            });
            for to @ [x, z] in centres.chain(spots.into_iter().flatten()) {
                let gap = apart(here, to);
                if (0.45..=4.8).contains(&gap) && safe(to) && !self.sight(run, at, [x, run.soil(x, z) + 1.1, z], aim) {
                    return Some(Bound { to, until: run.t + 1.6, why: Purpose::Cover });
                }
            }
        }
        let screens = self.down.is_none() && mate.screens(run, here);
        if !screens && point.is_none_or(|aim| self.clear(run, at, aim)) {
            return None;
        }
        let yaw = if let Some(aim) = point.filter(|_| !screens) {
            libm::atan2(aim[0] - here[0], here[1] - aim[2])
        } else {
            run.player.yaw
        };
        let sign = if mate.slot.is_multiple_of(2) { 1. } else { -1. };
        let (east, south) = (libm::cos(yaw) * sign, libm::sin(yaw) * sign);
        for step in [1.7, -1.7, 3., -3.] {
            let to @ [x, z] = [here[0] + east * step, here[1] + south * step];
            if !safe(to) {
                continue;
            }
            let eye = [x, run.soil(x, z) + 1.61, z];
            if point.is_none_or(|aim| self.sight(run, at, eye, aim) && self.clear_from(run, at, eye, aim)) {
                return Some(Bound { to, until: run.t + 0.95, why: Purpose::Sidestep });
            }
        }
        None
    }
}
