//! Dorset casualties through the actual 60 Hz input path, from a rifle hit to the settling pose.
mod common;

use common::{FIRE, IDLE, PLAIN, Rig};
use mission::json::{Value, parse};
use mission::parts::{Action, HitKind, Stain, Status};
use mission::tables::{Gun, Kind};
use mission::{Command, Step};

fn pad() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    rig.run.host.clear();
    rig.run.player.pitch = 0.;
    rig
}

fn soldier(rig: &mut Rig, id: u32) {
    let index = rig.run.spawn(Kind::Soldier, 0., -98., 0.);
    rig.run.host[index].id = id;
    rig.run.host[index].cool = 20.;
}

fn at(rig: &mut Rig, x: f64, height: f64) {
    let me = &mut rig.run.player;
    me.x = x;
    me.yaw = 0.;
    me.pitch = libm::atan2(height - me.y, me.z + 98.);
    rig.tick(FIRE);
}

fn casualty(rig: &Rig) -> Value {
    let state = parse(&rig.run.state_json()).expect("the complete frame");
    let Some(Value::Array(host)) = state.get("host") else { panic!("missing host") };
    host[0].clone()
}

#[test]
fn the_impact_zone_and_angle_select_each_ground_reaction() {
    for (id, x, y, expected) in [
        (0, 0., 1.22, "chest"),
        (4, 0., 1.22, "gut"),
        (3, 0., 1.22, "reach"),
        (2, 0., 1.22, "clutch"),
        (1, 0., 1.22, "sky"),
        (0, 0., 1.02, "gut"),
        (3, 0., 1.02, "chest"),
        (2, 0., 1.02, "crawl"),
        (1, 0., 1.02, "clutch"),
        (0, 0., 1.22, "back"),
        (0, 0., 1.46, "neck"),
        (0, 0., 1.66, "head"),
        (0, 0.3, 1.28, "arm"),
        (1, -0.29, 0.98, "elbow"),
        (0, 0., 0.74, "leg"),
        (1, 0., 0.38, "knee"),
    ] {
        let mut rig = pad();
        soldier(&mut rig, id);
        let foe = &mut rig.run.host[0];
        foe.wind = true;
        if expected != "head" {
            foe.hp = 1.;
        }
        if expected == "back" {
            foe.rifle.as_mut().expect("a rifle").heading = 0.;
        }
        at(&mut rig, x, y);
        let fallen = &rig.run.host[0];
        assert_eq!(fallen.status, Status::Death, "{expected}");
        assert!(!fallen.wind);
        if expected == "back" {
            assert_eq!(fallen.rifle.as_ref().expect("rifle").facing, 0.);
        }
        assert_eq!(fallen.down_at, Some(rig.run.t));
        assert_eq!(fallen.age, 0.);
        assert_eq!(rig.run.kills, 1);
        assert_eq!(rig.run.hit_kind, HitKind::Kill);
        let [(target, amount, "kill")] = rig.log.damage[..] else { panic!("one lethal contact") };
        assert_eq!(target, id);
        let remaining = if expected == "head" { 100. } else { 100. / 3. };
        assert!((amount - remaining).abs() < 1e-8);
        assert_eq!(casualty(&rig).get("fall").and_then(Value::text), Some(expected));
    }
}

#[test]
fn a_leg_wound_slows_motion_bleeds_and_settles_once_after_death() {
    let mut rig = pad();
    soldier(&mut rig, 6);
    rig.run.gun = Some(Gun::Gatling);
    at(&mut rig, 0., 0.65);
    let foe = &rig.run.host[0];
    assert!(foe.hp > 0.);
    assert_eq!(foe.wounds[0].j, 4);
    let [(6, amount, "hit")] = rig.log.damage[..] else { panic!("one leg wound") };
    assert!((amount - 40.).abs() < 1e-8);
    assert_eq!(foe.drops.len(), 1);
    assert_eq!(casualty(&rig).get("limp"), Some(&Value::Bool(true)));
    rig.paused_tick(Command::Reload);
    rig.ticks(9, IDLE);
    rig.run.host[0].hp = 1.;
    rig.run.host[0].x = 0.;
    at(&mut rig, 0., 1.26);
    assert_eq!(casualty(&rig).get("fall").and_then(Value::text), Some("cross"));
    let n = rig.run.host[0].wounds[0].n;
    rig.ticks(55, IDLE);
    assert_eq!(rig.run.host[0].wounds[0].n, n);
    assert!(rig.run.host[0].drops.is_empty());
    assert!(rig.run.marks.iter().any(|mark| mark.kind == Stain::Seep));
    let marks = rig.run.marks.clone();
    rig.ticks(64, IDLE);
    assert_eq!(marks, rig.run.marks);
}

#[test]
fn a_follow_up_hits_the_extended_palm_and_does_not_score_a_second_kill() {
    let mut rig = pad();
    soldier(&mut rig, 3);
    rig.run.host[0].hp = 1.;
    at(&mut rig, 0., 1.27);
    let down = rig.run.host[0].down_at;
    rig.ticks(120, IDLE);
    // Frame 41 of Last reach, looking south at the actor's right hand.
    let scale = 1.85 / 60.;
    at(&mut rig, (92. - 128.) * scale, (96. - 58.) * scale);
    let frame = casualty(&rig);
    assert_eq!(frame.get("finishZone").and_then(Value::text), Some("arm"));
    assert_eq!(frame.get("finishSide").and_then(Value::number), Some(-1.));
    let at_hit = frame.get("finishAt").and_then(Value::number).expect("interrupted");
    assert!((at_hit - 2.).abs() < 0.001);
    rig.ticks(25, IDLE);
    at(&mut rig, 0., 0.7);
    assert_eq!(casualty(&rig).get("finishAt").and_then(Value::number), Some(at_hit));
    assert_eq!(rig.run.host[0].down_at, down);
    assert_eq!((rig.run.kills, rig.run.chain), (1, 1));
    assert_eq!(rig.log.damage.len(), 1);
    assert_eq!(rig.run.hit, 0.);
}

#[test]
fn a_falling_actor_never_steals_a_shot_from_a_threat_and_settled_bodies_ignore_hits() {
    let mut rig = pad();
    soldier(&mut rig, 4);
    rig.run.host[0].hp = 1.;
    at(&mut rig, 0., 1.27);
    rig.ticks(24, IDLE);
    let enemy = rig.run.spawn(Kind::Soldier, 0., -102., 0.);
    at(&mut rig, 0., 0.96);
    assert!(rig.run.host[enemy].hp < rig.run.host[enemy].full);
    assert!(casualty(&rig).get("finishAt").is_none());
    rig.run.host.truncate(1);
    rig.ticks(360, IDLE);
    at(&mut rig, 0., 0.4);
    assert!(casualty(&rig).get("finishAt").is_none());
    assert_eq!(rig.run.kills, 1);
}

#[test]
fn a_panel_stops_a_round_before_an_eligible_headshot() {
    let mut rig = pad();
    soldier(&mut rig, 2);
    rig.run.host[0].x = 8.46;
    at(&mut rig, 8.46, 1.66);
    assert_eq!(rig.run.kills, 0);
    assert!(rig.run.host[0].wounds.is_empty());
    assert!(!rig.run.trace.expect("cover impact").organic);
}

#[test]
fn a_pressure_cell_kills_once_and_never_sprays_a_lattice_decal_under_the_body() {
    let mut rig = pad();
    rig.run.player.x = -7.4;
    rig.run.player.z = -103.;
    rig.run.player.pitch = -0.18;
    rig.run.spawn(Kind::Soldier, -7.4, -109., 0.);
    rig.tick(FIRE);
    assert_eq!(rig.run.kills, 1);
    assert_eq!(rig.log.damage, [(rig.run.host[0].id, 100., "kill")]);
    assert_eq!(casualty(&rig).get("fall").and_then(Value::text), Some("gib"));
    assert!(!rig.run.marks.iter().any(|mark| mark.kind == Stain::Ichor));
}

#[test]
fn a_frag_records_different_reactions_by_proximity() {
    let mut rig = pad();
    rig.command(Command::Frag);
    rig.ticks(125, IDLE);
    let grenade = rig.run.frag.as_ref().expect("live grenade");
    let (x, z) = (grenade.x, grenade.z);
    rig.run.spawn(Kind::Soldier, x, z, 0.);
    rig.run.spawn(Kind::Soldier, x + 2.6, z, 0.);
    rig.tick(IDLE);
    assert_eq!(rig.run.kills, 2);
    assert_eq!(rig.log.damage, [(rig.run.host[0].id, 100., "kill"), (rig.run.host[1].id, 100., "kill")]);
    let state = rig.run.state_json();
    assert!(state.contains(r#""fall":"gib""#));
    assert!(state.contains(r#""fall":"blast""#));
    assert_eq!(rig.run.hit_kind, HitKind::Kill);
}

#[test]
fn kinetic_strike_and_fletcher_use_the_same_death_clock() {
    let mut rig = pad();
    rig.command(Command::SelectStrike);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.action, Action::Throw);
    rig.ticks(143, IDLE);
    let mark = rig.run.thrown.expect("target");
    rig.run.spawn(Kind::Soldier, mark.x + 4., mark.z, 0.);
    rig.run.host[0].id = 40; // The first of the two ways a blast throws a man.
    rig.run.spawn(Kind::Soldier, mark.x, mark.z, 0.);
    rig.tick(IDLE);
    assert_eq!(rig.run.kills, 2);
    assert_eq!(casualty(&rig).get("fall").and_then(Value::text), Some("blast"));
    let before = rig.run.t;
    let index = rig.run.spawn(Kind::Soldier, 0., -119., 0.);
    rig.run.host[index].id = 90; // Direct hit. The lead Panther owns the first round.
    rig.enter(Step::Strafe);
    rig.until(5., IDLE, |run| run.host[index].down_at.is_some());
    assert_eq!(rig.run.kills, 3);
    assert_eq!(rig.log.damage, [(rig.run.host[0].id, 100., "kill"), (rig.run.host[1].id, 100., "kill")]);
    assert_eq!(rig.run.host[index].down_at, Some(rig.run.t));
    assert_eq!(rig.run.host[index].age, 0.);
    assert_eq!(rig.run.host[0].down_at, Some(before));
    assert!(rig.run.host[0].age > 0.);
    let state = parse(&rig.run.state_json()).unwrap();
    let Some(Value::Array(host)) = state.get("host") else { panic!("missing host") };
    assert_eq!(host[index].get("fall").and_then(Value::text), Some("gib"));
}

#[test]
fn every_long_fall_tracks_the_animated_head_in_all_eight_facings() {
    let table = include_str!("../../../tools/stargrim/dorset-impact.tsv");
    let mut attempts = 0;
    for row in table.lines().skip(1) {
        let fields: Vec<_> = row.split('\t').collect();
        if fields[2] != "41" {
            continue;
        }
        // The soldier whose first fall this is, as drawn and then turned left for right.
        let (ids, aim) = match fields[0] {
            "reach" => ([3, 8], 1.27),
            "crawl" => ([2, 6], 1.02),
            "clutch" => ([1, 5], 1.02),
            "sky" => ([1, 6], 1.27),
            unknown => panic!("unexpected pose {unknown}"),
        };
        for (id, turn) in ids.into_iter().zip([1., -1.]) {
            let mut rig = pad();
            soldier(&mut rig, id);
            rig.run.host[0].hp = 1.;
            at(&mut rig, 0., aim);
            assert_eq!(casualty(&rig).get("fall").and_then(Value::text), Some(fields[0]));
            assert_eq!(casualty(&rig).get("mirror"), Some(&Value::Bool(turn < 0.)));
            let bearing = turn * fields[1].parse::<f64>().expect("facing") * std::f64::consts::FRAC_PI_4;
            rig.run.host[0].rifle.as_mut().expect("rifle").facing -= bearing;
            rig.ticks(120, IDLE);
            let (x, y) = fields[3].split_once(',').expect("head joint");
            let across = turn * (x.parse::<f64>().expect("head x") - 128.) * 1.85 / 60.;
            let above = (96. - y.parse::<f64>().expect("head y")) * 1.85 / 60. + 0.018;
            at(&mut rig, across, above);
            assert_eq!(casualty(&rig).get("finishZone").and_then(Value::text), Some("head"), "{row} {turn}");
            assert_eq!(rig.run.kills, 1);
            attempts += 1;
        }
    }
    assert_eq!(attempts, 64);
}

#[test]
fn a_second_blast_interrupts_an_unsettled_actor_but_never_pays_another_kill() {
    let mut rig = pad();
    soldier(&mut rig, 2);
    rig.run.host[0].hp = 1.;
    at(&mut rig, 0., 1.02);
    rig.ticks(25, IDLE);
    rig.command(Command::Frag);
    rig.ticks(125, IDLE);
    let grenade = rig.run.frag.as_mut().expect("live frag");
    grenade.x = 0.;
    grenade.y = 0.13;
    grenade.z = -98.;
    rig.tick(IDLE);
    assert_eq!(rig.run.kills, 1);
    assert_eq!(rig.run.hit, 0.);
    let fallen = casualty(&rig);
    assert_eq!(fallen.get("fall").and_then(Value::text), Some("crawl"));
    assert_eq!(fallen.get("finishZone").and_then(Value::text), Some("blast"));
}

#[test]
fn a_soldier_on_the_induction_disc_uses_its_cap_for_hits_and_drops() {
    let mut rig = pad();
    soldier(&mut rig, 4);
    rig.run.host[0].z = -101.;
    let plane = 0.121 + 0.018;
    let me = &mut rig.run.player;
    me.pitch = libm::atan2(0.08 - me.y, me.z + 101.);
    assert!(rig.run.target(&rig.run.host[0]).is_none(), "the gap below the boots cannot take a shot");
    let me = &mut rig.run.player;
    me.pitch = libm::atan2(1.81 + plane - me.y, me.z + 101.);
    assert!(rig.run.target(&rig.run.host[0]).is_some(), "the raised helmet can take a shot");
    let me = &mut rig.run.player;
    me.pitch = libm::atan2(1.46 + plane - me.y, me.z + 101.);
    rig.tick(FIRE);
    let foe = &rig.run.host[0];
    assert!(foe.hp > 0., "a neck wound above the deck is not a bare-ground headshot");
    let drop = foe.drops[0];
    let ground = drop.y + drop.flight * (drop.vy - 6.6 * drop.flight);
    assert!((ground - 0.125).abs() < 1e-6);
}
