//! A compact, steep flight on a raised pad. Two more decks cross its footprint overhead.
use super::super::{Land, ground};
use crate::stage::Stage;
use crate::traversal::Travel;
use crate::{Options, Profile, Run};

fn landing(yaw: f64, sign: i32) -> Land {
    let (sine, cosine) = (libm::sin(yaw), libm::cos(yaw));
    let top = 1.655 + 1.;
    let along = f64::from(sign) * top;
    let solids = [
        (0, [0., 0., 0.], [7., 0.12, 9.], yaw),
        (if sign > 0 { 4 } else { 5 }, [0., 0.12, 0.], [2.4, 3.76, 3.31], yaw),
        (0, [along * sine, 3.64, along * cosine], [4., 0.24, 2.], yaw),
        (0, [0., 7.4, 0.], [7., 0.24, 9.], yaw),
        (0, [0., 11.16, 0.], [7., 0.24, 9.], yaw),
    ];
    let bytes = ground::bytes(&ground::Ground {
        west: -10,
        north: -10,
        side: 21,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 10.), (90., 10.), (180., 10.), (270., 10.)],
        solids: &solids,
    });
    Land::read(&bytes).expect("stacked decks")
}

#[test]
fn walk_the_steepest_flight_in_both_directions_without_jumping() {
    for yaw in [0., -0.59, 1.57] {
        for sign in [-1, 1] {
            let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
            run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
            run.stand_on(landing(yaw, sign));
            let (sine, cosine) = (libm::sin(yaw), libm::cos(yaw));
            let at = |i: i32| {
                let z = f64::from(i * sign) * 0.109;
                (sine * z, cosine * z)
            };
            (run.player.x, run.player.z) = at(-24);
            run.player.motion.height = 0.12;
            for (way, goal) in [(1, 3.88), (-1, 0.12)] {
                for i in -23..=24 {
                    let (x, z) = at(i * way);
                    run.ground_move(x, z);
                    assert!(
                        (run.player.x - x).abs() + (run.player.z - z).abs() < 1e-6,
                        "blocked at {i} on {yaw} {way}"
                    );
                    assert_eq!(run.player.motion.kind, Travel::Ground, "lost footing at {i} on {yaw} {way}");
                }
                assert!((run.player.motion.height - goal).abs() < 0.001);
            }
        }
    }
}

#[test]
fn shots_stops_and_footing_use_the_same_inclined_slab() {
    let land = landing(0., 1);
    for z in [-1., 0., 1.] {
        let y = 2. + z * 3.76 / 3.31;
        let (id, t) = land.field.nearest([0., 6., z], [0., -1., 0.], 8.).expect("tread");
        assert_eq!(id, 1);
        assert!((6. - t - y).abs() < 1e-6);
        assert!((land.floor_at(0., z, y, 0.) - y).abs() < 1e-6);
        assert!(land.clear_at(0., z, y, 0.23));
        assert!(!land.field.blocked([0., y + 0.02, z], 0.1, 0.5));
        assert!(land.field.blocked([0., y - 0.09, z], 0.1, 0.1));
        assert!((land.floor_at(0., z, 7.64, 0.23) - 7.64).abs() < 1e-6);
        assert!((land.ceiling(0., z, 0.23, 7.64) - 11.16).abs() < 1e-6);
    }
    assert!(land.clear_at(0., 1., 0.12, 0.23));
    assert!(land.field.nearest([-1., 1., 1.], [1., 0., 0.], 2.).is_none());
    assert!(!land.standing(1000));
}

#[test]
fn a_crater_under_a_pad_or_deck_moves_neither_boots_nor_hit_boxes() {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
    run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
    run.stand_on(landing(0., 1));
    let (x, z) = (2., -2.);
    let soldier = run.spawn(crate::tables::Kind::Soldier, x, z, 0.);
    (run.player.x, run.player.z) = (x, z);
    run.damage.dig_pit(crate::destruction::Pit { x, z, radius: 6., depth: 1., lip: 0., to: None });
    assert_eq!(run.crater_depth(x, z), 1.);
    for floor in [0.12, 7.64, 11.4] {
        run.host[soldier].lift = floor;
        run.player.motion.height = floor;
        assert_eq!(run.feet(), floor);
        assert_eq!(run.rifle_origin(&run.host[soldier]), floor + 0.018);
    }
    // Beyond the foundation the same blast still cuts the soil.
    run.player.x = 4.5;
    run.player.motion.height = 0.;
    assert!(run.feet() < -0.5);
}
