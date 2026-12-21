//! Shared navigation for a live run. Rules ticks, never frame times, decide when a tile or a direction is ready.
//! The continuous movement checks remain the last word on a body's position, including after a crowd shove.

use super::mesh::{self, Apron, ApronChanges, Body, Wreck};
use super::navigation;
use crate::maths::{hypot, max, min};
use crate::navigation::{Bounds, Collider, Flow, Stream, TileMap, Travel};
use crate::run::Run;
use crate::tables::{Kind, Step};
use alloc::{boxed::Box, sync::Arc, vec::Vec};

const SIDE: usize = 32;
const TILES_PER_TICK: usize = 1;
const SEARCH_PER_TICK: usize = 512;

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Routes {
    stream: Stream,
    yard: Option<ApronChanges>,
    solids: Vec<Collider>,
    flow: Option<Arc<Flow>>,
    previous: Option<Arc<Flow>>,
}

impl Routes {
    fn new(outside: bool) -> Option<Self> {
        let (bounds, body) =
            if outside { (mesh::APRON_BOUNDS, Body::Soldier.agent()) } else { (mesh::BOUNDS, mesh::AGENT) };
        let map = TileMap::new(bounds, body, SIDE)?;
        Some(Self {
            stream: Stream::new(map),
            yard: outside.then(ApronChanges::default),
            solids: Vec::new(),
            flow: None,
            previous: None,
        })
    }

    fn update(&mut self, run: &Run, focus: Bounds) {
        let goal = if let Some(changes) = &mut self.yard {
            changes.sync(run, &mut self.stream);
            self.stream.focus(mesh::APRON_BOUNDS);
            self.stream.advance(&Apron(run), TILES_PER_TICK);
            let (x, z) = run.rally();
            [x, z, -run.crater_depth(x, z)]
        } else {
            self.solids.clear();
            self.solids.extend(mesh::solids(run));
            self.stream.sync(&self.solids);
            self.stream.focus(focus);
            self.stream.advance(&Wreck, TILES_PER_TICK);
            mesh::at(run.player.x, run.player.z)
        };
        let map = self.stream.map();
        let Some(root) = map.cell(goal).filter(|_| self.stream.pending() == 0 && self.stream.failed() == 0) else {
            self.previous = None;
            self.flow = None;
            return;
        };
        // Complete each flood even during a sprint. On a moving chase the previous flood can still direct distant
        // foes until the new front reaches them. A change of geometry or rally order revokes both immediately.
        if self.flow.as_ref().is_some_and(|flood| !flood.current(map) || self.yard.is_some() && flood.root() != root) {
            self.previous = None;
            self.flow = None;
        }
        if let Some(flow) = &self.flow
            && flow.complete()
            && flow.root() != root
            && let Some([x, z, _]) = map.centre(flow.root())
            && (hypot(&[x - goal[0], z - goal[1]]) >= 1.5 || navigation::detour(run, x, z, true))
        {
            self.previous = self.flow.take();
        }
        if self.flow.is_none() {
            self.flow = Flow::begin(map, root, &Travel::default()).map(Arc::new);
        }
        if let Some(flow) = &mut self.flow
            && !flow.complete()
        {
            Arc::make_mut(flow).advance(map, SEARCH_PER_TICK);
            if flow.complete() {
                self.previous = None;
            }
        }
    }
}

impl Run {
    pub(super) fn prepare_routes(&mut self) {
        let outside = self.outside();
        let (mut near, mut far) = (self.player.z, self.player.z);
        let mut active = false;
        for foe in &self.host {
            if foe.hp <= 0.
                || foe.brood_id.is_some()
                || !matches!((outside, foe.kind), (false, Kind::Skitter | Kind::Husk) | (true, Kind::Soldier))
            {
                continue;
            }
            near = min(near, foe.z);
            far = max(far, foe.z);
            active = true;
        }
        if !active || matches!(self.step, Step::Strafe | Step::Extract) {
            self.routing = None;
            return;
        }
        // Keep the full cross-section so a route can use either side of a bulkhead. Distant waves beyond the
        // working set can approach on the coarse field until they enter the detailed surface.
        let focus = Bounds {
            min_y: 16. * libm::floor((max(near, self.player.z - 144.) - 8.) / 16.),
            max_y: 16. * libm::ceil((min(far, self.player.z + 144.) + 8.) / 16.),
            ..mesh::BOUNDS
        };
        let mut routes = self
            .routing
            .take()
            .filter(|cache| cache.yard.is_some() == outside)
            .or_else(|| Routes::new(outside).map(Box::new));
        if let Some(cache) = &mut routes {
            cache.update(self, focus);
        }
        self.routing = routes;
    }

    /// Advance only on settled ground. Aim through a straight run of cells without shaving a corner.
    pub(crate) fn route_direction(&self, x: f64, z: f64) -> Option<(f64, f64)> {
        let cache = self.routing.as_ref()?;
        let map = cache.stream.map();
        let flow = cache.flow.as_ref()?;
        let feet = if cache.yard.is_some() { [x, z, -self.crater_depth(x, z)] } else { mesh::at(x, z) };
        let mut cell = map.cell(feet)?;
        // A finished, current search with no route means hold. Missing data can use the coarse fallback.
        let flow = if flow.cost(map, cell).is_some() {
            flow
        } else if flow.complete() && flow.current(map) {
            return Some((0., 0.));
        } else {
            cache.previous.as_ref()?
        };
        if cache.yard.is_none() {
            let [gx, gz, _] = map.centre(flow.root())?;
            let moved = hypot(&[gx - self.player.x, gz - self.player.z]);
            // A distant pursuit can head for the last approach. Close to the target use fresh information only.
            if moved > 1.5 && (moved > 12. || moved * 2. >= self.near(x, z)) {
                return None;
            }
        }
        let mut next = flow.next(map, cell)?;
        for _ in 0..3 {
            let Some(step) = flow.next(map, next) else { break };
            if (step.x + cell.x, step.y + cell.y) != (next.x * 2, next.y * 2) {
                break;
            }
            cell = next;
            next = step;
        }
        let [tx, tz, _] = map.centre(next)?;
        if cache.yard.is_none() && (!navigation::free(self, tx, tz) || self.cover_at(tx, tz) > 0.) {
            return None;
        }
        let length = hypot(&[tx - x, tz - z]);
        (length > 0.).then(|| ((tx - x) / length, (tz - z) / length))
    }
}

#[cfg(test)]
mod routing_tests;
