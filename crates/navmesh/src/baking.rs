//! A navmesh baked a slice at a time, for a room that must not spend a whole bake in one tick (some 150 ms over a
//! node's ground): a band of the ground's rows sampled a slice, then the solid voxelised, its open field, that
//! eroded, the links tried a few at a slice, the regions, the firing spots, the outlines, and the polys: each slice
//! some 15 ms at most natively. Every slice does the same work in the same order as a bake at once, so the mesh is
//! the same to the bit, however many ticks it is spread over.

use crate::collider::{self, Collider, Footprints};
use crate::compact::{self, CompactField};
use crate::contours::{self, Contour};
use crate::links::{self, Link, Linking};
use crate::locate::Mesh;
use crate::obstacles::Obstacles;
use crate::path::Scratch;
use crate::raster::{self, Heightfield};
use crate::{
    Agent, Block, Bounds, Edged, Flat, Heights, NavMesh, OverSea, Spot, Terrain, Walker, poly, regions, spots,
};
use alloc::boxed::Box;
use alloc::vec::Vec;

/// Rows of the ground a slice samples: a node's 70 m square at 0.25 m cells has 280, so some two dozen slices.
const SAMPLE_ROWS: usize = 12;
/// The ticks a slice steps a body in all, trying links: some 2 ms of them natively.
const LINK_TICKS: u32 = 6000;

/// A bake under way: its course, its bounds and its body, and how far it has come.
#[derive(Debug)]
pub struct Baking {
    colliders: Vec<Collider>,
    bounds: Bounds,
    agent: Agent,
    anchors: Vec<[f64; 3]>,
    over_sea: bool,
    stage: Stage,
}

/// What a bake holds between its slices: the ground once sampled (none on open ground or the sea), then the open
/// field, and what each stage has made of it.
#[derive(Debug)]
enum Stage {
    /// The ground's height at each cell's middle, `rows` rows of them so far.
    Sampling {
        heights: Vec<Option<f64>>,
        rows: usize,
    },
    Voxelising {
        ground: Option<Heights>,
    },
    Opening {
        ground: Option<Heights>,
        solid: Box<Heightfield>,
    },
    Eroding {
        ground: Option<Heights>,
        field: Box<CompactField>,
    },
    Linking {
        ground: Option<Heights>,
        field: Box<CompactField>,
        linking: Linking,
    },
    Partitioning {
        ground: Option<Heights>,
        field: Box<CompactField>,
        links: Vec<Link>,
    },
    Spotting {
        ground: Option<Heights>,
        field: Box<CompactField>,
        links: Vec<Link>,
    },
    Outlining {
        ground: Option<Heights>,
        field: Box<CompactField>,
        found: (Vec<Spot>, Vec<Link>),
    },
    Laying {
        ground: Option<Heights>,
        field: Box<CompactField>,
        found: (Vec<Spot>, Vec<Link>),
        outlines: Vec<Contour>,
    },
    Done,
}

impl Baking {
    /// `NavMesh::bake_on`'s bake, a slice at a time: the ground is the terrain each `step` is handed.
    #[must_use]
    pub fn on(blocks: &[Block], bounds: Bounds, agent: &Agent) -> Self {
        Self::of(colliders(blocks), bounds, agent, Vec::new(), false, sampling())
    }

    /// `NavMesh::bake`'s, on open ground at 0.
    #[must_use]
    pub fn flat(blocks: &[Block], bounds: Bounds, agent: &Agent) -> Self {
        Self::of(colliders(blocks), bounds, agent, Vec::new(), false, Stage::Voxelising { ground: None })
    }

    /// `NavMesh::bake_over_sea`'s.
    #[must_use]
    pub fn over_sea(blocks: &[Block], bounds: Bounds, agent: &Agent) -> Self {
        Self::of(colliders(blocks), bounds, agent, Vec::new(), true, Stage::Voxelising { ground: None })
    }

    /// `NavMesh::bake_anchored`'s: links are laid only if `step` is handed a walker.
    #[must_use]
    pub fn anchored(blocks: &[Block], bounds: Bounds, agent: &Agent, anchors: &[[f64; 3]]) -> Self {
        Self::of(colliders(blocks), bounds, agent, anchors.to_vec(), false, sampling())
    }

    /// `NavMesh::bake_colliders_on`'s, a slice at a time, as `on`'s.
    #[must_use]
    pub fn colliders_on(colliders: &[Collider], bounds: Bounds, agent: &Agent) -> Self {
        Self::of(colliders.to_vec(), bounds, agent, Vec::new(), false, sampling())
    }

    /// `NavMesh::bake_colliders`'s.
    pub(crate) fn colliders(colliders: &[Collider], bounds: Bounds, agent: &Agent) -> Self {
        Self::of(colliders.to_vec(), bounds, agent, Vec::new(), false, Stage::Voxelising { ground: None })
    }

    fn of(
        colliders: Vec<Collider>,
        bounds: Bounds,
        agent: &Agent,
        anchors: Vec<[f64; 3]>,
        over_sea: bool,
        stage: Stage,
    ) -> Self {
        Self { colliders, bounds, agent: *agent, anchors, over_sea, stage }
    }

    /// Does the next slice of the bake, the ground read from `ground` while it is sampled, and links laid where
    /// `walker` crosses (none without one); the mesh once it is whole, after which it answers none.
    pub fn step(&mut self, ground: &dyn Terrain, walker: Option<&dyn Walker>) -> Option<NavMesh> {
        let (bounds, agent) = (self.bounds, self.agent);
        self.stage = match core::mem::replace(&mut self.stage, Stage::Done) {
            Stage::Sampling { mut heights, rows } => {
                let more = rows + SAMPLE_ROWS;
                raster::sample_rows(ground, bounds, &agent, rows..more, &mut heights);
                if more < raster::rows(bounds, &agent) {
                    Stage::Sampling { heights, rows: more }
                } else {
                    Stage::Voxelising { ground: raster::sampled(bounds, &agent, heights) }
                }
            }
            Stage::Voxelising { ground } => {
                let walks = !self.over_sea;
                let solid = Box::new(raster::voxelise(&self.colliders, self.floor(&ground), bounds, &agent, walks));
                Stage::Opening { ground, solid }
            }
            // The solid is let go of as the open surface is built: the two at once would double the bake's memory.
            Stage::Opening { ground, solid } => {
                Stage::Eroding { ground, field: Box::new(compact::open(*solid, &agent)) }
            }
            Stage::Eroding { ground, mut field } => {
                compact::erode(&mut field, &agent);
                Stage::Linking { ground, field, linking: Linking::new(&self.colliders, &agent) }
            }
            Stage::Linking { ground, field, mut linking } => match walker {
                None => Stage::Partitioning { ground, field, links: Vec::new() },
                Some(walker) if linking.step(walker, self.floor(&ground), &agent, LINK_TICKS) => {
                    Stage::Partitioning { ground, field, links: linking.links() }
                }
                Some(_) => Stage::Linking { ground, field, linking },
            },
            Stage::Partitioning { ground, mut field, links } => {
                let joins = links::joins(&field, &links);
                regions::partition(&mut field, &joins, &self.anchors, self.over_sea);
                Stage::Spotting { ground, field, links }
            }
            Stage::Spotting { ground, field, links } => {
                let spots = spots::bake(&field, &self.colliders, ground.as_ref(), self.floor(&ground), bounds);
                Stage::Outlining { ground, field, found: (spots, links) }
            }
            Stage::Outlining { ground, field, found } => {
                let outlines = contours::build(&field);
                Stage::Laying { ground, field, found, outlines }
            }
            Stage::Laying { ground, field, found, outlines } => {
                let grid = field.grid;
                let polys = poly::build(&outlines, grid.cell, grid.voxel);
                return Some(self.assembled(ground, grid, polys, found));
            }
            Stage::Done => Stage::Done,
        };
        None
    }

    /// The bake's every slice at once.
    #[must_use]
    pub fn finish(mut self, ground: &dyn Terrain, walker: Option<&dyn Walker>) -> NavMesh {
        loop {
            if let Some(mesh) = self.step(ground, walker) {
                return mesh;
            }
        }
    }

    /// The mesh from its polys over a field's grid, each corner lifted onto the true surface nearest its own level
    /// rather than its voxel's rounded top (within a step where the ground's cells round it straddle a step), with its
    /// firing spots, and its links laid (the last slice).
    fn assembled(
        &self,
        ground: Option<Heights>,
        grid: raster::Grid,
        (mut corners, polys): (Vec<poly::Corner>, Vec<poly::Poly>),
        (spots, links): (Vec<Spot>, Vec<Link>),
    ) -> NavMesh {
        let (colliders, climb) = (&self.colliders, self.agent.climb);
        let footprints = Footprints::new(colliders);
        let edged = ground.as_ref().map(|heights| Edged(heights, climb));
        let floor: &dyn Terrain = match &edged {
            Some(heights) => heights,
            None if self.over_sea => &OverSea,
            None => &Flat,
        };
        for corner in &mut corners {
            let (x, y) = (grid.min_x + corner.x * grid.cell, grid.min_y + corner.y * grid.cell);
            // Where the cells round it straddle a step, at a storey's or a cliff's edge, a surface farther off than a
            // step is another floor's or rock's. Elsewhere a corner the slicer made lies on a chord and is lifted.
            let surface = collider::surface_near(footprints.near(colliders, x, y), floor, (x, y, 0.0), Some(corner.z));
            let edge = ground.as_ref().is_some_and(|heights| heights.blended_height_at(x, y, climb).is_none());
            if !edge || (surface - corner.z).abs() <= climb {
                corner.z = surface;
            }
        }
        let mesh = Mesh::new(corners, polys, self.agent.height);
        let obstacles = Obstacles::new(mesh.polys.len());
        let mut navmesh = NavMesh {
            agent: self.agent,
            min_x: grid.min_x,
            min_y: grid.min_y,
            cell: grid.cell,
            colliders: colliders.clone(),
            footprints,
            ground,
            mesh,
            spots,
            obstacles,
            search: Scratch::default(),
            joined: Vec::new(),
        };
        navmesh.lay(links);
        navmesh
    }

    /// The floor the course stands on: the ground sampled, else the sea or open ground at 0.
    fn floor<'floor>(&self, ground: &'floor Option<Heights>) -> &'floor dyn Terrain {
        match ground {
            Some(heights) => heights,
            None if self.over_sea => &OverSea,
            None => &Flat,
        }
    }
}

const fn sampling() -> Stage {
    Stage::Sampling { heights: Vec::new(), rows: 0 }
}

fn colliders(blocks: &[Block]) -> Vec<Collider> {
    blocks.iter().copied().map(Collider::from).collect()
}
