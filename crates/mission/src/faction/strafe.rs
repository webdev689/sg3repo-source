//! The rotary barrels fire half a beat apart. Each target receives a unique
//! impact clock from the same sixty beats drawn by the fighter in strike.ts.

use crate::maths::hypot;
use crate::parts::Enemy;
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec;

const SHOTS: usize = 60;
const RATE: f64 = 10.4;

// Three Panthers halt on the service road outside the fence. Their positions
// match platform/panthers.ts. They consume real rounds, never soldier kills.
const PANTHERS: [(usize, [f64; 2]); 3] = [(0, [0., -147.]), (7, [-10., -149.]), (14, [10., -149.])];

fn landing(slot: usize) -> f64 {
    // The shot lands 0.64 of one cycle after release. The first barrel
    // leads the other by half a cycle and therefore starts at 0.14.
    1.55 + (slot as f64 * 0.5 + 0.14) / RATE
}

fn regular(slot: usize) -> [f64; 2] {
    let i = (slot / 2) as f64;
    let side = if slot.is_multiple_of(2) { 1. } else { -1. };
    [11.3 * libm::sin(i * 0.29) + side * 1.21, -120. + i * 0.53 + libm::sin(i * 2.97) * 1.45]
}

fn point(foe: &Enemy) -> [f64; 2] {
    // Most rounds detonate alongside a runner. A direct hit and a close
    // concussion use different casualty animations.
    let side = if foe.x > 0. { -1. } else { 1. };
    [foe.x + side * if foe.id.is_multiple_of(3) { 0.3 } else { 2.35 }, foe.z]
}

impl Run {
    pub(crate) fn assign_fletcher(&mut self) {
        self.fletcher = vec![None; SHOTS];
        for (slot, target) in PANTHERS {
            self.fletcher[slot] = Some(target);
        }
        for foe in self.host.iter_mut().filter(|foe| foe.hp > 0.) {
            let mut score = f64::INFINITY;
            let mut best = None;
            for slot in 0..SHOTS {
                if self.fletcher[slot].is_some() {
                    continue;
                }
                let [x, z] = regular(slot);
                let range = (x - foe.x) * (x - foe.x) + (z - foe.z) * (z - foe.z);
                if range < score {
                    best = Some(slot);
                    score = range;
                }
            }
            // Never aim the same round twice. In a crowd larger than the rounds, the rest fall to the nearest one's
            // blast.
            if best.is_none() {
                let gap = |at: [f64; 2]| hypot(&[at[0] - foe.x, at[1] - foe.z]);
                foe.kill_at = (0..SHOTS)
                    .filter(|slot| PANTHERS.iter().all(|(taken, _)| taken != slot))
                    .filter_map(|slot| self.fletcher[slot].map(|at| (slot, gap(at))))
                    .min_by(|(_, a), (_, b)| a.total_cmp(b))
                    .map(|(slot, _)| landing(slot));
                continue;
            }
            foe.kill_at = best.map(landing);
            if let Some(slot) = best {
                self.fletcher[slot] = Some(point(foe));
            }
        }
    }

    pub(crate) fn advance_fletcher(&mut self, t: f64) {
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            let Some(at) = foe.kill_at.filter(|_| foe.hp > 0.) else { continue };
            let slot = libm::round(((at - 1.55) * RATE - 0.14) * 2.) as usize;
            // Track a moving rifleman until muzzle release. The scar must not
            // slide after impact, including when that body rotates out of the pool.
            let owner = !self.host[..index].iter().any(|other| other.kill_at == foe.kill_at);
            if t < at - 0.64 / RATE && owner {
                self.fletcher[slot] = Some(point(foe));
            } else if t >= at {
                let (x, z) = (foe.x, foe.z);
                let [ground_x, ground_z] = self.fletcher[slot].unwrap_or([x, z]);
                if foe.kind == Kind::Soldier {
                    self.blast_soldier(index, hypot(&[ground_x - x, ground_z - z]), crate::casualty::Blast::Fletcher);
                } else {
                    self.fell(index);
                }
                self.burst([ground_x, 0.4, ground_z], "#ffb054", 12, 4.);
                self.shake = 0.16;
            }
        }
    }
}
