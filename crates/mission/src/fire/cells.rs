//! A pressure cell stops a shot at its shell. Its blast stops at solid cover.

use crate::maths::{hypot, max, min, unit};
use crate::parts::{Player, Stain};
use crate::run::Run;
use crate::tables::{Kind, Store};

/// `cellRay(m, p)`: how far along the look the shot meets a cell's caps or side, exactly; infinity if it misses.
#[must_use]
pub fn cell_ray(store: Store, me: &Player) -> f64 {
    let (dx, dz) = (store.x - me.x, store.z - me.z);
    let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
    let ahead = dx * sin - dz * cos;
    let side = dx * cos + dz * sin;
    if side.abs() > 0.343 {
        return f64::INFINITY;
    }
    let reach = roots::sqrt(max(0.0, 0.343 * 0.343 - side * side));
    let tan = libm::tan(me.pitch);
    let slope = if tan == 0.0 || tan.is_nan() { 1e-12 } else { tan };
    let (a, b) = ((0.09 - me.y) / slope, (1.39 - me.y) / slope);
    let start = max(max(0.04, ahead - reach), min(a, b));
    if start <= min(ahead + reach, max(a, b)) { start } else { f64::INFINITY }
}

impl Run {
    /// A cell's pressure wave reaches nearby enemies on this side of the bulkhead.
    pub(crate) fn rupture(&mut self, store: Store) {
        self.used[store.id] = Some(self.t);
        self.blast_cover(store.x, store.z, 0.6);
        self.panned("rupture", self.pan(store.x, store.z));
        self.stain(store.x, store.z, Stain::Fracture, 1.5);
        self.shake = max(self.shake, 0.4 * (1.0 - unit(self.near(store.x, store.z) / 30.0)));
        self.burst([store.x, 0.78, store.z], "#ffe997", 21, 4.74);
        self.burst([store.x, 0.36, store.z], "#f66927", 19, 4.28);
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            if foe.phased() || foe.kind == Kind::Bulwark || foe.hp <= 0.0 && foe.kind != Kind::Soldier || foe.t < 0.0 {
                continue;
            }
            let dist = hypot(&[foe.x - store.x, foe.z - store.z]);
            let line = [foe.x - store.x, foe.lift + foe.size() * 0.78 - 0.6, foe.z - store.z];
            if dist > 4.8 || self.wall_hit([store.x, 0.6, store.z], line, 1.).is_some() {
                continue;
            }
            let damage = if dist < 3.45 { 7.0 } else { 2.0 };
            if foe.kind == Kind::Soldier {
                if self.damage.nearest([store.x, 0.6, store.z], line, 1.).is_none() {
                    self.splash_soldier(index, dist, damage, crate::casualty::Blast::Local);
                }
                continue;
            }
            let height = foe.lift + foe.size() * 0.78 - self.ground_dig(foe.x, foe.z, foe.lift);
            self.lattice_hit(index, damage, [foe.x, height, foe.z]);
            if self.host[index].hp <= 0.0 {
                self.kill(index);
            }
        }
    }
}
