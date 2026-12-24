//! The patrol exists before the player leaves the wreck. Relays call in flankers
//! from outside their circle. The last section crosses Fletcher's approach together.

use super::movement::{RADIUS, SPACING};
use crate::parts::{Enemy, Status};
use crate::rank::recruit;
use crate::run::Run;
use crate::tables::Kind;

// A short lead keeps the first pair off the public frame until their gate is
// checked, even when an objective command arrives between simulation ticks.
const LEAD: f64 = 0.005;

impl Run {
    pub(crate) fn perimeter(&mut self) {
        for (i, (x, z)) in [
            (-10.6, -113.),
            (5.4, -117.),
            (-3.3, -119.),
            (-20., -116.5),
            (17., -124.),
            (8., -120.),
            (15.2, -122.5),
            (22.2, -116.),
            (-18.5, -126.),
            (2., -125.8),
            (-13.4, -121.6),
            (11.6, -127.2),
            (-6.8, -124.2),
            (-24.6, -121.),
            (20.4, -128.2),
            (-9.6, -128.6),
        ]
        .into_iter()
        .enumerate()
        {
            // The injured player has just regained control and Venn is calling out the rifles.
            let (class, rank) = recruit(i as u32, 0);
            let index = self.enlist(class, rank, x, z, 0.);
            self.host[index].status = Status::Idle;
            self.host[index].cool = 2.85 + f64::from(i as u8) * 0.21;
        }
    }

    pub(crate) fn relay_guard(&mut self, side: f64) {
        // The closest two approaches are on opposite ends of the relay.
        // A player reaching it along the fence must never see a soldier appear at their feet.
        let sign = if self.player.z < -115. { 1. } else { -1. };
        let press = if self.route.alerted == [true; 2] { 2 } else { 1 };
        // Two files of six, the second hard on the heels of the first.
        for i in 0..12_u8 {
            let (offset, depth) =
                [(2., 21.), (10., 24.), (4., 23.), (18., 25.), (7., 25.), (14., 22.)][usize::from(i % 6)];
            let x = (44. - offset) * side;
            let z = -115. + sign * depth;
            let (class, rank) = recruit(i.into(), press);
            let index = self.enlist(class, rank, x, z, LEAD + f64::from(i) * 0.4);
            self.host[index].cool = 0.82 + f64::from(i) * 0.15;
        }
    }

    /// A last file over the far fence, while the player's hands are full.
    pub(crate) fn probe(&mut self) {
        for i in 0..9_u8 {
            let x = [-14., 6., -3., 15., 1., -8., 11., -19., 20.][usize::from(i)];
            let (class, rank) = recruit(i.into(), 1);
            let index = self.enlist(class, rank, x, -138.5 + f64::from(i % 3), LEAD + f64::from(i) * 0.45);
            self.host[index].cool = 1.4 + f64::from(i) * 0.2;
        }
    }

    /// The player can boost across the apron while later pairs are waiting to enter.
    /// Choose their gate on the first visible tick, never after a rifleman has appeared.
    pub(super) fn gate(&self, foe: &mut Enemy) {
        if self.near(foe.x, foe.z) < 16.1 {
            // A blocked flank uses the opposite side. The centre files split apart
            // onto the far shoulders. Both alternatives clear all barricades.
            if foe.x.abs() >= 24. {
                foe.x = -foe.x;
            } else {
                foe.x += if self.player.x < foe.x { 22. } else { -22. };
            }
        }
        // Earlier files can still be crossing this gate. Slide along the same
        // row, trying the outward shoulder first, before the first visible step.
        let free = |x: f64| {
            !self.host.iter().any(|other| {
                let (dx, dz) = (other.x - x, other.z - foe.z);
                other.id != foe.id && other.hp > 0. && other.t >= 0. && dx * dx + dz * dz < SPACING * SPACING
            })
        };
        if free(foe.x) {
            return;
        }
        let outward = if foe.x < self.player.x { -SPACING } else { SPACING };
        let mut shift = outward;
        while shift.abs() < 2. * 43.6 {
            for x in [foe.x + shift, foe.x - shift] {
                if x.abs() <= 43.6 && self.near(x, foe.z) >= 16.1 && !self.apron_blocked(x, foe.z, RADIUS) && free(x) {
                    foe.x = x;
                    return;
                }
            }
            shift += outward;
        }
    }

    pub(crate) fn wave(&mut self, n: u32) {
        // Start beyond effective aim range of the ring. Flankers show on the
        // long front while the middle files cross the last stretch into range.
        // With the perimeter and both relays' guards, 128 in all: as many as one checkpoint numbers for loot.
        let total = [0, 20, 28, 40][n as usize];
        for i in 0..total {
            let flank = n != 3 && i % 3 == 1;
            let side = if i % 2 == 1 { 1. } else { -1. };
            let (x, z) = if flank {
                (side * 33.5, -111.5 - f64::from(i % 5) * 1.8)
            } else if n == 3 {
                ((f64::from((i * 5) % 12) - 5.5) * 2.23, -137.5 - [0., 2.9, -2.9][(i / 12 % 3) as usize])
            } else {
                ((f64::from((i * 5 + 2 * n) % 13) - 6.) * 1.86, -133.5 - f64::from(i * 3 % 5))
            };
            let delay = LEAD + f64::from(i) * [0., 0.36, 0.3, 0.045][n as usize];
            let (class, rank) = recruit(i, n);
            self.enlist(class, rank, x, z, delay);
        }
    }

    /// The camera can still return to a fallen rifleman after a turn or the start
    /// of the siege. Retire the oldest settled bodies behind the player first.
    pub(crate) fn settle_field(&mut self) {
        const KEEP: usize = 28;
        if self.host.len() <= KEEP {
            return;
        }
        let me = self.player;
        let settled = |foe: &&crate::parts::Enemy| foe.kind == Kind::Soldier && foe.hp <= 0. && foe.age >= 8.;
        if self.host.iter().filter(settled).count() <= KEEP {
            return;
        }
        let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
        let mut release = None;
        let mut oldest = 0.;
        for (i, foe) in self.host.iter().enumerate().filter(|(_, foe)| settled(foe)) {
            if (foe.x - me.x) * sin - (foe.z - me.z) * cos < -2. && foe.age > oldest {
                release = Some(i);
                oldest = foe.age;
            }
        }
        if let Some(i) = release {
            let body = self.host.remove(i);
            self.stain(body.x, body.z, crate::parts::Stain::Seep, 0.72);
        }
    }
}
