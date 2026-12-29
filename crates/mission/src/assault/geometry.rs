//! Fixed world paths. Poses may recoil, but the endpoints used for damage never follow a dodging player.
use super::{Cast, Enemy, Move::*, Player, Point, Run, distance, feet, max, min, unit};
use crate::maths::{clamp, ease, mix};
use crate::tables::Kind;

pub(super) fn blend(a: Point, b: Point, t: f64) -> Point {
    core::array::from_fn(|i| mix(a[i], b[i], t))
}
pub(super) fn high([x, y, z]: Point, offset: f64) -> Point {
    [x, y + offset, z]
}
fn slide(from: Point, axis: [f64; 2], forward: f64, side: f64) -> Point {
    let [x, y, z] = from;
    [x + axis[0] * forward - axis[1] * side, y, z + axis[1] * forward + axis[0] * side]
}
fn pad(foe: &Enemy) -> f64 {
    if foe.kind == Kind::Bulwark { crate::foes::mesh::Body::Bulwark.agent().radius } else { 0.34 }
}

impl Enemy {
    /// The supporting floor during a committed leap, while the actor's feet are actually airborne.
    #[must_use]
    pub fn leap_floor(&self) -> Option<f64> {
        let cast = self.intent.cast.as_deref()?;
        (cast.leap() > 0. && self.age < cast.action.spec().wind && self.lift > cast.floor).then_some(cast.floor)
    }
}

// Start farther rushes earlier within their warning. Accelerate and brake for a short time on
// either end, keeping the peak below twelve metres per second even at maximum attack range.
fn rush_progress(age: f64, wind: f64, span: f64) -> f64 {
    const RAMP: f64 = 0.08;
    let duration = min(wind, max(wind * 0.55, span / 11.4 + RAMP));
    let elapsed = clamp(age + duration - wind, 0., duration);
    let travel = duration - RAMP;
    if elapsed < RAMP {
        elapsed * elapsed / (2. * RAMP * travel)
    } else if duration - elapsed < RAMP {
        1. - (duration - elapsed) * (duration - elapsed) / (2. * RAMP * travel)
    } else {
        (elapsed - RAMP * 0.5) / travel
    }
}

impl Cast {
    pub(super) fn start(&self, beat: u8) -> Point {
        match self.action {
            FlankShot | Flank | Advance => self.path,
            ChainRush | WallRebound if beat > 0 => self.lanes[0],
            _ => self.origin,
        }
    }
    pub(super) fn end_at(&self, beat: u8) -> Point {
        self.lanes.get(usize::from(beat)).copied().unwrap_or(self.target)
    }
    fn drop_at(&self, t: f64) -> Point {
        let mut at = blend(self.origin, self.path, t);
        at[1] = mix(self.origin[1], self.path[1], t * t) + 0.85 * t * (1. - t);
        at
    }
    fn leap(&self) -> f64 {
        match self.action {
            Pounce => 0.84,
            Ambush => 1.42,
            Execution => 1.16,
            _ => 0.,
        }
    }
    pub(super) fn touches(&self, body: Point, beat: u8) -> bool {
        let from = self.start(beat);
        let to = self.end_at(beat);
        let radius = self.action.spec().radius;
        match self.action {
            Order | Guard | Mark | Hatch | Roll | Relocate => false,
            Stomp => distance(from, body) <= radius && body[1] - from[1] < 0.32 && body[1] >= from[1] - 0.6,
            Discharge | Rupture | Bite | Swipe => distance(from, body) <= radius && (body[1] - from[1]).abs() < 1.5,
            Pounce | Ambush | Execution | Slam | Debris | Eruption | Detonate | Corruption | Barrage | Grenade
            | Trap | Salvo | Breach => {
                let height = if matches!(self.action, Trap | Corruption | Slam) { 0.48 } else { 1.25 };
                distance(to, body) <= radius && (body[1] - to[1]).abs() < height
            }
            Flurry => {
                let dot = (body[0] - from[0]) * (to[0] - from[0]) + (body[2] - from[2]) * (to[2] - from[2]);
                distance(from, body) <= radius
                    && dot >= 0.5 * distance(from, to) * distance(from, body)
                    && (body[1] - from[1]).abs() < 1.4
            }
            _ => {
                let gap = distance(from, to);
                let along = ((body[0] - from[0]) * (to[0] - from[0]) + (body[2] - from[2]) * (to[2] - from[2]))
                    / max(0.001, gap * gap);
                let on = blend(from, to, unit(along));
                let height = if matches!(self.action, Latch | Whip | Rake) { 0.66 } else { 1.28 };
                distance(body, on) <= radius && (body[1] - on[1]).abs() < height
            }
        }
    }

    /// Movement is replayed on the room's clock, checking the clearance again if a door or vehicle has moved.
    pub(super) fn travel(&mut self, run: &Run, foe: &mut Enemy) -> bool {
        if self.origin == self.path {
            return true;
        }
        let age = foe.age;
        let wind = self.action.spec().wind;
        let second = matches!(self.action, ChainRush | WallRebound) && age > wind;
        let (from, to, t) = if second {
            (self.lanes[0], self.lanes[1], unit((age - wind) / (self.time(1) - wind)))
        } else {
            let to = if matches!(self.action, ChainRush | WallRebound) { self.lanes[0] } else { self.path };
            (self.origin, to, unit((age / wind - 0.45) / 0.55))
        };
        let rush = matches!(self.action, Pounce | Ambush | Rake | Charge | Desperation);
        let t = if rush { rush_progress(age, wind, distance(from, to)) } else { t };
        if t <= 0. || (t >= 1. && distance(feet(foe), to) < 0.0001 && (foe.lift - to[1]).abs() < 0.0001) {
            return true;
        }
        // Check the swept stroke, not just its end, even at the fastest point of the charge.
        let dest = blend(from, to, if rush { t } else { ease(t) });
        let prev = [foe.x, self.floor, foe.z];
        if self.action == Ambush && self.origin[1] > self.path[1] + 0.65 {
            let next = self.drop_at(t);
            if !run.drop_clear(next, foe.size()) {
                return false;
            }
            self.floor = run.under(next[0], next[2], next[1]);
            [foe.x, foe.lift, foe.z] = next;
            return true;
        }
        let Some(mut next) = run.fit_route(prev, dest, pad(foe), foe.size()) else { return false };
        self.floor = next[1];
        let rise = self.leap() * 4. * t * (1. - t);
        if let Some(land) = run.land.as_ref() {
            let ceiling = land.ceiling(next[0], next[2], pad(foe), next[1]);
            next[1] += min(rise, max(0., ceiling - next[1] - foe.size()));
        } else {
            next[1] += rise;
        }
        [foe.x, foe.lift, foe.z] = next;
        true
    }
}

impl Run {
    fn drop_clear(&self, [x, y, z]: Point, height: f64) -> bool {
        if self.hulled([x, z], y) || y + 0.05 < self.under(x, z, y) {
            return false;
        }
        self.land.as_ref().map_or_else(
            || self.clear(x, z),
            |land| {
                land.past(x, z).is_none()
                    && land.opens(x, z, y)
                    && !land.field.blocked([x, y + 0.01, z], 0.26, height - 0.01)
            },
        )
    }
    pub(super) fn sees_attack(&self, from: Point, to: Point) -> bool {
        let (a, b) = (high(from, 0.97), high(to, 0.92));
        self.rifle_sight(a, b) && (self.land.is_none() || crate::conquest::Conquest::sight_past(self, a, b, None))
    }

    /// Test short chords on the local floor so neither a leap nor a shove can change decks through a wall.
    pub(super) fn route_end(&self, from: Point, to: Point, radius: f64) -> Option<Point> {
        self.fit_route(from, to, radius, crate::land::BODY)
    }

    /// Check the attacker’s own height at every sample, including both legs of a return rush.
    fn fit_route(&self, from: Point, to: Point, radius: f64, height: f64) -> Option<Point> {
        let length = distance(from, to);
        let mut here = from;
        let mut along = 0.;
        while along < length {
            along = min(length, along + 0.2);
            let [x, _, z] = blend(from, to, along / length);
            let floor = if let Some(land) = self.land.as_ref() {
                let floor = land.floor_at(x, z, here[1], radius);
                if !land.opens(x, z, floor)
                    || land.past(x, z).is_some()
                    || land.field.blocked([x, floor + crate::land::STEP, z], radius, height - crate::land::STEP)
                {
                    return None;
                }
                floor
            } else {
                if !self.clear(x, z) {
                    return None;
                }
                self.footing(x, z)
            };
            if (floor - here[1]).abs() > crate::land::STEP || self.hulled([x, z], floor) {
                return None;
            }
            here = [x, floor, z];
        }
        Some(here)
    }

    pub(super) fn bounce_point(&self, foe: &Enemy, target: Point) -> Option<Point> {
        let from = feet(foe);
        let gap = max(distance(from, target), 0.01);
        let axis = [(target[0] - from[0]) / gap, (target[2] - from[2]) / gap];
        for side in [-1., 1.] {
            let mut last = from;
            for i in 1..=12 {
                let point = slide(from, axis, f64::from(i) * gap / 24., side * f64::from(i) * 0.52);
                if let Some(at) = self.fit_route(last, point, pad(foe), foe.size()) {
                    last = at;
                    continue;
                }
                if i >= 5 && self.fit_route(last, target, pad(foe), foe.size()).is_some() {
                    return Some(last);
                }
                break;
            }
        }
        None
    }

    /// Return a terrain-clipped endpoint for each additional projectile. A blocked arm stays on this side.
    fn end_mark(&self, from: Point, goal: Point) -> Point {
        if self.sees_attack(from, goal) {
            return goal;
        }
        let (mut lo, mut hi) = (0., 1.);
        for _ in 0..7 {
            let mid = (lo + hi) * 0.5;
            if self.sees_attack(from, blend(from, goal, mid)) { lo = mid } else { hi = mid }
        }
        blend(from, goal, lo)
    }

    pub(super) fn chart_assault(&self, foe: &Enemy, cast: &mut Cast, body: Player) -> bool {
        let (origin, t) = (cast.origin, cast.target);
        let gap = max(0.001, distance(origin, t));
        let axis = [(t[0] - origin[0]) / gap, (t[2] - origin[2]) / gap];
        let side = if (foe.id ^ foe.intent.attempt) & 1 == 0 { 1. } else { -1. };
        let yard = foe.kind == Kind::Soldier && self.land.is_none() && self.outside();
        let route = |to: Point| {
            if yard && !self.rifle_yard(to[0], to[2]) {
                return None;
            }
            self.fit_route(origin, to, pad(foe), foe.size())
        };
        // A stationary melee windup needs the same footing as its target. Keep coming over a
        // crest or up a ledge until the attacker's weight can settle at striking height.
        if matches!(cast.action, Slam | Flurry | Grab | Latch)
            && ((origin[1] - t[1]).abs() > crate::land::STEP
                || self.land.is_none() && crate::maze::incline(origin[0], origin[2]).1 != 0.)
        {
            return false;
        }
        let avoid = match foe.kind {
            Kind::Bulwark => 1.65,
            Kind::Skitter => 0.78,
            _ => 1.05,
        };
        let mut walk = None;
        match cast.action {
            Pounce | Ambush | Execution | Charge | Desperation => {
                walk = Some(slide(origin, axis, max(0., gap - avoid), 0.));
            }
            Rake => {
                walk = Some(slide(t, axis, 1.2, side * 0.76));
                cast.target = slide(t, axis, 1.2, side * 0.76);
            }
            Advance => walk = Some(slide(origin, axis, 1.9, 0.)),
            Flank | Roll | Relocate | FlankShot => {
                let dist = match cast.action {
                    Roll => 1.8,
                    Relocate => 3.75,
                    FlankShot => 3.3,
                    _ => 2.65,
                };
                let forward = if cast.action == Relocate { -1.8 } else { 0. };
                let Some(at) = [side, -side]
                    .into_iter()
                    .filter_map(|sign| route(slide(origin, axis, forward, dist * sign)))
                    .find(|&point| matches!(cast.action, Roll | Relocate) || self.sees_attack(point, t))
                else {
                    return false;
                };
                cast.path = at;
            }
            ChainRush | WallRebound => {
                let first = if cast.action == WallRebound {
                    self.bounce_point(foe, t)
                } else {
                    route(slide(t, axis, 1.7, side * 0.45))
                };
                let Some(first) = first else { return false };
                let end = if cast.action == WallRebound {
                    slide(t, axis, 0., -side * 0.7)
                } else {
                    slide(t, axis, -2.5, -side * 1.4)
                };
                let Some(second) = self.fit_route(first, end, pad(foe), foe.size()) else { return false };
                cast.lanes.extend([first, second]);
                cast.path = second;
            }
            Predict | Trap => {
                let lead = if cast.action == Trap { 0.65 } else { 0.34 };
                let adjust = |speed: f64| clamp(speed * lead, -2.4, 2.4);
                let goal = [t[0] + adjust(body.vx), t[1], t[2] + adjust(body.vz)];
                cast.target = self.end_mark(origin, goal);
            }
            Detonate => {
                let mut remains: alloc::vec::Vec<_> = self
                    .host
                    .iter()
                    .filter(|other| {
                        self.remains(other) && distance(t, feet(other)) < 5. && self.sees_attack(origin, feet(other))
                    })
                    .map(|other| (other.id, feet(other)))
                    .collect();
                remains.sort_by(|a, b| distance(a.1, t).total_cmp(&distance(b.1, t)));
                let Some(&(_, spot)) = remains.first() else { return false };
                for (id, position) in remains.into_iter().take(usize::from(cast.action.spec().hits)) {
                    cast.remains.push(id);
                    cast.lanes.push(position);
                }
                cast.target = spot;
            }
            Breach => {
                let Some(point) = self.breach_mark(origin, t) else { return false };
                cast.target = point;
            }
            Sweep | Pulse | Suppress | Barrage | Salvo | Debris | Eruption | Corruption => {
                let n = cast.action.spec().hits;
                for beat in 0..n {
                    let k = f64::from(beat);
                    let (forward, across) = match cast.action {
                        Sweep => (1.1, (k - 2.) * min(gap * 0.22, 1.8)),
                        Pulse => (0.25, [0., -1., 1.][beat as usize]),
                        Suppress => (0.45, (k - 3.) * 0.5),
                        Barrage => ([0., 1.5, -1.5, 0.][beat as usize], [0., -2.1, 2.1, 0.][beat as usize]),
                        Corruption => (-0.32 * k, 0.57 * k),
                        Debris | Salvo => (0., [0., -2.4, 2.4][beat as usize]),
                        _ => (1.7 * k, 0.),
                    };
                    let mut goal = slide(t, axis, forward, across * side);
                    if matches!(cast.action, Barrage | Eruption | Corruption | Debris | Salvo) {
                        goal[1] = self.land.as_ref().map_or_else(
                            || self.footing(goal[0], goal[2]),
                            |land| land.floor_at(goal[0], goal[2], t[1], 0.2),
                        );
                    }
                    cast.lanes.push(self.end_mark(origin, goal));
                }
            }
            _ => {}
        }
        if let Some(to) = walk {
            if cast.action == Ambush && origin[1] > t[1] + 0.65 {
                cast.path = [to[0], self.under(to[0], to[2], t[1]), to[2]];
                if !(1..=32).all(|k| self.drop_clear(cast.drop_at(f64::from(k) / 32.), foe.size())) {
                    return false;
                }
            } else {
                let Some(at) = route(to) else { return false };
                cast.path = at;
            }
            if matches!(cast.action, Pounce | Ambush | Rake | Charge | Desperation) {
                // No contact across floors, and no landing inside a pressing pack. The normal
                // pursuit can climb the obstruction or wait for the front rank to clear.
                if (cast.path[1] - t[1]).abs() > crate::land::STEP
                    || self.host.iter().any(|peer| {
                        peer.id != foe.id
                            && peer.t >= 0.
                            && peer.hp > 0.
                            && (peer.lift - cast.path[1]).abs() < 1.
                            && distance(feet(peer), cast.path) < crate::foes::steps::SEPARATION
                    })
                {
                    return false;
                }
            }
        }
        true
    }

    /// Reject a damaging opening without one reachable walking exit. The shock can also be jumped.
    pub(super) fn escape(&self, foe: &Enemy, cast: &Cast, at: Point) -> bool {
        let spec = cast.action.spec();
        if spec.damage == 0. || cast.action == Stomp {
            return true;
        }
        let safe = |point| {
            !cast.touches(point, 0)
                && self
                    .host
                    .iter()
                    .filter(|other| other.id != foe.id && other.hp > 0.)
                    .filter_map(|other| other.intent.cast.as_ref())
                    .filter(|b| !b.field && b.victim == cast.victim && b.beat < b.hits())
                    .all(|b| !b.touches(point, b.beat))
        };
        if safe(at) {
            return true;
        }
        let stride = min(4.5, spec.wind * 3.3);
        (0..12).any(|i| {
            let angle = f64::from(i) * core::f64::consts::PI / 6.;
            let next = slide(at, [libm::sin(angle), libm::cos(angle)], stride, 0.);
            self.route_end(at, next, 0.30).is_some_and(|point| safe(point) && distance(point, cast.path) > pad(foe))
        })
    }
}
