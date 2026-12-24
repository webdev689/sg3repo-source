//! Whole fights, played by a stand-in for the player, to see how long they take and who wins them. They say nothing on
//! how it feels. `cargo test -p mission --release --lib stand_in -- --ignored --nocapture` prints them.
#![expect(clippy::print_stdout, reason = "its reader reads them off the terminal")]

use super::*;
use crate::armory::Loadout;
use crate::maths::{angle, clamp};

/// How good the stand-in is: how far off its aim wanders, radians; how long it takes to fire on someone it has just
/// seen, seconds; the share of the time it moves while it shoots; and who goes with it.
#[derive(Clone, Copy)]
struct Skill {
    wander: f64,
    react: f64,
    dodge: f64,
    mates: usize,
}
const POOR: Skill = Skill { wander: 0.05, react: 1.1, dodge: 0.25, mates: 0 };
const FAIR: Skill = Skill { wander: 0.034, react: 0.75, dodge: 0.45, mates: 3 };
const GOOD: Skill = Skill { wander: 0.02, react: 0.45, dodge: 0.75, mates: 3 };

/// What it has in hand: how far off its aim is, whom it shoots at and since when, and whether it moves.
#[derive(Default)]
struct Hands {
    wobble: [f64; 2],
    on: Option<u32>,
    seen: f64,
    moves: bool,
    /// Where it last got to, and since when it has got no further.
    was: [f64; 2],
    since: f64,
}

struct Told {
    outcome: Option<Outcome>,
    won: Option<f64>,
    t: f64,
    strength: [f64; 2],
    kills: u32,
    hurt: f64,
    downs: u32,
    captures: u32,
}

fn play(mut land: Land, seed: i32, level: i32, attacks: bool, skill: Option<Skill>, log: bool) -> Told {
    let mut run = deployed(&mut land, &orders(seed, level, attacks));
    let kit = Loadout::new(crate::tables::Gun::Jovian, 0, 0).expect("a gun");
    run.muster(&Kits { mates: vec![kit; skill.map_or(0, |skill| skill.mates)], ..Kits::default() });
    let mut told =
        Told { outcome: None, won: None, t: 0., strength: [0.; 2], kills: 0, hurt: 0., downs: 0, captures: 0 };
    let mut random = Random { state: seed.cast_unsigned() ^ 0x55aa };
    let (mut hands, mut holders, mut was_down) = (Hands::default(), [None; 5], false);
    for tick in 0..60 * 60 * 40 {
        let before = run.player.hp;
        let held = skill.map_or_else(Held::default, |skill| {
            if tick % 20 == 0 {
                hands.wobble = [0; 2].map(|_| (random.draw() - 0.5) * 2. * skill.wander);
            }
            if tick % 90 == 0 {
                hands.moves = random.draw() < skill.dodge;
            }
            steer(&mut run, &mut hands, skill)
        });
        if skill.is_none() {
            // Nobody there: the armies alone.
            run.player.hp = 100.;
        }
        run.tick(&Input { held, look: None, acts: Vec::new() });
        let _ = run.drain();
        told.hurt += max(0., before - run.player.hp);
        told.downs += u32::from(run.fallen() && !was_down);
        was_down = run.fallen();
        let fight = conquest(&run);
        for (id, post) in fight.posts.iter().enumerate() {
            if post.holder.is_some() && post.holder != holders[id] {
                told.captures += u32::from(post.holder == Some(Side::Ours));
                holders[id] = post.holder;
            }
        }
        if log && tick % 1200 == 0 {
            let flags: String = fight
                .posts
                .iter()
                .map(|post| match post.holder {
                    Some(Side::Ours) => 'O',
                    Some(Side::Theirs) => 'X',
                    None => '.',
                })
                .collect();
            let alive = Side::BOTH.map(|side| fight.soldiers(&run, side).count());
            let [ours, theirs] = [0, 1].map(|at| fight.armies[at].strength);
            println!(
                "{:5.0}s {flags} strength {ours:5.1} {theirs:5.1} alive {alive:?} hp {:3.0} at {:4.0},{:4.0} kills {}",
                fight.t, run.player.hp, run.player.x, run.player.z, run.kills
            );
        }
        told.won = fight.won;
        told.t = fight.t;
        told.strength = [0, 1].map(|at| fight.armies[at].strength);
        told.kills = run.kills;
        told.outcome = run.ended();
        if told.outcome.is_some() {
            break;
        }
    }
    told
}

/// The stand-in's controls: at the nearest enemy it sees, or on to the post its side most wants.
fn steer(run: &mut Run, hands: &mut Hands, skill: Skill) -> Held {
    let me = run.player;
    let (at, eye) = ([me.x, me.z], [me.x, me.y, me.z]);
    let fight = conquest(run);
    let land = run.land.as_deref().expect("a land");
    let seen = run
        .host
        .iter()
        .filter(|foe| foe.hp > 0. && foe.t >= 0. && apart(at, [foe.x, foe.z]) < 46.)
        .filter(|foe| land.sees(eye, [foe.x, foe.lift + 1.2, foe.z]))
        .min_by(|a, b| apart(at, [a.x, a.z]).total_cmp(&apart(at, [b.x, b.z])))
        .map(|foe| (foe.id, [foe.x, foe.lift + 1.15, foe.z]));
    if seen.map(|(id, _)| id) != hands.on {
        (hands.on, hands.seen) = (seen.map(|(id, _)| id), run.t);
    }
    let ready = run.t - hands.seen > skill.react;
    let look = |to: [f64; 3]| {
        let flat = apart(at, [to[0], to[2]]);
        (libm::atan2(to[0] - me.x, me.z - to[2]), libm::atan2(to[1] - me.y, flat))
    };
    let over = fight.won.is_some();
    let goals = fight.posts.iter().enumerate();
    let wanted = goals
        .filter(|(_, post)| post.holder != Some(Side::Ours) || post.slips())
        .min_by(|a, b| land.by_road(&fight.roads[a.0], at).total_cmp(&land.by_road(&fight.roads[b.0], at)))
        .map(|(id, post)| (id, post.at));
    let (road, place) =
        if over { (fight.posts.len(), [fight.exit.x, fight.exit.z]) } else { wanted.unwrap_or((0, fight.posts[0].at)) };
    let near = apart(at, place);
    let way = land.along_road(&fight.roads[road], at).unwrap_or(place);
    let t = fight.t;
    let sway = if libm::fmod(t, 2.4) < 1.2 { 1. } else { -1. };
    let interact = over && near < 3. && fight.exit.phase == Exit::Ready;
    let turn = |run: &mut Run, (yaw, pitch): (f64, f64)| {
        let (dy, dp) = (angle(yaw - run.player.yaw), pitch - run.player.pitch);
        run.player.yaw = angle(run.player.yaw + clamp(dy, -0.07, 0.07));
        run.player.pitch += clamp(dp, -0.05, 0.05);
        dy.abs()
    };
    if let Some((_, to)) = seen.filter(|_| me.hp > 0.) {
        let (yaw, pitch) = look(to);
        let off = turn(run, (yaw + hands.wobble[0], pitch + hands.wobble[1] * 0.5));
        // It keeps moving while it shoots, and goes on to the post if that is near.
        let ahead = if near < 40. && near > 4. { 0.6 } else { 0. };
        let (x, z) = if hands.moves { (sway, ahead) } else { (0., 0.) };
        return Held { fire: ready && off < 0.12, x, z, interact, ..Held::default() };
    }
    let ground = run.floor(way[0], way[1]) + 1.5;
    let off = turn(run, look([way[0], ground, way[1]]));
    let there = near < if over { 2.2 } else { 5. };
    if there || apart(hands.was, at) > 1.5 {
        (hands.was, hands.since) = (at, run.t);
    }
    if run.t - hands.since > 2. {
        // Round whatever it is up against.
        let aside = if libm::fmod(run.t, 6.) < 3. { 1. } else { -1. };
        return Held { x: aside, z: if libm::fmod(run.t, 2.) < 1. { -0.6 } else { 0.6 }, ..Held::default() };
    }
    Held { z: if there || off > 0.7 { 0. } else { 1. }, sprint: !there, interact, ..Held::default() }
}

#[test]
#[ignore = "prints one fight"]
fn one() {
    let level = std::env::var("LEVEL").map_or(1, |level| level.parse().expect("a level"));
    let mates = std::env::var("MATES").map_or(3, |mates| mates.parse().expect("mates"));
    let attacks = std::env::var("DEFEND").is_err();
    let skill = std::env::var("ALONE").is_err().then_some(Skill { mates, ..FAIR });
    let told = play(land(5), 7, level, attacks, skill, true);
    println!("{:?} won {:?} at {:.0}s kills {} downs {}", told.outcome, told.won, told.t, told.kills, told.downs);
}

#[test]
#[ignore = "prints many fights"]
fn many() {
    let fights: i32 = std::env::var("FIGHTS").map_or(6, |fights| fights.parse().expect("a number"));
    let ground = land(5);
    let who = std::env::var("WHO").unwrap_or_default();
    let only: Option<i32> = std::env::var("LEVEL").ok().map(|level| level.parse().expect("a level"));
    for (name, skill) in [
        ("nobody", None),
        ("poor, alone", Some(POOR)),
        ("fair, alone", Some(Skill { mates: 0, ..FAIR })),
        ("fair, squad", Some(FAIR)),
        ("good, squad", Some(GOOD)),
    ]
    .into_iter()
    .filter(|(name, _)| name.contains(&who))
    {
        for level in only.map_or(0..5, |level| level..level + 1) {
            for attacks in [true, false] {
                let all: Vec<Told> = std::thread::scope(|scope| {
                    let runs: Vec<_> = (0..fights)
                        .map(|seed| (seed, ground.clone()))
                        .map(|(seed, land)| {
                            scope.spawn(move || play(land, seed * 977 + 3, level, attacks, skill, false))
                        })
                        .collect();
                    runs.into_iter().map(|run| run.join().expect("a fight")).collect()
                });
                let mean = |of: &dyn Fn(&Told) -> f64| all.iter().map(of).sum::<f64>() / all.len() as f64;
                let won = all.iter().filter(|told| told.won.is_some()).count();
                let out = all.iter().filter(|told| told.outcome == Some(Outcome::Out)).count();
                println!(
                    "{name:12} level {level} {} won {won}/{fights} out {out} {:5.0}s left {:5.1} {:5.1} kills {:5.1} \
                     hurt {:6.0} downs {:4.1} posts {:4.1}",
                    if attacks { "attacks" } else { "defends" },
                    mean(&|told| told.won.unwrap_or(told.t)),
                    mean(&|told| told.strength[0]),
                    mean(&|told| told.strength[1]),
                    mean(&|told| f64::from(told.kills)),
                    mean(&|told| told.hurt),
                    mean(&|told| f64::from(told.downs)),
                    mean(&|told| f64::from(told.captures)),
                );
            }
        }
    }
}
