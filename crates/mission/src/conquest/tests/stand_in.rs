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
    ended: Option<bool>,
    won: Option<f64>,
    t: f64,
    strength: [f64; 2],
    kills: u32,
    hurt: f64,
    downs: u32,
    captures: u32,
}

fn play(mut land: Land, seed: i32, level: i32, attacks: bool, skill: Option<Skill>, log: bool) -> Told {
    let run = deployed(&mut land, &orders(seed, level, attacks));
    play_until(run, seed, skill, log, |_, _| false)
}

fn play_until(
    mut run: Run,
    seed: i32,
    skill: Option<Skill>,
    log: bool,
    mut stop: impl FnMut(&Run, u32) -> bool,
) -> Told {
    let kit = Loadout::new(crate::tables::Gun::Jovian, 0, 0).expect("a gun");
    run.muster(&Kits { mates: vec![kit; skill.map_or(0, |skill| skill.mates)], ..Kits::default() });
    let mut told = Told { ended: None, won: None, t: 0., strength: [0.; 2], kills: 0, hurt: 0., downs: 0, captures: 0 };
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
        told.ended = run.ended();
        if stop(&run, tick + 1) || told.ended.is_some() {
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
        .filter(|foe| land.sees(&run.damage, eye, [foe.x, run.soles(foe) + 1.2, foe.z]))
        .min_by(|a, b| apart(at, [a.x, a.z]).total_cmp(&apart(at, [b.x, b.z])))
        .map(|foe| (foe.id, [foe.x, run.soles(foe) + 1.15, foe.z]));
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
    println!("{:?} won {:?} at {:.0}s kills {} downs {}", told.ended, told.won, told.t, told.kills, told.downs);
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
                let out = all.iter().filter(|told| told.ended == Some(true)).count();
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

/// Record the real fight from above for comparison after play. Live sections are
/// [side, section, x, z, headcount, next road, final post, on doctrine orders].
/// Roads after the posts and exit are in the order of the crossings.
fn frame(out: &mut Writer<'_>, run: &Run, tick: u32) {
    let fight = conquest(run);
    let metres = |point: [f64; 2]| point.map(f64::round);
    out.open("", "{");
    out.number("t", (f64::from(tick) / 6.).round() / 10.);
    out.list("player", &metres([run.player.x, run.player.z]));
    out.list("strength", &fight.armies.each_ref().map(|army| (army.strength * 10.).round() / 10.));
    out.open("holders", "[");
    for post in &fight.posts {
        out.whole("", post.holder.map_or(0, |side| side as u32 + 1));
    }
    out.close("]");
    out.open("sections", "[");
    for side in Side::BOTH {
        let army = &fight.armies[side as usize];
        let mut groups = Vec::new();
        for soldier in fight.soldiers(run, side) {
            let Some(march) = soldier.march else { continue };
            groups.resize(groups.len().max(march.section + 1), (0_u32, [0., 0.]));
            let (count, [x, z]) = &mut groups[march.section];
            *count += 1;
            *x += soldier.x;
            *z += soldier.z;
        }
        for (id, (count, sum)) in groups.into_iter().enumerate().filter(|(_, (count, _))| *count > 0) {
            let [x, z] = metres(sum.map(|n| n / f64::from(count)));
            out.open("", "[");
            out.whole("", side as u32 + 1);
            out.whole("", id as u32);
            out.number("", x);
            out.number("", z);
            out.whole("", count);
            out.whole("", fight.bound(side, id).0 as u32);
            out.whole("", army.target(id) as u32);
            out.flag("", army.directed(id));
            out.close("]");
        }
    }
    out.close("]");
    out.close("}");
}

#[derive(Clone, Copy)]
struct Trial {
    terrain: u32,
    seed: i32,
    mates: usize,
    seconds: u32,
    colours: [Gun; 2],
}

impl Trial {
    fn record(self, mut run: Run) -> String {
        // Reuse one bake before the first tick. Nothing has been mustered yet.
        change(&mut run, |fight, _| fight.colours = self.colours);
        let fight = conquest(&run);
        let mut text = crate::json::Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "{");
        out.whole("terrain", self.terrain);
        out.number("seed", f64::from(self.seed));
        out.whole("level", fight.level as u32);
        out.flag("attacks", fight.attacks);
        out.whole("mates", self.mates as u32);
        out.text("ours", &fight.colours[0].name().to_ascii_lowercase());
        out.text("theirs", &fight.colours[1].name().to_ascii_lowercase());
        out.open("posts", "[");
        for post in &fight.posts {
            out.list("", &post.at);
        }
        out.close("]");
        out.open("crossings", "[");
        for point in &fight.crossings {
            let [x, z] = point.at;
            out.list("", &[x.round(), z.round(), point.sector() as f64]);
        }
        out.close("]");
        out.open("frames", "[");
        let skill = Skill { mates: self.mates, ..FAIR };
        let told = play_until(run, self.seed, Some(skill), false, |run, tick| {
            let stop = tick >= self.seconds * 60 || conquest(run).won.is_some() || run.ended().is_some();
            if tick == 1 || tick.is_multiple_of(120) || stop {
                frame(&mut out, run, tick);
            }
            stop
        });
        out.close("]");
        out.number("elapsed", (told.t * 10.).round() / 10.);
        out.whole("downs", told.downs);
        out.whole("kills", told.kills);
        if told.won.is_some() || told.ended.is_some() {
            out.flag("won", told.won.is_some());
        } else {
            out.null("won");
        }
        out.close("}");
        text.0
    }
}

/// Compare all six pairs in both colours, attacking and defending, alone and with three AI.
/// Use LEVEL, SECONDS_PER_RUN, SEED and TERRAIN to repeat. Grep lines beginning with '{' for JSONL.
/// The decision here is the end of the battle or loss of the squad, before extraction.
#[test]
#[ignore = "prints mirrored Conquest fights for offline balance review"]
fn doctrine_trials() {
    let setting = |name: &str, default| std::env::var(name).map_or(default, |value| value.parse::<u32>().expect(name));
    let terrain = setting("TERRAIN", 5);
    let seed = setting("SEED", 7) as i32;
    let level = setting("LEVEL", 1) as i32;
    let seconds = setting("SECONDS_PER_RUN", 2400);
    assert!((1..=2400).contains(&seconds));
    let mut ground = land(terrain);
    // A single-threaded test runner prints the test name with no trailing line break.
    println!();
    for attacks in [true, false] {
        let start = deployed(&mut ground, &orders(seed, level, attacks));
        for (id, first) in FACTION_KEYS.into_iter().enumerate() {
            for &second in &FACTION_KEYS[id + 1..] {
                std::thread::scope(|scope| {
                    let mut results = Vec::new();
                    for mates in [0, 3] {
                        for colours in [[first, second], [second, first]] {
                            let run = start.clone();
                            let trial = Trial { terrain, seed, mates, colours, seconds };
                            results.push(scope.spawn(move || trial.record(run)));
                        }
                    }
                    for result in results {
                        println!("{}", result.join().expect("a mirrored fight"));
                    }
                });
            }
        }
    }
}
