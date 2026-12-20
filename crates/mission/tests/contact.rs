//! No timer advances outside the simulation. These checks use the real pickup,
//! trigger, weapon, shutter and pursuit paths on the same fixed tick as a room.
mod common;

use common::{FIRE, IDLE, PLAIN, Rig, ticks};
use mission::tables::Kind;
use mission::{Act, Command, Held, Step};

fn pickup(rig: &mut Rig) {
    rig.run.player.z = 295.;
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Breach);
    assert_eq!(rig.run.host.len(), 9);
}

fn shoot(rig: &mut Rig, index: usize) {
    let me = rig.run.player;
    let foe = &rig.run.host[index];
    rig.run.player.yaw = libm::atan2(foe.x - me.x, me.z - foe.z);
    rig.run.player.pitch = libm::atan2(foe.lift + 0.43 - me.y, rig.run.near(foe.x, foe.z));
    rig.tick(Held { aim: true, ..FIRE });
    assert!(rig.run.trace.as_ref().is_some_and(|trace| trace.organic));
}

#[test]
fn distant_scouts_enter_the_ducts_and_wait_for_the_weapon_no_matter_how_long_it_takes() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.profile.rescue_done = true;
    rig.start(Step::Search);
    rig.run.player.z = 302.95;
    rig.tick(IDLE);
    assert_eq!(rig.run.host.len(), 2);
    let scouts = rig.run.host.clone();
    assert!(scouts.iter().all(|foe| foe.kind == Kind::Skitter && foe.z < 285.));
    assert!(rig.run.state_json().contains("\"contact\":\"scout\""));
    rig.ticks(ticks(1.8), IDLE);
    for (first, now) in scouts.iter().zip(&rig.run.host) {
        assert!(now.z - first.z > 1.9 && now.x.signum() != first.x.signum());
    }
    rig.ticks(ticks(0.9), IDLE);
    assert!(rig.run.host[0].lift > 0.75);
    assert!(rig.run.host[0].x < -2.5);
    rig.ticks(ticks(0.6), IDLE);
    assert!(rig.run.host[0].t < 0.);
    assert!(rig.run.host[1].lift > 0.75 && rig.run.host[1].x > 2.5);
    rig.ticks(ticks(18.), IDLE);
    assert_eq!(rig.run.player.hp, 100.);
    assert_eq!(rig.run.kills, 0);
    assert_eq!(rig.log.count("ductLeft"), 1);
    assert_eq!(rig.log.count("ductRight"), 1);
    assert_eq!(rig.log.count("ventWest"), 0);
    assert!(rig.run.host.iter().all(|foe| foe.t < 0. && foe.appearance == 0.));
    pickup(&mut rig);
    rig.ticks(ticks(2.85), IDLE);
    assert_eq!(rig.run.host[0].id, scouts[0].id);
    assert!(rig.run.host[0].t > 0. && rig.run.host[0].lift > 1.45);
    assert!(rig.run.host[1].t < 0.);
    assert_eq!(rig.log.count("ventWest"), 1);
    assert!(rig.run.note.as_ref().is_some_and(|note| note.text.contains("Skitterlings")));
    rig.ticks(ticks(1.4), IDLE);
    assert_eq!(rig.run.host[1].id, scouts[1].id);
    assert!(rig.run.host[1].t > 0. && rig.run.host[1].lift > 1.45);
    assert_eq!(rig.log.count("ventEast"), 1);
    assert_eq!(rig.run.player.hp, 100.);
}

#[test]
fn a_fast_pickup_does_not_erase_the_scout_and_shooting_it_prevents_its_return() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.profile.rescue_done = true;
    rig.start(Step::Search);
    rig.run.player.z = 302.95;
    rig.tick(IDLE);
    rig.ticks(ticks(1.), IDLE);
    let first = rig.run.host[0].clone();
    pickup(&mut rig);
    assert_eq!(rig.run.host[0], first);
    rig.ticks(ticks(1.58), IDLE);
    assert!(rig.run.host[0].lift > 0.);
    shoot(&mut rig, 0);
    assert_eq!(rig.run.host[0].hp, 0.);
    rig.ticks(ticks(4.), IDLE);
    assert_eq!(rig.run.kills, 1);
    assert_eq!(rig.run.host[0].lift, 0.);
    let active = rig.run.host.iter().filter(|foe| foe.hp > 0. && foe.t >= 0.);
    assert_eq!(active.count(), 3);
    assert_eq!(rig.log.count("ventWest"), 1);
    assert_eq!(rig.log.count("ventEast"), 1);
}

#[test]
fn an_airborne_skitter_can_be_hit_and_falls_to_the_deck() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    rig.ticks(ticks(3.), IDLE);
    assert!(rig.run.host[0].lift > 1.45);
    shoot(&mut rig, 0);
    assert_eq!(rig.run.kills, 1);
    assert!(rig.run.host[0].lift > 0.);
    rig.ticks(40, IDLE);
    assert_eq!(rig.run.host[0].lift, 0.);
    assert!(rig.run.host[1].hp > 0.);
}

#[test]
fn five_bangs_then_a_staggered_charge_then_ordinary_pursuit() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    // Isolate the rush so a player standing still cannot die to the vent wave.
    rig.run.host.retain(|foe| foe.kind == Kind::Husk);
    assert_eq!(rig.run.host.len(), 5);
    rig.ticks(ticks(6.37), IDLE);
    rig.act(&Act::Pause);
    let frozen = rig.run.clone();
    rig.ticks(ticks(8.), IDLE);
    assert_eq!(rig.run, frozen);
    rig.act(&Act::Pause);
    rig.until(4., IDLE, |run| run.age >= 9.5);
    assert!(rig.run.contact_closed());
    assert!(rig.run.state_json().contains("\"contactClosed\":true"));
    assert!(rig.run.host.iter().all(|foe| foe.t < 0. && foe.appearance == 0.));
    assert_eq!(rig.log.count("doorRush"), 0);
    rig.until(0.2, IDLE, |run| !run.contact_closed());
    let sounds = rig.log.fx.iter().map(|(name, ..)| *name).filter(|name| name.starts_with("door")).collect::<Vec<_>>();
    assert_eq!(sounds, ["doorHit1", "doorHit2", "doorHit3", "doorHit4", "doorHit5", "doorBreak", "doorRush"]);
    assert!(rig.run.host.iter().all(|foe| foe.t >= 0. && foe.appearance == 1.));
    assert!(!rig.run.state_json().contains("contactClosed"));
    rig.ticks(ticks(0.47), IDLE);
    assert!(rig.run.state_json().contains("\"stumble\":"));
    assert!(rig.run.host[0].z > 284. && rig.run.host[4].z < 282.);
    shoot(&mut rig, 0);
    assert!(rig.run.host[0].hp < rig.run.host[0].full);
    rig.ticks(ticks(1.75), IDLE);
    assert!(rig.run.host.iter().all(|foe| foe.z > 284.));
    assert_eq!(rig.run.player.hp, 100.);
    assert!(!rig.run.state_json().contains("\"contact\":\"rush\""));
    rig.until(2., IDLE, |run| run.age >= 13.);
    assert!(rig.run.note.is_none(), "the distant breakers were announced over the rush");
    rig.until(8., IDLE, |run| run.player.hp < 100.);
}

#[test]
fn the_shutter_stops_an_ads_shot_and_a_sprinting_or_jumping_player_until_it_opens() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    rig.run.host.clear();
    let forward = Held { sprint: true, z: 1., ..IDLE };
    rig.tick(Held { aim: true, ..FIRE });
    let shot = rig.run.trace.as_ref().expect("shot");
    assert!((shot.z - 284.18).abs() < 0.001 && shot.impact && !shot.organic);
    rig.ticks(ticks(2.), forward);
    rig.command(Command::Jump);
    rig.ticks(ticks(7.5), forward);
    assert!(rig.run.contact_closed() && rig.run.player.z > 284.);
    rig.ticks(ticks(0.7), forward);
    assert!(!rig.run.contact_closed() && rig.run.player.z < 283.);
    rig.start(Step::Breach);
    assert!(rig.run.contact_closed() && rig.run.player.z > 292.);
    assert_eq!(rig.run.host.len(), 9);
    assert!(rig.run.host.iter().all(|foe| foe.t < 0.));
}
