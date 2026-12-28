//! Hearing and sight are sampled before any pack receives an order.
use super::{Entry, Point, gap};
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

#[derive(Clone, Copy)]
struct Report {
    party: u32,
    slot: u32,
    at: Point,
    from: Point,
    alone: bool,
}

impl Run {
    /// Check all four bodies on a shared beat. Apply reports only after all
    /// scouts have looked, so one tick can't propagate sight through a chain.
    pub(crate) fn hear_shift(&mut self) {
        let noises = self.noises();
        let Some(land) = self.land.as_deref() else { return };
        if !self.host.iter().any(|foe| {
            foe.hp > 0.
                && foe.t >= 0.
                && foe.spoor.is_some_and(|trail| trail.next <= foe.t || !noises.is_empty() || foe.hurt > 0.)
        }) {
            return;
        }
        let bodies = self.afoot();
        // Isolation affects the choice between confirmed sightings only. It
        // cannot extend detection range or turn a noise into live tracking.
        let alone: Vec<_> = bodies
            .iter()
            .map(|&(slot, at)| {
                bodies.len() > 1 && bodies.iter().all(|&(peer, other)| peer == slot || gap(at, other) >= 8.)
            })
            .collect();
        let mut seen = Vec::new();
        let mut calls = Vec::new();
        for foe in &self.host {
            let Some(track) = foe.spoor.filter(|_| foe.hp > 0. && foe.t >= 0.) else { continue };
            let from = [foe.x, foe.lift, foe.z];
            let eye = [foe.x, foe.lift + foe.size() * 0.75, foe.z];
            let sleeps = track.sleeping();
            let range = if sleeps {
                4.35
            } else if track.target.is_some() {
                32.
            } else {
                23.
            };
            if track.next > foe.t && foe.hurt <= 0. || track.order > foe.t {
                continue;
            }
            for (&(slot, look), &alone) in bodies.iter().zip(&alone) {
                let distance = gap(eye, look);
                let body = self.body(slot).unwrap_or(&self.player);
                let range = if body.motion.low { range * 0.57 } else { range };
                if distance >= range || !land.sees(&self.damage, eye, look) {
                    continue;
                }
                let at = [look[0], body.motion.height, look[2]];
                seen.push(Report { party: track.party, slot, at, from, alone });
            }
        }
        // A moving boot nearby carries through a thin partition. Crouching
        // shortens this radius and cannot make an unseen ally a live mark.
        let feet: Vec<_> = bodies
            .iter()
            .filter_map(|&(slot, _)| {
                let body = self.body(slot).unwrap_or(&self.player);
                (body.vx * body.vx + body.vz * body.vz > 0.16)
                    .then_some(([body.x, body.motion.height, body.z], if body.motion.low { 1.9 } else { 5.5 }))
            })
            .collect();
        let mut awake = None;
        for foe in &mut self.host {
            let Some(mut trail) = foe.spoor.filter(|_| foe.hp > 0. && foe.t >= 0.) else { continue };
            let from = [foe.x, foe.lift, foe.z];
            let mut report = None;
            if trail.order > foe.t {
                if bodies.iter().any(|(slot, _)| trail.target == Some(*slot)) {
                    trail.next = foe.t + 0.08;
                    foe.spoor = Some(trail);
                    continue;
                }
                trail.order = 0.;
                trail.target = None;
            }
            if trail.next <= foe.t || foe.hurt > 0. {
                trail.next = foe.t + 0.18 - 0.012 * f64::from(trail.level);
                let rank = |hit: &Report| {
                    let distance = gap(hit.at, from);
                    let reach = if hit.alone && distance >= 3.5 && (foe.id == trail.party || foe.kind == Kind::Skitter)
                    {
                        [1., 1., 0.86, 0.72, 0.59][usize::from(trail.level)]
                    } else {
                        1.
                    };
                    if distance < 3.5 { distance } else { 3.5 + (distance - 3.5) * reach }
                };
                let sight = seen
                    .iter()
                    .filter(|hit| hit.party == trail.party && gap(hit.from, from) < 15. + f64::from(trail.level))
                    .min_by(|a, b| rank(a).total_cmp(&rank(b)));
                if let Some(hit) = sight {
                    report = Some((hit.at, Some(hit.slot)));
                } else if trail.target.is_some() && foe.t > trail.until {
                    trail.target = None;
                    trail.until = foe.t + 6. + 0.85 * f64::from(trail.level);
                }
            }
            if report.is_none() && trail.target.is_none() {
                let sound = noises
                    .iter()
                    .filter(|&&(point, reach)| gap(from, point) < reach * 0.62)
                    .min_by(|(a, _), (b, _)| gap(*a, from).total_cmp(&gap(*b, from)));
                let sound = sound.or_else(|| {
                    feet.iter().find(|&&(point, reach)| (point[1] - foe.lift).abs() < 1.45 && gap(point, from) < reach)
                });
                if let Some(&(point, _)) = sound {
                    report = Some((point, None));
                } else if foe.hurt > 0. && trail.entry == Entry::Dormant {
                    // A silent injury can wake it without giving away the attacker's position.
                    report = Some((trail.goal, None));
                }
            }
            if let Some((point, slot)) = report
                && trail.report(foe, point, slot, false)
                && awake != Some(trail.party)
            {
                awake = Some(trail.party);
                calls.push([foe.x, foe.z]);
            }
            foe.spoor = Some(trail);
        }
        for [x, z] in calls {
            self.sound_at("husk", x, z);
        }
    }

    /// Pulse on a confirmed lock only. The Tyrant can rally two, then three or
    /// four nearby allies as sockets break. A creature already mid-swing holds its attack.
    pub(crate) fn direct_escorts(&mut self, foe: &Enemy, goal: [f64; 2]) {
        let Some((slot, at)) = self.afoot().into_iter().find(|(_, at)| [at[0], at[2]] == goal) else { return };
        let Some(land) = self.land.as_ref() else { return };
        let from = [foe.x, foe.lift + 1.3, foe.z];
        let zone = foe.spoor.and_then(super::Spoor::territory);
        let mut left = 2 + foe.mask.count_ones();
        for peer in &mut self.host {
            if left == 0 {
                break;
            }
            if peer.hp <= 0.
                || peer.t < 0.
                || peer.kind == Kind::Bulwark
                || peer.status == Status::Attack
                || peer.flicker.as_ref().is_some_and(crate::flicker::Flicker::busy)
            {
                continue;
            }
            let Some(mut trail) = peer.spoor else { continue };
            let to = [peer.x, peer.lift + 0.7, peer.z];
            let within = zone.is_some_and(|([x, z], radius)| gap([x, to[1], z], to) <= radius);
            if gap(from, to) > if within { 24. } else { 19. } || !land.sees(&self.damage, from, to) {
                continue;
            }
            trail.report(peer, [at[0], at[1] - 1.6, at[2]], Some(slot), true);
            if within {
                trail.order += 0.54;
                trail.until = trail.order;
            }
            peer.spoor = Some(trail);
            left -= 1;
        }
        if left < 2 + foe.mask.count_ones() {
            self.sound_at("roar", foe.x, foe.z);
        }
    }
}
