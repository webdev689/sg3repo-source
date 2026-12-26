//! A road's bridge over a gorge: whoever comes along the road crosses on its deck, on foot or driving, and nobody goes
//! over its side. Under the middle of the deck is a strip of dry bank that nobody could climb out of.

mod common;

use common::deployed::{creature, deployed, wait};
use common::ground::{Ground, bytes};
use common::{IDLE, PLAIN, Rig, ticks};
use mission::land::Land;
use mission::maths::hypot;
use mission::ordnance::{MASTIFF, MEERKAT_CANNON, PANTHER};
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
fn a_pilot_stops_at_its_side() {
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
        assert!((foe.lift - TOP).abs() < 0.05, "it is {:.2} high at {:.1}", foe.lift, foe.z);
        if foe.z < -9. {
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
