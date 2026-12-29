//! A marked fuel pallet burns immediately. The overpass has to fall before it can cut off a car.
//! Both are part of the room's shot tests, including assisted aim and the Meerkat's cannon.
use super::{Frame, Pursuit, Road, Run, Writer, max, min};
use crate::finale::SETS_OFF;
use crate::maths::clamp;
use crate::ordnance::sight::dot;
use crate::vehicle::arms::axes;

const IMPACT: f64 = 0.86;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Crossing {
    at: [f64; 3],
    pier: bool,
    broken: Option<f64>,
    fell: bool,
}

pub(super) const COUNT: usize = 7;

impl Crossing {
    pub(super) fn sites(road: Road) -> [Self; COUNT] {
        [
            (164., -8., false),
            (456., 8., true),
            (928., -8., false),
            (1224., 8., true),
            (1530., -8., false),
            (1820., -8., true),
            (2174., 8., false),
        ]
        .map(|(metres, side, pier)| {
            let z = SETS_OFF - metres;
            let x = road.x(z) + side;
            Self { at: [x, road.ground(x, z), z], pier, broken: None, fell: false }
        })
    }

    pub(super) fn write(self, out: &mut Writer<'_>) {
        out.open("", "{");
        out.text("kind", if self.pier { "support" } else { "cargo" });
        for (key, n) in ["x", "y", "z"].into_iter().zip(self.at) {
            out.number(key, n);
        }
        if let Some(t) = self.broken {
            out.number("broken", t);
        } else {
            out.null("broken");
        }
        out.unseen(|out| out.flag("fell", self.fell));
        out.close("}");
    }

    fn bounds(self) -> [[f64; 3]; 2] {
        let [x, y, z] = self.at;
        let [w, h, depth] = if self.pier { [1.1, 5., 1.1] } else { [1.65, 2.7, 1.5] };
        [[x - w, y, z - depth], [x + w, y + h, z + depth]]
    }

    // The same five sections and parapets as overpass() in roadBreaks.ts.
    fn meets(self, road: &Road, now: f64, from: [f64; 3], ray: [f64; 3], reach: f64) -> Option<f64> {
        let [x, y, z] = self.at;
        if (z - from[2]).abs() > reach * ray[2].abs() + 3.2 {
            return None;
        }
        let [low, mut high] = self.bounds();
        if !self.pier {
            return if self.broken.is_some() { None } else { slab(from, ray, reach, low, high) };
        }
        let age = self.broken.map_or(0., |t| max(0., now - t));
        let drop = min(1., age / IMPACT);
        high[1] = y + 0.4 + 4.6 * (1. - drop * drop);
        let mut best = slab(from, ray, reach, low, high);
        let centre = road.x(z);
        let side = (x - centre).signum();
        for i in 0..5 {
            let fraction = (f64::from(i) + 0.5) / 5.;
            let delay = 0.14 * (1. - fraction);
            let t = clamp((age - delay) / (IMPACT - delay), 0., 1.);
            let k = t * t;
            let mid = centre + side * (10. - 15.2 * fraction);
            let offset = if i % 2 == 0 { 0.2 * k } else { -0.24 * k };
            let h = if k == 0. { y + 5.34 } else { super::mix(y + 5.34, road.ground(mid, z + offset) + 0.39, k) };
            let rel = [from[0] - mid, from[1] - h, from[2] - z - offset];
            let (origin, way) = if k == 0. {
                (rel, ray)
            } else {
                let roll =
                    side * (libm::sin(k * core::f64::consts::PI) * 0.34 + libm::sin(f64::from(i) * 4.2) * k * 0.15);
                let by = axes(-offset * 0.25, offset * 0.53, roll);
                (by.map(|axis| dot(axis, rel)), by.map(|axis| dot(axis, ray)))
            };
            for (bottom, top, back, depth) in
                [(-0.405, 0.405, 0., 2.3), (0.37, 0.71, -2.12, 0.155), (0.37, 0.71, 2.12, 0.155)]
            {
                if let Some(at) =
                    slab(origin, way, best.unwrap_or(reach), [-1.52, bottom, back - depth], [1.52, top, back + depth])
                {
                    best = Some(at);
                }
            }
        }
        best
    }
}

fn slab(from: [f64; 3], ray: [f64; 3], reach: f64, low: [f64; 3], high: [f64; 3]) -> Option<f64> {
    let (mut near, mut far) = (0., reach);
    for i in 0..3 {
        if ray[i].abs() < 1e-9 {
            if !(low[i]..=high[i]).contains(&from[i]) {
                return None;
            }
        } else {
            let a = (low[i] - from[i]) / ray[i];
            let b = (high[i] - from[i]) / ray[i];
            near = max(near, min(a, b));
            far = min(far, max(a, b));
            if near > far {
                return None;
            }
        }
    }
    Some(near)
}

impl Pursuit {
    pub(super) fn obstacle(&self, from: [f64; 3], ray: [f64; 3], reach: f64) -> Option<f64> {
        self.sites.iter().filter_map(|site| site.meets(&self.road, self.now, from, ray, reach)).min_by(f64::total_cmp)
    }
}

impl Run {
    pub(super) fn hit_hazard(&mut self, chase: &mut Pursuit, at: [f64; 3]) {
        for site in &mut chase.sites {
            let [lo, hi] = site.bounds();
            if site.broken.is_some() || !(0..3).all(|i| at[i] >= lo[i] - 0.01 && at[i] <= hi[i] + 0.01) {
                continue;
            }
            site.broken = Some(self.t);
            self.burst(at, "#ffbd76", 14, 5.);
            self.enemy_sound(if site.pier { "wireSnap" } else { "wreck" }, at[0], at[2]);
            break;
        }
    }

    pub(super) fn crossings(&mut self, chase: &mut Pursuit) {
        chase.now = self.t;
        for i in 0..COUNT {
            let site = chase.sites[i];
            let Some(t) = site.broken else {
                continue;
            };
            let [x, y, z] = site.at;
            let age = self.t - t;
            if site.pier && age < IMPACT {
                continue;
            }
            if !site.pier && site.fell {
                continue;
            }
            if !site.fell {
                if site.pier {
                    self.enemy_sound("shellBurst", x, z);
                }
                self.burst([x, y + 1., z], if site.pier { "#bdad93" } else { "#fc8435" }, 27, 9.);
                chase.sites[i].fell = true;
            }
            if site.pier && self.vehicle(chase.ride).is_some_and(|ride| z - ride.z > 200.) {
                continue;
            }
            // A falling deck cuts the lane on its side. A Panther beyond the far edge can pass.
            let centre = chase.road.x(z);
            for n in 0..self.vehicles.len() {
                let car = self.vehicles[n];
                if !car.alive() || car.frame != Frame::Panther || car.id == chase.ride {
                    continue;
                }
                let lane = (car.x - centre) * (x - centre).signum();
                let crushed = if site.pier {
                    (car.z - z).abs() < 3.9 && (-5.2..10.).contains(&lane)
                } else {
                    (car.x - x) * (car.x - x) + (car.z - z) * (car.z - z) < 14. * 14.
                };
                if crushed {
                    self.wreck(chase, car.id);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ordnance::sight::unit_of;
    use crate::tables::{Gun, Step};
    use crate::{Options, Profile};

    #[test]
    fn the_falling_span_covers_the_same_lane_as_its_footing() {
        let mut chase = Pursuit::new(crate::finale::ROAD, 1, 20.);
        for i in [1, 3, 5] {
            let [_, y, z] = chase.sites[i].at;
            let centre = chase.road.x(z);
            let shot = |state: &Pursuit, high| state.obstacle([centre, high, z - 6.], [0., 0., 1.], 12.).is_some();
            assert!(shot(&chase, y + 5.34));
            assert!(!shot(&chase, y + 1.8));
            chase.sites[i].broken = Some(10.);
            chase.now = 10.01;
            assert!(shot(&chase, y + 5.34));
            chase.now = 10.5;
            assert!(shot(&chase, y + 3.98));
            chase.now = 10. + IMPACT;
            assert!(!shot(&chase, y + 5.34));
            assert!(shot(&chase, chase.road.ground(centre, z) + 0.39));
        }
    }

    #[test]
    fn a_rearward_round_sets_off_each_pallet_or_drops_the_near_span_after_a_delay() {
        for i in 0..COUNT {
            let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
            run.profile.starter = Some(Gun::Crimson);
            run.start(Step::Chase);
            let mut chase = run.pursuit.take().unwrap();
            let site = chase.sites[i];
            let [x, y, z] = site.at;
            let road = chase.road;
            let centre = road.x(z);
            let id = run.field(Frame::Panther, Some(Gun::Dorset), [centre, road.y(z), z], road.yaw(z));
            let near = road.x(z - 22.);
            let from = [near, road.ground(near, z - 22.) + 2.4, z - 22.];
            let ray = unit_of([x - near, y + 1.65 - from[1], 22.]);
            run.turret_round(&mut chase, from, ray);
            assert!(chase.sites[i].broken.is_some(), "unreachable site {i}");
            run.crossings(&mut chase);
            if site.pier {
                assert!(run.vehicle(id).unwrap().alive());
                run.t += 0.87;
                run.crossings(&mut chase);
            }
            assert!(!run.vehicle(id).unwrap().alive());
            assert!(run.vehicle(chase.ride).unwrap().alive());
            assert_eq!(chase.obstacle(from, ray, 30.), None);
            run.crossings(&mut chase);
            assert_eq!(run.kills, 1);
        }
    }
}
