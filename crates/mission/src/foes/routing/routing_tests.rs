//! Exercise the actual live steering and the previous pursuit field side by side.

use super::{Routes, mesh, navigation};
use crate::navigation::Flow;
use crate::tables::{Kind, Step};
use crate::{Options, Profile, Run};
use alloc::sync::Arc;

fn scene(step: Step) -> Run {
    let mut run = Run::new(Profile::new_file(), None, Options { assist: false, steady: false, story: false }, 1847);
    run.start(step);
    run.host.clear();
    run
}

fn ready(run: &mut Run) -> &Routes {
    for _ in 0..512 {
        run.prepare_routes();
        if run.routing.as_ref().and_then(|cache| cache.flow.as_ref()).is_some_and(|flow| flow.complete()) {
            let cache = run.routing.as_deref().expect("routes");
            assert_eq!(cache.stream.failed(), 0);
            return cache;
        }
    }
    panic!("did not finish the field for {:?} at {:?}", run.step, (run.player.x, run.player.z))
}

fn field(run: &Run) -> &Arc<Flow> {
    run.routing.as_ref().and_then(|cache| cache.flow.as_ref()).expect("field")
}

#[test]
fn an_actual_detour_uses_the_detailed_route_and_keeps_the_same_field_for_the_pack() {
    let mut run = scene(Step::Breach);
    (run.player.x, run.player.z) = (13.5, 196.);
    run.spawn(Kind::Skitter, 8.6, 196., 0.);
    let coarse = navigation::Field::to(&run, 13.5, 196.);
    assert!(coarse.waypoint(8.6, 196.).is_some());
    run.prepare_routes();
    assert!(run.route_direction(8.6, 196.).is_none());
    assert!(run.routing.as_ref().expect("starting").stream.pending() > 0);
    ready(&mut run);
    let initial = field(&run).clone();
    let (dx, dz) = run.route_direction(8.6, 196.).expect("around panel");
    assert_ne!(coarse.pursuit(8.6, 196.), (dx, dz));
    let mut replica = run.clone();
    for game in [&mut run, &mut replica] {
        game.pursue(crate::tick::DT);
        let foe = &game.host[0];
        assert!(((foe.x - 8.6) * dz - (foe.z - 196.) * dx).abs() < 1e-10);
        for row in 0..16 {
            for col in 0..8 {
                let (x, z) = (6. + f64::from(col) * 0.25, 195. + f64::from(row) * 0.25);
                assert!(game.route_direction(x, z).is_some(), "no direction at {x}, {z}");
            }
        }
        assert!(Arc::ptr_eq(&initial, field(game)));
    }
    assert_eq!(run, replica);
    run.smash_cover(10., 196.);
    run.prepare_routes();
    assert!(!initial.current(run.routing.as_ref().expect("cache").stream.map()));
    assert!(initial.current(replica.routing.as_ref().expect("independent clone").stream.map()));
}

#[test]
fn the_frag_seal_changes_reachability_on_both_fields_and_a_restart_seals_it_again() {
    let mut run = scene(Step::Breach);
    for open in [false, true, false] {
        if !open {
            run.start(Step::Breach);
            assert!(run.routing.is_none());
            run.host.clear();
            run.spawn(Kind::Husk, -18., 196., 0.);
            (run.player.x, run.player.z) = (-24., 196.);
        } else {
            run.breach_at = Some(run.t);
        }
        let coarse = navigation::Field::to(&run, -24., 196.);
        assert_eq!(coarse.waypoint(-18., 196.).is_some(), open);
        ready(&mut run);
        let direction = run.route_direction(-18., 196.).expect("settled");
        assert_eq!(direction != (0., 0.), open);
    }
    run.host.clear();
    run.prepare_routes();
    assert!(run.routing.is_none());
}

#[test]
fn the_yard_orders_a_shared_rally_and_rebuilds_after_an_impact() {
    let mut run = scene(Step::Pad);
    run.spawn(Kind::Soldier, 16., -115., 0.);
    let cache = ready(&mut run);
    let map = cache.stream.map();
    assert_eq!(map.bounds(), mesh::APRON_BOUNDS);
    let before = cache.flow.as_ref().expect("rally").clone();
    assert_eq!(map.cell([0., -101., 0.]), Some(before.root()));
    assert!(run.route_direction(16., -115.).is_some());
    run.player.z = -135.;
    run.prepare_routes();
    assert!(Arc::ptr_eq(&before, field(&run)));
    run.strike_ground(16., -110., 4.);
    run.prepare_routes();
    let after = run.routing.as_ref().expect("yard");
    assert!(!before.current(after.stream.map()));
    assert!(after.stream.pending() > 0 && after.stream.pending() < after.stream.map().len());
    run.route.alerted[1] = true;
    let cache = ready(&mut run);
    assert_eq!(cache.stream.map().cell([34., -129., 0.]), Some(field(&run).root()));
    run.start(Step::Vault);
    run.prepare_routes();
    assert!(run.routing.is_none());
}

#[test]
fn running_back_and_forth_does_not_starve_the_far_end_of_a_chase() {
    let mut run = scene(Step::Survivors);
    run.player.x = -19.25;
    run.spawn(Kind::Skitter, 16., 196., 0.);
    let mut guided = 0;
    let mut changed = false;
    let mut last = None;
    for tick in 0..420 {
        run.player.z = 68.5 + f64::from((tick % 90_i32 - 45).abs()) / 15.;
        run.prepare_routes();
        if tick < 300 {
            continue;
        }
        if let Some((dx, dz)) = run.route_direction(16., 196.)
            && (dx, dz) != (0., 0.)
        {
            guided += 1;
        }
        let root = field(&run).root();
        changed |= last.is_some_and(|before| before != root);
        last = Some(root);
    }
    assert!(changed);
    assert_eq!(guided, 120);
}
