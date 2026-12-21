//! Feed the same tiled baker and search from the Keel, the wreck and the relay yard.
mod common;

use common::{IDLE, PLAIN, Rig};
use mission::foes::mesh::{
    APRON_BOUNDS, Apron, ApronChanges, BOUNDS, Body, VESSEL_BOUNDS, Vessel, Wreck, apron_colliders, at, colliders,
};
use mission::navigation::{Block, Bounds, Cell, Collider, Flow, Stream, Terrain, TileMap, Travel};
use mission::{Command, Held, Step, deck};

fn surface(bounds: Bounds, body: Body) -> Stream {
    let mut stream = Stream::new(TileMap::new(bounds, body.agent(), 16).expect("valid geometry"));
    stream.focus(bounds);
    stream
}

fn bake(stream: &mut Stream, terrain: &dyn Terrain) {
    stream.advance(terrain, usize::MAX);
    assert_eq!((stream.pending(), stream.failed()), (0, 0));
}

fn path(map: &TileMap, from: [f64; 3], to: [f64; 3]) -> Option<Vec<[f64; 3]>> {
    let field = Flow::to(map, map.cell(to)?, &Travel::default())?;
    field.path(map, map.cell(from)?)?.into_iter().map(|cell| map.centre(cell)).collect()
}

#[test]
fn the_keel_is_walkable_through_both_thresholds_and_around_its_fixtures() {
    let mut stream = surface(VESSEL_BOUNDS, Body::Civilian);
    bake(&mut stream, &Vessel);
    let map = stream.map();
    let route = path(map, [0., -6.15, 0.], [0., 16., 0.]).expect("from the orbit spawn to the forward bay");
    assert!(route.iter().any(|point| point[1].abs() < 0.2));
    assert!(map.cell([-5.781, -8.66, 0.]).is_none());
    assert!(map.cell([0., -11.8, 0.]).is_none(), "the chart pedestal");
    let passage = [0., -4.5, 0.];
    for (x, z) in [(0., -16.7), (-4.8, -13.34), (4.8, -13.34)] {
        path(map, passage, [x, z, 0.]).expect("bridge windows reachable from the passage");
    }
    for degrees in [-72., -36., 36., 72.] {
        let angle = f64::to_radians(degrees);
        let centre = [4.75 * libm::sin(angle), -11.8 - 4.75 * libm::cos(angle), 0.];
        let steps = path(map, passage, centre).expect("window transmat pad reachable from the passage");
        let end = steps.last().expect("path ends on the pad");
        assert!(libm::hypot(end[0] - centre[0], end[1] - centre[1]) < 0.70);
    }
    for y in 0..map.height() {
        for x in 0..map.width() {
            if let Some([east, north, _]) = map.centre(Cell { x, y, layer: 0 }) {
                assert!(deck::walk(east, north), "deck collision at {east}, {north}");
            }
        }
    }
}

#[test]
fn the_orbit_tick_stops_at_the_glass_and_slides_round_it_in_either_direction() {
    for side in [-1., 1.] {
        let mut rig = Rig::kestrel(PLAIN);
        rig.start(Step::Orbit);
        rig.ticks(90, Held { z: 1., ..IDLE });
        assert!((rig.run.player.z + 9.89).abs() < 1e-9);
        rig.ticks(12, Held { x: side, z: 1., ..IDLE });
        let pilot = rig.run.player;
        assert!(pilot.x * side > 0.25 && pilot.z < -9.89);
        assert!(deck::walk(pilot.x, pilot.z));
        assert!((libm::hypot(pilot.x, pilot.z + 11.8) - 1.91).abs() < 1e-9);
    }
}

#[test]
fn the_same_gangway_is_too_narrow_for_the_truck_and_both_bulwark_shoulders() {
    for body in [Body::Soldier, Body::Skitterling, Body::Husk, Body::Bulwark, Body::Panther] {
        let mut stream = surface(VESSEL_BOUNDS, body);
        bake(&mut stream, &Vessel);
        assert_eq!(
            stream.map().cell([0., 0., 0.]).is_none(),
            matches!(body, Body::Bulwark | Body::Panther),
            "{body:?}"
        );
    }
}

#[test]
fn a_temporary_low_obstruction_checks_headroom_even_for_equal_shoulder_widths() {
    let obstruction = Collider::Trunk(Block { min_x: -2., max_x: 4., min_y: -0.2, max_y: 0.2, bottom: 1.5, top: 3. });
    let (from, to) = ([0., -3., 0.], [0., 3., 0.]);
    for body in [Body::Skitterling, Body::Husk] {
        let mut stream = surface(VESSEL_BOUNDS, body);
        stream.sync(&[obstruction]);
        bake(&mut stream, &Vessel);
        assert_eq!(path(stream.map(), from, to).is_some(), body == Body::Skitterling);
        stream.sync(&[]);
        bake(&mut stream, &Vessel);
        assert!(path(stream.map(), from, to).is_some());
    }
}

#[test]
fn blowing_the_plate_and_extending_the_bridge_only_opens_the_ways_the_body_can_walk() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    let before = colliders(&rig.run);
    rig.run.turbine_at = Some(rig.run.t);
    rig.run.breach_at = Some(rig.run.t);
    rig.run.t += 2.;
    let after = colliders(&rig.run);
    let gallery = Bounds { min_y: 182.5, max_y: 211.5, ..BOUNDS };
    let (west, east) = (at(-24., 196.), at(24., 196.));
    for body in [Body::Soldier, Body::Skitterling, Body::Husk, Body::Civilian] {
        let mut stream = surface(gallery, body);
        stream.sync(&before);
        bake(&mut stream, &Wreck);
        assert!(stream.map().cell(at(0., 196.5)).is_none());
        assert!(path(stream.map(), west, at(-18., 196.)).is_none());
        stream.sync(&after);
        assert!(stream.pending() > 0);
        bake(&mut stream, &Wreck);
        assert!(path(stream.map(), west, at(0., 196.5)).is_some(), "bridge remains closed to {body:?}");
        let route = path(stream.map(), west, east);
        assert_eq!(route.is_some(), matches!(body, Body::Skitterling | Body::Husk), "east sill for {body:?}");
        if let Some(points) = route {
            assert!(points.iter().any(|[x, _, high]| (x - 21.).abs() < 0.5 && *high > 1.2));
            for [x, z, _] in points {
                assert_eq!(rig.run.cover_at(x, z), 0.);
            }
        }
    }
}

fn strike(x: f64) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    rig.run.host.clear();
    rig.run.player.pitch = 0.;
    rig.run.player.x = x;
    rig.run.player.z = -90.;
    rig.command(Command::SelectStrike);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    rig.ticks(144, IDLE);
    assert!(rig.run.crater_depth(x, -110.) > 0.5);
    rig
}

#[test]
fn a_real_strike_removes_cover_and_the_next_route_follows_the_excavation() {
    let mut yard = Rig::kestrel(PLAIN);
    yard.start(Step::Pad);
    assert!(Apron(&yard.run).stands_at(0., -87.));
    assert!(!Apron(&yard.run).stands_at(5., -87.));
    let mut stream = surface(APRON_BOUNDS, Body::Soldier);
    let mut changes = ApronChanges::default();
    changes.sync(&yard.run, &mut stream);
    bake(&mut stream, &Apron(&yard.run));
    let (from, to) = ([16., -115., 0.], [16., -103., 0.]);
    let around = path(stream.map(), from, to).expect("walk around the panel");
    assert!(around.iter().any(|[x, _, _]| (x - 16.).abs() > 1.92));
    let hit = strike(16.);
    changes.sync(&hit.run, &mut stream);
    assert!(stream.pending() > 0 && stream.pending() < stream.map().len());
    bake(&mut stream, &Apron(&hit.run));
    let through = path(stream.map(), from, to).expect("walk through the gap");
    assert!(through.iter().all(|[x, _, _]| (x - 16.).abs() < 0.25));
    assert!(through.iter().any(|[_, _, height]| *height < -0.5));
    for [x, z, height] in through {
        assert_eq!(height, -hit.run.crater_depth(x, z));
        assert_eq!(hit.run.cover_at(x, z), 0.);
    }
    changes.sync(&hit.run, &mut stream);
    assert_eq!(stream.pending(), 0);
}

#[test]
fn a_crater_and_its_reset_dirty_the_ground_even_when_no_colliders_change() {
    let mut yard = Rig::kestrel(PLAIN);
    yard.start(Step::Pad);
    let hit = strike(40.);
    assert_eq!(apron_colliders(&yard.run), apron_colliders(&hit.run));
    let mut stream = surface(APRON_BOUNDS, Body::Panther);
    let mut changes = ApronChanges::default();
    let sample = [40., -110., 0.];
    for (run, deep) in [(&yard.run, false), (&hit.run, true), (&yard.run, false)] {
        changes.sync(run, &mut stream);
        assert!(stream.map().cell(sample).is_none(), "stale sample");
        bake(&mut stream, &Apron(run));
        let map = stream.map();
        let [x, z, _] = sample;
        let cell = map.cell([x, z, -run.crater_depth(x, z)]).expect("yard floor");
        assert_eq!(map.centre(cell).expect("baked centre")[2] < -0.5, deep);
        assert!(path(map, [0., -130., 0.], [0., -96., 0.]).is_some(), "room for the upright hull");
    }
}
