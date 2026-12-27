//! The two grenades that are no frag: the Inferno sets the ground alight and what stands on it, and the Vortex draws in
//! what it reaches.
mod common;

use common::deployed::{LEVEL, creature, deployed, state, wait};
use mission::json::Value;
use mission::maths::hypot;
use mission::parts::{Frag, Grenade, GrenadeKind};
use mission::tables::Kind;

/// Bursts one 14 m ahead of the player.
fn burst(rig: &mut common::Rig, kind: GrenadeKind, grade: u32) -> [f64; 2] {
    let (x, z) = (rig.run.player.x, rig.run.player.z - 14.);
    let t = rig.run.t;
    rig.run.frag = Some(Frag {
        grenade: Grenade { kind, grade },
        x,
        y: LEVEL + 0.08,
        z,
        vx: 0.,
        vy: 0.,
        vz: 0.,
        origin: [x, LEVEL + 1., z],
        yaw: 0.,
        pitch: 0.,
        age: 1.4,
        born: t - 1.4,
        hits: Vec::new(),
        ticks: 280,
        out: true,
        seed: 41.,
    });
    wait(rig, 0.2);
    [x, z]
}
fn burning(rig: &common::Rig, [x, z]: [f64; 2]) -> Vec<f64> {
    let state = state(rig);
    let Some(Value::Array(patches)) = state.get("fire").and_then(|fire| fire.get("patches")) else { return Vec::new() };
    let at = |patch: &Value, n: usize| match patch {
        Value::Array(row) => row[n].number().expect("a number"),
        _ => panic!("a patch"),
    };
    patches.iter().map(|patch| hypot(&[at(patch, 0) - x, at(patch, 2) - z])).collect()
}

/// How far out the fire of an Inferno gets, how many burn at once, and when the last goes out.
fn blaze(rig: &mut common::Rig, at: [f64; 2]) -> (f64, usize, f64) {
    let (mut widest, mut most, mut out) = (0_f64, 0, 0.);
    for tenth in 0..200 {
        wait(rig, 0.1);
        let fires = burning(rig, at);
        for &far in &fires {
            if far > widest {
                widest = far;
            }
        }
        most = most.max(fires.len());
        if !fires.is_empty() {
            out = f64::from(tenth) * 0.1;
        }
    }
    (widest, most, out)
}

#[test]
fn an_inferno_spreads_fire_that_burns_what_stands_in_it_and_goes_out() {
    let mut rig = deployed(&[], [1, 2, 3, 4]);
    let at = burst(&mut rig, GrenadeKind::Inferno, 0);
    let near = creature(&mut rig, Kind::Husk, at[0] + 1.2, at[1]);
    let far = creature(&mut rig, Kind::Husk, at[0] + 30., at[1]);
    let (widest, most, out) = blaze(&mut rig, at);
    assert!((3.5..=6.).contains(&widest) && most > 40, "{most} fires, {widest} m out");
    assert!((5.0..15.).contains(&out), "{out} s");
    let hp = |id| rig.run.host.iter().find(|foe| foe.id == id).map_or(0., |foe| foe.hp);
    assert!(hp(near) < hp(far));
}

#[test]
fn a_better_inferno_burns_wider() {
    // The metres the page states (`client/src/platform/itemFacts.ts`).
    for (grade, reach) in [(0, 4.9), (1, 5.5), (2, 6.1)] {
        let mut rig = deployed(&[], [1, 2, 3, 4]);
        let at = burst(&mut rig, GrenadeKind::Inferno, grade);
        let (widest, ..) = blaze(&mut rig, at);
        assert!((widest - reach).abs() < 0.15, "grade {grade}: {widest} m");
    }
}

#[test]
fn a_vortex_draws_in_what_it_reaches_and_nothing_else_and_a_better_one_reaches_further() {
    for (grade, reach) in [(0, 4.8), (1, 5.6), (2, 6.4)] {
        let mut rig = deployed(&[], [1, 2, 3, 4]);
        let at = burst(&mut rig, GrenadeKind::Vortex, grade);
        let ids = [2., 4., 5.2, 6., 20.].map(|off| (creature(&mut rig, Kind::Husk, at[0] - off, at[1]), off));
        let whole = rig.run.host.last().expect("a husk").hp;
        wait(&mut rig, 0.3);
        for (id, off) in ids {
            let foe = rig.run.host.iter().find(|foe| foe.id == id).expect("a husk");
            let gap = hypot(&[foe.x - at[0], foe.z - at[1]]);
            let bitten = foe.hp < whole;
            assert_eq!(bitten, off < reach, "{off} m off a grade {grade} is now {gap}");
            assert!(!bitten || gap < off - 0.4, "{off} m off a grade {grade} is now {gap}");
        }
    }
}
