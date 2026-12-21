//! A path's corners set on the polys of its run: reading only the run's polys near each corner answers as reading
//! the whole run does.

use super::*;
use crate::common::{AGENT, Rules};

/// A 48 m square field of pillars, steps and a deck walked under and onto, so runs pass over and under each other.
fn course() -> NavMesh {
    let block = |min_x: f64, min_y: f64, wide: f64, top: f64, bottom: f64| Block {
        min_x,
        min_y,
        max_x: min_x + wide,
        max_y: min_y + wide,
        top,
        bottom,
    };
    let mut blocks = Vec::new();
    for row in 0..5 {
        for column in 0..5 {
            let (x, y) = (-20.0 + f64::from(column) * 9.0, -20.0 + f64::from(row) * 9.0);
            blocks.push(block(x, y, 1.5, 3.0, 0.0));
            blocks.push(block(x + 3.0, y + 3.0, 2.4, 0.3 * f64::from((row + column) % 3), 0.0));
        }
    }
    // A deck over the field's middle, high enough to walk under, and its stair of steps.
    blocks.push(Block { min_x: -6.0, min_y: -6.0, max_x: 6.0, max_y: 0.0, top: 2.4, bottom: 2.1 });
    for step in 0..8 {
        let at = 6.0 + f64::from(step) * 0.5;
        blocks.push(Block {
            min_x: at,
            min_y: -6.0,
            max_x: at + 0.5,
            max_y: 0.0,
            top: 2.4 - 0.3 * f64::from(step),
            bottom: 0.0,
        });
    }
    NavMesh::bake(&blocks, Bounds { min_x: -24.0, min_y: -24.0, max_x: 24.0, max_y: 24.0 }, &AGENT, &Rules)
}

#[test]
fn a_corner_reads_the_same_poly_from_the_runs_polys_near_it_as_from_the_whole_run() {
    let navmesh = course();
    let mesh = &navmesh.mesh;
    assert!(mesh.polys.len() > 50, "{} polys", mesh.polys.len());
    let mut seed = 11_u64;
    let mut next = |most: usize| {
        seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
        usize::try_from(seed >> 33).unwrap_or(0) % most
    };
    let (mut runs, mut corners, mut far) = (0, 0, 0);
    for _ in 0..120 {
        let (start, goal) = (next(mesh.polys.len()), next(mesh.polys.len()));
        let Some(corridor) = navmesh.search(start, goal, None, false) else { continue };
        let run: Vec<usize> = corridor.into_iter().filter(|&node| node < mesh.polys.len()).collect();
        runs += 1;
        let sorted = run_of(&run);
        // Each poly's middle and corners, and points round them up to past the snap, at levels over and under.
        for &poly in &run {
            let (cx, cy) = mesh.centres[poly];
            let mut points = vec![(cx, cy)];
            points.extend((0..mesh.polys[poly].corners.len()).map(|at| mesh.corner(poly, at)));
            points.extend((0..6).map(|_| (cx + next(81) as f64 / 10.0 - 4.0, cy + next(81) as f64 / 10.0 - 4.0)));
            for (x, y) in points {
                for level in [mesh.levels[poly], mesh.levels[poly] + 2.4, mesh.levels[poly] - 2.4, 0.0] {
                    let whole = mesh.scan(x, y, &run, Some(level));
                    assert_eq!(mesh.scan_run(x, y, &sorted, Some(level)), whole, "({x}, {y}) at {level}");
                    corners += 1;
                    far += usize::from(whole.is_none());
                }
            }
        }
        // A run read twice over, as a corridor that comes back on itself, answers by each poly's first place.
        let doubled: Vec<usize> = run.iter().chain(run.iter().rev()).copied().collect();
        let (x, y) = mesh.centres[run[run.len() / 2]];
        assert_eq!(mesh.scan_run(x, y, &run_of(&doubled), Some(0.0)), mesh.scan(x, y, &doubled, Some(0.0)));
    }
    assert!(runs > 90 && corners > 10_000, "{runs} runs, {corners} points");
    assert!(far > 0 && far * 2 < corners, "{far} of {corners} points on no poly of the run");
}
