//! An escort takes a wounded soldier out of the firing line. Both still exist in the army, can be
//! hit and count against its limits. The squad's own downed soldiers take priority over an escort.
use super::{Conquest, Run, Side, apart};
use crate::parts::{Enemy, Status};

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Escort {
    pub(super) helper: u32,
    pub(super) patient: u32,
    pub(super) side: Side,
    until: f64,
    direction: [f64; 2],
}

impl Conquest {
    pub(in crate::conquest) fn assisted(&self, id: u32) -> bool {
        self.theater.rescues.iter().flatten().any(|soldier| soldier.helper == id || soldier.patient == id)
    }

    fn attend(&self, run: &Run, side: Side) -> Option<Escort> {
        let free = |soldier: &&Enemy| {
            soldier.climb.is_none()
                && soldier.march.is_some_and(|march| !march.tends())
                && !self.crew_busy(soldier.id)
                && soldier.rifle.is_some_and(|rifle| rifle.suppressed <= 0.)
        };
        let pair = self
            .soldiers(run, side)
            .filter(free)
            .filter(|soldier| soldier.fallout.limping() || soldier.hp <= 0.32 * soldier.full)
            .find_map(|patient| {
                let at = [patient.x, patient.z];
                let helper = self.soldiers(run, side).filter(free).find(|other| {
                    let gap = apart(at, [other.x, other.z]);
                    other.hp > 0.55 * other.full
                        && !other.fallout.limping()
                        && (0.5..1.7).contains(&gap)
                        && (other.lift - patient.lift).abs() < 0.45
                        && Self::sight_past(
                            run,
                            [patient.x, patient.lift + 1., patient.z],
                            [other.x, other.lift + 1., other.z],
                            None,
                        )
                })?;
                Some((helper, patient))
            })?;
        let (helper, patient) = pair;
        let at = [helper.x, helper.z];
        let rear = self
            .posts
            .iter()
            .enumerate()
            .filter(|(i, _)| self.secure(side, *i))
            .min_by(|(_, a), (_, b)| apart(a.at, at).total_cmp(&apart(b.at, at)))?
            .1
            .at;
        let gap = apart(rear, at);
        if gap < 9. {
            return None;
        }
        Some(Escort {
            helper: helper.id,
            patient: patient.id,
            side,
            until: self.t + 5.,
            direction: [(rear[0] - at[0]) / gap, (rear[1] - at[1]) / gap],
        })
    }

    pub(super) fn escorts(&mut self, run: &mut Run, dt: f64) {
        let Some(land) = run.land.as_ref() else { return };
        for side in Side::BOTH {
            let n = side as usize;
            if self.theater.rescues[n].is_none() && self.t >= self.theater.next_help[n] {
                self.theater.rescues[n] = self.attend(run, side);
                self.theater.next_help[n] = self.t + if self.theater.rescues[n].is_some() { 22. } else { 1. };
            }
            let Some(order) = self.theater.rescues[n].take() else { continue };
            let all = if side == Side::Ours { &self.friends } else { &run.host };
            let ready = |id| {
                all.iter().find(|soldier| {
                    soldier.id == id
                        && soldier.hp > 0.
                        && soldier.hurt <= 0.
                        && soldier.climb.is_none()
                        && soldier.march.is_some_and(|march| !march.tends())
                        && !self.crew_busy(id)
                })
            };
            let (Some(helper), Some(patient)) = (ready(order.helper), ready(order.patient)) else { continue };
            let [dx, dz] = order.direction;
            let can = |soldier: &Enemy, x: f64, z: f64| {
                let (x, z) = land.walk([soldier.x, soldier.z], x, z, soldier.lift);
                let foot = land.floor_by(x, z, soldier.lift);
                ((foot - soldier.lift).abs() < 0.38
                    && Self::off_hulls(run, [x, z])
                    && self.lane_hazard([soldier.x, soldier.z], [x, z]).is_none())
                .then_some([x, foot, z])
            };
            let Some(lead) = can(helper, helper.x + dx * dt * 1.8, helper.z + dz * dt * 1.8) else { continue };
            let trail = [lead[0] - dx * 0.85, lead[2] - dz * 0.85];
            let fraction =
                crate::maths::min(1., dt * 2.4 / crate::maths::max(apart([patient.x, patient.z], trail), 0.01));
            let Some(next) = can(
                patient,
                patient.x + (trail[0] - patient.x) * fraction,
                patient.z + (trail[1] - patient.z) * fraction,
            ) else {
                continue;
            };
            if apart([lead[0], lead[2]], [next[0], next[2]]) > 1.8 {
                continue;
            }
            let all = if side == Side::Ours { &mut self.friends } else { &mut run.host };
            for (id, [x, y, z]) in [(order.helper, lead), (order.patient, next)] {
                if let Some(soldier) = all.iter_mut().find(|soldier| soldier.id == id) {
                    (soldier.x, soldier.lift, soldier.z) = (x, y, z);
                    soldier.status = Status::Walk;
                    soldier.cool = crate::maths::max(soldier.cool, 0.2);
                    if let Some(gun) = &mut soldier.rifle {
                        gun.facing = libm::atan2(dx, -dz);
                    }
                }
            }
            if self.t < order.until {
                self.theater.rescues[n] = Some(order);
            }
        }
    }
}
