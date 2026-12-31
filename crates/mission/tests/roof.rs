//! The Ossuary encounter runs after the archive lock, on the same clock as the falling hoist.
mod common;

use common::{FIRE, IDLE, PLAIN, Rig, ticks};
use mission::json::{Value, parse};
use mission::parts::{Note, Status};
use mission::passages::{TORN, section};
use mission::tables::Kind;
use mission::{Command, Held, Step};

fn stand(rig: &mut Rig, x: f64, z: f64) {
    let (_, _, deck) = section(z).expect("Ossuary");
    let me = &mut rig.run.player;
    (me.x, me.z, me.y, me.motion.height) = (x, z, deck + 1.61, deck);
    (me.vx, me.vz) = (0., 0.);
}

fn release(rig: &mut Rig) {
    rig.start(Step::Survivors);
    assert_eq!(rig.run.fall_at, None);
    assert_eq!(rig.run.route.linked, [false; 2]);
    rig.at_archive();
    rig.run.host.clear();
    rig.run.route.linked = [true; 2];
    stand(rig, -15., 21.2);
    rig.until(1., Held { z: 1., ..IDLE }, |run| run.fall_at.is_some());
}

/// Check the same morph and attack state that the page receives.
fn needle(rig: &Rig, phase: &str) {
    let state = parse(&rig.run.state_json()).expect("mission state");
    let Some(Value::Array(host)) = state.get("host") else { panic!("missing roster") };
    assert_eq!(host.len(), 1);
    let wing = host[0].get("shrike").expect("airborne actor");
    assert_eq!(wing.get("morph").and_then(Value::number), Some(0.));
    assert_eq!(wing.get("phase").and_then(Value::text), Some(phase));
}

#[test]
fn one_needle_at_impact_even_when_the_pilot_stops_and_again_on_a_fresh_attempt() {
    let mut rig = Rig::kestrel(PLAIN);
    for attempt in 1..=2 {
        release(&mut rig);
        rig.ticks(ticks(0.74) - 1, IDLE);
        assert!(rig.run.host.is_empty());
        assert_eq!(rig.log.count("bwSlam"), attempt - 1);
        rig.paused_tick(Command::Use);
        rig.tick(IDLE);
        assert_eq!(rig.log.count("bwSlam"), attempt);
        needle(&rig, "cruise");
        let note = rig.run.note.as_ref().expect("Venn's warning");
        assert_eq!(note.who, "Venn");
        assert!(note.text.contains("Shrike") && note.text.contains("charges"));
        let first = &rig.run.host[0];
        let (id, height) = (first.id, first.lift);
        stand(&mut rig, -17., 16.);
        for _ in 0..ticks(4.) {
            rig.tick(IDLE);
            assert!(rig.run.player.z < 17., "the archive gate pulled the pilot back");
            assert_eq!(rig.run.host.len(), 1);
            let wing = &rig.run.host[0];
            assert_eq!(wing.id, id);
            assert!((TORN[0]..=TORN[1]).contains(&wing.z));
            let (centre, radius, deck) = section(wing.z).expect("roof");
            assert!((wing.x - centre).abs() < radius && wing.lift > deck + 1.65);
            assert!(rig.run.wall_at(wing.x, wing.z, 0.45) < wing.lift, "clipped the fallen hoist");
        }
        assert!(rig.run.host[0].lift < height - 1., "the Shrike never descended into the room");
        assert_eq!(rig.log.count("shrikeCharge"), attempt);
        assert_eq!(rig.log.count("shrikeFire"), attempt);
    }
}

#[test]
fn the_flyer_respects_practice_and_an_unfinished_radio_call() {
    for practice in [false, true] {
        let mut rig = Rig::kestrel(PLAIN);
        rig.run.profile.practice = practice;
        release(&mut rig);
        let line = Note { who: "Iles".into(), text: "Search Four".into(), born: rig.run.t, end: rig.run.t + 3. };
        rig.run.note = Some(line.clone());
        rig.ticks(ticks(1.), IDLE);
        assert_eq!(rig.log.count("bwSlam"), 1);
        assert_eq!(rig.run.note, Some(line));
        assert_eq!(rig.run.host.len(), usize::from(!practice));
    }
}

#[test]
fn retreat_and_bypass_retire_the_threat_without_credit_or_a_second_wave() {
    for retreat in [false, true] {
        let mut rig = Rig::kestrel(PLAIN);
        release(&mut rig);
        rig.ticks(ticks(0.74), IDLE);
        let (x, z, forward) = if retreat { (-4., 29.8, -1.) } else { (-9., -5.8, 1.) };
        stand(&mut rig, x, z);
        rig.tick(IDLE);
        assert_eq!(rig.run.host.len(), 1);
        rig.until(1., Held { z: forward, ..IDLE }, |run| run.host.is_empty());
        assert!(if retreat { rig.run.player.z >= 30. } else { rig.run.player.z <= -6. });
        stand(&mut rig, -15., 21.2);
        rig.ticks(ticks(1.5), Held { z: 1., ..IDLE });
        assert!(rig.run.host.is_empty());
        assert_eq!(rig.log.count("bwSlam"), 1);
        assert_eq!(rig.run.kills, 0);
        assert!(rig.log.damage.is_empty());
        stand(&mut rig, 0., -47.9);
        rig.until(1., Held { z: 1., ..IDLE }, |run| run.step == Step::Throw);
    }
}

#[test]
fn a_crimson_round_breaks_the_charge_and_finishing_the_needle_counts_once() {
    let mut rig = Rig::kestrel(PLAIN);
    release(&mut rig);
    rig.ticks(ticks(0.74), IDLE);
    stand(&mut rig, -17., 16.);
    rig.until(5., IDLE, |run| run.host[0].status == Status::Attack);
    needle(&rig, "charge");
    let wing = &rig.run.host[0];
    rig.aim_at([wing.x, wing.lift + 0.43, wing.z]);
    rig.until(0.5, FIRE, |run| run.host[0].hp < run.host[0].full);
    needle(&rig, "stun");
    for _ in 0..90 {
        let wing = &rig.run.host[0];
        rig.aim_at([wing.x, wing.lift + 0.43, wing.z]);
        rig.tick(FIRE);
    }
    assert_eq!(rig.run.kills, 1);
    assert_eq!(rig.run.player.hp, 100.);
    assert_eq!(rig.log.count("shrikeStun"), 1);
    assert_eq!(rig.log.count("shrikeFire"), 0);
    assert_eq!(rig.log.count("shrikeDown"), 1);
    needle(&rig, "death");
    assert_eq!(rig.run.host[0].lift, section(rig.run.host[0].z).expect("raised deck").2);
}

#[test]
fn the_east_vent_starts_outside_the_capture_ring_and_its_guards_still_lock_the_archive() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Survivors);
    rig.at_archive();
    rig.run.host.clear();
    let [x, z] = rig.run.route.sites(Step::Survivors).expect("recorders")[1];
    (rig.run.player.x, rig.run.player.z) = (x, z);
    rig.tick(IDLE);
    let vent = rig.run.host.iter().filter(|foe| foe.kind == Kind::Skitter && foe.x > x);
    assert_eq!(vent.clone().count(), 3);
    for foe in vent {
        assert!(libm::hypot(foe.x - x, foe.z - z) > 3.5, "a vent opened inside the recorder ring");
        assert_eq!(rig.run.wall_at(foe.x, foe.z, 0.35), 0.);
    }
    // A ground Skitter and a Shrike share a base kind. Only the latter may be bypassed.
    rig.run.host.retain(|foe| foe.kind == Kind::Skitter);
    rig.run.route.linked = [true; 2];
    (rig.run.player.x, rig.run.player.z) = (0., 64.);
    rig.ticks(40, Held { z: 1., ..IDLE });
    assert!(rig.run.player.z >= 63.);
}
