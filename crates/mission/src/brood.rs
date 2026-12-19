//! The Bulwark's brood (Lattice Bulwark v3.3): `clearBrood`, `roost`, `callBrood`, `tendBrood` and `severBrood`.
//! At its first slam or shoulder break it seeds pods in the deck, a second pair once its chest is open; a pod the
//! player does not shoot hatches a Skitterling. A long normal fight permits a final brood after
//! the fourth slam. Its death takes all three waves with it.

use crate::maths::{clamp, hypot, max};
use crate::parts::{Pod, Stain, Status};
use crate::run::Run;
use crate::tables::{Kind, Step};
use core::f64::consts::PI;

/// The widest ring `roost` searches, metres.
#[allow(clippy::approx_constant, reason = "a distance that only looks like a turn")]
const WIDEST: f64 = 6.28;

/// Where a pod rises and the root it grows from.
struct Site {
    x: f64,
    z: f64,
    from_x: f64,
    from_z: f64,
}

impl Run {
    /// `clearBrood()`: a new encounter, with no pods and nothing counted.
    pub(crate) fn clear_brood(&mut self) {
        self.brood.clear();
        self.brood_calls = 0;
        self.brood_kills = 0;
        self.pods_broken = 0;
        self.seeded_at = None;
    }

    /// `roost(b, side, second)`: where a pod of the Bulwark at `(bx, bz)` rises on `side`, fanned towards the player
    /// as the call is made, or on the nearest free arc beside a wall or an earlier pod.
    fn roost(&self, (bx, bz): (f64, f64), side: f64, second: bool) -> Option<Site> {
        let me = self.player;
        let (dx, dz) = (me.x - bx, me.z - bz);
        let dist = hypot(&[dx, dz]);
        let (ahead_x, ahead_z) = if dist > 0.001 { (dx / dist, dz / dist) } else { (0.0, 1.0) };
        let forward = clamp(dist * if second { 0.34 } else { 0.26 }, 0.72, 4.85);
        let beside = side * if second { 3.87 } else { 3.22 };
        let mut pick = None;
        let mut best = f64::INFINITY;
        for radius in [hypot(&[forward, beside]), 4.24, 5.6, 3.54, WIDEST] {
            for j in 0..32 {
                let theta = libm::atan2(beside, forward) + f64::from(j) * PI / 16.0;
                let (along, across) = (radius * libm::cos(theta), radius * libm::sin(theta));
                let (x, z) = (bx + along * ahead_x + across * ahead_z, bz + along * ahead_z - across * ahead_x);
                if x.abs() > 6.64 || !(-78.28..=-53.91).contains(&z) || self.near(x, z) < 3.55 {
                    continue;
                }
                if self.brood.iter().any(|pod| hypot(&[pod.x - x, pod.z - z]) < 1.85) {
                    continue;
                }
                let hatched = |foe: &&crate::parts::Enemy| foe.brood_id.is_some() && foe.hp > 0.0;
                if self.host.iter().filter(hatched).any(|foe| hypot(&[foe.x - x, foe.z - z]) < 1.45) {
                    continue;
                }
                let (ahead, aside) = (along - forward, across - beside);
                let cost = ahead * ahead + aside * aside + max(0.0, 2.48 - across.abs()) * 5.0;
                if cost < best {
                    best = cost;
                    pick = Some((x, z));
                }
            }
        }
        let (x, z) = pick?;
        let yaw = me.yaw;
        Some(Site { x, z, from_x: bx + side * 1.31 * libm::cos(yaw), from_z: bz + side * 1.31 * libm::sin(yaw) })
    }

    /// `callBrood(b)` for the Bulwark at the head of the host: up to two pods, as many as the cap leaves room for.
    fn call_brood(&mut self) {
        let boss = &self.host[0];
        let second = self.brood_calls > 0;
        if boss.hp <= 0.0 || self.step != Step::Boss || self.brood_calls >= if self.options.story { 2 } else { 3 } {
            return;
        }
        let (at, first_break) = ((boss.x, boss.z), boss.first_break);
        let living = self.host.iter().filter(|foe| foe.brood_id.is_some() && foe.hp > 0.0).count();
        let pending = self.brood.iter().filter(|pod| pod.hatched.is_none() && pod.cancelled.is_none()).count();
        let cap: usize = if self.options.story {
            2
        } else if self.brood_calls == 2 {
            5
        } else {
            3
        };
        let count = cap.saturating_sub(living + pending).min(2);
        let first = if first_break == Some(1) { 1.0 } else { -1.0 } * if second { -1.0 } else { 1.0 };
        let mut batch = 0;
        for i in 0..count {
            let Some(site) = self.roost(at, if i == 0 { first } else { -first }, second) else { continue };
            let story = if self.options.story { 0.48 } else { 0.0 };
            let delay = (if second { 1.45 } else { 1.25 }) + story + 0.38 * f64::from(batch);
            #[allow(clippy::cast_possible_truncation, reason = "at most six pods an encounter")]
            let id = self.brood.len() as u32 + 1;
            self.brood.push(Pod {
                id,
                x: site.x,
                z: site.z,
                from_x: site.from_x,
                from_z: site.from_z,
                born: self.t,
                hatch: self.t + delay,
                hatched: None,
                cancelled: None,
                shot: false,
            });
            batch += 1;
        }
        if batch == 0 {
            return;
        }
        self.brood_calls += 1;
        self.seeded_at.get_or_insert(self.t);
        let lead = self.brood[self.brood.len() - batch as usize];
        self.panned("bwSeed", self.pan(lead.x, lead.z) * 0.59);
        self.events.push(crate::events::Event::Announce {
            text: "Skitterlings in the floor. Shoot the pods before they hatch.".into(),
        });
    }

    /// `tendBrood()`: the calls the Bulwark has earned, then each pod whose time has come hatching a Skitterling.
    pub(crate) fn tend_brood(&mut self) {
        let Some(boss) = self.host.first().filter(|foe| foe.kind == Kind::Bulwark && foe.hp > 0.0) else { return };
        if self.brood_calls == 0 && (boss.first_break.is_some() || boss.dealt) {
            self.call_brood();
        }
        let open = self.host[0].mask == 3;
        if self.brood_calls == 1 && open && self.seeded_at.is_some_and(|at| self.t - at >= 4.5) {
            self.call_brood();
        }
        if !self.options.story
            && self.brood_calls == 2
            && self.host[0].round >= 4
            && self.host[0].status == crate::parts::Status::Attack
            && self.host[0].dealt
            && self.seeded_at.is_some_and(|at| self.t - at > 10.0)
        {
            self.call_brood();
        }
        for k in 0..self.brood.len() {
            let pod = self.brood[k];
            if pod.cancelled.is_some() || pod.hatched.is_some() || self.t + 1e-8 < pod.hatch {
                continue;
            }
            self.brood[k].hatched = Some(self.t);
            let index = self.spawn(Kind::Skitter, pod.x, pod.z, 0.0);
            let hatchling = &mut self.host[index];
            hatchling.brood_id = Some(pod.id);
            hatchling.appearance = 0.0;
            hatchling.cool = if self.options.story { 1.25 } else { 0.89 };
            let (x, z) = (hatchling.x, hatchling.z);
            self.panned("bwHatch", self.pan(pod.x, pod.z));
            self.stain(x, z, Stain::Ichor, 0.55);
        }
    }

    /// `severBrood()`: the Bulwark's death cancels its pods and kills its hatchlings, none of them the player's kill.
    pub(crate) fn sever_brood(&mut self) {
        let t = self.t;
        for pod in self.brood.iter_mut().filter(|pod| pod.hatched.is_none() && pod.cancelled.is_none()) {
            pod.cancelled = Some(t);
        }
        for index in 0..self.host.len() {
            let foe = &mut self.host[index];
            if foe.brood_id.is_none() || foe.hp <= 0.0 {
                continue;
            }
            // Their last movement is a death, never another bite.
            foe.status = Status::Death;
            foe.hp = 0.0;
            foe.age = 0.0;
            foe.dealt = true;
            foe.severed = true;
            let (x, z) = (foe.x, foe.z);
            self.stain(x, z, Stain::Ichor, 0.84);
            self.burst([x, 0.38, z], "#b63238", 11, 2.35);
        }
    }
}
