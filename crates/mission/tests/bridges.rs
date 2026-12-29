//! Bridges over an isolated gorge, water and connected lower ground. Only the last offers a way down.

mod common;

use common::deployed::{creature, deployed, wait};
use common::ground::{Ground, bytes};
use common::{IDLE, PLAIN, Rig, ticks};
use mission::land::Land;
use mission::maths::{hypot, max};
use mission::ordnance::{Landed, MASTIFF, MEERKAT_CANNON, PANTHER};
use mission::stage::Stage;
use mission::tables::Kind;
use mission::{Act, Command, Held};

const AHEAD: Held = Held { z: 1., ..IDLE };
const TOP: f64 = 12.;

/// 160 m of ground, with the gorge 40 m wide across its middle and the bridge along `x` = 0.
fn gorge() -> Land {
    let solids: Vec<_> = (-5..=5).map(|n| (8, [0., TOP - 0.4, 4. * f64::from(n)], [10., 0.4, 5.2], 0.)).collect();
    let bytes = bytes(&Ground {
        west: -80,
        north: -80,
        side: 161,
        height: &|_, z| if z.abs() < 20. { 2. } else { TOP },
        flags: &|_, z| u8::from((4. ..=20.).contains(&z.abs())),
        sides: &[(0., 78.), (90., 78.), (180., 78.), (270., 78.)],
        solids: &solids,
    });
    let mut land = Land::read(&bytes).expect("a ground");
    land.lead(0., 60., 1.5);
    land
}

fn at(z: f64) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.stage =
        Stage { play: true, combat: true, outside: true, field_support: true, mission: 1, ..Stage::default() };
    rig.run.stand_on(gorge());
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.motion.height) = (0., z, 0., TOP);
    rig.tick(IDLE);
    rig
}

#[test]
fn a_pilot_crosses_on_the_deck() {
    let mut rig = at(40.);
    for _ in 0..ticks(40.) {
        rig.tick(AHEAD);
        let me = rig.run.player;
        assert!((me.motion.height - TOP).abs() < 0.05, "at {:.2} high, {:.1} along", me.motion.height, me.z);
        if me.z < -40. {
            return;
        }
    }
    panic!("stopped at {:.1}", rig.run.player.z);
}

#[test]
fn a_pilot_stops_over_a_trapped_bank() {
    for (yaw, jumps) in [(1.571, false), (-1.571, false), (1.2, true), (-1.571, true)] {
        let mut rig = at(1.);
        rig.run.player.yaw = yaw;
        for n in 0..ticks(4.) {
            if jumps && n % 30 == 0 {
                rig.command(Command::Jump);
            }
            rig.tick(Held { sprint: true, ..AHEAD });
            assert!(rig.run.player.motion.height > TOP - 0.05, "over the side, turned {yaw}, jumping {jumps}");
        }
        assert!(rig.run.player.x.abs() > 4.5, "it was not at the side");
    }
}

#[test]
fn a_creature_comes_over_it() {
    let mut rig = at(-12.);
    let id = creature(&mut rig, Kind::Skitter, 0., 24.);
    rig.run.host.last_mut().expect("a creature").lift = TOP;
    for _ in 0..ticks(30.) {
        rig.tick(IDLE);
        let foe = rig.run.host.iter().find(|foe| foe.id == id).expect("the creature");
        let floor = foe.leap_floor().unwrap_or(foe.lift);
        assert!((floor - TOP).abs() < 0.05, "the deck is {floor:.2} high at {:.1}", foe.z);
        assert!((0.0..=1.42 + 1e-9).contains(&(foe.lift - floor)));
        if foe.z < -9. && foe.leap_floor().is_none() {
            assert!((foe.lift - TOP).abs() < 0.05, "the creature never landed on the deck");
            return;
        }
    }
    panic!("it never came");
}

/// Each vehicle, driven off level ground onto the middle of the bridge and turned to its side.
#[test]
fn a_driver_stops_at_its_side_and_backs_away() {
    for piece in [PANTHER, MEERKAT_CANNON, MASTIFF] {
        let mut rig = deployed(&[], [piece, 2, 3, 4]);
        rig.act(&Act::Call { piece });
        rig.tick(IDLE);
        rig.command(Command::Ordnance);
        wait(&mut rig, 6.);
        let car = *rig.run.vehicles.last().expect("a vehicle");
        (rig.run.player.x, rig.run.player.z) = (car.x - car.frame.size()[0] - 1., car.z);
        for _ in 0..ticks(0.6) {
            rig.tick(Held { interact: true, ..IDLE });
        }
        rig.tick(IDLE);
        rig.run.stand_on(gorge());
        let car = rig.run.vehicles.last_mut().expect("a vehicle");
        (car.x, car.y, car.z, car.yaw, car.motion.speed) = (0., TOP, 6., 0.6, 0.);
        let mut hold = |held: Held| {
            let from = *rig.run.vehicles.last().expect("a vehicle");
            for _ in 0..ticks(4.) {
                rig.run.player.yaw = 0.6;
                rig.tick(held);
                let car = rig.run.vehicles.last().expect("a vehicle");
                assert!((car.y - TOP).abs() < 0.6, "{piece} is {:.1} high at {:.1} {:.1}", car.y, car.x, car.z);
            }
            let to = rig.run.vehicles.last().expect("a vehicle");
            hypot(&[to.x - from.x, to.z - from.z])
        };
        assert!(hold(AHEAD) > 1. && hold(Held { z: -1., ..IDLE }) > 1., "{piece} stuck at the side");
    }
}

/// The soldier can get back to the road by a ramp at either end of this lower bank.
fn crossing(drop: f64, water: bool) -> Rig {
    crossing_with(drop, water, &[])
}

fn crossing_with(drop: f64, water: bool, beside: &[common::ground::Solid]) -> Rig {
    let deck = (8, [0., TOP - 0.3, 0.], [6., 0.3, 50.], 0.);
    let solids = [&[deck][..], beside].concat();
    let mut land = Land::read(&bytes(&Ground {
        west: -40,
        north: -40,
        side: 81,
        height: &|_, z| TOP - drop * ((25. - z.abs()) / 20.).clamp(0., 1.),
        flags: &|_, z| u8::from(water && z.abs() < 5.),
        sides: &[(0., 35.), (90., 35.), (180., 35.), (270., 35.)],
        solids: &solids,
    }))
    .expect("a crossing");
    land.lead(0., 30., 1.);
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
    rig.run.stand_on(land);
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.motion.height) = (2.6, 0., core::f64::consts::FRAC_PI_2, TOP);
    rig.tick(IDLE);
    rig
}

#[test]
fn walk_or_jump_off_the_deck_onto_a_connected_bank_and_pay_once_for_the_net_drop() {
    use mission::traversal::Travel;
    for (drop, hurt) in [(1.5, 0.), (3., 0.), (4., 12.), (7.5, 54.), (12., 100.)] {
        for jump in [false, true] {
            let mut rig = crossing(drop, false);
            if jump {
                rig.command(Command::Jump);
            }
            rig.until(1., AHEAD, |run| run.player.motion.kind != Travel::Ground);
            rig.until(2., AHEAD, |run| run.player.motion.kind == Travel::Ground);
            let me = rig.run.player;
            assert!(me.x > 3. && (me.motion.height + drop - TOP).abs() < 0.001);
            assert_eq!(100. - me.hp, hurt, "jump {jump}, drop {drop}");
            assert_eq!(rig.run.dead, hurt == 100.);
            assert!(rig.run.from.is_none(), "a fall has no attacker bearing");
            rig.ticks(8, IDLE);
            assert_eq!(rig.run.player.hp, me.hp);
        }
    }
}

fn take_boost(rig: &mut Rig) {
    let at = [rig.run.player.x, rig.run.player.z];
    rig.run.works.landed.push(Landed { piece: mission::support::BOOST, rank: 1, at, born: -2. });
    rig.command(Command::Use);
    assert!(rig.run.works.landed.is_empty());
    wait(rig, 0.5);
}

#[test]
fn clipping_a_ceiling_or_firing_the_pack_on_the_way_up_never_charges_the_jumps_rise() {
    let ceiling = (0, [2., TOP + 2.5, 0.], [10., 0.25, 4.], 0.);
    for (drop, hp) in [(2.8, 100.), (3., 100.), (4., 88.)] {
        for boost in [false, true] {
            let mut rig = if boost { crossing(drop, false) } else { crossing_with(drop, false, &[ceiling]) };
            if boost {
                take_boost(&mut rig);
            }
            rig.command(Command::Jump);
            rig.tick(AHEAD);
            if boost {
                rig.command(Command::Jump);
            }
            let mut apex = TOP;
            for _ in 0..150 {
                rig.tick(AHEAD);
                apex = max(apex, rig.run.player.motion.height);
            }
            assert!(if boost { apex > TOP + 1.7 } else { (apex - TOP - 0.7).abs() < 0.001 });
            let me = rig.run.player;
            assert!((me.motion.height + drop - TOP).abs() < 0.001);
            assert_eq!(me.hp, hp, "boost {boost}, drop {drop}");
        }
    }
}

#[test]
fn the_pack_can_arrest_a_fall_but_never_carries_a_pilot_out_over_deep_water() {
    use mission::traversal::Travel;
    let mut rig = crossing(10., false);
    take_boost(&mut rig);
    rig.until(2., AHEAD, |run| run.player.motion.height < TOP - 7.5);
    rig.command(Command::Jump);
    rig.tick(IDLE);
    assert_eq!(rig.run.player.motion.kind, Travel::Boost);
    rig.until(2., IDLE, |run| run.player.motion.kind == Travel::Ground);
    assert_eq!(rig.run.player.hp, 100.);
    let mut rig = crossing(14., true);
    take_boost(&mut rig);
    rig.command(Command::Jump);
    rig.ticks(10, AHEAD);
    rig.command(Command::Jump);
    rig.ticks(120, AHEAD);
    assert!((2.95..=3.).contains(&rig.run.player.x));
    assert_eq!(rig.run.player.motion.height, TOP);
    assert_eq!(rig.run.player.hp, 100.);
}

#[test]
fn step_onto_the_catwalk_beside_a_bridge_but_stop_where_it_ends_over_water() {
    let ledge = (0, [5., TOP - 1.8, 0.], [4., 0.3, 8.], 0.);
    let mut rig = crossing_with(14., true, &[ledge]);
    rig.ticks(ticks(2.), AHEAD);
    assert!((6.9..=7.).contains(&rig.run.player.x));
    assert_eq!(rig.run.player.motion.height, TOP - 1.5);
    assert_eq!(rig.run.player.hp, 100.);
}

#[test]
fn pilots_can_cross_a_dry_shoulder_and_descend_a_slope_while_cliffs_still_stop_a_run() {
    let mut land = Land::read(&bytes(&Ground {
        west: -20,
        north: -20,
        side: 41,
        height: &|x, _| TOP + x.clamp(0., 4.) + 4. * max(x - 6., 0.),
        flags: &|x, _| if x >= -2. { 1 | 8 } else { 0 },
        sides: &[(0., 18.), (90., 18.), (180., 18.), (270., 18.)],
        solids: &[],
    }))
    .expect("a hillside");
    land.lead(-4., 0., 1.);
    assert!(!land.open(0., 0.), "route planner stays conservative");
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
    rig.run.stand_on(land);
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.motion.height) = (-4., 0., core::f64::consts::FRAC_PI_2, TOP);
    rig.ticks(ticks(3.), Held { sprint: true, ..AHEAD });
    assert!((5.8..6.1).contains(&rig.run.player.x));
    rig.run.player.yaw *= -1.;
    rig.ticks(ticks(4.), AHEAD);
    assert!(rig.run.player.x < -4.);
    assert_eq!(rig.run.player.hp, 100.);
}

#[test]
fn a_rotated_rail_and_an_exposed_lip_hold_a_boot_but_a_low_beam_still_blocks_a_pull() {
    use mission::traversal::Travel;
    let angle = 0.65;
    for (thick, tall, beam) in [(0.24, 1.65, false), (1., 1.25, false), (1., 1.25, true)] {
        let mut solids = vec![(0, [0., 30., 40.], [4., tall, thick], angle)];
        if beam {
            // This beam clears the landing and the starting head, but not the shoulders during the pull.
            solids.push((0, [libm::sin(angle), 32.1, 40. + libm::cos(angle)], [4., 0.4, 0.2], angle));
        }
        let mut rig = deployed(&solids, [0, 1, 2, 3]);
        let me = &mut rig.run.player;
        (me.x, me.z, me.yaw) = (1.5 * libm::sin(angle), 40. + 1.5 * libm::cos(angle), -angle);
        rig.command(Command::Jump);
        rig.tick(AHEAD);
        if beam {
            assert_eq!(rig.run.player.motion.kind, Travel::Jump);
        } else {
            assert!(rig.run.player.motion.climbing());
            rig.ticks(55, IDLE);
            assert_eq!(rig.run.player.motion.kind, Travel::Ground);
            assert!((rig.run.player.motion.height - 30. - tall).abs() < 0.001);
        }
    }
}

#[test]
fn an_injured_landing_belongs_to_the_soldier_who_fell_and_uses_normal_recovery() {
    use common::party::{Party, down, number};
    use mission::json::{Value, parse};
    let mut party = Party::new(2, &[]);
    let charges = number(&party.squad(0), "charges");
    party.run.seen_by(1, |run| {
        run.player.hp = 15.;
        run.player.motion.height += 5.;
    });
    party.ticks(1., &[]);
    assert!(!party.run.dead && !down(&party.squad(0)) && down(&party.squad(1)));
    assert_eq!(number(&party.squad(0), "charges"), charges);
    let result = parse(&party.run.result_json()).expect("result");
    let Some(Value::Array(team)) = result.get("team") else { panic!("team missing") };
    assert_eq!(number(&team[0], "damage"), 0.);
    assert_eq!(number(&team[1], "damage"), 15.);
    assert_eq!(number(&team[1], "downs"), 1.);
    assert_eq!(team[1].get("cause").and_then(Value::text), Some("Fall"));
}

#[test]
fn jumping_for_a_vehicle_roof_uses_its_actual_height_and_releases_a_lost_grip() {
    use mission::traversal::Travel;
    use mission::vehicle::{Frame, Vehicle};
    let mut rig = deployed(&[], [0, 1, 2, 3]);
    let car = Vehicle::new(123, Frame::Panther, None, [0., 30., 37.], 0.);
    rig.run.vehicles.push(car);
    rig.command(Command::Jump);
    rig.until(0.5, AHEAD, |run| run.player.motion.climbing());
    let mut lost = rig.run.clone();
    lost.vehicles.clear();
    lost.tick(&mission::Input::default());
    assert_eq!(lost.player.motion.kind, Travel::Fall);
    rig.ticks(70, IDLE);
    assert_eq!(rig.run.player.motion.kind, Travel::Ground);
    assert!((rig.run.player.motion.height - 32.18).abs() < 0.001);
}

fn shore(ground: Ground<'_>, x: f64, z: f64) -> Rig {
    let mut land = Land::read(&bytes(&ground)).expect("a shore");
    land.lead(x, z, 1.);
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
    rig.run.stand_on(land);
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.motion.height) = (x, z, core::f64::consts::FRAC_PI_2, 0.);
    rig.tick(IDLE);
    rig
}

#[test]
fn stop_at_wading_depth_even_when_the_nearest_sample_is_still_dry() {
    for dry in [0, 1 | 8] {
        let ground = Ground {
            west: -10,
            north: -10,
            side: 21,
            height: &|x, _| if x <= 0. { 0. } else { -5. },
            flags: &|x, _| {
                if x > 0. {
                    1
                } else if x == 0. {
                    dry
                } else {
                    0
                }
            },
            sides: &[(0., 8.), (90., 8.), (180., 8.), (270., 8.)],
            solids: &[],
        };
        let mut rig = shore(ground, -1.5, 0.);
        rig.ticks(120, AHEAD);
        let me = rig.run.player;
        assert!(me.x > 0. && me.motion.height >= -0.5, "in the water at {} m", me.motion.height);
        rig.command(Command::Jump);
        rig.ticks(60, Held { z: -1., ..IDLE });
        assert!(rig.run.player.x < -1., "trapped at the waterline");
    }
}

#[test]
fn a_soldier_set_down_past_wading_depth_wades_out_and_never_deeper() {
    let ground = || Ground {
        west: -10,
        north: -10,
        side: 21,
        height: &|x, _| if x <= 0. { 0. } else { -5. },
        flags: &|x, _| u8::from(x > 0.),
        sides: &[(0., 8.), (90., 8.), (180., 8.), (270., 8.)],
        solids: &[],
    };
    let mut deeper = shore(ground(), 0.4, 0.);
    deeper.ticks(120, AHEAD);
    assert!(deeper.run.player.x <= 0.4, "out in the water at {}", deeper.run.player.x);
    let mut back = shore(ground(), 0.4, 0.);
    back.ticks(120, Held { z: -1., ..IDLE });
    assert!(back.run.player.x < -1., "stuck in the water at {}", back.run.player.x);
}

#[test]
fn sliding_along_a_closed_bank_carries_a_soldier_over_a_rotated_mission_line_but_never_onto_the_bank() {
    let ground = Ground {
        west: -15,
        north: -15,
        side: 31,
        height: &|_, _| 0.,
        flags: &|_, z| u8::from(z >= 0.),
        sides: &[(45., 5.), (135., 5.), (225., 5.), (315., 5.)],
        solids: &[],
    };
    let east = 5. * core::f64::consts::SQRT_2;
    let start = shore(ground, east - 0.52, -0.52);
    // The step loses its second component where the bank cuts off the path, and the first goes on over the line.
    let mut rig = Rig { run: start.run.clone(), log: Default::default() };
    for _ in 0..120 {
        rig.tick(Held { x: 1., ..AHEAD });
        let me = rig.run.player;
        assert!(me.z < -0.5, "on the bank at {}, {}", me.x, me.z);
    }
    let me = rig.run.player;
    assert!(me.x - me.z > east + 2., "held at the line at {}, {}", me.x, me.z);
}
