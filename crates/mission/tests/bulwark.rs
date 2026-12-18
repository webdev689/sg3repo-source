//! bulwark.cjs at 60 Hz: the windup and the strike survive hits, the contact lands on its clock, and the fall plays
//! its four cues with their stains while the player moves freely, the gate opening once on the last.

mod common;

use common::{FIRE, IDLE, PLAIN, Rig};
use mission::foes::bulwark_pose;
use mission::parts::Stain;
use mission::tables::{BULWARK_FOOT, Kind, POINTS, Step};
use mission::{Command, Held, Options};

const DT: f64 = 1.0 / 60.0;

/// The Bulwark's sprite and how far into it, now.
fn pose(rig: &Rig) -> (&'static str, f64) {
    bulwark_pose(&rig.run.host[0], rig.run.t)
}

#[test]
fn the_bulwark_winds_up_strikes_and_falls_on_its_clock() {
    let mut rig = Rig::kestrel(Options { steady: true, ..PLAIN });
    rig.start(Step::Vault);
    rig.run.player.z = -65.0;
    rig.enter(Step::Boss);
    rig.tick(IDLE);
    assert_eq!(pose(&rig).0, "idle");
    rig.until(10.0, IDLE, |run| run.host[0].wind);
    let start = rig.run.host[0].volley.as_ref().expect("a volley").start;
    let mut wound = 0.0;
    while rig.run.host[0].wind {
        rig.run.host[0].hurt = 0.1;
        let (name, age) = pose(&rig);
        assert_eq!(name, "windup");
        assert!(age >= wound && age <= 0.8);
        wound = age;
        rig.tick(IDLE);
    }
    assert!(wound > 0.73);
    assert_eq!(pose(&rig).0, "attack");
    assert!((rig.run.t - start - 0.96).abs() < 2.0 * DT);
    let charged = rig.run.t;
    while !rig.run.host[0].dealt {
        rig.run.host[0].hurt = 0.1;
        assert_eq!(pose(&rig).0, "attack");
        rig.tick(IDLE);
    }
    assert!(rig.run.shock.is_some() && rig.run.player.hp == 79.0);
    assert!((rig.run.t - charged - 0.45).abs() < DT + 1e-8);
    assert_eq!(pose(&rig).0, "attack");

    // One hit left, to the opened chest, mid-strike.
    let boss = &mut rig.run.host[0];
    (boss.mask, boss.parts, boss.hp) = (3, [0.0, 0.0, 1.5], 1.5);
    let (bx, bz) = (boss.x, boss.z);
    let me = &mut rig.run.player;
    me.yaw = libm::atan2(bx - me.x, me.z - bz);
    me.pitch = libm::atan2((POINTS[2][1] - BULWARK_FOOT) * 4.6 - me.y, libm::hypot(bx - me.x, bz - me.z));
    rig.tick(FIRE);
    assert_eq!(rig.run.step, Step::Exit);
    assert_eq!(rig.run.host[0].hp, 0.0);
    assert_eq!(pose(&rig), ("death", 0.0));
    assert!(rig.run.shock.is_none() && rig.run.discharge.is_none() && rig.run.host[0].volley.is_none());
    assert_eq!(rig.run.alarm, 0.0);
    let down = rig.run.t;
    let said = rig.log.fx.len();
    let rest = rig.run.marks.len();
    rig.paused_tick(Command::Use);
    assert_eq!(pose(&rig).1, 0.0);

    // The camera is free while it falls; the gate opens only on the last contact.
    rig.tick(Held { turn: 0.45, ..IDLE });
    assert_eq!(rig.run.door, 0.0);
    rig.until(10.0, IDLE, |run| run.host[0].age >= 2.8);
    assert_eq!(rig.run.door, 0.0);
    assert_eq!(rig.log.fx[said..].iter().filter(|(name, ..)| *name == "gate").count(), 0);
    rig.until(10.0, IDLE, |run| run.door > 0.0);
    assert!(rig.run.host[0].age >= 2.9);
    rig.until(10.0, IDLE, |run| run.host[0].age >= 4.9);
    assert_eq!(rig.run.door, 1.0);
    assert!(pose(&rig).0 == "death" && pose(&rig).1 >= 4.2);
    let marks = rig.run.marks[rest..].to_vec();
    let cues: Vec<_> = rig.log.fx[said..].iter().filter(|(name, ..)| *name != "gate").copied().collect();
    let gates: Vec<_> = rig.log.fx[said..].iter().filter(|(name, ..)| *name == "gate").copied().collect();
    assert_eq!(gates.len(), 1);
    assert!((gates[0].2 - down - 2.9).abs() < DT + 1e-8);
    let timings = [("blast", 17.0), ("crack", 32.0), ("down", 44.0), ("flesh", 58.0)];
    assert_eq!((cues.len(), marks.len()), (timings.len(), timings.len()));
    for (((name, frame), (said, _, at)), mark) in timings.iter().zip(&cues).zip(&marks) {
        assert_eq!(said, name);
        let lag = at - down - frame / 20.0;
        assert!((-1e-8..DT + 1e-8).contains(&lag), "{name} cue {lag} s late");
        assert_eq!((mark.born, mark.kind), (*at, Stain::Ichor));
    }
    assert!(rig.run.discharge.is_none());
    assert_eq!((rig.run.player.hp, rig.run.kills), (100.0, 1));
    rig.until(10.0, IDLE, |run| run.host[0].age > 8.0);
    assert_eq!(rig.log.fx.len(), said + timings.len() + gates.len());
    assert_eq!(rig.run.marks.len(), rest + timings.len());
    assert_eq!(rig.run.host[0].kind, Kind::Bulwark);
}
