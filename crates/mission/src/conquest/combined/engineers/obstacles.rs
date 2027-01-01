//! The same waist-high parapet can stop a player's round or an enemy's. A pilot may jump the wall.
//! Soldiers steer towards the nearer end of an obstruction so a repaired crossing really saves time.
use super::*;

#[derive(Clone, Copy, Debug)]
struct Obstacle {
    at: Position,
    sin: f64,
    cos: f64,
    half: f64,
    depth: f64,
}

/// Space for a soldier's shoulders on both sides of a barricade.
const ROOM: f64 = 0.36;

impl Obstacle {
    fn new(at: Position, yaw: f64, half: f64, depth: f64) -> Self {
        Self { at, sin: libm::sin(yaw), cos: libm::cos(yaw), half, depth }
    }

    fn local(self, [x, z]: Point) -> Point {
        let (dx, dz) = (x - self.at[0], z - self.at[2]);
        [dx * self.cos + dz * self.sin, dx * self.sin - dz * self.cos]
    }

    fn contains(self, point: Point) -> bool {
        let [along, over] = self.local(point);
        along.abs() < self.half + ROOM && over.abs() < self.depth + ROOM
    }

    fn intersect(self, from: Position, dir: Position, end: f64) -> Option<f64> {
        let [along, over] = self.local(flat(from));
        let [dx, dy, dz] = dir;
        let ray = [dx * self.cos + dz * self.sin, dx * self.sin - dz * self.cos, dy];
        let pos = [along, over, from[1] - self.at[1] - 0.5];
        let extents = [self.half, self.depth, 0.5];
        Self::entry(pos, ray, extents, end)
    }

    fn entry<const N: usize>(pos: [f64; N], ray: [f64; N], extents: [f64; N], end: f64) -> Option<f64> {
        let (mut near, mut far) = (0., end);
        for i in 0..N {
            if ray[i].abs() < 1e-7 {
                if pos[i].abs() > extents[i] {
                    return None;
                }
                continue;
            }
            let first = (-extents[i] - pos[i]) / ray[i];
            let last = (extents[i] - pos[i]) / ray[i];
            near = max(near, min(first, last));
            far = min(far, max(first, last));
            if near > far {
                return None;
            }
        }
        (near < end).then_some(near)
    }

    /// A reserve step can span the entire barrier. Check the whole leg, including a walk along either end.
    fn bars(self, from: Point, to: Point) -> bool {
        let (start, end) = (self.local(from), self.local(to));
        let ray = [end[0] - start[0], end[1] - start[1]];
        let frame = [self.half + ROOM, self.depth + ROOM];
        !self.contains(from) && Self::entry(start, ray, frame, 1.).is_some()
    }

    fn corner(self, side: f64, face: f64) -> Point {
        let (out, front) = (side * (self.half + 0.8), face * (self.depth + 0.8));
        [self.at[0] + out * self.cos + front * self.sin, self.at[2] + out * self.sin - front * self.cos]
    }
}

impl Barrier {
    fn solid(self) -> Obstacle {
        Obstacle::new(self.at, self.yaw, 1.5, 0.4)
    }
}

impl Conquest {
    fn obstacles(&self, run: &Run, at: Point, feet: f64, reach: f64) -> impl Iterator<Item = Obstacle> {
        let near = move |point: Position| {
            (feet - point[1]).abs() < 0.98 && (point[0] - at[0]).abs() < reach && (point[2] - at[1]).abs() < reach
        };
        let bridge = self
            .combined
            .bridge
            .filter(|bridge| (bridge.at[0] - at[0]).abs() < reach && (bridge.at[1] - at[1]).abs() < reach)
            .map(|bridge| Obstacle::new(floor(run, bridge.at), bridge.yaw, 2.5, 0.65))
            .filter(|wall| near(wall.at));
        self.combined
            .barriers
            .iter()
            .filter(move |wall| wall.hp > 0 && near(wall.at))
            .map(|wall| wall.solid())
            .chain(bridge)
    }

    pub(in crate::conquest) fn field_clear(&self, run: &Run, here: Point, to: Point, feet: f64) -> bool {
        let middle = [(here[0] + to[0]) * 0.5, (here[1] + to[1]) * 0.5];
        let reach = 3.2 + 0.5 * max((here[0] - to[0]).abs(), (here[1] - to[1]).abs());
        self.obstacles(run, middle, feet, reach).all(|wall| !wall.bars(here, to))
    }

    pub(in crate::conquest) fn on_works(&self, run: &Run, at: Point, feet: f64) -> bool {
        self.obstacles(run, at, feet, 3.2).any(|wall| wall.contains(at))
    }

    pub(in crate::conquest) fn field_detour(&self, run: &Run, here: Point, to: Point, feet: f64) -> Point {
        let Some(land) = run.land.as_ref() else { return to };
        let Some(wall) = self.obstacles(run, here, feet, 6.).find(|wall| wall.bars(here, to)) else {
            return to;
        };
        // The shortest walk round a rectangle takes at most two corners. Keep steering along its
        // outside face until the next leg clears the far corner, even on a diagonal approach.
        let corners = [wall.corner(1., 1.), wall.corner(1., -1.), wall.corner(-1., 1.), wall.corner(-1., -1.)];
        let clear = |a, b| !wall.bars(a, b) && land.straight(a, b, crate::conquest::RESERVE_RADIUS);
        let mut best = (f64::INFINITY, here);
        for point in corners {
            let gap = apart(here, point);
            if gap < 0.2 || !clear(here, point) {
                continue;
            }
            let end = if !wall.bars(point, to) || wall.contains(to) {
                apart(point, to)
            } else {
                corners
                    .into_iter()
                    .filter(|&via| clear(point, via) && !wall.bars(via, to))
                    .map(|via| apart(point, via) + apart(via, to))
                    .fold(f64::INFINITY, min)
            };
            if gap + end < best.0 {
                best = (gap + end, point);
            }
        }
        best.1
    }

    pub(crate) fn barrier_hit(&self, from: Position, dir: Position, end: f64) -> Option<(usize, f64)> {
        self.combined
            .barriers
            .iter()
            .enumerate()
            .filter_map(|(i, wall)| {
                if wall.hp == 0 {
                    return None;
                }
                Some((i, wall.solid().intersect(from, dir, end)?))
            })
            .min_by(|a, b| a.1.total_cmp(&b.1))
    }

    pub(crate) fn strike_barrier(&mut self, run: &mut Run, index: usize, force: u8) {
        if force > 0 {
            self.chip(run, index);
            let wall = &mut self.combined.barriers[index];
            wall.hp = wall.hp.saturating_sub(u32::from(force - 1));
        }
    }
}

impl Run {
    /// Where to walk first on the way to a point, to get by a barricade or a closed crossing that is before it.
    pub(crate) fn round_works(&self, here: Point, to: Point, feet: f64) -> Point {
        match self.operation.as_deref() {
            Some(Operation::Conquest(fight)) => fight.field_detour(self, here, to, feet),
            _ => to,
        }
    }

    /// Whether a barricade or a closed crossing leaves no room to stand at a point.
    pub(crate) fn on_works(&self, at: Point, feet: f64) -> bool {
        matches!(self.operation.as_deref(), Some(Operation::Conquest(fight)) if fight.on_works(self, at, feet))
    }

    pub(crate) fn crosses_works(&self, here: Point, to: Point, feet: f64) -> bool {
        matches!(self.operation.as_deref(),Some(Operation::Conquest(fight)) if !fight.field_clear(self,here,to,feet))
    }

    pub(crate) fn barrier_hit(&self, from: Position, dir: Position, end: f64) -> Option<(usize, f64)> {
        let Some(Operation::Conquest(fight)) = self.operation.as_deref() else { return None };
        fight.barrier_hit(from, dir, end)
    }

    pub(crate) fn hit_barrier(&mut self, index: usize, force: u8) {
        if force == 0 {
            return;
        }
        self.with_operation(|operation, run| {
            if let Operation::Conquest(fight) = operation {
                fight.strike_barrier(run, index, force);
            }
        });
    }

    pub(crate) fn blast_works(&mut self, at: Position, radius: f64) {
        if let Some(Operation::Conquest(fight)) = self.operation.as_deref_mut() {
            fight.combined.barriers.retain(|wall| {
                let delta: Position = core::array::from_fn(|i| wall.at[i] - at[i]);
                hypot(&delta) > radius
            });
        }
    }
}
