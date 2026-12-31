//! Acquisition range permits a rush, not a hit without the rush.
use super::super::{IMPACT, Melee, Move};
use super::{advance, at_ledge, drawn, range};
use crate::json::{Value, parse};
use crate::tables::Kind;
use crate::{Command, Held};

#[test]
fn turning_onto_a_distant_target_on_the_last_tick_cannot_teleport_or_strike() {
    for pattern in [Melee::Honorblade, Melee::Shiv, Melee::Cleaver, Melee::Estoc] {
        for cut in [Move::Lunge, Move::Plunge] {
            let mut run = drawn();
            run.soldier.melee = pattern;
            run.start_cut(cut, false);
            let stroke = pattern.stroke(cut);
            // The target enters the arc for the first time on the tick of impact.
            let frames = libm::ceil(IMPACT * 0.06 * stroke.ms) as u32;
            advance(&mut run, frames - 1, Held::default());
            let target = run.spawn(Kind::Husk, 0., -105. - stroke.reach + 0.01, 0.);
            advance(&mut run, 1, Held::default());
            assert!(run.blade.swing.unwrap().struck);
            assert!(run.near(0., -105.) < 0.5, "{pattern:?} {cut:?}");
            assert_eq!(run.host[target].hp, 5., "{pattern:?} {cut:?}");
            assert_eq!(run.blade.swing.unwrap().contact, None);
        }
    }
}

#[test]
fn an_airborne_sweep_hits_nearby_foes_only() {
    let mut run = drawn();
    let front = run.spawn(Kind::Husk, 0., -107., 0.);
    let near = run.spawn(Kind::Husk, -1.5, -107., 0.);
    let far = run.spawn(Kind::Husk, 2.9, -108., 0.);
    assert!(run.hit_blade(Move::Plunge));
    assert!(run.host[front].hp < 5.);
    assert!(run.host[near].hp < 5.);
    assert_eq!(run.host[far].hp, 5.);
}

#[test]
fn an_isotope_honorblade_reports_its_grade_with_or_without_squad_data() {
    let mut run = range();
    let original = run.fingerprint();
    run.soldier.melee_tier = 4;
    let graded = run.fingerprint();
    assert_ne!(original, graded);
    run.soldier.melee_plus = 10;
    assert_ne!(graded, run.fingerprint());
    for drawn in [false, true] {
        if drawn {
            run.command(Command::Blade);
        }
        let state = parse(&run.state_json()).unwrap();
        assert_eq!(state.get("melee").and_then(Value::text), Some("honorblade"));
        assert_eq!(state.get("meleeTier"), Some(&Value::Number(4.)));
        assert_eq!(state.get("meleePlus"), Some(&Value::Number(10.)));
    }
}

#[test]
fn a_blade_at_plus_ten_cuts_deeper_than_the_same_blade_new() {
    let cut = |plus| {
        let mut run = drawn();
        let front = run.spawn(Kind::Husk, 0., -107., 0.);
        run.host[front].hp = 500.;
        run.soldier.melee_plus = plus;
        assert!(run.hit_blade(Move::Heavy));
        500. - run.host[front].hp
    };
    assert!(cut(10) > cut(0) * 1.25);
}

#[test]
fn a_blade_hits_the_front_panel_once_per_swing_and_cannot_cut_the_seal() {
    let left = -core::f64::consts::FRAC_PI_2;
    let mut run = at_ledge(-8.5, 197.44, left);
    let target = run.spawn(Kind::Husk, -11., 197.44, 0.);
    let health = run.host[target].hp;
    run.command(Command::Quick);
    advance(&mut run, 14, Held::default());
    assert_eq!(run.damage, Default::default());
    advance(&mut run, 1, Held::default());
    assert!(run.blade.swing.unwrap().contact.is_some());
    let struck = run.damage.clone();
    advance(&mut run, 20, Held::default());
    assert_eq!(run.damage, struck);
    assert!(run.hit_blade(Move::Heavy));
    assert!(run.cover_at(-10., 197.44) > 0.);
    assert!(run.hit_blade(Move::Quick));
    assert_eq!(run.cover_at(-10., 197.44), 0.);
    assert_eq!(run.host[target].hp, health);
    assert!(run.hit_blade(Move::Quick));
    assert!(run.host[target].hp < health);

    let mut sealed = at_ledge(-19.5, 196., left);
    assert!(!sealed.hit_blade(Move::Heavy));
    assert!(sealed.wall_at(-21., 196., 0.) > 0.);
    assert!(sealed.breach_at.is_none());
}
