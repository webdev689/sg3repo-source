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
        along.abs() < self.half + 0.36 && over.abs() < self.depth + 0.36
    }

    fn intersect(self, from: Position, dir: Position, end: f64) -> Option<f64> {
        let [along, over] = self.local(flat(from));
        let [dx, dy, dz] = dir;
        let ray = [dx * self.cos + dz * self.sin, dx * self.sin - dz * self.cos, dy];
        let pos = [along, over, from[1] - self.at[1] - 0.5];
        let extents = [self.half, self.depth, 0.5];
        let (mut near, mut far) = (0., end);
        for i in 0..3 {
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
        self.obstacles(run, to, feet, 4.).all(|wall| !wall.contains(to) || wall.contains(here))
    }

    pub(in crate::conquest) fn field_detour(&self, run: &Run, here: Point, to: Point, feet: f64) -> Point {
        for wall in self.obstacles(run, here, feet, 5.) {
            let [along, over] = wall.local(here);
            let [end, across] = wall.local(to);
            if over * across >= 0. || over.abs() < 0.001 || along.abs() > wall.half + 0.5 {
                continue;
            }
            let crosses = along + (end - along) * over / (over - across);
            if crosses.abs() > wall.half + 0.4 {
                continue;
            }
            let side = libm::copysign(wall.half + 1., along);
            let front = libm::copysign(wall.depth + 0.75, over);
            for out in [side, -side] {
                let detour =
                    [wall.at[0] + out * wall.cos + front * wall.sin, wall.at[2] + out * wall.sin - front * wall.cos];
                if run.land.as_deref().is_some_and(|land| land.straight(here, detour, 0.37)) {
                    return detour;
                }
            }
        }
        to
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
