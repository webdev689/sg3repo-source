//! These tests advance the same host loop as a mission, including recovery, perception and the JSON projection.
use super::*;
use crate::assault::library::Move::*;
use crate::events::{Command, Held};
use crate::land::ground::{self, Ground};
use crate::land::{Land, field};
use crate::tick::DT;
use crate::traversal::{Motion, Travel};
use crate::{Options, Profile};

fn scene(kind: Kind, gap: f64) -> Run {
    let map = ground::bytes(&Ground {
        west: -24,
        north: -24,
        side: 49,
        height: &|_, _| 2.,
        flags: &|_, _| 2,
        sides: &[(0., 23.), (90., 23.), (180., 23.), (270., 23.)],
        solids: &[],
    });
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 72);
    let mut land = Land::read(&map).expect("arena");
    land.lead(0., 0., 2.);
    run.stand_on(land);
    run.stage.outside = true;
    run.stage.play = true;
    run.stage.combat = true;
    run.stage.strafe = false;
    run.stage.stand_down = false;
    run.t = 6.;
    run.player = Player { x: 0., z: gap, y: 3.60, hp: 100., motion: Motion::standing(2.), ..run.player };
    run.host.clear();
    run.spawn(kind, 0., 0., 0.);
    run.host[0].t = 2.;
    run.host[0].cool = 0.;
    run
}

fn lock(run: &mut Run, action: Move) {
    let mut foe = run.host[0].clone();
    let mut cast = Cast::base(&foe, action, run.t, 0, sole(&run.player));
    assert!(run.chart_assault(&foe, &mut cast, run.player));
    foe.status = Status::Attack;
    foe.age = 0.;
    foe.intent.cast = Some(Box::new(cast));
    run.host[0] = foe;
}

fn advance(run: &mut Run, ticks: usize) {
    for _ in 0..ticks {
        run.t += DT;
        run.pursue(DT);
    }
}

#[test]
fn commitments_replay_and_a_miss_has_a_real_recovery() {
    let mut run = scene(Kind::Skitter, 4.5);
    lock(&mut run, Pounce);
    let mut replay = run.clone();
    let mut dodge = run.clone();
    dodge.player.x = 3.;
    advance(&mut run, 42);
    assert_eq!(run.player.hp, 100.);
    assert_ne!(run.host[0].z, 0.);
    assert!(run.host[0].lift > 2.);
    advance(&mut run, 2);
    advance(&mut replay, 44);
    advance(&mut dodge, 44);
    assert_eq!(run.fingerprint(), replay.fingerprint());
    assert_eq!(run.state_json(), replay.state_json());
    assert!(run.state_json().contains("\"move\":\"pounce\""));
    assert!(run.player.hp < 100.);
    assert_eq!(dodge.player.hp, 100.);
    let at = feet(&dodge.host[0]);
    advance(&mut dodge, 43);
    assert_eq!(at, feet(&dodge.host[0]));
    assert!(dodge.host[0].committed());
    advance(&mut dodge, 15);
    assert!(!dodge.host[0].committed());
}

#[test]
fn escape_does_not_spend_stamina_or_require_a_teammate_and_protection_survives_a_kill() {
    let mut run = scene(Kind::Skitter, 1.);
    run.player.stam = 0.;
    lock(&mut run, Latch);
    advance(&mut run, 52);
    assert!(run.restrained());
    let hp = run.player.hp;
    run.command(Command::Jump);
    assert!(!run.restrained());
    assert_eq!(run.player.stam, 0.);
    advance(&mut run, 52);
    assert_eq!(run.player.hp, hp);
    run.host.clear();
    run.spawn(Kind::Husk, 0., 0., 0.);
    lock(&mut run, Grab);
    advance(&mut run, 64);
    assert_eq!(run.player.hp, hp);
    assert!(!run.restrained());
}

#[test]
fn a_hit_during_a_grip_frees_the_victim_and_the_throw_cannot_follow() {
    let mut run = scene(Kind::Bulwark, 3.);
    lock(&mut run, Throw);
    advance(&mut run, 74);
    assert!(run.restrained());
    let mut rescued = run.clone();
    rescued.host[0].hp -= 1.;
    advance(&mut rescued, 62);
    assert!(!rescued.restrained());
    assert_eq!(rescued.player.z, 3.);
    advance(&mut run, 62);
    assert!(!run.restrained());
    for _ in 0..30 {
        run.motion(DT, &Held::default());
    }
    assert!(run.player.z > 5.);
}

#[test]
fn interrupted_flight_lands_without_dealing_damage() {
    let mut run = scene(Kind::Skitter, 4.);
    lock(&mut run, Pounce);
    advance(&mut run, 35);
    assert!(run.host[0].lift > 2.);
    run.host[0].hp -= 0.5;
    advance(&mut run, 1);
    assert_eq!(run.host[0].lift, 2.);
    assert!(!run.host[0].committed());
    assert_eq!(run.player.hp, 100.);
}

#[test]
fn a_mine_fires_only_on_entry_and_only_once() {
    let mut run = scene(Kind::Soldier, 6.);
    lock(&mut run, Trap);
    run.player.x = 4.;
    advance(&mut run, 140);
    assert_eq!(run.player.hp, 100.);
    assert!(run.host[0].intent.cast.as_ref().is_some_and(|cast| cast.beat == 0 && cast.triggered.is_none()));
    run.player.x = 0.;
    advance(&mut run, 1);
    let hp = run.player.hp;
    assert!(hp < 100.);
    assert!(run.state_json().contains("\"triggeredAt\""));
    advance(&mut run, 41);
    assert_eq!(run.player.hp, hp);
    let mut empty = scene(Kind::Soldier, 6.);
    lock(&mut empty, Trap);
    empty.player.x = 5.;
    advance(&mut empty, 335);
    assert_eq!(empty.player.hp, 100.);
    assert!(!empty.state_json().contains("\"triggeredAt\""));
}

#[test]
fn a_stomp_checks_feet_and_a_flurry_cannot_hit_behind_the_attacker() {
    let run = scene(Kind::Bulwark, 3.);
    let cast = Cast::base(&run.host[0], Stomp, run.t, 0, sole(&run.player));
    assert!(cast.touches([0., 2., 3.], 0));
    assert!(!cast.touches([0., 2.5, 3.], 0));
    let cast = Cast::base(&run.host[0], Flurry, run.t, 0, sole(&run.player));
    assert!(cast.touches([0., 2., 1.], 0));
    assert!(!cast.touches([0., 2., -1.], 0));
    assert!(cast.time(2) - cast.time(1) > 2. * (cast.time(1) - cast.time(0)));
}

#[test]
fn a_spent_shot_keeps_its_own_ammunition_and_never_retargets() {
    let mut run = scene(Kind::Soldier, 12.);
    lock(&mut run, Advance);
    run.player.x = 3.;
    let rounds = run.host[0].rifle.expect("rifle").special_rounds();
    advance(&mut run, 108);
    assert_eq!(run.host[0].rifle.expect("rifle").special_rounds(), rounds - 3);
    assert_eq!(run.player.hp, 100.);
}

#[test]
fn an_army_lock_never_spills_into_the_commanders_slot() {
    let mut run = scene(Kind::Husk, 1.);
    lock(&mut run, Slam);
    run.host[0].intent.cast.as_mut().expect("lock").field = true;
    advance(&mut run, 72);
    assert_eq!(run.player.hp, 100.);
    assert!(run.state_json().contains("\"victim\":4294967295"));
}

#[test]
fn a_corpse_only_detonates_once_and_burning_it_breaks_the_sequence() {
    let mut run = scene(Kind::Bulwark, 6.);
    run.host[0].form = 2;
    let corpse = run.spawn(Kind::Husk, 0.5, 6., 0.);
    run.host[corpse].status = Status::Death;
    run.host[corpse].down_at = Some(run.t - 1.);
    run.host[corpse].hp = 0.;
    run.host[corpse].age = 1.;
    lock(&mut run, Detonate);
    assert_eq!(run.host[0].intent.cast.as_ref().unwrap().hits(), 1);
    let mut burned = run.clone();
    burned.leave(corpse, true);
    advance(&mut burned, 95);
    assert_eq!(burned.player.hp, 100.);
    assert!(!burned.host[0].committed());
    advance(&mut run, 95);
    assert!(run.player.hp < 100.);
    let hp = run.player.hp;
    advance(&mut run, 110);
    assert_eq!(run.player.hp, hp);
    assert!(run.host[corpse].ordeal.gone.is_some());
}

#[test]
fn a_held_rescuer_can_break_free_without_canceling_the_rescue() {
    let mut run = scene(Kind::Husk, 1.);
    run.rescue = Some(crate::rescue::Rescue::start(false));
    lock(&mut run, Grab);
    advance(&mut run, 62);
    assert!(run.restrained());
    assert!(run.rescuing());
    run.command(Command::Jump);
    assert!(!run.restrained());
    assert!(run.rescuing());
}

#[test]
fn a_claw_cannot_switch_to_the_leader_after_its_target_falls() {
    let mut run = Run::at_title(None, Options::default(), 1);
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("sortie orders");
    run.deploy(land, sortie);
    run.muster(&crate::squad::Kits { mates: field::kits(1), ..Default::default() });
    let hp = run.player.hp;
    let foe = run.spawn(Kind::Skitter, run.player.x, run.player.z + 0.8, 0.);
    run.stand_in(1);
    let skitter = &mut run.host[foe];
    skitter.prey = 1;
    skitter.status = Status::Attack;
    skitter.age = crate::foes::steps::CONTACT_CLOSE - 0.5 * DT;
    skitter.close_tell(run.t - skitter.age, run.player);
    run.player.hp = 0.;
    run.stand_back();
    assert!(run.assault_victim(1).is_none());
    advance(&mut run, 1);
    assert_eq!(run.player.hp, hp);
    assert!(run.host[foe].intent.cast.is_none());
    assert_ne!(run.host[foe].status, Status::Attack);
    assert!(run.host[foe].cool > 0.);
}

#[test]
fn a_long_rush_accelerates_without_teleporting_and_lands_at_the_warned_time() {
    for (kind, action) in [(Kind::Skitter, Pounce), (Kind::Skitter, Ambush), (Kind::Husk, Charge)] {
        let spec = action.spec();
        let mut run = scene(kind, spec.max);
        lock(&mut run, action);
        let endpoint = run.host[0].intent.cast.as_ref().unwrap().path;
        let start = run.t;
        while run.t - start < spec.wind - 1e-8 {
            let before = feet(&run.host[0]);
            assert_eq!(run.player.hp, 100.);
            advance(&mut run, 1);
            let after = feet(&run.host[0]);
            assert!(distance(before, after) < 0.2);
            assert!((after[1] - before[1]).abs() < 0.4);
        }
        let landed = feet(&run.host[0]);
        assert!(distance(landed, endpoint) < 1e-8);
        assert_eq!(landed[1], endpoint[1]);
        assert!(run.player.hp < 100., "{action:?}");
    }
}

#[test]
fn a_crowded_landing_keeps_the_back_rank_out_of_the_front_rank() {
    let mut run = scene(Kind::Husk, 7.);
    let front = run.spawn(Kind::Husk, 0., 6., 0.);
    run.host[front].t = 1.;
    let foe = &run.host[0];
    let mut cast = Cast::base(foe, Charge, run.t, 0, sole(&run.player));
    assert!(!run.chart_assault(foe, &mut cast, run.player));
    run.host[front].hp = 0.;
    assert!(run.chart_assault(&run.host[0], &mut cast, run.player));
}

#[test]
fn a_shove_carries_the_soldier_over_a_quarter_of_a_second() {
    let mut run = scene(Kind::Husk, 1.6);
    lock(&mut run, Slam);
    let hp = run.player.hp;
    while run.player.hp == hp {
        advance(&mut run, 1);
    }
    assert_eq!([run.player.x, run.player.z], [0., 1.6], "nobody is put somewhere else in one tick");
    let still = Held::default();
    let mut longest: f64 = 0.;
    for _ in 0..30 {
        let from = sole(&run.player);
        run.motion(DT, &still);
        longest = crate::maths::max(longest, distance(from, sole(&run.player)));
    }
    assert!(run.player.z > 2.3, "{}", run.player.z);
    assert!((0.05..0.25).contains(&longest), "{longest}");
    let rest = run.player.z;
    run.motion(DT, &still);
    assert!((run.player.z - rest).abs() < 0.01);
}

#[test]
fn a_soldier_who_jumps_is_free_of_what_is_left_of_a_shove() {
    let mut run = scene(Kind::Husk, 1.6);
    run.player.motion.shove([0., 3.]);
    run.player.motion.kind = Travel::Jump;
    run.ground_move(0., 1.6);
    run.player.motion.kind = Travel::Ground;
    run.ground_move(0., 1.6);
    assert_eq!(run.player.z, 1.6);
}
