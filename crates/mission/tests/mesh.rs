//! The wreck's navmesh (`foes::mesh`): the galleries baked as a foe walks them, the same each time, a path keeping to
//! the lanes and doorways, over the ledges and never through a wall, a sealed door or standing cover.
mod common;

use common::{PLAIN, Rig};
use mission::foes::mesh::{at, bake};
use mission::maze::{Structure, WALLS};
use mission::passages::section;
use mission::tables::Step;

fn breach() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    rig
}

/// Every 5 cm along `path`, the point stands in a passage's lane, outside every hull wall and clear of standing cover.
fn keeps_to_the_floor(rig: &Rig, path: &[[f64; 3]]) {
    for leg in path.windows(2) {
        let (from, to) = (leg[0], leg[1]);
        let steps = (libm::ceil(libm::hypot(to[0] - from[0], to[1] - from[1]) / 0.05) as u32).max(1);
        for step in 0..=steps {
            let along = f64::from(step) / f64::from(steps);
            let (x, z) = (from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along);
            assert!(
                section(z).is_none_or(|(middle, radius, _)| (x - middle).abs() <= radius),
                "left the lane at ({x}, {z})"
            );
            assert!(
                WALLS.iter().all(|wall| matches!(wall.kind, Structure::Mantle | Structure::Climb)
                    || (x - wall.x).abs() >= wall.w * 0.5
                    || (z - wall.z).abs() >= wall.depth * 0.5),
                "walked through a wall at ({x}, {z})"
            );
            assert_eq!(rig.run.cover_at(x, z), 0.0, "walked through cover at ({x}, {z})");
        }
    }
}

#[test]
fn a_chase_between_galleries_bakes_the_same_each_time_and_takes_the_central_doorways() {
    let rig = breach();
    let (from, to) = (at(16., 196.), at(-15., 70.));
    let path = bake(&rig.run).find_path(from, to).expect("no way between the galleries");
    assert_eq!(bake(&rig.run).find_path(from, to), Some(path.clone()), "a second bake laid another path");
    keeps_to_the_floor(&rig, &path);
    for doorway in [189., 77.] {
        let leg = path.windows(2).find(|leg| (leg[0][1] - doorway) * (leg[1][1] - doorway) <= 0.).expect("no doorway");
        let along = (doorway - leg[0][1]) / (leg[1][1] - leg[0][1]);
        let x = leg[0][0] + (leg[1][0] - leg[0][0]) * along;
        assert!(x.abs() <= 3.4, "cut through the bulkhead at z {doorway}, x {x}");
    }
}

#[test]
fn a_foe_walks_over_a_ledge_where_the_ribs_leave_no_way_round() {
    let rig = breach();
    let mesh = bake(&rig.run);
    for (from, to) in [((24., 70.), (18., 70.)), ((-24., 70.), (-18., 70.)), ((24., 196.), (18., 196.))] {
        let (from, to) = (at(from.0, from.1), at(to.0, to.1));
        let path = mesh.find_path(from, to).expect("no way over the ledge");
        let length = mesh.path_length(from, to).expect("no length over the ledge");
        assert!(length < 7., "went round the ledge at {from:?}: {length} m");
        keeps_to_the_floor(&rig, &path);
    }
}

#[test]
fn a_sealed_door_parts_the_galleries_until_it_opens() {
    let mut rig = breach();
    let (bay, beyond) = (at(-24., 196.), at(-18., 196.));
    let (near, far) = (at(4.5, 270.), at(0., 290.));
    let sealed = bake(&rig.run);
    assert_eq!(sealed.find_path(bay, beyond), None, "through the demolition plate");
    assert_eq!(sealed.find_path(near, far), None, "through the pressure shutter");
    rig.run.breach_at = Some(rig.run.t);
    rig.run.age = 10.;
    let open = bake(&rig.run);
    assert!(open.path_length(bay, beyond).is_some_and(|length| length < 7.), "the plate's gap stayed shut");
    assert!(open.path_length(near, far).is_some_and(|length| length < 26.), "the shutter stayed shut");
}
