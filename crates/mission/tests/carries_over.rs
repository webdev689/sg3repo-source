//! A mission of the tests' own, which keeps the shared systems free of the intro: the run stays at the title, where
//! the intro's script does nothing, and each test gives it the stage a mission's script would set. Weapons, enemies,
//! loot, frags and orbital support must work there as they do in the intro, and its drops are numbered as its own.
mod common;

use common::{FIRE, IDLE, PLAIN, Rig, ticks};
use mission::Command;
use mission::parts::Ordnance;
use mission::stage::Stage;
use mission::support::STRIKE;
use mission::tables::{Gun, Kind, Step};

/// An open field under the sky, where enemies fight, frags fly and the wrist offers the field's support.
fn field() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.stage = Stage {
        play: true,
        combat: true,
        frags: true,
        outside: true,
        field_support: true,
        mission: 1,
        ..Stage::default()
    };
    rig.run.gun = Some(Gun::Crimson);
    rig.run.ammo.retain(|(gun, _)| *gun != Gun::Crimson);
    rig.run.ammo.push((Gun::Crimson, 240));
    rig.run.frags = 1;
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.pitch) = (16., -90., 0., 0.);
    rig
}

/// The intro's script never ran: the run is still at the title and no scene of the intro began.
fn untouched(rig: &Rig) {
    assert_eq!(rig.run.step, Step::Title);
    assert!(rig.log.scenes.is_empty(), "the intro's script ran: {:?}", rig.log.scenes);
}

#[test]
fn an_enemy_hunts_the_player_and_strikes() {
    let mut rig = field();
    rig.run.spawn(Kind::Skitter, 16., -104., 0.);
    rig.until(10., IDLE, |run| run.player.hp < 100.);
    untouched(&rig);
}

#[test]
fn the_gun_kills_and_the_kill_drops_loot() {
    let mut rig = field();
    // Loot is numbered by the chapter of the save, which any campaign's checkpoint gives, and this mission sets
    // its first kill to drop alloy rather than rolling for it.
    rig.run.profile.save = Step::Pad;
    rig.run.stage.set_drops = &[(0, 1)];
    rig.run.spawn(Kind::Husk, 16., -100., 0.);
    rig.until(10., FIRE, |run| run.kills == 1);
    assert_eq!(rig.run.host[0].hp, 0.);
    rig.ticks(60, IDLE);
    let state = rig.run.state_json();
    assert!(state.contains("\"drops\":[{"), "no loot on the ground");
    untouched(&rig);
}

#[test]
fn a_frag_flies_and_bursts() {
    let mut rig = field();
    assert!(rig.run.can_frag());
    rig.command(Command::Frag);
    rig.ticks(ticks(3.), IDLE);
    assert!(!rig.run.live_frag());
    assert_eq!(rig.log.count("fragBurst"), 1);
    assert_eq!(rig.run.frags, 0);
    untouched(&rig);
}

#[test]
fn a_kinetic_strike_lands_and_kills() {
    let mut rig = field();
    rig.run.host.clear();
    // Slot numbers are one-based.
    assert!(rig.run.available_support()[STRIKE as usize - 1]);
    rig.command(Command::SelectStrike);
    assert_eq!(rig.run.ordnance, Ordnance::Ready);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.ordnance, Ordnance::Inbound);
    rig.ticks(143, IDLE);
    let target = rig.run.thrown.expect("the beacon");
    rig.run.spawn(Kind::Skitter, target.x, target.z, 0.);
    rig.until(5., IDLE, |run| run.kills == 1);
    assert_eq!(rig.log.count("beaconDrop"), 1);
    untouched(&rig);
}
