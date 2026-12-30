use super::{Blade, Move};
use crate::outgoing::mission_damage;
use crate::parts::{Action, HitKind};
use crate::tables::{Gun, Kind};
use crate::tick::DT;
use crate::traversal::Travel;
use crate::{Command, Event, Held, Input, Options, Profile, Run, Step};

fn range() -> Run {
    let mut profile = Profile::new_file();
    profile.drill = true;
    profile.starter = Some(Gun::Crimson);
    let mut run = Run::new(profile, None, Options::default(), 17);
    run.step = Step::Pad;
    run.stage = Step::Pad.stage();
    run.gun = Some(Gun::Crimson);
    run.load(Gun::Crimson, 24);
    run.reset_player(-105., 0.);
    run
}

#[path = "contact_tests.rs"]
mod contact_tests;

/// Let the blade close on the frozen test targets, as in the room's movement pass.
fn advance(run: &mut Run, frames: u32, held: Held) {
    for _ in 0..frames {
        run.t += DT;
        (run.player.x, run.player.z) = run.blade_approach(run.player.x, run.player.z);
        run.advance_blade(&held);
    }
}

fn drawn() -> Run {
    let mut run = range();
    run.command(Command::Blade);
    advance(&mut run, 29, Held::default());
    assert!(run.blade.drawn && run.blade.swing.is_none());
    run
}

fn at_ledge(x: f64, z: f64, yaw: f64) -> Run {
    let mut file = Profile::new_file();
    file.starter = Some(Gun::Crimson);
    let mut run = Run::new(file, None, Options::default(), 17);
    run.start(Step::Breach);
    run.host.clear();
    run.reset_player(z, x);
    run.player.yaw = yaw;
    run
}

#[test]
fn a_grab_frees_both_hands_but_keeps_the_blade_selected() {
    let trigger = Input { held: Held { fire: true, aim: true, ..Held::default() }, ..Input::default() };
    for (z, kind, ticks) in [(196.45, Travel::Mantle, 30), (197.44, Travel::Climb, 50)] {
        let mut run = at_ledge(-9.15, z, -core::f64::consts::FRAC_PI_2);
        run.profile.boost_pack = kind == Travel::Climb;
        let rounds = run.rounds(Gun::Crimson).unwrap();
        run.command(Command::Blade);
        advance(&mut run, 29, Held::default());
        run.sprint = kind == Travel::Climb;
        advance(&mut run, 12, Held::default());
        let guard = run.blade.lower;
        run.command(Command::Jump);
        for tick in 1..ticks {
            run.tick(&trigger);
            assert_eq!(run.player.motion.kind, kind);
            assert!(run.blade.drawn && !run.blade.moving(), "{kind:?} tick {tick}");
            assert_eq!(run.blade.lower, guard);
            run.command(Command::Quick);
            run.command(Command::Blade);
        }
        let state = crate::json::parse(&run.state_json()).unwrap();
        assert_eq!(state.get("blade").and_then(|b| b.get("drawn")), Some(&crate::json::Value::Bool(true)));
        run.tick(&trigger);
        assert_eq!(run.player.motion.kind, Travel::Ground);
        assert_eq!(run.blade.swing.unwrap().cut, Move::Cross);
        assert_eq!(run.aim, 0.);
        assert_eq!(run.rounds(Gun::Crimson), Some(rounds));
    }
}

#[test]
fn grabbing_cancels_the_swing_and_its_followup_without_reversing_a_weapon_change() {
    for (draw, command, kept) in [
        (false, Command::Quick, false),
        (false, Command::Blade, true),
        (true, Command::Blade, false),
        (true, Command::Quick, true),
    ] {
        let mut run = at_ledge(-9.15, 196.45, -core::f64::consts::FRAC_PI_2);
        if draw {
            run.command(Command::Blade);
            advance(&mut run, 29, Held::default());
        }
        run.command(command);
        if draw && command == Command::Quick {
            advance(&mut run, 12, Held::default());
            run.command(Command::Quick);
            assert_eq!(run.blade.queued, Some(Move::Cross));
        }
        run.command(Command::Jump);
        run.tick(&Input::default());
        assert_eq!(run.player.motion.kind, Travel::Mantle);
        for _ in 1..30 {
            run.tick(&Input::default());
        }
        assert_eq!(run.player.motion.kind, Travel::Ground);
        assert_eq!(run.blade, Blade { drawn: kept, ..Blade::default() });
    }
}

#[test]
fn an_airborne_catch_interrupts_the_plunge_without_banking_another_strike() {
    let mut run = at_ledge(19.5, 196., 0.);
    run.command(Command::Blade);
    advance(&mut run, 29, Held::default());
    run.command(Command::Jump);
    for _ in 0..4 {
        run.tick(&Input::default());
    }
    run.command(Command::Quick);
    assert_eq!(run.blade.swing.unwrap().cut, Move::Plunge);
    run.tick(&Input { held: Held { x: 1., fire: true, ..Held::default() }, ..Input::default() });
    assert_eq!(run.player.motion.kind, Travel::Mantle);
    for _ in 1..30 {
        run.tick(&Input::default());
    }
    assert_eq!(run.player.motion.kind, Travel::Ground);
    assert_eq!(run.blade, Blade { drawn: true, ..Blade::default() });
}

#[test]
fn quick_returns_to_gun_and_only_strikes_once_at_contact() {
    let mut run = range();
    let i = run.spawn(Kind::Husk, 0., -108., 0.);
    run.command(Command::Quick);
    advance(&mut run, 14, Held::default());
    assert_eq!(run.host[i].hp, 5.);
    assert!(run.state_json().contains(r#""action":"quick""#));
    advance(&mut run, 1, Held::default());
    assert!((run.host[i].hp - 3.2).abs() < 1e-8);
    assert!(run.state_json().contains(r#""impactMs":0"#));
    advance(&mut run, 16, Held::default());
    assert!((run.host[i].hp - 3.2).abs() < 1e-8);
    assert_eq!(run.blade, Blade::default());
    assert!(!run.state_json().contains(r#""blade":{"#));
    assert_eq!(run.drain().iter().filter(|event| matches!(event, Event::Fx { name: "bladeImpact", .. })).count(), 1);
    // A later shot must not inherit the earlier cut.
    run.lattice_hit(i, 4., [0., 1., -108.]);
    run.kill(i);
    assert!(!run.state_json().contains("bladeCut"));
    assert_eq!(run.host[i].down_yaw, None);
}

#[test]
fn the_light_chain_finishes_a_skitter_on_return_and_a_husk_or_soldier_on_rising() {
    for kind in [Kind::Skitter, Kind::Husk, Kind::Soldier] {
        let mut run = drawn();
        let target = run.spawn(kind, 0., -107., 0.);
        let full = run.host[target].full;
        let press = Held { fire: true, ..Held::default() };
        advance(&mut run, 26, press);
        let remaining = if kind == Kind::Skitter { 1. / 3. } else { 0.68 };
        assert!((run.host[target].hp - full * remaining).abs() < 1e-8);
        assert_eq!(run.kills, 0);
        assert_eq!(run.host[target].blade_cut, None);
        advance(&mut run, 24, press);
        if kind == Kind::Skitter {
            assert_eq!(run.host[target].blade_cut, Some("right"));
        } else {
            assert!((run.host[target].hp - full * 0.32).abs() < 1e-8);
            assert_eq!(run.kills, 0);
            assert_eq!(run.host[target].blade_cut, None);
            assert!(!run.state_json().contains(r#""fall":"#));
            advance(&mut run, 33, press);
            if kind == Kind::Husk {
                assert_eq!(run.host[target].blade_cut, Some("rise"));
            } else {
                let state = run.state_json();
                assert!(state.contains(r#""fall":"leg""#) || state.contains(r#""fall":"knee""#));
            }
        }
        assert_eq!(run.host[target].hp, 0.);
        assert_eq!(run.kills, 1);
    }
}

#[test]
fn lethal_cuts_record_the_impact_once_and_select_the_dorset_limb() {
    for (cut, direction, fall) in [
        (Move::Quick, "left", "arm"),
        (Move::Cross, "left", "neck"),
        (Move::Return, "right", "elbow"),
        (Move::Rising, "rise", "leg"),
        (Move::Heavy, "plunge", "cross"),
        (Move::Lunge, "left", "arm"),
        (Move::Plunge, "plunge", "cross"),
    ] {
        let mut run = range();
        run.player.yaw = 0.1;
        let index = run.spawn(Kind::Skitter, 0., -107., 0.);
        run.host[index].hp = 1.;
        assert!(run.hit_blade(cut));
        run.player.yaw = 0.;
        assert!(!run.hit_blade(cut));
        assert_eq!(run.kills, 1);
        assert_eq!(run.host[index].down_yaw, Some(0.1));
        assert!(!run.host[index].severed);
        assert!(run.state_json().contains(&format!(r#""bladeCut":"{direction}""#)));

        let soldier = run.spawn(Kind::Soldier, 0., -107., 0.);
        run.host[soldier].hp = 0.9;
        assert!(run.hit_blade(cut));
        assert_eq!(run.kills, 2);
        let state = run.state_json();
        assert_eq!(state.matches("bladeCut").count(), 1);
        assert!(state.contains(&format!(r#""fall":"{fall}""#)));
    }
}

#[test]
fn the_room_replays_the_same_cut_after_the_weapon_is_put_away() {
    let mut run = range();
    let target = run.spawn(Kind::Skitter, 0., -107., 0.);
    run.host[target].hp = 1.;
    let mut replay = run.clone();
    for state in [&mut run, &mut replay] {
        state.tick(&Input { acts: vec![crate::Act::Command(Command::Quick)], ..Input::default() });
        for _ in 1..31 {
            state.tick(&Input::default());
        }
        assert_eq!(state.blade, Blade::default());
        assert_eq!(state.host[target].blade_cut, Some("left"));
    }
    assert_eq!(run.fingerprint(), replay.fingerprint());
    replay.host[target].blade_cut = None;
    assert_ne!(run.fingerprint(), replay.fingerprint());
}

#[test]
fn lethal_sweep_marks_every_contact_but_preserves_the_flicker_shatter() {
    for cut in [Move::Heavy, Move::Rising, Move::Plunge] {
        let mut run = range();
        let main = run.spawn(Kind::Skitter, 0., -107., 0.);
        let side = run.spawn(Kind::Husk, 1.35, -107., 0.);
        run.host[side].hp = 1.;
        let specimen = run.spawn(Kind::Husk, -1.35, -107., 0.);
        run.host[specimen].hp = 0.5;
        run.host[specimen].flicker = Some(crate::flicker::Flicker::new(13, false));
        assert!(run.hit_blade(cut));
        assert_eq!(run.kills, 3);
        let kills = run.events.iter().filter(|event| matches!(event, Event::Damage { result: "kill", .. }));
        assert_eq!(kills.count(), 3);
        assert!(run.events.iter().any(|event| matches!(
            event, Event::Damage { id, amount: 20., .. } if *id == run.host[side].id
        )));
        assert_eq!(run.host[side].blade_cut, run.host[main].blade_cut);
        assert_eq!(run.host[specimen].blade_cut, None);
        assert_eq!(run.state_json().matches("bladeCut").count(), 2);
        assert_eq!(
            run.drain().iter().filter(|event| matches!(event, Event::Fx { name: "bladeImpact", .. })).count(),
            1
        );
    }
}

#[test]
fn actual_tick_holds_gun_fire_through_draw_chain_and_sheathe() {
    let mut run = range();
    let released = Input::default();
    let trigger = Input { held: Held { fire: true, ..Held::default() }, ..Input::default() };
    run.command(Command::Blade);
    for _ in 0..29 {
        run.tick(&trigger);
    }
    for (cut, frames, link) in [(Move::Cross, 26, false), (Move::Return, 24, true), (Move::Rising, 33, true)] {
        let swing = run.blade.swing.unwrap();
        assert_eq!((swing.cut, swing.link_in), (cut, link));
        for _ in 0..frames {
            run.tick(if cut == Move::Rising { &released } else { &trigger });
        }
    }
    assert_eq!(run.rounds(Gun::Crimson), Some(24));
    run.command(Command::Blade);
    for _ in 0..26 {
        run.tick(&trigger);
    }
    assert_eq!(run.rounds(Gun::Crimson), Some(24));
    run.tick(&trigger);
    assert!(!run.blade.active());
    assert_eq!(run.rounds(Gun::Crimson), Some(23));
}

#[test]
fn late_release_settles_without_a_phantom_followup_and_combo_expires() {
    let mut run = drawn();
    let trigger = Held { fire: true, ..Held::default() };
    advance(&mut run, 19, trigger);
    assert_eq!(run.blade.swing.unwrap().link_out, Some(true));
    advance(&mut run, 8, Held::default());
    assert!(run.state_json().contains(r#""settle":"light1""#));
    assert!(run.blade.swing.is_none());
    advance(&mut run, 8, Held::default());
    assert!(!run.state_json().contains("settleMs"));
    run.command(Command::Quick);
    assert_eq!(run.blade.swing.unwrap().cut, Move::Return);
    assert!(!run.blade.swing.unwrap().link_in);
    advance(&mut run, 24 + 35, Held::default());
    run.command(Command::Quick);
    assert_eq!(run.blade.swing.unwrap().cut, Move::Cross);
}

#[test]
fn the_one_attack_chains_to_the_overhead_which_cleaves_across_but_not_down_a_line() {
    let mut run = drawn();
    run.command(Command::Quick);
    for cut in [Move::Cross, Move::Return, Move::Rising, Move::Heavy] {
        // Pressed through each strike, the one attack key gives the chain's next.
        while run.blade.swing.unwrap().cut != cut {
            run.command(Command::Quick);
            advance(&mut run, 1, Held::default());
        }
    }
    let soldier = run.spawn(Kind::Soldier, 0., -107., 0.);
    let flank = run.spawn(Kind::Husk, 1.35, -107., 0.);
    let line = run.spawn(Kind::Husk, 0., -108., 0.);
    advance(&mut run, 27, Held::default());
    assert_eq!(run.kills, 0);
    assert!((run.host[soldier].hp - 0.48).abs() < 1e-8);
    assert!(!run.state_json().contains(r#""fall":"#));
    assert!((run.host[flank].hp - (5. - 5. * 0.84 * 0.55)).abs() < 1e-8);
    assert_eq!(run.host[line].hp, 5.);
    advance(&mut run, 31, Held::default());
    run.command(Command::Quick);
    advance(&mut run, 13, Held::default());
    assert_eq!(run.kills, 1);
    let state = run.state_json();
    assert!(state.contains(r#""fall":"neck""#) || state.contains(r#""fall":"arm""#));
}

#[test]
fn sprint_and_air_engage_within_reach_only() {
    for (kind, cut, reach, frames) in [(Travel::Ground, Move::Lunge, 8., 18), (Travel::Jump, Move::Plunge, 5., 22)] {
        let mut run = drawn();
        let trigger = Held { fire: true, z: 1., sprint: true, ..Held::default() };
        run.player.motion.kind = kind;
        run.advance_blade(&trigger);
        assert_eq!(run.blade.swing.unwrap().cut, cut);
        // The attack key, pressed at a forward sprint or in the air, picks the same.
        let mut keyed = drawn();
        (keyed.player.motion.kind, keyed.sprint) = (kind, true);
        keyed.command(Command::Quick);
        assert_eq!(keyed.blade.swing.unwrap().cut, cut);
        let i = run.spawn(Kind::Husk, 0., -105. - reach - 0.1, 0.);
        run.t += run.soldier.melee.stroke(cut).ms * 0.00025;
        assert_eq!(run.blade_approach(0., -105.), (0., -105.));
        run.host[i].z = -105. - reach;
        run.t -= run.soldier.melee.stroke(cut).ms * 0.00025;
        for _ in 0..frames {
            run.t += DT;
            let (x, z) = run.blade_approach(run.player.x, run.player.z);
            run.player.x = x;
            run.player.z = z;
            run.advance_blade(&Held::default());
        }
        assert!((run.near(0., -105. - reach) - 2.3).abs() < 1e-8);
        assert!((run.host[i].hp - 5. + run.soldier.melee.stroke(cut).damage * 0.05).abs() < 1e-8);
    }
}

#[test]
fn unentered_rear_armoured_and_occluded_targets_are_protected() {
    let mut run = range();
    run.spawn(Kind::Skitter, 0., -107., 1.);
    run.spawn(Kind::Husk, 0., -104., 0.);
    run.spawn(Kind::Husk, 0., -108.01, 0.);
    assert!(!run.hit_blade(Move::Quick));
    let boss = run.spawn(Kind::Bulwark, 0., -107., 0.);
    assert!(run.hit_blade(Move::Quick));
    assert_eq!(run.hit_kind, HitKind::Guard);
    assert!(!run.events.iter().any(|event| matches!(event, Event::Damage { .. })));
    assert_eq!(run.host[boss].hp, run.host[boss].full);
    assert_eq!(mission_damage(&run.host[boss], 950.), run.host[boss].full);
    run.reset_player(-94.8, -8.44);
    let skitter = run.spawn(Kind::Skitter, -8.44, -97., 0.);
    // The edge now strikes the intervening cover, leaving the skitter untouched.
    assert!(run.hit_blade(Move::Quick));
    assert_eq!(run.host[skitter].hp, run.host[skitter].full);
    run.smash_cover(-8.44, -96.);
    assert!(run.hit_blade(Move::Quick));
    assert!((run.host[skitter].hp - 0.5).abs() < 1e-8);
    assert_eq!(run.host[skitter].blade_cut, None);
    assert!(run.hit_blade(Move::Quick));
    assert_eq!(run.host[skitter].hp, 0.);
}

#[test]
fn a_boost_pack_leaves_the_blade_whole_and_a_reload_holds_it_back() {
    let mut run = range();
    run.profile.boost_pack = true;
    run.command(Command::Blade);
    assert!(run.blade.drawn);
    run.blade = Blade::default();
    run.pose(Action::Reload);
    run.command(Command::Quick);
    assert!(!run.blade.active());
    run.pose(Action::Idle);
    run.command(Command::Quick);
    assert_eq!(run.blade.swing.unwrap().cut, Move::Quick);
    run.command(Command::Frag);
    assert_eq!(run.action, Action::Idle);
    run.enter(Step::Title);
    assert!(!run.blade.active());
}

#[test]
fn held_aim_is_no_attack_of_its_own_and_never_raises_the_gun() {
    let mut run = drawn();
    let aim = Input { held: Held { aim: true, ..Held::default() }, ..Input::default() };
    for _ in 0..100 {
        run.tick(&aim);
    }
    assert_eq!(run.aim, 0.);
    assert!(run.blade.drawn && run.blade.swing.is_none());
    assert!(!run.drain().iter().any(|event| matches!(event, Event::Fx { name: "bladeHeavy", .. })));
}

#[test]
fn room_commands_keep_their_wire_order_and_defer_to_the_same_combat_gates() {
    let json = crate::json::parse(r#"{"acts":["blade","quick"]}"#).unwrap();
    let input = Input::from_json(&json).unwrap();
    let mut run = range();
    for (index, act) in input.acts.iter().enumerate() {
        assert_eq!(*act, crate::Act::Command(Command::ALL[15 + index]));
        run.paused = true;
        run.act(act);
        run.paused = false;
        run.dead = true;
        run.act(act);
        run.dead = false;
        assert!(!run.blade.active());
    }
    run.command(Command::SelectSupply);
    assert_ne!(run.support.selected, 0);
    run.tick(&input);
    assert_eq!(run.support.selected, 0);
    assert_eq!(run.blade.swing.unwrap().cut, Move::Draw);
    assert!(run.blade.queued.is_none());
    assert_eq!(run.available_support(), [false; 4]);
    run.command(Command::Reload);
    run.command(Command::Frag);
    assert_eq!(run.action, Action::Idle);
}

#[test]
fn a_miss_cannot_retarget_after_impact_or_leak_a_hit_into_recovery() {
    let mut run = drawn();
    let i = run.spawn(Kind::Husk, 0., -107., 0.);
    run.command(Command::Quick);
    run.player.yaw = core::f64::consts::PI;
    advance(&mut run, 12, Held::default());
    run.player.yaw = 0.;
    advance(&mut run, 14, Held::default());
    assert_eq!(run.host[i].hp, run.host[i].full);
    assert!(!run.state_json().contains("settleMs"));
    assert!(!run.drain().iter().any(|event| matches!(event, Event::Fx { name: "bladeImpact", .. })));
}

#[test]
fn low_guard_follows_footing_then_recovers_on_the_room_clock() {
    let mut run = drawn();
    run.sprint = true;
    advance(&mut run, 12, Held::default());
    assert!(run.state_json().contains(r#""lower":12"#));
    run.sprint = false;
    for kind in [Travel::Jump, Travel::Fall, Travel::Slide, Travel::Boost] {
        run.player.motion.kind = kind;
        advance(&mut run, 4, Held::default());
        assert_eq!(run.blade.lower, 12);
        assert!(run.blade.swing.is_none());
    }
    run.player.motion.kind = Travel::Ground;
    run.player.motion.impact = 0.8;
    advance(&mut run, 4, Held::default());
    assert_eq!(run.blade.lower, 12);
    run.player.motion.impact = 0.;
    run.player.motion.low = true;
    advance(&mut run, 10, Held::default());
    assert_eq!(run.blade.lower, 6);
    run.player.motion.low = false;
    advance(&mut run, 6, Held::default());
    assert_eq!(run.blade.lower, 0);
    assert!(!run.state_json().contains(r#""lower":"#));
}

#[test]
fn a_lowered_blade_can_thrust_or_plunge_immediately() {
    let mut run = drawn();
    run.sprint = true;
    advance(&mut run, 12, Held::default());
    let mut airborne = run.clone();
    airborne.player.motion.kind = Travel::Jump;
    airborne.command(Command::Quick);
    assert_eq!(airborne.blade.swing.unwrap().cut, Move::Plunge);
    assert_eq!(airborne.blade.lower, 0);

    run.command(Command::Quick);
    assert_eq!(run.blade.swing.unwrap().cut, Move::Lunge);
    assert_eq!(run.blade.lower, 12);
    advance(&mut run, 18, Held::default());
    assert!(run.blade.swing.unwrap().struck);
    assert_eq!(run.blade.lower, 0);
}

#[test]
fn the_room_reads_only_a_fixed_melee_id_and_legacy_recruits_keep_the_honorblade() {
    use crate::squad::Kits;
    let read = |slot: &str| {
        let raw = format!(
            r#"{{"mates":[],"soldiers":[{{"handling":"","skill":"","habit":"","conditioning":"",
            "bionics":[],"drills":[],"effects":[]{slot}}}]}}"#
        );
        Kits::read(raw.as_bytes()).map(|kit| kit.soldiers[0].melee)
    };
    assert_eq!(read(""), Some(super::Melee::Honorblade));
    for bad in ["null", "10", "true", r#""unknown""#, r#""shiv+10""#, r#"["shiv"]"#, r#"{"id":"shiv","level":10}"#] {
        assert_eq!(read(&format!(r#","melee":{bad}"#)), None, "{bad}");
    }
    for (id, damage, reach, ms) in [
        ("honorblade", 36., 3., 510.),
        ("shiv", 26., 2.2, 340.),
        ("cleaver", 52., 2.8, 700.),
        ("estoc", 32., 3.8, 520.),
    ] {
        // Unrelated extension fields in a legacy file can never tune the equipped pattern.
        let model = read(&format!(r#","melee":"{id}","level":10,"tuning":{{"damage":500}}"#)).unwrap();
        let quick = model.stroke(Move::Quick);
        assert_eq!((model.name(), quick.damage, quick.reach, quick.ms), (id, damage, reach, ms));
    }
}

#[test]
fn every_melee_pattern_uses_its_own_windup_damage_recovery_and_contact_boundary() {
    use super::Melee;
    for pattern in [Melee::Honorblade, Melee::Shiv, Melee::Cleaver, Melee::Estoc] {
        for cut in Move::ALL {
            let stroke = pattern.stroke(cut);
            let mut run = range();
            run.soldier.melee = pattern;
            run.blade.drawn = cut != Move::Quick;
            run.start_cut(cut, false);
            let outside = run.spawn(Kind::Husk, 0., -105. - stroke.reach - 0.01, 0.);
            let inside = run.spawn(Kind::Husk, 0., -105. - stroke.reach + 0.01, 0.);
            let mut miss = run.clone();
            miss.host.remove(inside);
            let expected = crate::maths::max(0., 5. - stroke.damage / 20.);
            for n in 1..=80 {
                advance(&mut run, 1, Held::default());
                advance(&mut miss, 1, Held::default());
                let progress = f64::from(n) * DT * 1000. / stroke.ms;
                let hp = if progress < super::IMPACT { 5. } else { expected };
                assert!((run.host[inside].hp - hp).abs() < 1e-8, "{pattern:?} {cut:?} tick {n}");
                assert_eq!(miss.host[outside].hp, 5., "{pattern:?} {cut:?} out of range");
                assert_eq!(run.blade.moving(), progress + 1e-9 < 1., "{pattern:?} {cut:?} tick {n}");
            }
            let contacts =
                run.drain().iter().filter(|event| matches!(event, Event::Fx { name: "bladeImpact", .. })).count();
            assert_eq!(contacts, usize::from(stroke.damage > 0.));
        }
    }
}

#[test]
fn a_short_blades_lunge_and_plunge_leave_its_first_light_cut_in_reach() {
    for cut in [Move::Lunge, Move::Plunge] {
        let mut run = drawn();
        run.soldier.melee = super::Melee::Shiv;
        run.start_cut(cut, false);
        let reach = run.soldier.melee.stroke(cut).reach;
        let target = run.spawn(Kind::Husk, 0., -105. - reach, 0.);
        for _ in 0..36 {
            run.t += DT;
            (run.player.x, run.player.z) = run.blade_approach(run.player.x, run.player.z);
            run.advance_blade(&Held::default());
        }
        assert!(!run.blade.moving());
        assert!((run.near(0., -105. - reach) - 2.).abs() < 1e-8);
        let before = run.host[target].hp;
        assert!(before < 5.);
        run.command(Command::Quick);
        advance(&mut run, 9, Held::default());
        assert!(run.host[target].hp < before);
    }
}
