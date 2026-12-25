//! Exercise the actual live steering and the previous pursuit field side by side.

use super::{Routes, mesh, navigation};
use crate::navigation::Flow;
use crate::parts::Status;
use crate::tables::{Kind, Step};
use crate::{Act, Command, Input, Options, Profile, Run};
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
    run.request_yard_route();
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

#[test]
fn short_reversals_across_a_streaming_seam_preserve_detailed_guidance() {
    for z in [70., 72.] {
        let mut run = scene(Step::Survivors);
        run.player.z = 80.;
        run.tick(&Input::default());
        run.host.clear();
        run.route.alerted = [true; 2];
        (run.player.x, run.player.z) = (-19.25, z);
        run.spawn(Kind::Husk, 12.5, 74.3, 0.);
        let mut lo = z;
        let mut hi = z;
        for tick in 0..420 {
            let mut input = Input::default();
            input.held.z = if (tick + 4) % 16 < 8 { 1. } else { -1. };
            run.tick(&input);
            lo = super::min(lo, run.player.z);
            hi = super::max(hi, run.player.z);
            if tick >= 300 {
                let foe = &run.host[0];
                assert_ne!(run.route_direction(foe.x, foe.z).expect("settled chase"), (0., 0.));
            }
        }
        assert!(lo < z && z < hi);
    }
}

fn climb_cover(kind: Kind, z: f64, height: f64) -> Run {
    let mut run = scene(Step::Breach);
    run.breach_at = Some(0.);
    run.turbine_at = Some(-10.);
    run.route.alerted = [true; 2];
    (run.player.x, run.player.z) = (8.85, z);
    run.spawn(kind, 27.8, 200.8, 0.);
    for tick in 0..180 {
        let mut input = Input::default();
        if tick == 120 {
            assert!(field(&run).complete());
            input.held.x = 1.;
            input.acts.push(Act::Command(Command::Jump));
        }
        run.tick(&input);
    }
    assert!((run.player.motion.height - height).abs() < 0.001);
    run
}

#[test]
fn skitters_climb_the_panel_the_pilot_stands_on_and_follow_them_down_again() {
    for (z, high) in [(196.48, 1.2), (197.44, 1.8)] {
        let mut run = climb_cover(Kind::Skitter, z, high);
        for _ in 0..1200 {
            run.tick(&Input::default());
            if run.player.hp < 100. {
                break;
            }
            let foe = &run.host[0];
            assert!(foe.status != Status::Attack || foe.lift == high, "bit from below");
            assert!(run.routing.as_ref().is_some_and(|cache| cache.flow.is_some()));
        }
        assert!(run.player.hp < 100., "never got up on the {high} m panel");
        assert_eq!(run.cover_at(run.player.x, run.player.z), high, "the panel stands");
        run.player.hp = 100.;
        run.player.yaw = core::f64::consts::FRAC_PI_2;
        let mut input = Input::default();
        input.held.z = 1.;
        input.acts.push(Act::Command(Command::Jump));
        for tick in 0..240 {
            run.tick(&input);
            input.acts.clear();
            if tick == 25 {
                input.held.z = 0.;
            }
            if run.player.hp < 100. {
                break;
            }
        }
        assert!(run.player.hp < 100., "lost the chase after leaving {high} m support");
        assert!(ready(&mut run).panel.is_none());
    }
}

#[test]
fn husks_can_break_both_supports_and_follow_the_pilot_down() {
    for (z, high) in [(196.48, 1.2), (197.44, 1.8)] {
        let mut run = climb_cover(Kind::Husk, z, high);
        let before = field(&run).clone();
        for _ in 0..1200 {
            run.tick(&Input::default());
            if run.player.hp < 100. {
                break;
            }
        }
        assert_eq!(run.cover_at(run.player.x, run.player.z), 0.);
        assert_eq!(run.player.motion.height, 0.);
        assert!(run.player.hp < 100.);
        let after = ready(&mut run);
        assert!(after.panel.is_none());
        assert!(!before.current(after.stream.map()));
    }
}

#[test]
fn either_side_of_a_perch_has_a_ground_goal_even_with_only_one_boot_on_the_edge() {
    for (z, high) in [(196.48, 1.2), (197.44, 1.8)] {
        let mut run = climb_cover(Kind::Skitter, z, high);
        for x in [9.46, 10.54] {
            run.player.x = x;
            run.tick(&Input::default());
            assert_eq!(run.cover_at(x, z), 0.);
            assert_eq!(run.player.motion.height, high);
            let cache = ready(&mut run);
            let map = cache.stream.map();
            let panel = cache.panel.expect("boot still on panel");
            assert_eq!(map.cell(mesh::at(panel.x, panel.z)), None);
            let flow = cache.flow.as_ref().expect("approach");
            for side in [-1., 1.] {
                let start = map.cell(mesh::at(panel.x + 2. * side, z)).expect("open deck");
                let path = flow.path(map, start).expect("approach on this side");
                let &end = path.last().expect("end");
                assert_eq!(flow.cost(map, end), Some(0));
                assert!(path.iter().all(|&cell| {
                    let [tx, _, _] = map.centre(cell).expect("ground");
                    (tx - panel.x) * side > panel.wx
                }));
            }
        }
    }
}

#[test]
fn every_wreck_centre_fits_the_live_lane_and_cover() {
    use crate::navigation::{Cell, TileMap};
    for step in [Step::Breach, Step::Survivors] {
        let run = scene(step);
        let mut map = TileMap::new(mesh::BOUNDS, mesh::AGENT, super::SIDE).expect("map");
        let solids = mesh::colliders(&run);
        for tile in 0..map.len() {
            assert!(map.rebuild(tile, &mesh::Wreck, &solids));
        }
        let mut centres = 0;
        for y in 0..map.height() {
            for x in 0..map.width() {
                if let Some([x, z, _]) = map.centre(Cell { x, y, layer: 0 }) {
                    assert!(navigation::free(&run, x, z), "{step:?} blocked at {x}, {z}");
                    assert_eq!(run.cover_at(x, z), 0., "{step:?} cover at {x}, {z}");
                    centres += 1;
                }
            }
        }
        assert!(centres > 50_000);
    }
}

#[test]
fn a_pilot_pressed_against_cover_still_roots_the_detailed_field() {
    let mut run = scene(Step::Breach);
    (run.player.x, run.player.z) = (10.6, 196.2);
    run.spawn(Kind::Skitter, 16., 196., 0.);
    assert_eq!(run.cover_at(10.6, 196.2), 0.);
    let cache = ready(&mut run);
    // Clearance closes the pilot's own cell beside the panel; the field must still root next to it.
    assert_eq!(cache.stream.map().cell(mesh::at(10.6, 196.2)), None);
    assert_ne!(run.route_direction(16., 196.).expect("detailed"), (0., 0.));
}

#[test]
fn a_far_wave_widening_the_surface_leaves_the_near_pack_on_its_field() {
    let mut run = scene(Step::Survivors);
    (run.player.x, run.player.z) = (-19.25, 70.);
    run.spawn(Kind::Husk, 12.5, 74.3, 0.);
    ready(&mut run);
    let near = field(&run).clone();
    run.spawn(Kind::Skitter, 16., 196., 0.);
    run.prepare_routes();
    let mut waited = 0;
    while run.routing.as_ref().expect("routes").stream.pending() > 0 {
        assert_ne!(run.route_direction(12.5, 74.3).expect("near pack keeps its field"), (0., 0.));
        assert!(Arc::ptr_eq(&near, field(&run)));
        run.prepare_routes();
        waited += 1;
        assert!(waited < 600, "the surface never finished");
    }
    assert!(waited > 0);
    // A fresh flood over the grown surface reaches the far wave too.
    for _ in 0..512 {
        if let Some(direction) = run.route_direction(16., 196.) {
            assert_ne!(direction, (0., 0.));
            return;
        }
        run.prepare_routes();
    }
    panic!("the far wave never joined the detailed field");
}
