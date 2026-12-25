//! Where the enemy of a mission over open country is: at its jobs from the start, after whoever carries a cell, thin
//! between them, and thickest at the way out.
mod common;

use common::field::land;
use common::ground::Bytes;
use common::{IDLE, PLAIN, Rig, ticks};
use mission::Held;
use mission::json::{Value, parse};
use mission::maths::hypot;
use mission::operation::Operation;
use mission::rank::Rank;
use mission::sortie::FORM;
use mission::tables::Kind;

const LANDING: [f64; 2] = [0., 150.];
const CELL: [f64; 2] = [-120., 20.];
const DOCK: [f64; 2] = [120., 20.];
const EXIT: [f64; 2] = [0., 180.];
/// A post that holds no job, and the camp patrols come from.
const POST: [f64; 2] = [-150., -150.];
const CAMP: [f64; 2] = [150., -150.];
/// How many a post has, a job's own place, a patrol and a pack, on Easy and on Grim.
const POSTED: [usize; 2] = [3, 7];
const HOLD: [usize; 2] = [5, 14];
const WALK: [usize; 2] = [4, 8];
const PACK: [usize; 2] = [7, 13];
const USE: Held = Held { interact: true, ..IDLE };

/// A cell to carry, and its two places held where `held`.
fn deployed(level: i32, held: bool) -> Rig {
    let mut out = Bytes::default();
    let point = |out: &mut Bytes, [x, z]: [f64; 2]| {
        out.metres(x);
        out.metres(z);
    };
    for value in [FORM, 5, 45, level] {
        out.whole(value);
    }
    point(&mut out, LANDING);
    out.turn(0.);
    point(&mut out, EXIT);
    let posts = [POST, CELL, DOCK];
    let posts = &posts[..if held { 3 } else { 1 }];
    out.whole(posts.len() as i32 + 1);
    for &at in posts {
        out.whole(0);
        point(&mut out, at);
        out.whole(0);
    }
    out.whole(1);
    point(&mut out, CAMP);
    out.whole(1);
    point(&mut out, [CAMP[0] + 5., CAMP[1]]);
    for value in [1, 2] {
        out.whole(value);
    }
    point(&mut out, CELL);
    point(&mut out, DOCK);
    for value in [0, 0] {
        out.whole(value);
    }
    let mut rig = Rig::kestrel(PLAIN);
    let mut land = land(&[]);
    let sortie = Operation::read(&out.0, &mut land).expect("a sortie");
    rig.run.deploy(land, sortie);
    rig.tick(IDLE);
    rig
}

fn stand(rig: &mut Rig, [x, z]: [f64; 2]) {
    let me = &mut rig.run.player;
    (me.x, me.z, me.vx, me.vz) = (x, z, 0., 0.);
    rig.tick(IDLE);
}

/// How many of the run's creatures are within `reach` of a place, and how many of those are Majors.
fn about(rig: &Rig, [x, z]: [f64; 2], reach: f64) -> [usize; 2] {
    let near = |foe: &&mission::parts::Enemy| foe.kind != Kind::Nest && hypot(&[foe.x - x, foe.z - z]) < reach;
    let there = || rig.run.host.iter().filter(near);
    [there().count(), there().filter(|foe| foe.rank == Rank::Major).count()]
}

/// How many come in `seconds`, each swept away as it does, and in how many bands.
fn come(rig: &mut Rig, seconds: f64, held: Held) -> [usize; 2] {
    let mut all = [0; 2];
    for _ in 0..ticks(seconds) {
        rig.run.player.hp = 100.;
        rig.run.host.retain(|foe| foe.kind == Kind::Nest);
        rig.tick(held);
        let count = rig.run.host.iter().filter(|foe| foe.kind != Kind::Nest).count();
        all = [all[0] + count, all[1] + usize::from(count > 0)];
    }
    all
}

#[test]
fn a_jobs_own_place_is_held_by_more_than_a_post_and_a_major_leads_them_on_a_harder_mission() {
    for (n, level) in [(0, 0), (1, 4)] {
        let mut rig = deployed(level, true);
        for at in [CELL, DOCK] {
            stand(&mut rig, [at[0], at[1] + 60.]);
            let [count, majors] = about(&rig, at, 9.);
            assert_eq!(count, HOLD[n], "level {level}");
            assert_eq!(majors > 0, level == 4, "level {level}");
        }
        stand(&mut rig, [POST[0], POST[1] + 60.]);
        assert_eq!(about(&rig, POST, 9.)[0], POSTED[n], "level {level}");
    }
}

#[test]
fn a_pack_comes_for_whoever_carries_a_cell_and_none_while_it_lies() {
    for (n, level) in [(0, 0), (1, 4)] {
        let mut rig = deployed(level, false);
        stand(&mut rig, [CELL[0], CELL[1] + 2.]);
        assert_eq!(come(&mut rig, 8., IDLE), [0; 2], "nobody has it yet");
        assert_eq!(come(&mut rig, 0.7, USE), [0; 2]);
        assert_eq!(come(&mut rig, 6., IDLE), [PACK[n], 1], "level {level}");
        assert_eq!(come(&mut rig, 8., IDLE), [0; 2], "the next comes later");
        // Put down, it brings no more. All of this is before the first patrol.
        come(&mut rig, 0.4, USE);
        assert_eq!(come(&mut rig, 12.5, IDLE), [0; 2], "level {level}");
    }
}

#[test]
fn a_patrol_is_thinner_than_a_pack_and_the_way_out_hurries_it_the_nearer_a_soldier_is() {
    for (n, level) in [(0, 0), (1, 4)] {
        let mut rig = deployed(level, false);
        // The cell to its dock, and the job with it.
        stand(&mut rig, [CELL[0], CELL[1] + 2.]);
        come(&mut rig, 0.7, USE);
        stand(&mut rig, [DOCK[0], DOCK[1] + 2.]);
        come(&mut rig, 1.8, USE);
        let state = parse(&rig.run.state_json()).expect("JSON");
        let exit = state.get("sortie").and_then(|sortie| sortie.get("exit"));
        assert_eq!(exit.and_then(|exit| exit.get("phase")).and_then(Value::text), Some("ready"));
        let mut walks = |far: f64| {
            stand(&mut rig, [EXIT[0], EXIT[1] - far]);
            let [count, bands] = come(&mut rig, 240., IDLE);
            assert_eq!(count, bands * WALK[n], "level {level}");
            bands
        };
        let [far, near] = [walks(230.), walks(60.)];
        assert!(near >= far * 2 && far > 0, "level {level}: {far} far off and {near} at it");
    }
}
