//! What a vehicle driven freely meets: the ground and whatever stands on it under its wheels, and the solids, the
//! hulls and the edges its own hull runs into. What it takes to break a solid, and what that costs, are the trials'.

use super::{Frame, MEERKAT_SCALE, Vehicle};
use crate::destruction::field::Part;
use crate::land::Land;
use crate::maths::{clamp, hypot, max, min};
use crate::run::Run;
use alloc::vec::Vec;

/// How far round a vehicle anything could touch it.
const ROUND: f64 = 7.;
/// A bridge's deck this far over a vehicle's own level is still the one it stands on, however it leans: a deck it is
/// under is over its roof.
pub(super) const ROOF: f64 = 1.;
/// No part of a hull goes over the side of a deck where the ground is further below it than this, metres.
pub(super) const DROP: f64 = 1.2;

/// A box seen from above: its middle, its two axes and half its size along each.
#[derive(Clone, Copy, Debug)]
pub(super) struct Plan {
    pub at: [f64; 2],
    pub axes: [[f64; 2]; 2],
    pub half: [f64; 2],
}

fn dot(a: [f64; 2], b: [f64; 2]) -> f64 {
    a[0] * b[0] + a[1] * b[1]
}

impl Plan {
    pub(super) fn of(part: Part) -> Self {
        let (bounds, at, [cos, sin]) = part.face();
        Self { at, axes: [[cos, -sin], [sin, cos]], half: [bounds.wx, bounds.wz] }
    }

    pub(super) fn closure(at: [f64; 2], yaw: f64) -> Self {
        let (cos, sin) = (libm::cos(yaw), libm::sin(yaw));
        Self { at, axes: [[cos, sin], [sin, -cos]], half: [2.5, 0.65] }
    }

    fn reach(&self, along: [f64; 2]) -> f64 {
        self.half[0] * dot(self.axes[0], along).abs() + self.half[1] * dot(self.axes[1], along).abs()
    }

    /// The shortest way out of another box: which way, and how far.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub fn way_out(&self, other: &Self) -> Option<([f64; 2], f64)> {
        let mut least = ([0.; 2], f64::INFINITY);
        for along in self.axes.into_iter().chain(other.axes) {
            let apart = (self.at[0] - other.at[0]) * along[0] + (self.at[1] - other.at[1]) * along[1];
            let deep = self.reach(along) + other.reach(along) - apart.abs();
            if deep <= 0. {
                return None;
            }
            if deep < least.1 {
                least = (if apart < 0. { along.map(|part| -part) } else { along }, deep);
            }
        }
        Some(least)
    }

    #[cfg_attr(target_arch = "wasm32", inline(never))]
    fn corners(&self) -> [[f64; 2]; 4] {
        [[-1., -1.], [1., -1.], [1., 1.], [-1., 1.]].map(|[a, b]| {
            let (x, y) = (a * self.half[0], b * self.half[1]);
            core::array::from_fn(|i| self.at[i] + self.axes[0][i] * x + self.axes[1][i] * y)
        })
    }

    fn local(&self, point: [f64; 2]) -> [f64; 2] {
        let off = [point[0] - self.at[0], point[1] - self.at[1]];
        self.axes.map(|axis| dot(off, axis))
    }

    /// Clip each of our four edges to the other footprint. A narrow flight crossing a hull
    /// can miss every corner of both, so include the points where their edges cross.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    fn clipped(&self, other: &Self, visit: &mut impl FnMut([f64; 2])) {
        let corners = self.corners();
        let local = corners.map(|point| other.local(point));
        'edge: for i in 0..4 {
            let j = (i + 1) % 4;
            let (mut start, mut end) = (0., 1.);
            for (axis, half) in other.half.into_iter().enumerate() {
                let at = local[i][axis];
                let step = local[j][axis] - at;
                if step.abs() < 1e-10 {
                    if at.abs() > half {
                        continue 'edge;
                    }
                    continue;
                }
                let (a, b) = ((-half - at) / step, (half - at) / step);
                start = max(start, min(a, b));
                end = min(end, max(a, b));
                if start > end {
                    continue 'edge;
                }
            }
            for t in [start, end] {
                visit(core::array::from_fn(|k| corners[i][k] + t * (corners[j][k] - corners[i][k])));
            }
        }
    }

    /// A flight's height relative to the tilted hull is linear. Its extremes on the
    /// shared footprint therefore occur at the vertices of the overlap.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    fn flight(&self, other: &Self, part: Part, sill: Sill<'_>) -> Flight {
        let mut span = Flight { low: [0., f64::INFINITY, 0.], high: [0., f64::NEG_INFINITY, 0.] };
        let mut measure = |[x, z]: [f64; 2]| {
            let [base, top] = part.section(x, z);
            let y = match sill {
                Sill::Level(y) => y,
                Sill::Tilted(car) => car.sill([x, z]),
            };
            if base - y < span.low[1] {
                span.low = [x, base - y, z];
            }
            if top - y > span.high[1] {
                span.high = [x, top - y, z];
            }
        };
        self.clipped(other, &mut measure);
        other.clipped(self, &mut measure);
        span
    }

    pub(super) fn meets(&self, part: Part, y: f64, [clear, high]: [f64; 2]) -> bool {
        if !part.flight() && (part.top() <= y + clear || part.base() >= y + high) {
            return false;
        }
        let other = Self::of(part);
        self.way_out(&other).is_some()
            && (!part.flight() || self.flight(&other, part, Sill::Level(y)).overlaps(clear, high))
    }

    /// About where two boxes that overlap touch: the middle of the corners each has inside the other.
    fn touches(&self, other: &Self) -> [f64; 2] {
        let inside = |plan: &Self, corner: &[f64; 2]| {
            let [x, y] = plan.local(*corner);
            x.abs() <= plan.half[0] + 1e-6 && y.abs() <= plan.half[1] + 1e-6
        };
        let mine = self.corners().into_iter().filter(|corner| inside(other, corner));
        let theirs = other.corners().into_iter().filter(|corner| inside(self, corner));
        let (mut sum, mut count) = ([0.; 2], 0.);
        for corner in mine.chain(theirs) {
            (sum, count) = ([sum[0] + corner[0], sum[1] + corner[1]], count + 1.);
        }
        if count > 0. {
            return sum.map(|part| part / count);
        }
        let [x, y] = self.local(other.at);
        let (x, y) = (clamp(x, -self.half[0], self.half[0]), clamp(y, -self.half[1], self.half[1]));
        core::array::from_fn(|i| self.at[i] + self.axes[0][i] * x + self.axes[1][i] * y)
    }
}

/// A planned route and a moving vehicle share one clipping pass, including on a bank.
enum Sill<'a> {
    Level(f64),
    Tilted(&'a Vehicle),
}

struct Flight {
    low: [f64; 3],
    high: [f64; 3],
}

impl Flight {
    fn overlaps(&self, clear: f64, high: f64) -> bool {
        self.high[1] > clear && self.low[1] < high
    }

    /// Interpolate inside both solids, even when the middle of the flight misses the hull.
    fn contact(&self, clear: f64, high: f64) -> [f64; 3] {
        let y = (max(clear, self.low[1]) + min(high, self.high[1])) * 0.5;
        let t = (y - self.low[1]) / (self.high[1] - self.low[1]);
        core::array::from_fn(|i| self.low[i] + t * (self.high[i] - self.low[i]))
    }
}

impl Frame {
    /// From the highest rubble a hull can clear to its roof or a walker's shoulders.
    pub(super) const fn clearance(self) -> [f64; 2] {
        match self {
            Self::Mastiff => [0.78, self.mount().joint[1] + self.mount().house[1]],
            Self::Meerkat => [0.4 * MEERKAT_SCALE, self.size()[1]],
            Self::Panther => [0.45, self.size()[1]],
        }
    }
}

/// What a hull has run into: which solid, if it is one, where, the way back out of it and how deep it is in.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Bump {
    pub id: Option<usize>,
    pub at: [f64; 3],
    pub way: [f64; 2],
    pub deep: f64,
    /// The speed it takes to break it, and what breaking it costs, metres a second.
    pub limit: f64,
    pub cost: f64,
}

impl Vehicle {
    pub(super) fn plan(&self) -> Plan {
        let ([wide, _, long], sin, cos) = (self.frame.size(), libm::sin(self.yaw), libm::cos(self.yaw));
        Plan { at: [self.x, self.z], axes: [[cos, sin], [sin, -cos]], half: [wide, long] }
    }

    /// Whether another hull is within about a metre of it, seen from above, whichever way each of them faces.
    pub(crate) fn crowds(&self, other: &Self) -> bool {
        let [mine, theirs] = [self, other].map(|car| {
            let plan = car.plan();
            Plan { half: plan.half.map(|half| half + 0.5), ..plan }
        });
        mine.way_out(&theirs).is_some()
    }

    /// Whether a point beside it is over the side of the deck it is on.
    pub(super) fn overhangs(&self, land: &Land, point: [f64; 2]) -> bool {
        land.ledge([self.x, self.z], point, self.y + ROOF, DROP)
    }

    /// How high its hull is over a point of its own plan, tilt and all.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(crate) fn sill(&self, point: [f64; 2]) -> f64 {
        let [across, ahead] = self.local(point[0], point[1]);
        self.y + ahead * libm::sin(self.motion.pitch) + across * libm::sin(self.motion.roll)
    }
}

/// The ground about one vehicle, and all that stands on it.
pub(crate) struct Ground<'a> {
    run: &'a Run,
    solids: Vec<(usize, Part)>,
    hulls: Vec<Vehicle>,
    closure: Option<Plan>,
}

impl<'a> Ground<'a> {
    pub fn about(run: &'a Run, car: &Vehicle) -> Self {
        // The deck of a bridge between the two keeps them apart.
        let decked = |other: &Vehicle| {
            let [low, high] = if other.y < car.y { [other, car] } else { [car, other] };
            run.floor_from(low.x, low.z, high.y) > low.y + ROOF
        };
        let near = |other: &&Vehicle| {
            // Even at the top of a boost a walker cannot cross another hull and settle inside it.
            let reach = if car.frame == Frame::Mastiff || other.frame == Frame::Mastiff { 5. } else { 4. };
            other.id != car.id
                && hypot(&[other.x - car.x, other.z - car.z]) < ROUND + 4.
                && (other.y - car.y).abs() < reach
                && !decked(other)
        };
        Self {
            run,
            solids: run.land.as_ref().map_or_else(Vec::new, |land| land.field.near(car.x, car.z, ROUND)),
            hulls: run.vehicles.iter().filter(near).copied().collect(),
            closure: None,
        }
    }

    /// Broken beams at a crossing behave like a stationary hull, including the collision
    /// response, but they cannot transfer damage to another vehicle or a destructible panel.
    pub(crate) fn with_closure(mut self, closure: Option<([f64; 2], f64)>) -> Self {
        if let Some((at, yaw)) = closure {
            self.closure = Some(Plan::closure(at, yaw));
        }
        self
    }

    /// The highest thing to stand a wheel on at a place, of what lies under `top`.
    pub fn floor(&self, x: f64, z: f64, top: f64) -> f64 {
        let under = self.solids.iter().filter_map(|(_, part)| {
            let height = part.section(x, z)[1];
            (height < top && part.over(x, z, 0.)).then_some(height)
        });
        let bed = self.run.land.as_ref().map_or(0., |land| land.bed(x, z));
        under.fold(bed - self.run.crater_depth(x, z), max)
    }

    /// The highest the walker can rise under a roof, even if its feet have not moved at all.
    pub(super) fn headroom(&self, car: &Vehicle) -> f64 {
        let (plan, mount) = (car.plan(), car.frame.mount());
        let high = mount.joint[1] + mount.house[1];
        let mut top = f64::INFINITY;
        for &(_, part) in &self.solids {
            if !part.flight() && part.base() < car.y + high - 0.6 {
                continue;
            }
            let other = Plan::of(part);
            if plan.way_out(&other).is_some() {
                let gap = if part.flight() {
                    let floor = plan.flight(&other, part, Sill::Tilted(car)).low[1];
                    if floor < high - 0.6 {
                        continue;
                    }
                    floor - high
                } else {
                    part.base() - (car.sill(plan.touches(&other)) + high)
                };
                top = min(top, car.y + max(0., gap));
            }
        }
        top
    }

    /// 0 on paving, 1 where the ground has been dug up and most of that anywhere else.
    pub fn rough(&self, x: f64, z: f64) -> f64 {
        if self.run.crater_depth(x, z) > 0.05 {
            1.
        } else if self.run.land.as_ref().is_some_and(|land| !land.digs(x, z)) {
            0.
        } else {
            0.75
        }
    }

    /// Whether anything stands over or beside it that it could not roll past.
    pub fn close(&self, car: &Vehicle) -> bool {
        let (sin, cos) = (libm::sin(car.yaw), libm::cos(car.yaw));
        [-3., -1.5, 0., 1.5, 3.].into_iter().any(|aside| {
            let (x, z) = (car.x + aside * cos, car.z + aside * sin);
            self.solids.iter().any(|(_, part)| part.over(x, z, 1.65) && part.spans_at(x, z, car.y + 0.4, 3.35))
                || self
                    .run
                    .land
                    .as_ref()
                    .is_some_and(|land| !land.drivable(x, z, car.y + ROOF) || car.overhangs(land, [x, z]))
        })
    }

    /// Where a hull is over ground closed to it, if it is. `deep` sums over all its points.
    fn edge(&self, car: &Vehicle) -> Option<Bump> {
        let land = self.run.land.as_ref()?;
        let plan = car.plan();
        let mut found: Option<Bump> = None;
        let mut total = 0.;
        for [a, b] in [[0., 1.], [1., 1.], [-1., 1.], [0., -1.], [1., -1.], [-1., -1.], [1., 0.], [-1., 0.]] {
            let [x, z] = core::array::from_fn(|i| {
                plan.at[i] + plan.axes[0][i] * plan.half[0] * a + plan.axes[1][i] * plan.half[1] * b
            });
            if land.drivable(x, z, car.y + ROOF) && !car.overhangs(land, [x, z]) {
                continue;
            }
            let (way, deep) = (land.way_back(x, z, plan.at, car.y + ROOF), 0.5);
            total += deep;
            let at = [x, car.sill([x, z]) + 0.8, z];
            found.get_or_insert(Bump { id: None, at, way, deep, limit: f64::INFINITY, cost: 0. });
        }
        found.map(|bump| Bump { deep: total, ..bump })
    }

    /// The solid or the hull it is deepest into.
    fn solid(&self, car: &Vehicle, but: Option<usize>) -> Option<Bump> {
        let (plan, [clear, high]) = (car.plan(), car.frame.clearance());
        let mut best: Option<Bump> = None;
        for &(id, part) in self.solids.iter().filter(|(id, _)| but != Some(*id)) {
            let other = Plan::of(part);
            let Some((way, deep)) = plan.way_out(&other) else { continue };
            if best.is_some_and(|best| deep <= best.deep) {
                continue;
            }
            let at = if part.flight() {
                let span = plan.flight(&other, part, Sill::Tilted(car));
                if !span.overlaps(clear, high) {
                    continue;
                }
                let [x, y, z] = span.contact(clear, high);
                [x, car.sill([x, z]) + y, z]
            } else {
                let point = plan.touches(&other);
                let sill = car.sill(point);
                if part.top() <= sill + clear || part.base() >= sill + high {
                    continue;
                }
                [point[0], clamp(sill + 0.9, part.base(), part.top()), point[1]]
            };
            let [limit, cost] = part.breaks();
            best = Some(Bump { id: Some(id), at, way, deep, limit, cost });
        }
        for other in self.hulls.iter().map(Vehicle::plan).chain(self.closure) {
            let Some((way, deep)) = plan.way_out(&other) else { continue };
            if best.is_none_or(|best| deep > best.deep) {
                let [x, z] = plan.touches(&other);
                best = Some(Bump { id: None, at: [x, car.y + 1., z], way, deep, limit: f64::INFINITY, cost: 0. });
            }
        }
        best
    }

    /// What a hull is in the way of here, the ground's own edges first. A solid that has just broken is left out.
    pub fn bump(&self, car: &Vehicle, but: Option<usize>) -> Option<Bump> {
        self.edge(car).or_else(|| self.solid(car, but))
    }

    /// How far in it is, into the ground's edges and into anything solid.
    pub fn depths(&self, car: &Vehicle) -> [f64; 2] {
        [self.edge(car), self.solid(car, None)].map(|bump| bump.map_or(0., |bump| max(0., bump.deep)))
    }
}

impl Part {
    /// The speed that breaks it, square on, and what that costs whoever breaks it, metres a second. A solid already
    /// struck gives way sooner, and one too big for a vehicle never does.
    fn breaks(self) -> [f64; 2] {
        let ([limit, cost], hits) = (self.strength(), self.struck());
        let holds = limit * (1. - 0.19 * min(2., hits));
        [holds, if limit.is_finite() { cost * roots::sqrt(holds / limit) } else { 0. }]
    }
}
