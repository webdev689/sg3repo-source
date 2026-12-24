//! frag.cjs at 60 Hz: the frag's flight from the hand, its bounces and burst on the command's clock, what it may not
//! be mixed with, its stock and damage, its harm to the thrower, and the checkpoints it cannot outlive. The reference
//! steps a remainder of a tick where a span is not whole ticks; here every tick is whole, so a span is the ticks
//! that cover it, and a check timed to the tick before the burst finds that tick by stepping a copy of the run.

mod common;

use common::{FIRE, IDLE, PLAIN, Rig, file, ticks};
use mission::parts::{Action, HitKind, Ordnance, Player, Stain};
use mission::tables::{FRAG_RELEASE, Gun, Kind, Step};
use mission::{Command, Event, Held, Profile, Run};

const DT: f64 = 1.0 / 60.0;

fn same(a: f64, b: f64) {
    assert!((a - b).abs() <= 1e-8, "{a} differs from {b}");
}

/// frag.cjs's `start(stage, extra)`: Kestrel with the Crimson at `stage`; the throw is the drill's, 24 rounds in hand.
fn start(stage: Step, profile: Option<Profile>) -> Rig {
    let mut file = profile.unwrap_or_else(|| file("Kestrel", Some(Gun::Crimson)));
    file.drill = stage == Step::Throw;
    let mut rig = Rig::new(file, PLAIN);
    if stage == Step::Throw {
        rig.enter(Step::Throw);
        rig.run.gun = Some(Gun::Crimson);
        rig.run.ammo.retain(|(gun, _)| *gun != Gun::Crimson);
        rig.run.ammo.push((Gun::Crimson, 24));
        let me = &mut rig.run.player;
        (me.x, me.z, me.pitch) = (0.0, -4.6, -0.16);
    } else {
        rig.start(stage);
    }
    rig
}

/// Reprojects the frag's release into the 768 by 432 view and finds it on the frag's hand.
fn released_from_the_hand(me: &Player, origin: [f64; 3]) {
    let [x, y, z] = [origin[0] - me.x, origin[1] - me.y, origin[2] - me.z];
    let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
    let (lateral, forward) = (x * cos + z * sin, x * sin - z * cos);
    let (tilt_sin, tilt_cos) = (libm::sin(me.pitch), libm::cos(me.pitch));
    let (depth, up) = (forward * tilt_cos + y * tilt_sin, y * tilt_cos - forward * tilt_sin);
    let scale = 216.0 / libm::tan(1.04 / 2.0) / depth;
    same(depth, FRAG_RELEASE.depth);
    same(384.0 + scale * lateral, FRAG_RELEASE.x);
    same(216.0 - scale * up, FRAG_RELEASE.y);
}

/// Whether the next tick bursts the frag.
fn bursts_next(run: &Run) -> bool {
    let mut probe = run.clone();
    probe.tick(&mission::Input::default());
    probe.drain().iter().any(|event| matches!(event, Event::Fx { name: "fragBurst", .. }))
}

#[test]
fn the_frag_flies_from_the_hand_bounces_and_bursts_on_its_clock() {
    let mut rig = start(Step::Throw, None);
    assert!(rig.run.can_frag());
    rig.command(Command::Frag);
    assert_eq!(rig.run.action, Action::Frag);
    let mut origin = None;
    let mut i = 0;
    while rig.run.t < 2.10 - 1e-8 {
        rig.command(Command::Frag);
        rig.command(Command::SelectGatling);
        rig.command(Command::Ordnance);
        assert_eq!(rig.run.ordnance, Ordnance::Locked, "arming support during a live frag");
        if rig.run.t < 1.12 - 1e-8 {
            for command in [Command::Reload, Command::Switch, Command::Jump] {
                rig.command(command);
            }
        }
        if i == 18 || i == 84 {
            rig.paused_tick(Command::Frag);
        }
        rig.tick(Held { fire: rig.run.t + DT < 1.12 - 1e-8, ..IDLE });
        assert_eq!(rig.run.step, Step::Throw);
        assert_eq!(rig.run.rounds(Gun::Crimson), Some(24));
        let t = rig.run.t;
        assert_eq!(rig.run.action, if t + 1e-8 < 1.12 { Action::Frag } else { Action::Idle });
        if t + 1e-8 < 0.62 {
            assert!(rig.run.frag.is_none());
        } else {
            let flying = rig.run.frag.as_ref().expect("the frag");
            match origin {
                None => released_from_the_hand(&rig.run.player, flying.origin),
                Some(first) => assert_eq!(flying.origin, first),
            }
            origin = Some(flying.origin);
            assert!((0.08..=4.15).contains(&flying.y));
        }
        i += 1;
    }
    let flying = rig.run.frag.clone().expect("the frag");
    assert!(flying.age >= 1.48 && rig.run.can_frag());
    assert_eq!(rig.run.frags, 2);
    let reach = libm::hypot(flying.x, flying.z + 4.6);
    assert!(reach > 7.0 && reach < 9.0, "{reach}");
    assert!(flying.hits.len() >= 2 && flying.hits[0].impulse > flying.hits[1].impulse);
    for hit in &flying.hits {
        same(hit.born, 0.62 + hit.age);
    }
    let mut expected = vec![("fragDraw", 0.0), ("fragRelease", 0.62)];
    expected.extend(flying.hits.iter().filter(|hit| hit.impulse > 1.1).map(|hit| ("fragHit", 0.62 + hit.age)));
    expected.push(("fragBurst", 2.10));
    assert_eq!(
        rig.log.fx.iter().map(|(name, ..)| *name).collect::<Vec<_>>(),
        expected.iter().map(|(name, _)| *name).collect::<Vec<_>>()
    );
    for ((name, _, t), (_, at)) in rig.log.fx.iter().zip(&expected) {
        assert!(*t >= at - 1e-8 && *t <= at + DT + 1e-8, "{name} at {t} s");
    }
    let pose = |run: &Run| {
        let flying = run.frag.as_ref().expect("the frag");
        let hits: Vec<_> = flying.hits.iter().map(|hit| [hit.age, hit.x, hit.y, hit.z]).collect();
        ([flying.x, flying.y, flying.z], hits)
    };
    let burst = pose(&rig.run);
    rig.ticks(ticks(0.75), IDLE);
    assert_eq!(pose(&rig.run), burst, "the burst frag moved");
    assert!(rig.run.marks.iter().any(|mark| mark.kind == Stain::Scorch));
    rig.ticks(ticks(1.6), IDLE);
    assert!(rig.run.frag.is_none());
}

#[test]
fn the_frag_stays_inside_the_hall_from_every_look() {
    use core::f64::consts::{FRAC_PI_2, PI};
    for pitch in [-1.28, -0.16, 0.35, 1.26] {
        for yaw in [-FRAC_PI_2, 0.0, 1.17, FRAC_PI_2, PI] {
            let mut rig = start(Step::Throw, None);
            (rig.run.player.pitch, rig.run.player.yaw) = (pitch, yaw);
            rig.command(Command::Frag);
            rig.ticks(ticks(0.62), IDLE);
            released_from_the_hand(&rig.run.player, rig.run.frag.as_ref().expect("the frag").origin);
            let mut upper: f64 = 0.0;
            for _ in 0..90 {
                rig.tick(Held { turn: 1.0, ..IDLE });
                let flying = rig.run.frag.as_ref().expect("the frag");
                let (x, y, z) = (flying.x, flying.y, flying.z);
                assert!((0.08..=4.15).contains(&y) && x.abs() <= 3.25 && (-79.76..=5.15).contains(&z));
                upper = if y > upper { y } else { upper };
            }
            let hits = &rig.run.frag.as_ref().expect("the frag").hits;
            if pitch == 1.26 {
                assert!(upper > 4.0 && hits.iter().any(|hit| hit.y == 4.15), "it never met the ceiling");
            }
            if yaw.abs() == FRAC_PI_2 && pitch == -0.16 {
                assert!(hits.iter().any(|hit| hit.x.abs() == 3.25), "it never met a wall");
            }
            assert_eq!(rig.run.player.hp, 100.0);
        }
    }
}

#[test]
fn the_drill_repeats_frags_and_its_beacon_shuts_them_out_until_it_lands() {
    let mut rig = start(Step::Throw, None);
    for _ in 0..3 {
        rig.command(Command::Frag);
        rig.ticks(ticks(2.10), IDLE);
        assert!(rig.run.can_frag());
    }
    rig.command(Command::SelectGatling);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.step, Step::Inbound);
    rig.ticks(ticks(1.3), IDLE);
    rig.command(Command::Frag);
    assert!(rig.run.frag.is_none());
    rig.ticks(ticks(1.11), IDLE);
    assert_eq!(rig.run.step, Step::Heavy);
    assert!(rig.run.can_frag());
    rig.command(Command::Frag);
    assert_eq!(rig.run.action, Action::Frag);
}

#[test]
fn the_stock_is_two_a_checkpoint_and_the_burst_harms_by_distance() {
    let mut rig = start(Step::Breach, None);
    rig.run.host.clear();
    let starter = rig.run.ammo.iter_mut().find(|(gun, _)| *gun == Gun::Crimson).expect("the Crimson");
    starter.1 -= 1;
    rig.command(Command::Reload);
    rig.command(Command::Frag);
    assert_eq!(rig.run.action, Action::Reload);
    rig.ticks(ticks(Gun::Crimson.arms().reload + 0.01), IDLE);
    rig.command(Command::Frag);
    rig.ticks(ticks(0.61), IDLE);
    assert_eq!(rig.run.frags, 2);
    rig.ticks(ticks(0.01), IDLE);
    assert_eq!(rig.run.frags, 1);
    rig.ticks(ticks(0.5), IDLE);
    assert_eq!(rig.run.action, Action::Idle);
    let rounds = rig.run.rounds(Gun::Crimson).expect("rounds");
    rig.tick(FIRE);
    assert_eq!(rig.run.rounds(Gun::Crimson), Some(rounds - 1));
    while !bursts_next(&rig.run) {
        rig.tick(IDLE);
    }
    let (x, z) = rig.run.frag.as_ref().map(|flying| (flying.x, flying.z)).expect("the frag");
    let near = rig.run.spawn(Kind::Husk, x, z, 0.0);
    let mid = rig.run.spawn(Kind::Husk, x + 3.6, z, 0.0);
    let far = rig.run.spawn(Kind::Skitter, x, z - 7.0, 0.0);
    let dormant = rig.run.spawn(Kind::Skitter, x, z, 2.0);
    let boss = rig.run.spawn(Kind::Bulwark, x, z, 0.0);
    rig.tick(IDLE);
    let host = &rig.run.host;
    assert_eq!(host[near].hp, 0.0);
    assert!(host[mid].hp > 0.0 && host[mid].hp < host[mid].full);
    assert!([far, dormant, boss].iter().all(|index| host[*index].hp == host[*index].full));
    assert_eq!(host[boss].mask, 0);
    assert_eq!((rig.run.kills, rig.run.hit_kind), (1, HitKind::Kill));
    rig.run.host.clear();
    rig.command(Command::Frag);
    rig.ticks(ticks(2.1), IDLE);
    assert_eq!(rig.run.frags, 0);
    assert!(!rig.run.can_frag());
    rig.command(Command::Frag);
    assert_eq!((rig.log.count("fragBurst"), rig.log.count("fragDraw")), (2, 2));
    rig.enter(Step::Vault);
    assert_eq!(rig.run.frags, 0);
    let saved = rig.run.profile.normalized().expect("a file");
    assert_eq!(start(Step::Vault, Some(saved.clone())).run.frags, 0);
    assert_eq!(start(Step::Vault, Some(Profile { practice: true, ..saved })).run.frags, 2);
    rig.start(Step::Pad);
    assert_eq!(rig.run.frags, 2);
    assert!(rig.run.frag.is_none());
    rig.enter(Step::Siege);
    rig.command(Command::Frag);
    rig.ticks(ticks(2.11), IDLE);
    assert_eq!(rig.run.frags, 1);
    assert!(rig.run.frag.as_ref().is_some_and(|flying| flying.out));
}

#[test]
fn a_frag_at_the_feet_harms_the_thrower_and_a_checkpoint_restocks() {
    let mut rig = start(Step::Breach, None);
    rig.run.host.clear();
    rig.run.player.pitch = -1.28;
    rig.command(Command::Frag);
    rig.ticks(ticks(2.11), IDLE);
    let me = rig.run.player;
    assert!(me.hp < 100.0 && me.hp > 0.0 && rig.run.hurt > 0.0);
    rig.start(Step::Breach);
    assert_eq!(rig.run.frags, 2);
    assert!(rig.run.frag.is_none());
}

#[test]
fn a_throw_over_the_vaults_threshold_ends_before_the_reveal() {
    let mut rig = start(Step::Vault, None);
    rig.run.player.z = -53.18;
    rig.command(Command::Frag);
    // The tick before the burst, then the burst's: the reference's 2.09 s and its last 0.01 s.
    while !bursts_next(&rig.run) {
        rig.tick(Held { z: 1.0, ..IDLE });
    }
    assert_eq!(rig.run.step, Step::Vault);
    same(rig.run.player.z, -53.2);
    rig.tick(IDLE);
    assert_eq!(rig.run.step, Step::Awaken);
    assert_eq!(rig.run.frags, 1);
    rig.ticks(ticks(2.3), IDLE);
    assert!(rig.run.frag.is_none());
}

#[test]
fn a_frag_released_into_a_fatal_hit_leaves_nothing_live_at_the_checkpoint() {
    let mut rig = start(Step::Breach, None);
    rig.run.host.clear();
    let me = &mut rig.run.player;
    (me.hp, me.pitch) = (5.0, -1.28);
    rig.command(Command::Frag);
    rig.ticks(ticks(2.15), IDLE);
    assert!(rig.run.dead);
    assert!(!rig.run.can_frag());
    rig.start(Step::Breach);
    assert!(rig.run.frag.is_none());
    assert_eq!(rig.run.frags, 2);
}

#[test]
fn no_frag_is_drawn_where_the_step_forbids_it() {
    for blocked in
        [Step::Title, Step::Search, Step::Throw, Step::Awaken, Step::Exit, Step::Chase, Step::Axis, Step::Orbit]
    {
        let mut rig = start(Step::Breach, None);
        rig.run.step = blocked;
        rig.run.stage = blocked.stage();
        rig.command(Command::Frag);
        assert_ne!(rig.run.action, Action::Frag, "{blocked:?}");
    }
}
