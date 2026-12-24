//! Shared navigation for a live run. Rules ticks, never frame times, decide when a tile or a direction is ready.
//! The continuous movement checks remain the last word on a body's position, including after a crowd shove.

use super::mesh::{self, Apron, ApronChanges, Body, Country, LandChanges, Wreck};
use super::navigation;
use crate::destruction::Bounds as Panel;
use crate::maths::{hypot, max, min};
use crate::navigation::{Bounds, Cell, Collider, Flow, Stream, TileMap, Travel};
use crate::run::Run;
use crate::tables::Kind;
use alloc::{boxed::Box, sync::Arc, vec::Vec};

const SIDE: usize = 32;
const TILES_PER_TICK: usize = 1;
const SEARCH_PER_TICK: usize = 512;
/// How far about the player creatures find their way on a mission's own ground. Those further off come straight on.
const COUNTRY: f64 = 72.;
/// A whole plaza lies open there, and its cells are four times a gallery's.
const COUNTRY_SEARCH_PER_TICK: usize = 1024;

// Keep the previous band until less than four metres remain, or a full extra band can be shed.
// The eight-metre initial margin then leaves room to turn around without evicting the same tiles.
fn lower_edge(position: f64, previous: Option<f64>) -> f64 {
    previous
        .filter(|edge| (4.0..=28.0).contains(&(position - edge)))
        .unwrap_or_else(|| 16. * libm::floor((position - 8.) / 16.))
}

// The pilot can stand on a destructible panel. The pack cannot. Use the exposed faces as simultaneous
// destinations so foes on either side can approach without a crossing through the supporting solid.
fn approach(run: &Run, map: &TileMap, panel: Panel) -> Option<Flow> {
    let pad = map.agent().radius + map.agent().cell_size;
    let (x, z) = (panel.x, panel.z);
    let (dx, dz) = (panel.wx + pad, panel.wz + pad);
    let goals: Vec<_> = [(x - dx, z), (x + dx, z), (x, z - dz), (x, z + dz)]
        .into_iter()
        .filter_map(|(tx, tz)| map.cell(mesh::at(tx, tz)))
        .filter(|&cell| {
            map.centre(cell).is_some_and(|[tx, tz, _]| {
                navigation::free(run, tx, tz) && run.cover_at(tx, tz) == 0. && !navigation::detour(run, tx, tz, false)
            })
        })
        .collect();
    Flow::begin_many(map, &goals, &Travel::default())
}

// Clearance closes each cell whose footprint, the body radius rounded out to whole cells, touches a solid, so the
// pilot can stand against a panel on a closed cell. Root on the nearest open cell within a radius and a cell. One
// past the solid lies further than that. Scan in a fixed order so every machine picks the same cell.
fn standing(map: &TileMap, [x, z, height]: [f64; 3], extra: f64) -> Option<Cell> {
    let size = map.agent().cell_size;
    let reach = map.agent().radius + size + extra;
    let steps = libm::ceil(reach / size) as i32;
    let mut best: Option<(f64, Cell)> = None;
    for row in -steps..=steps {
        for col in -steps..=steps {
            let Some(cell) = map.cell([x + f64::from(col) * size, z + f64::from(row) * size, height]) else { continue };
            let Some([cx, cz, _]) = map.centre(cell) else { continue };
            let gap = hypot(&[cx - x, cz - z]);
            if gap <= reach && best.is_none_or(|(least, _)| gap < least) {
                best = Some((gap, cell));
            }
        }
    }
    best.map(|(_, cell)| cell)
}

/// The ground the routes run over, with what changed on it since the last tick.
#[derive(Clone, Debug, PartialEq)]
enum Ground {
    Galleries,
    Yard(ApronChanges),
    Land(LandChanges),
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Routes {
    stream: Stream,
    ground: Ground,
    window: Option<Bounds>,
    panel: Option<Panel>,
    solids: Vec<Collider>,
    flow: Option<Arc<Flow>>,
    previous: Option<Arc<Flow>>,
}

impl Routes {
    fn new(run: &Run) -> Option<Self> {
        let (ground, bounds, body) = if let Some(land) = &run.land {
            let [min_x, min_y, max_x, max_y] = land.corners();
            (Ground::Land(LandChanges::default()), Bounds { min_x, min_y, max_x, max_y }, mesh::RANGER)
        } else if run.outside() {
            (Ground::Yard(ApronChanges::default()), mesh::APRON_BOUNDS, Body::Soldier.agent())
        } else {
            (Ground::Galleries, mesh::BOUNDS, mesh::AGENT)
        };
        let map = TileMap::new(bounds, body, SIDE)?;
        Some(Self {
            stream: Stream::new(map),
            ground,
            window: None,
            panel: None,
            solids: Vec::new(),
            flow: None,
            previous: None,
        })
    }

    fn update(&mut self, run: &Run, focus: Bounds) {
        let goal = if let Ground::Yard(changes) = &mut self.ground {
            changes.sync(run, &mut self.stream);
            self.stream.focus(mesh::APRON_BOUNDS);
            self.stream.advance(&Apron(run), TILES_PER_TICK);
            let (x, z) = run.rally();
            [x, z, -run.crater_depth(x, z)]
        } else if let (Ground::Land(changes), Some(land)) = (&mut self.ground, &run.land) {
            changes.sync(run, land, &mut self.stream);
            self.stream.focus(focus);
            self.stream.advance(&Country(run, land), TILES_PER_TICK);
            let (x, z) = (run.player.x, run.player.z);
            [x, z, land.height(x, z) - run.crater_depth(x, z)]
        } else {
            self.solids.clear();
            self.solids.extend(mesh::solids(run));
            self.stream.sync(&self.solids);
            let window = Bounds {
                min_y: lower_edge(focus.min_y, self.window.map(|b| b.min_y)),
                max_y: -lower_edge(-focus.max_y, self.window.map(|b| -b.max_y)),
                ..focus
            };
            self.window = Some(window);
            self.stream.focus(window);
            self.stream.advance(&Wreck, TILES_PER_TICK);
            mesh::at(run.player.x, run.player.z)
        };
        let map = self.stream.map();
        let (yard, country) = (matches!(self.ground, Ground::Yard(_)), run.land.is_some());
        let panel = if !yard && !country && run.player.motion.height > goal[2] { run.supporting_panel() } else { None };
        let root = if panel.is_none() {
            map.cell(goal).or_else(|| standing(map, goal, if country { 2.5 } else { 0. }))
        } else {
            None
        };
        if self.stream.failed() != 0 {
            self.previous = None;
            self.flow = None;
            return;
        }
        // Complete each flood even during a sprint. On a moving chase the previous flood can still direct distant
        // foes until the new front reaches them. A change of geometry or rally order revokes both immediately.
        if self.flow.as_ref().is_some_and(|flood| !flood.current(map) || yard && Some(flood.root()) != root) {
            self.previous = None;
            self.flow = None;
        }
        // A new flood waits for the whole working set and a target on it. Meanwhile the fields made keep steering.
        let ready = self.stream.pending() == 0 && (root.is_some() || panel.is_some());
        if ready
            && let Some(flow) = &self.flow
            && flow.complete()
            && (!flow.whole(map)
                || self.panel != panel
                || root.is_some_and(|cell| cell != flow.root())
                    && map.centre(flow.root()).is_some_and(|[x, z, _]| {
                        hypot(&[x - goal[0], z - goal[1]]) >= 1.5 || navigation::detour(run, x, z, true)
                    }))
        {
            self.previous = self.flow.take();
        }
        if ready && self.flow.is_none() {
            self.panel = panel;
            self.flow = if let Some(support) = panel {
                approach(run, map, support)
            } else {
                root.and_then(|cell| Flow::begin(map, cell, &Travel::default()))
            }
            .map(Arc::new);
        }
        if let Some(flow) = &mut self.flow
            && !flow.complete()
        {
            Arc::make_mut(flow).advance(map, if country { COUNTRY_SEARCH_PER_TICK } else { SEARCH_PER_TICK });
            if flow.complete() {
                self.previous = None;
            }
        }
    }
}

impl Run {
    /// Keep the rally field through two rifleman decisions (at most 0.242 s apart).
    pub(crate) fn request_yard_route(&mut self) {
        self.yard_route_until = self.t + 0.5;
    }

    pub(super) fn prepare_routes(&mut self) {
        let country = self.land.is_some();
        let outside = self.outside() && !country;
        if outside && self.t >= self.yard_route_until {
            self.routing = None;
            return;
        }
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
        if !active || self.stage.strafe || self.stage.stand_down {
            self.routing = None;
            return;
        }
        // Keep the full cross-section so a route can use either side of a bulkhead. Distant waves beyond the
        // working set can approach on the coarse field until they enter the detailed surface.
        let focus = if country {
            // By whole tiles, so that a step in one never sheds and builds the same row again.
            let tile = SIDE as f64 * mesh::RANGER.cell_size;
            let [x, z] = [self.player.x, self.player.z].map(|at| tile * libm::floor(at / tile + 0.5));
            Bounds { min_x: x - COUNTRY, min_y: z - COUNTRY, max_x: x + COUNTRY, max_y: z + COUNTRY }
        } else {
            Bounds { min_y: max(near, self.player.z - 144.), max_y: min(far, self.player.z + 144.), ..mesh::BOUNDS }
        };
        let mut routes = self
            .routing
            .take()
            .filter(|cache| country || matches!(cache.ground, Ground::Yard(_)) == outside)
            .or_else(|| Routes::new(self).map(Box::new));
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
        let yard = matches!(cache.ground, Ground::Yard(_));
        let feet = if yard || self.land.is_some() {
            [x, z, self.footing(x, z) - self.crater_depth(x, z)]
        } else {
            mesh::at(x, z)
        };
        // Against the side of a vehicle a soldier's centre can be off the map by less than a cell or two.
        let mut cell = map.cell(feet).or_else(|| yard.then(|| standing(map, feet, 0.75)).flatten())?;
        // A finished, current search with no route means hold. Missing data can use the coarse fallback.
        let (flow, panel) = if let Some(cost) = flow.cost(map, cell) {
            if cost == 0 && cache.panel.is_some() {
                return Some((0., 0.));
            }
            (flow, cache.panel)
        } else if flow.complete() && flow.whole(map) {
            return Some((0., 0.));
        } else {
            (cache.previous.as_ref()?, None)
        };
        if !yard {
            let [gx, gz, _] = map.centre(flow.root())?;
            let (gx, gz) = panel.map_or((gx, gz), |support| (support.x, support.z));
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
        if !yard && (!navigation::free(self, tx, tz) || self.cover_at(tx, tz) > 0.) {
            return None;
        }
        let length = hypot(&[tx - x, tz - z]);
        (length > 0.).then(|| ((tx - x) / length, (tz - z) / length))
    }
}

#[cfg(test)]
mod routing_tests;
