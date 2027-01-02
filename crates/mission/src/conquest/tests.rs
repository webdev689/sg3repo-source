//! A fight for posts, on 800 m of the tests' own rolling ground: `tests/stand_in.rs` plays whole ones.
use super::*;
use crate::destruction::Pit;
use crate::events::Held;
use crate::faction::SPACING;
use crate::land::ground::{self, Bytes, Ground, Solid};
use crate::operation::Operation;
use crate::parts::Status;
use crate::profile::Profile;
use crate::squad::{Cause, Kits};
use crate::{Input, Options};

mod stand_in;

pub(super) const LANDING: [f64; 2] = [0., 330.];
pub(super) const POSTS: [([f64; 2], i32); 5] =
    [([20., 240.], 1), ([-130., 120.], 0), ([140., 90.], 0), ([-90., -60.], 2), ([80., -110.], 2)];
const FIND: [f64; 2] = [6., 345.];
/// The vehicles' lane past them all.
pub(super) const LANE: [[f64; 2]; 4] = [[30., 250.], [150., 100.], [70., -100.], [-80., -70.]];

/// Rolling ground 800 m across, with walls to fight from all over it and more at each post.
pub(crate) fn land(seed: u32) -> Land {
    built(seed, &[])
}

pub(super) fn height(x: f64, z: f64) -> f64 {
    14. + 3. * libm::sin(x / 41.) + 2.5 * libm::cos(z / 37.)
}

/// The same with these solids on it too.
pub(super) fn built(seed: u32, more: &[Solid]) -> Land {
    let mut random = Random { state: seed };
    let mut solids: Vec<Solid> = more.to_vec();
    let mut wall = |x: f64, z: f64, random: &mut Random| {
        let (wide, high) = (2. + random.draw() * 5., 1. + random.draw() * 1.4);
        solids.push((0, [x, height(x, z) - 0.3, z], [wide, high + 0.3, 0.9], random.draw() * core::f64::consts::PI));
    };
    for ([x, z], _) in POSTS {
        for n in 0..9 {
            let turn = f64::from(n) * 0.698 + random.draw() * 0.3;
            let out = 6.5 + random.draw() * 8.;
            wall(x + out * libm::sin(turn), z + out * libm::cos(turn), &mut random);
        }
    }
    for _ in 0..420 {
        let at = [0; 2].map(|_| (random.draw() - 0.5) * 760.);
        if POSTS.iter().all(|&(post, _)| apart(post, at) > 18.)
            && apart(LANDING, at) > 8.
            && apart([0., -300.], at) > 12.
        {
            wall(at[0], at[1], &mut random);
        }
    }
    let bytes = ground::bytes(&Ground {
        west: -400,
        north: -400,
        side: 801,
        height: &height,
        flags: &|_, _| 0,
        sides: &[(0., 394.), (90., 394.), (180., 394.), (270., 394.)],
        solids: &solids,
    });
    Land::read(&bytes).expect("a ground")
}

pub(crate) fn orders(seed: i32, level: i32, attacks: bool) -> Vec<u8> {
    let mut out = Bytes::default();
    for value in [FORM, seed, 90, level, 1, 3, i32::from(attacks), 0] {
        out.whole(value);
    }
    let point = |out: &mut Bytes, [x, z]: [f64; 2]| {
        out.metres(x);
        out.metres(z);
    };
    point(&mut out, LANDING);
    out.turn(0.);
    point(&mut out, [0., -300.]);
    out.whole(POSTS.len() as i32);
    for (n, (at, holder)) in POSTS.into_iter().enumerate() {
        point(&mut out, at);
        out.whole(if attacks { holder } else { [1, 1, 0, 0, 2][n] });
    }
    out.whole(LANE.len() as i32);
    for at in LANE {
        point(&mut out, at);
    }
    // One find, of Alloy, near the landing.
    for value in [1, 0, 2] {
        out.whole(value);
    }
    point(&mut out, FIND);
    out.0
}

pub(crate) fn deployed(land: &mut Land, orders: &[u8]) -> Run {
    let mut file = Profile::new_file();
    file.alias = "Kestrel".into();
    file.starter = Some(Gun::Jovian);
    let mut run = Run::new(file, None, Options::default(), 1847);
    let operation = Operation::read(orders, land).expect("a fight");
    run.deploy(land.clone(), operation);
    run
}

pub(super) fn conquest(run: &Run) -> &Conquest {
    let Some(Operation::Conquest(conquest)) = run.operation.as_deref() else { panic!("no fight") };
    conquest
}

pub(super) fn change(run: &mut Run, with: impl FnOnce(&mut Conquest, &mut Run)) {
    run.with_operation(|operation, run| {
        let Operation::Conquest(conquest) = operation else { panic!("no fight") };
        with(conquest, run);
    });
}

/// A fight on its first tick, attacking on Normal.
pub(super) fn begun() -> Run {
    // Share the initial bake of the five paths. Each test owns a fresh copy of the run and its damage.
    static START: std::sync::OnceLock<Run> = std::sync::OnceLock::new();
    START
        .get_or_init(|| {
            let mut run = deployed(&mut land(5), &orders(7, 1, true));
            ticks(&mut run, 1, Held::default());
            run
        })
        .clone()
}

pub(super) fn ticks(run: &mut Run, count: usize, held: Held) {
    for _ in 0..count {
        run.tick(&Input { held, look: None, acts: Vec::new() });
        let _ = run.drain();
    }
}

/// Ticks with neither army on the field and nobody sent to it.
pub(super) fn quiet(run: &mut Run, seconds: f64, held: Held) {
    for _ in 0..(seconds * 60.) as usize {
        change(run, |fight, run| {
            fight.friends.clear();
            run.host.clear();
            fight.armies.iter_mut().for_each(Army::rest);
        });
        run.player.hp = 100.;
        ticks(run, 1, held);
    }
}

pub(super) fn stand(run: &mut Run, [x, z]: [f64; 2]) {
    (run.player.x, run.player.z) = (x, z);
}

const USE: Held = Held {
    x: 0.,
    z: 0.,
    turn: 0.,
    tilt: 0.,
    sprint: false,
    aim: false,
    fire: false,
    interact: true,
    brake: false,
    mend: false,
    orbitals: false,
};

#[test]
fn orders_that_do_not_fit_the_ground_are_refused() {
    let mut land = land(5);
    let good = orders(7, 1, true);
    let mut reads = |change: &dyn Fn(&mut Vec<u8>)| {
        let mut bytes = good.clone();
        change(&mut bytes);
        Operation::read(&bytes, &mut land).is_some()
    };
    let whole =
        |bytes: &mut Vec<u8>, at: usize, value: i32| bytes[at * 4..at * 4 + 4].copy_from_slice(&value.to_le_bytes());
    assert!(reads(&|_| {}));
    assert!(!reads(&|bytes| whole(bytes, 5, 1)), "a faction does not fight itself");
    assert!(!reads(&|bytes| whole(bytes, 3, 5)), "there are five difficulties");
    assert!(!reads(&|bytes| whole(bytes, 14, 900_000)), "a post off the ground");
    assert!(!reads(&|bytes| bytes.truncate(good.len() - 4)));
    assert!(!reads(&|bytes| bytes.push(0)));
}

#[test]
fn both_armies_start_on_the_posts_they_hold_in_their_own_colours() {
    let run = begun();
    let fight = conquest(&run);
    for (side, gun, count) in [(Side::Ours, Gun::Jovian, 12), (Side::Theirs, Gun::Dorset, 14)] {
        let all: Vec<_> = fight.soldiers(&run, side).collect();
        assert_eq!(all.len(), count);
        for foe in all {
            assert_eq!(foe.rifle.expect("a rifle").faction, gun);
            let held = fight.posts.iter().filter(|post| post.holder == Some(side));
            assert!(held.into_iter().any(|post| apart(post.at, [foe.x, foe.z]) < 10.));
        }
    }
    assert_eq!(fight.armies.each_ref().map(|army| libm::ceil(army.strength)), [110., 130.]);
}

#[test]
fn the_garrison_of_whoever_has_the_planet_makes_its_army_larger() {
    let mut bytes = orders(7, 1, true);
    bytes[28..32].copy_from_slice(&2_i32.to_le_bytes());
    let run = deployed(&mut land(5), &bytes);
    assert_eq!(conquest(&run).armies.each_ref().map(|army| army.strength), [110., 130. + GARRISON]);
}

#[test]
fn standing_in_a_circle_takes_a_post_and_leaving_it_half_taken_gives_it_back() {
    let mut run = begun();
    let (nobodys, theirs) = (POSTS[1].0, POSTS[3].0);
    stand(&mut run, nobodys);
    quiet(&mut run, 6., Held::default());
    assert_eq!(conquest(&run).posts[1].holder, None);
    quiet(&mut run, 2., Held::default());
    assert_eq!(conquest(&run).posts[1].holder, Some(Side::Ours), "it took over 8 s");
    stand(&mut run, theirs);
    quiet(&mut run, 4., Held::default());
    assert!(conquest(&run).posts[3].slips());
    stand(&mut run, LANDING);
    quiet(&mut run, 20., Held::default());
    assert!(!conquest(&run).posts[3].slips() && conquest(&run).posts[3].holder == Some(Side::Theirs));
    stand(&mut run, theirs);
    quiet(&mut run, 8., Held::default());
    assert_eq!(conquest(&run).posts[3].holder, None, "it is nobody's before it is ours");
    quiet(&mut run, 8., Held::default());
    assert_eq!(conquest(&run).posts[3].holder, Some(Side::Ours));
}

#[test]
fn as_many_of_each_side_in_a_circle_leave_a_post_as_it_is() {
    let mut post = Post::new([0., 0.], None);
    for _ in 0..600 {
        assert!(!post.tend([3., 3.], 0., 1. / 60.));
    }
    assert_eq!(post, Post::new([0., 0.], None));
    let takes = |crowd: f64| {
        let mut post = Post::new([0., 0.], None);
        (1_u32..).find(|_| post.tend([crowd, 0.], 0., 1. / 60.)).expect("taken")
    };
    assert!(takes(1.).abs_diff(600) < 2 && takes(4.).abs_diff(300) < 2, "four are twice as quick as one");
}

#[test]
fn every_soldier_lost_is_one_less_to_send() {
    let mut run = begun();
    change(&mut run, |fight, run| {
        for foe in run.host.iter_mut().take(3).chain(fight.friends.iter_mut().take(2)) {
            foe.hp = 0.;
            foe.down_at = Some(run.t);
        }
    });
    ticks(&mut run, 2, Held::default());
    let strength = conquest(&run).armies.each_ref().map(|army| army.strength);
    assert!((107.9..108.).contains(&strength[0]) && strength[1] == 127., "{strength:?}");
}

#[test]
fn the_armies_wound_each_other_and_none_of_it_is_the_players() {
    let (mut run, mut fell) = (begun(), [false; 2]);
    for _ in 0..60 * 80 {
        run.player.hp = 100.;
        ticks(&mut run, 1, Held::default());
        fell[0] |= conquest(&run).friends.iter().any(|foe| foe.hp <= 0.);
        fell[1] |= run.host.iter().any(|foe| foe.hp <= 0.);
    }
    assert_eq!(fell, [true; 2]);
    assert_eq!((run.kills, run.chain), (0, 0));
}

#[test]
fn a_broken_army_leaves_and_the_way_out_is_fought_for() {
    let mut run = begun();
    change(&mut run, |fight, _| fight.armies[1].strength = 0.5);
    let dies = |run: &mut Run| {
        run.host[0].hp = 0.;
        run.host[0].down_at = Some(run.t);
    };
    assert_eq!(conquest(&run).exit.phase, Exit::Locked);
    dies(&mut run);
    ticks(&mut run, 2, Held::default());
    assert!(conquest(&run).won.is_some());
    assert_eq!(conquest(&run).exit.phase, Exit::Ready);
    ticks(&mut run, 200, Held::default());
    assert_eq!(conquest(&run).soldiers(&run, Side::Theirs).count(), 0, "they have all been pulled out");
    stand(&mut run, [0., -299.]);
    ticks(&mut run, 70, USE);
    assert_eq!(conquest(&run).exit.phase, Exit::Arriving);
    let mut rear = 0;
    for _ in 0..60 * 60 {
        run.player.hp = 100.;
        stand(&mut run, [0., -299.]);
        ticks(&mut run, 1, Held::default());
        rear = rear.max(conquest(&run).soldiers(&run, Side::Theirs).count());
    }
    assert!(rear >= 4, "a rearguard comes after the squad");
    for _ in 0..60 * 90 {
        run.player.hp = 100.;
        stand(&mut run, [0., -300.]);
        ticks(&mut run, 1, Held::default());
    }
    assert_eq!(run.ended(), Some(true));
}

#[test]
fn a_side_that_holds_every_post_for_long_enough_has_the_field() {
    let mut run = begun();
    change(&mut run, |fight, _| fight.posts.iter_mut().for_each(|post| *post = Post::new(post.at, Some(Side::Ours))));
    quiet(&mut run, SWEEP - 1., Held::default());
    assert!(conquest(&run).won.is_none());
    quiet(&mut run, 1.5, Held::default());
    assert!(conquest(&run).won.is_some());
}

#[test]
fn an_ally_brings_back_a_soldier_who_went_down_alone_while_a_revive_is_left() {
    let mut run = begun();
    run.muster(&Kits::default());
    ticks(&mut run, 1, Held::default());
    for left in (0..4).rev() {
        run.harm(Cause::Gunfire, 0., 0., 1000.);
        assert!(run.fallen() && run.ended().is_none(), "the army beside them fights on");
        let up = (0..60 * 40).find(|_| {
            ticks(&mut run, 1, Held::default());
            !run.fallen()
        });
        assert!(up.is_some_and(|after| after > 170), "it takes an ally the three seconds it takes anybody: {up:?}");
        assert_eq!(run.medic(0), None, "he goes back to the fight");
        assert_eq!(run.squad.as_ref().expect("a squad").left(), left);
        ticks(&mut run, 200, Held::default());
    }
    run.harm(Cause::Gunfire, 0., 0., 1000.);
    assert_eq!(run.ended(), Some(false), "with none left, the first fall is the last");
    let told = run.result_json();
    assert!(told.contains("\"primary\":false") && told.contains("\"downs\":5"), "{told}");
    assert!(told.contains("\"cause\":\"Gunfire\"") && told.contains("\"rescued\":[]"), "{told}");
}

#[test]
fn the_room_gets_the_flags_held_when_the_field_was_won() {
    let mut run = begun();
    run.muster(&Kits::default());
    assert!(run.result_json().contains("\"heldPosts\":1,"));
    change(&mut run, |fight, _| {
        fight.posts[0] = Post::new(fight.posts[0].at, None);
        fight.posts[2] = Post::new(fight.posts[2].at, Some(Side::Ours));
        fight.armies[1].strength = 0.;
    });
    ticks(&mut run, 1, Held::default());
    assert!(conquest(&run).won.is_some());
    assert!(run.result_json().contains("\"heldPosts\":4,"));
}

#[test]
fn alloy_only_goes_home_after_the_player_moves_it_into_the_pack() {
    let mut run = begun();
    let cargo = crate::json::parse(
        r#"{"packs":[{"width":5,"height":4,"items":[]}],"weapons":[],"supplies":[
            {"id":"field","kind":"alloy","count":1,"tier":0,"width":2,"height":1,"yield":[1,0,0]}
        ]}"#,
    );
    run.muster(&Kits { cargo, ..Kits::default() });
    stand(&mut run, FIND);
    ticks(&mut run, 40, USE);
    let before = run.result_json();
    assert!(before.contains(r#""items":[]"#) && before.contains(r#""alloy":0"#), "{before}");
    // Revision one, slot zero, from the source to the top left of our pack.
    let take = (1 << 17) | (1 << 15) | (1 << 8);
    run.cargo(take);
    let result = run.result_json();
    assert!(result.contains(r#""kind":"alloy""#) && result.contains(r#""count":2"#), "{result}");
    assert_eq!(result.matches(r#""alloy":"#).count(), 1, "{result}");
    assert!(result.contains(r#""alloy":2"#), "what the squad carries out is everyone's: {result}");
    run.cargo(take);
    assert_eq!(run.result_json(), result);
}

#[test]
fn the_mission_is_lost_with_the_last_of_our_own() {
    let mut run = begun();
    change(&mut run, |fight, _| {
        fight.armies[0].strength = 0.5;
        fight.friends[0].hp = 0.;
    });
    ticks(&mut run, 2, Held::default());
    assert_eq!(run.ended(), Some(false));
}

#[test]
fn no_two_soldiers_of_the_two_armies_are_the_same_one_to_the_page() {
    let mut run = begun();
    for _ in 0..60 {
        ticks(&mut run, 60, Held::default());
        let mut ids: Vec<u32> = conquest(&run).friends.iter().chain(&run.host).map(|foe| foe.id).collect();
        let many = ids.len();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), many);
    }
}

#[test]
fn a_soldier_gives_way_to_a_comrade_nearer_than_a_shoulders_width() {
    let begun = begun();
    // How far he gets in a tick with a comrade this far off.
    let steps = |[x, z]: [f64; 2]| {
        let (mut run, mut from) = (begun.clone(), [0.; 2]);
        change(&mut run, |fight, run| {
            fight.friends.truncate(2);
            let [foe, comrade] = &mut fight.friends[..] else { panic!("no two soldiers") };
            foe.march = Some(march::March::new(Side::Ours, 1, 1));
            from = [foe.x, foe.z];
            (comrade.x, comrade.z) = (foe.x + x, foe.z + z);
            fight.friends_act(run, 1. / 60.);
        });
        let foe = &conquest(&run).friends[0];
        [foe.x - from[0], foe.z - from[1]]
    };
    let alone = steps([50., 50.]);
    assert!(alone[0] != 0. && alone[1] != 0., "he runs aslant, so that a push along either axis turns him: {alone:?}");
    for [x, z] in [[1., 0.], [-1., 0.], [0., 1.], [0., -1.]] {
        let off = |gap: f64| steps([x * gap, z * gap]);
        assert_eq!(off(SPACING * 1.01), alone);
        let near = off(SPACING * 0.99);
        assert!((near[0] - alone[0]) * x + (near[1] - alone[1]) * z < 0., "{near:?} beside one at {x}, {z}");
    }
}

#[test]
fn nobody_runs_on_the_spot() {
    let mut run = begun();
    let mut was: Vec<(u32, [f64; 2], f64)> = Vec::new();
    for _ in 0..150 {
        ticks(&mut run, 60, Held::default());
        run.player.hp = 100.;
        let now = run.t;
        for foe in conquest(&run).friends.iter().chain(&run.host).filter(|foe| foe.hp > 0. && foe.t >= 0.) {
            let at = [foe.x, foe.z];
            let same = |&(id, place, _): &(u32, [f64; 2], f64)| id == foe.id && apart(place, at) < 1.5;
            let since = was.iter().find(|old| same(old) && foe.status == Status::Walk).map_or(now, |old| old.2);
            assert!(now - since < 8., "{} has run on the spot at {at:?} since {since:.0} s", foe.id);
            was.retain(|&(id, ..)| id != foe.id);
            was.push((foe.id, at, since));
        }
    }
}

#[test]
fn the_same_orders_play_the_same_fight() {
    let play = || {
        let mut run = begun();
        ticks(&mut run, 60 * 15, Held { z: 1., fire: true, ..Held::default() });
        run
    };
    assert!(play() == play());
}

#[test]
fn a_side_goes_for_the_next_post_however_far_apart_they_are() {
    for wide in [1., 1.6] {
        let mut ground = land(5);
        let mut run = deployed(&mut ground, &orders(7, 1, false));
        ticks(&mut run, 1, Held::default());
        change(&mut run, |fight, run| {
            let land = run.land.as_deref().expect("a land");
            for (post, (at, _)) in fight.posts.iter_mut().zip(POSTS) {
                post.at = at.map(|along| along * wide);
            }
            fight.drives = Drives::all(land, fight.posts.iter().map(|post| post.at)).into();
            fight.roads = fight.posts.iter().map(|post| land.road(post.at, land.step * 1.5)).collect();
        });
        ticks(&mut run, 60 * 8, Held::default());
        let fight = conquest(&run);
        for side in Side::BOTH {
            let goes = |section: usize| fight.posts[fight.bound(side, section).0].holder != Some(side);
            assert!((0..3).any(goes), "{} stay in, {wide} times as wide", side.name());
        }
    }
}

#[test]
fn soldiers_fight_from_the_craters_between_them() {
    // Round the two posts nobody holds yet, a dozen metres out from the circle.
    let round = |[x, z]: [f64; 2]| {
        (0..8).map(move |n| f64::from(n) * 0.785).map(move |a| [x + 22. * libm::sin(a), z + 22. * libm::cos(a)])
    };
    let holes: Vec<[f64; 2]> = POSTS[1..3].iter().flat_map(|&(post, _)| round(post)).collect();
    let fight = |seed: i32, dug: bool| {
        let (mut run, mut inside) = (deployed(&mut land(5), &orders(seed, 1, true)), 0);
        for &[x, z] in holes.iter().filter(|_| dug) {
            run.damage.dig_pit(Pit { x, z, radius: 5., depth: 1.5, lip: 0.3, to: None });
        }
        for _ in 0..60 * 3 {
            run.player.hp = 100.;
            ticks(&mut run, 30, Held::default());
            let all = conquest(&run).friends.iter().chain(&run.host).filter(|foe| foe.hp > 0.);
            inside += all.filter(|foe| holes.iter().any(|&hole| apart([foe.x, foe.z], hole) < 4.)).count();
        }
        let left: f64 = conquest(&run).armies.iter().map(|army| army.strength).sum();
        (inside, left)
    };
    // One fight turns on its chances, so several are judged together.
    let all = |dug: bool| {
        std::thread::scope(|scope| {
            let fights: Vec<_> = (1..5).map(|seed| scope.spawn(move || fight(seed, dug))).collect();
            let ends = fights.into_iter().map(|one| one.join().expect("a fight"));
            ends.fold((0, 0.), |sum, one| (sum.0 + one.0, sum.1 + one.1))
        })
    };
    let ((open, before), (dug, after)) = (all(false), all(true));
    assert!(dug * 10 > open * 11, "{dug} with craters, {open} without");
    assert!((after - before).abs() < before * 0.3, "{after} left with craters, {before} without");
}

#[test]
fn every_company_seat_sees_one_shared_army_order_and_replays_it() {
    use crate::squad::{Commander, Manifest};
    use crate::worlds::Worlds;

    let mut ground = land(5);
    let mut bytes = orders(7, 1, true);
    // Put Crimson in the field. The commanders carry different weapons regardless of those colours.
    bytes[16..20].copy_from_slice(&0_i32.to_le_bytes());
    let operation = Operation::read(&bytes, &mut ground).expect("a fight");
    let view = |run: &mut Run| {
        let mut text = crate::json::Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "{");
        conquest(run).write_directive(&mut out);
        out.close("}");
        text.0
    };
    for seats in 1..=SEATS {
        let commanders = (0..seats)
            .map(|seat| {
                let mut profile = Profile::new_file();
                profile.alias = format!("Kestrel{seat}");
                profile.starter = Some(FACTION_KEYS[(seat + 1) % FACTION_KEYS.len()]);
                Commander { profile, options: Options::default(), kit: None }
            })
            .collect();
        let manifest = Manifest {
            cargo: None,
            commanders,
            mates: Vec::new(),
            soldiers: Vec::new(),
            worlds: Worlds::default(),
            minds: Default::default(),
        };
        let mut room = Run::company(ground.clone(), operation.clone(), &manifest, 7).expect("a Company");
        let mut replay = room.clone();
        let pads: [Input; SEATS] = core::array::from_fn(|seat| Input {
            held: Held { z: 1., x: (seat as f64 - 1.5) * 0.1, ..Held::default() },
            look: None,
            acts: Vec::new(),
        });
        let mut witnessed = false;
        for tick in 0..60 * 24 {
            let inputs = core::array::from_fn(|seat| (seat < seats).then_some(&pads[seat]));
            room.tick_company(inputs);
            replay.tick_company(inputs);
            assert_eq!(room.said(), replay.said());
            if tick == 0 {
                let fight = conquest(&room);
                assert_eq!(fight.colours, [Gun::Crimson, Gun::Dorset]);
                assert_eq!(fight.armies.each_ref().map(|army| army.strength.ceil()), LEVELS[1].strength);
                assert_eq!(Side::BOTH.map(|side| fight.soldiers(&room, side).count() as u32), LEVELS[1].most);
            }
            if tick % 60 == 0 {
                let order = view(&mut room);
                witnessed |= order != "{}";
                for seat in 0..seats {
                    assert_eq!(room.seen_by(seat, view), order);
                }
                assert_eq!(room.fingerprint(), replay.fingerprint());
                assert_eq!(conquest(&room), conquest(&replay));
            }
        }
        assert!(witnessed, "no shared assignment for {seats} seats");
    }
}
