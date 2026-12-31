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
    let roster = manifest(seats, 0);
    let mut host = Host::new(land, orders, &roster, SEED).expect("room");
    let start = |seat| Page::new(land, orders, &roster, SEED, seat).expect("page");
    let mut pages: Vec<Page> = (0..seats).map(start).collect();
    let mut draw = Random { state: 71 };
    let lane = || Way { late: 3., uneven: 3., sent: VecDeque::new() };
    let mut links: Vec<_> = (0..seats).map(|_| (lane(), lane())).collect();
    let mut patrol = false;
    for tick in 0..END {
        let now = f64::from(tick);
        // When the leader drops the room changes who it plays from. Nobody is there to
        // accept a position or spawn message. The new page gets only its missing turns.
        if seats > 1 && tick == LEFT {
            host.leave(0);
            links[0] = (lane(), lane());
        }
        for (seat, (up, _)) in links.iter_mut().enumerate() {
            for bytes in up.come(now) {
                host.hear(seat, &bytes).expect("inputs in order");
            }
        }
        host.tick();
        if (LEFT..REJOIN).contains(&tick) && host.run.field_patrols() > 0 {
            assert!(host.run.host.iter().any(|foe| foe.hp > 0.));
            patrol = true;
        }
        let news = (tick % 2 == 1).then(|| host.news());
        for (seat, (page, (up, down))) in pages.iter_mut().zip(&mut links).enumerate() {
            if seats > 1 && seat == 0 && (LEFT..REJOIN).contains(&tick) {
                continue;
            }
            if seats > 1 && seat == 0 && tick == REJOIN {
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
            let held = Held {
                z: if tick >= REJOIN { 1. } else { 0. },
                fire: seat == 0 && tick == REJOIN + 200,
                ..Held::default()
            };
            let said = page.tick(&Input { held, look: Some((seat as f64 * 1.5, 0.)), ..Input::default() });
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
