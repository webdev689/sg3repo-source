//! Cover the soldier whose hands are occupied and answer a marked threat. Sort a bounded shortlist
//! on the staggered observation clock. A mark only chooses among targets the shooter can see.

use super::{FROM_THE_ROOF, LOOKS_FOR, SEES, STRETCH, Squad, apart, chest, comes};
use crate::conquest::Conquest;
use crate::foes::siege::Quarry;
use crate::maths::{hypot, min};
use crate::operation::Operation;
use crate::parts::{Action, Status};
use crate::run::Run;
use crate::soldier::{Role, Style};
use crate::tables::Kind;

impl Squad {
    /// A roof gun sees past its own hull. A soldier on foot sees neither through it nor through a wreck.
    pub(in crate::squad) fn sight(&self, run: &Run, at: usize, eye: [f64; 3], point: [f64; 3]) -> bool {
        let seat = self.mates[at].seat.map(|seat| seat.car);
        let line = core::array::from_fn(|i| point[i] - eye[i]);
        Conquest::sight_past(run, eye, point, seat)
            && !run.smoke_between(eye, point)
            && run.barrier_hit(eye, line, 1.).is_none()
            && run.damage.nearest(eye, line, 1.).is_none()
    }

    /// Lower scores get first look. A vulnerable friend under attack or a close rush takes precedence
    /// over a mark. An ordinary firefight can split across several targets, a marked one should not.
    pub(in crate::squad) fn pick(&self, run: &Run, at: usize) -> Option<usize> {
        let mate = &self.mates[at];
        let hot = run.t < self.hot;
        let hunts = match run.operation.as_deref() {
            Some(Operation::Sortie(sortie)) if self.hands_of(mate).is_some() => Some(sortie),
            _ => None,
        };
        let roof = mate.seat.is_some();
        let reach = if roof { FROM_THE_ROOF } else { mate.kit.reach() };
        let sees = if roof { FROM_THE_ROOF } else { SEES };
        let focus = mate.focus.filter(|&(_, until)| run.t < until).map(|(id, _)| id);
        let guard: [_; 4] = core::array::from_fn(|index| {
            let pad = index as u32;
            let helping =
                self.carries(pad) || self.busy(pad) || self.mate(pad).is_some_and(|other| other.errand.is_some());
            helping.then(|| self.place(run, pad)).flatten()
        });
        let mut likely = [(f64::INFINITY, None); LOOKS_FOR];
        // A mob behind the same wall must not monopolise every sight test. Keep one backup
        // per direction, plus the current target so a clear firing lane cannot be crowded out.
        let mut alternatives = [(f64::INFINITY, None); 5];
        for (index, foe) in run.host.iter().enumerate() {
            let marked = focus == Some(foe.id);
            // Nests the mission wants gone are an AI commander's to start on, and no others.
            let condemned = || foe.kind == Kind::Nest && hunts.is_some_and(|sortie| sortie.condemned([foe.x, foe.z]));
            if !super::exposed(foe) || !marked && !hot && !comes(foe) && !condemned() {
                continue;
            }
            let spot = [foe.x, foe.z];
            let (dx, dz) = (foe.x - mate.body.x, foe.z - mate.body.z);
            let limit = if marked { FROM_THE_ROOF } else { sees };
            let range = min(limit, reach * STRETCH);
            if dx * dx + dz * dz > range * range {
                continue;
            }
            let far = hypot(&[dx, dz, mate.body.motion.height - run.soles(foe)]);
            if far > limit {
                continue;
            }
            let attack = foe.status == Status::Attack
                || foe.wind
                || foe.committed()
                || foe.flicker.as_ref().is_some_and(crate::flicker::Flicker::locked);
            let victim = foe.special_prey().unwrap_or(foe.prey);
            let closing = foe.after == Quarry::Player && foe.kind != Kind::Nest;
            let covers = guard
                .get(victim as usize)
                .copied()
                .flatten()
                .is_some_and(|friend| closing && (attack || apart(spot, friend) < 5.));
            let rush = closing && (far < 3.4 || attack && victim == mate.slot && far < 6.);
            let priority = if rush || covers {
                0.
            } else if marked {
                1.
            } else {
                2.
            };
            let shared = self
                .mates
                .iter()
                .filter(|other| {
                    other.slot != mate.slot
                        && other.up()
                        && other.mind.target == Some(foe.id)
                        && other.action != Action::Reload
                        && other.errand.is_none()
                })
                .count();
            let objective = attack && matches!(foe.after, Quarry::Core | Quarry::Gate(_));
            let wounded = foe.hp < foe.full * 0.3;
            let urgency = if objective {
                0.25
            } else if attack {
                0.49
            } else {
                1.
            };
            let exposed = if foe.kind == Kind::Nest {
                2.5
            } else if wounded {
                0.78
            } else {
                1.
            };
            let engaged = if mate.mind.target == Some(foe.id) { 0.65 } else { 1. };
            let supporting = 1. + shared as f64 * if wounded { 0.95 } else { 0.42 };
            let weight = far * urgency * exposed * engaged * supporting * if far > reach { 1.6 } else { 1. };
            // Specialties break ties within a priority class. A threatened helper always outranks a routine mark.
            let bias = match mate.soldier.role {
                Some(Role::Engineer) if matches!(foe.after, Quarry::Core | Quarry::Gate(_)) => 0.4,
                Some(Role::Medic) if closing && victim == self.me => 0.5,
                Some(Role::Scout) if foe.flicker.is_some() || attack && far > 14. => 0.55,
                Some(Role::Gunner) if closing && shared == 0 => 0.65,
                _ => 1.,
            };
            // Learned priorities never promote a target past a mark or urgent rescue.
            let lesson = mate.soldier.tactics.map_or(1., |orders| {
                let preference = match orders.style {
                    Style::Guard if closing && victim == self.me => 0.48,
                    Style::Support if closing && victim != mate.slot => 0.52,
                    Style::Flank if shared == 0 && (foe.flicker.is_some() || far > 10.) => 0.60,
                    Style::Press if objective || wounded => 0.56,
                    _ => 1.,
                };
                let concentrate = if shared > 0 || wounded { 1.25 - f64::from(orders.focus) * 0.005 } else { 1. };
                let target = if orders.priority != 0 && orders.priority == foe.contact_class() { 0.84 } else { 1. };
                preference * concentrate * target
            });
            let score = priority * 100. + min(99., weight * bias * lesson);
            let direction = if dx.abs() > dz.abs() { usize::from(dx > 0.) } else { 2 + usize::from(dz > 0.) };
            if mate.mind.target == Some(foe.id) {
                alternatives[4] = (score, Some(index));
            } else if score < alternatives[direction].0 {
                alternatives[direction] = (score, Some(index));
            }
            if let Some(n) = likely.iter().position(|&(old, _)| score < old) {
                likely[n..].rotate_right(1);
                likely[n] = (score, Some(index));
            }
        }
        // Keep the best screened target for a step sideways only if there is no clear shot elsewhere.
        let mut screened = None;
        alternatives.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        let extra = alternatives.into_iter().filter(|candidate| !likely.contains(candidate));
        for index in likely.into_iter().chain(extra).filter_map(|(_, index)| index) {
            let foe = &run.host[index];
            if foe.kind == Kind::Bulwark {
                if self.mark(run, at, foe).is_some() {
                    return Some(index);
                }
                continue;
            }
            let point = chest(run, foe);
            if !self.sight(run, at, mate.eye(), point) {
                continue;
            }
            if self.clear(run, at, point) {
                return Some(index);
            }
            screened.get_or_insert(index);
        }
        screened
    }
}
