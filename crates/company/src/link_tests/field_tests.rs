//! The room, its predicting pages and a returning commander run a single field from the same turns.
use super::{SEED, Way, bytes, ground_with, manifest};
use crate::{Host, Page};
use mission::maths::Random;
use mission::{Held, Input};
use std::collections::VecDeque;
use std::vec::Vec;

const LEFT: u32 = 180;
const REJOIN: u32 = 840;
const END: u32 = 1200;

fn field(land: &[u8], orders: &[u8], seats: usize) -> bool {
    let input = |tick, seat: usize| {
        let held = Held {
            z: if tick >= REJOIN { 1. } else { 0. },
            fire: seat == 0 && tick == REJOIN + 200,
            ..Held::default()
        };
        Input { held, look: Some((seat as f64 * 1.5, 0.)), ..Input::default() }
    };
    play_field(land, orders, seats, [LEFT, REJOIN, END], input, |_, _| {})
}

fn play_field(
    land: &[u8],
    orders: &[u8],
    seats: usize,
    [left, rejoin, end]: [u32; 3],
    input: impl Fn(u32, usize) -> Input,
    mut observe: impl FnMut(u32, &Host),
) -> bool {
    let roster = manifest(seats, 0);
    let mut host = Host::new(land, orders, &roster, SEED).expect("room");
    let start = |seat| Page::new(land, orders, &roster, SEED, seat).expect("page");
    let mut pages: Vec<Page> = (0..seats).map(start).collect();
    let mut draw = Random { state: 71 };
    let lane = || Way { late: 3., uneven: 3., sent: VecDeque::new() };
    let mut links: Vec<_> = (0..seats).map(|_| (lane(), lane())).collect();
    let mut patrol = false;
    for tick in 0..end {
        let now = f64::from(tick);
        // When the leader drops the room changes who it plays from. Nobody is there to
        // accept a position or spawn message. The new page gets only its missing turns.
        if seats > 1 && tick == left {
            host.leave(0);
            links[0] = (lane(), lane());
        }
        for (seat, (up, _)) in links.iter_mut().enumerate() {
            for bytes in up.come(now) {
                host.hear(seat, &bytes).expect("inputs in order");
            }
        }
        host.tick();
        observe(tick, &host);
        if (left..rejoin).contains(&tick) && host.run.field_patrols() > 0 {
            assert!(host.run.host.iter().any(|foe| foe.hp > 0.));
            patrol = true;
        }
        let news = (tick % 2 == 1).then(|| host.news());
        for (seat, (page, (up, down))) in pages.iter_mut().zip(&mut links).enumerate() {
            if seats > 1 && seat == 0 && (left..rejoin).contains(&tick) {
                continue;
            }
            if seats > 1 && seat == 0 && tick == rejoin {
                *page = start(seat);
                page.joined(host.received(seat));
                while let Some(piece) = host.piece(page.wants()) {
                    assert!(page.hear(piece));
                }
            } else if let Some(bytes) = &news {
                down.send(now, &mut draw, bytes.clone());
            }
            for bytes in down.come(now) {
                assert!(page.hear(&bytes));
            }
            let said = page.tick(&input(tick, seat));
            if !said.is_empty() {
                up.send(now, &mut draw, said);
            }
            page.events();
        }
    }

    // Drain the late packets and compare the confirmed runs. A predicted frame may be ahead.
    for (seat, (mut page, (_, mut down))) in pages.into_iter().zip(links).enumerate() {
        for bytes in down.come(f64::INFINITY) {
            assert!(page.hear(&bytes));
        }
        while page.behind() > 0 {
            page.tick(&Input::default());
        }
        assert!(!page.parted(), "page {seat} disagreed during the mission");
        assert_eq!(page.clock, host.clock());
        assert_eq!(page.room.field_patrols(), host.run.field_patrols());
        assert_eq!(page.room.fingerprint(), host.run.fingerprint());
        assert_eq!(page.room.places(), host.run.places());
        #[cfg(feature = "director")]
        assert_eq!(page.room.director_json(), host.run.director_json());
    }
    patrol
}

#[test]
fn a_patrol_dispatched_during_a_disconnect_replays_on_each_page_and_in_solo() {
    // The only nest is 335 m away. The squad stays still and quiet until the leader rejoins.
    let land = ground_with(&[[0, 0, 12_000, 102_000, 245_000, 9000, 2000, 0]]);
    let orders = bytes(&[
        mission::sortie::FORM,
        7,
        45,
        1,
        0,
        150_000,
        0,
        0,
        110_000,
        1,
        1,
        -150_000,
        -150_000,
        1,
        -150_000,
        -150_000,
        1,
        2,
        2000,
        150_000,
        30_000,
        150_000,
        0,
        0,
    ]);
    for seats in 1..=4 {
        assert!(field(&land, &orders, seats), "no ambient patrol for {seats} commanders");
    }
}

/// Generate the packets with node tools/company/crossingSurvey.ts. Each set of ten is a different planet.
#[test]
#[ignore = "needs the mission planner's .land and .orders files in SG3_ROADS"]
#[expect(clippy::print_stdout, reason = "the optional survey reports live patrol dispatches")]
fn survey_field_replays() {
    let dir = std::path::PathBuf::from(std::env::var_os("SG3_ROADS").expect("SG3_ROADS"));
    let count = std::env::var("SG3_MAPS").map_or(30, |value| value.parse::<u32>().expect("SG3_MAPS"));
    assert!((1..=30).contains(&count));
    let mut present = 0;
    for sample in 0..count {
        let land = std::fs::read(dir.join(std::format!("{sample}.land"))).expect("ground");
        let orders = std::fs::read(dir.join(std::format!("{sample}.orders"))).expect("orders");
        let seats = (sample % 4 + 1) as usize;
        let dispatched = field(&land, &orders, seats);
        present += usize::from(dispatched);
        println!("map {sample} with {seats} commanders agreed, patrol while waiting = {dispatched}");
    }
    println!("{present} of {count} missions had a patrol at the landing during the first wait");
}

/// A two-nest colony moves toward a cache behind the long east wall. The gap at each
/// end keeps it reachable. The landing side has no cover for a short-range dispatch.
#[cfg(feature = "director")]
#[test]
#[ignore = "long replay through the live director with a fresh page joining during a migration"]
fn migration_replays_through_a_leader_rejoin_on_solo_and_four_pages() {
    use mission::json::{Value, parse};
    use mission::parts::Action;
    use rules::TICK_HZ;

    // This seed starts the column at 36 seconds. Both runs cross the same survey window.
    let land = ground_with(&[
        [0, 128_000, 12_000, -94_000, 2000, 9000, 188_000, 0],
        [0, 128_000, 12_000, 94_000, 2000, 9000, 188_000, 0],
    ]);
    let orders = bytes(&[
        mission::sortie::FORM,
        9594,
        45,
        1,
        0,
        -32_000,
        0,
        0,
        -82_000,
        1,
        2,
        138_000,
        -32_000,
        2,
        138_000,
        -37_000,
        138_000,
        -27_000,
        1,
        2,
        2000,
        -32_000,
        30_000,
        -32_000,
        1,
        138_000,
        68_000,
        0,
    ]);
    let times @ [left, rejoin, end] = [32, 48, 106].map(|seconds| seconds * TICK_HZ);
    for seats in [1, 4] {
        let controls = |tick: u32, seat: usize| {
            let second = tick / TICK_HZ;
            let held = Held {
                z: match second {
                    9 | 39 | 61 => 1.,
                    14 | 45 | 69 => -1.,
                    _ => 0.,
                },
                fire: matches!(second, 12 | 41 | 66) && tick.is_multiple_of(TICK_HZ),
                ..Held::default()
            };
            Input { held, look: Some((seat as f64 * 0.05, 0.)), ..Input::default() }
        };
        let mut moving = false;
        let mut shot = false;
        let mut migration = false;
        let watch = |tick: u32, room: &Host| {
            let run = &room.run;
            moving |= run.player.z < -34.;
            shot |= run.action == Action::Fire;
            if (left..rejoin).contains(&tick) && tick.is_multiple_of(TICK_HZ) {
                let map = parse(&run.director_json()).expect("director");
                let Some(Value::Array(groups)) = map.get("groups") else { panic!("group list") };
                let live = groups.iter().filter(|group| {
                    group.get("tier").and_then(Value::text) == Some("live")
                        && group.get("order").and_then(Value::text) == Some("migration")
                });
                let members: f64 = live.map(|group| group.get("count").and_then(Value::number).expect("count")).sum();
                if members > 0. {
                    assert!((2.0..=14.).contains(&members));
                    assert!(run.host.iter().filter(|foe| foe.hp > 0.).count() >= members as usize);
                    migration = true;
                }
            }
            if tick == rejoin {
                assert!(migration, "no live migration with {seats} seats, {}", run.director_json());
            }
            if tick == end - 1 {
                assert!(run.t > 100. && !run.dead);
            }
        };
        assert!(play_field(&land, &orders, seats, times, controls, watch));
        assert!(moving && shot && migration);
    }
}
