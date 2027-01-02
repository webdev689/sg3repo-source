//! A Company playing over a link that is late, uneven and drops, against what the room's own run says happened.

use crate::host::step;
use crate::turn::{Frame, Pen, Reader, Turn};
use crate::{Host, Page};
use mission::json::{Value, parse};
use mission::maths::{Random, angle, hypot};
use mission::ordnance::{BEAM, RAILCANNON, STRAFE, WALKING};
use mission::squad::{SEATS, Whom};
use mission::tables::Gun;
use mission::{Act, Command, Event, Held, Input, Run};
use std::collections::VecDeque;
use std::format;
use std::string::String;
use std::vec::Vec;

const SEED: u32 = 77;
/// The pieces every commander brings.
const CALLED: [u32; 4] = [STRAFE, BEAM, WALKING, RAILCANNON];

fn bytes(wholes: &[i32]) -> Vec<u8> {
    wholes.iter().flat_map(|whole| whole.to_le_bytes()).collect()
}

/// 400 m of level ground, closed 4 m short of its edge, with stalls about where they land: the bytes `Land::read`
/// takes.
fn ground() -> Vec<u8> {
    ground_with(&[])
}

fn ground_with(screens: &[[i32; 8]]) -> Vec<u8> {
    const SIDE: usize = 401;
    let mut out = bytes(&[mission::land::FORM, -200_000, -200_000, 1000, SIDE as i32, SIDE as i32]);
    out.extend([1200_i16.to_le_bytes(); SIDE * SIDE].as_flattened());
    out.extend([0; SIDE * SIDE]);
    let turns = [0, 1_570_796, 3_141_593, 4_712_389];
    out.extend(bytes(&[4]));
    out.extend(turns.iter().flat_map(|&turn| bytes(&[turn, 196_000])));
    // Each a stall that a grenade brings down, and the heap it leaves.
    let clear = |at: &[i32; 2]| {
        [[0, 150], [30, 150], [0, 110]].iter().all(|to| (at[0] - to[0]).pow(2) + (at[1] - to[1]).pow(2) > 60)
    };
    let places: Vec<[i32; 2]> =
        (-4..=4).flat_map(|x| (-4..=4).map(move |z| [x * 9, 145 + z * 9])).filter(clear).collect();
    out.extend(bytes(&[places.len() as i32 * 2 + screens.len() as i32]));
    for [x, z] in &places {
        for high in [2500, 800] {
            out.extend(bytes(&[3, x * 1000, 12_000, z * 1000, 4000, high, 4000, 0]));
        }
    }
    out.extend(screens.iter().flat_map(|wall| bytes(wall)));
    out.extend(bytes(&[places.len() as i32]));
    out.extend((0..places.len() as i32).flat_map(|n| bytes(&[n * 2, 2, 6, 4, 0, 1, 6])));
    out
}

/// A post far off, one cell to carry a few metres, and the way out to the north: the bytes `Orders` are read from.
fn orders(level: i32) -> Vec<u8> {
    let mut out = bytes(&[mission::sortie::FORM, 7, 45, level]);
    for point in [[0, 150], [0, 110]] {
        out.extend(bytes(&point.map(|metres| metres * 1000)));
        if point[1] == 150 {
            out.extend(bytes(&[0]));
        }
    }
    out.extend(bytes(&[1, 0, -150_000, -150_000, 0, 1, 2, 2000, 150_000, 30_000, 150_000, 0, 0]));
    out
}

fn manifest(seats: usize, mates: usize) -> Vec<u8> {
    let commanders: Vec<String> = [Gun::Crimson, Gun::Jovian, Gun::Saturnian, Gun::Dorset][..seats]
        .iter()
        .map(|gun| {
            let gun = gun.name();
            format!(
                r#"{{"saved":{{"version":3,"alias":"Kestrel","save":"orbit","cleared":true,"starter":"{gun}",
                "armory":{{"foundry":"{gun}","variant":0,"sight":0}},"intro":{{"seed":1,"vessel":"Iron Vow","livery":0,
                "commander":true,"rack":0,"ordnance":{{"strafe":1,"beam":1,"walking":1,"railcannon":1}},
                "brought":["strafe","beam","walking","railcannon"]}}}},
                "options":{{"assist":false,"story":false,"steady":false}},"kit":null}}"#
            )
        })
        .collect();
    let mate = r#"{"owner":0,"kit":{"foundry":"Dorset","variant":0,"sight":0}}"#;
    let mates = std::vec![mate; mates].join(",");
    format!(r#"{{"commanders":[{}],"mates":[{mates}]}}"#, commanders.join(",")).into_bytes()
}

/// One way of a link: each message comes this many ticks late and up to that many more, in the order they were sent.
struct Way {
    late: f64,
    uneven: f64,
    sent: VecDeque<(f64, Vec<u8>)>,
}

impl Way {
    fn send(&mut self, now: f64, draw: &mut Random, bytes: Vec<u8>) {
        // Now and then one is held up, and all behind it with it.
        let held = if draw.draw() < 0.01 { self.uneven * 4. } else { draw.draw() * self.uneven };
        let after = self.sent.back().map_or(0., |(at, _)| *at);
        self.sent.push_back((mission::maths::max(now + self.late + held, after), bytes));
    }

    fn come(&mut self, now: f64) -> Vec<Vec<u8>> {
        let ready = self.sent.iter().take_while(|(at, _)| *at <= now).count();
        self.sent.drain(..ready).map(|(_, bytes)| bytes).collect()
    }
}

/// Somebody at a page: they turn, walk, shoot and call for things as it takes them.
struct Hands {
    draw: Random,
    wrist: Random,
    chosen: bool,
    held: Held,
    yaw: f64,
}

impl Hands {
    fn input(&mut self) -> Input {
        if self.draw.draw() < 0.04 {
            let mut one = || self.draw.draw();
            self.held = Held {
                x: (one() * 3.).floor() - 1.,
                z: (one() * 3.).floor() - 1.,
                sprint: one() < 0.3,
                aim: one() < 0.3,
                fire: one() < 0.4,
                interact: one() < 0.2,
                brake: one() < 0.2,
                mend: one() < 0.2,
                // Browsing must not redraw the walk, the shots or the calls this link is tested with.
                orbitals: self.wrist.draw() < 0.2,
                ..Held::default()
            };
        }
        self.yaw += (self.draw.draw() - 0.5) * 0.1;
        let acts = [Command::Jump, Command::Reload, Command::Frag, Command::Quick, Command::Follow];
        let mut drawn = || (self.draw.draw() * 300.) as usize;
        let act = acts.get(drawn()).copied().map(Act::Command);
        // Like the page's shortcut, let the mission take the selection before asking it to throw.
        let throw = self.chosen.then_some(Act::Command(Command::Ordnance));
        let call = (drawn() == 0).then(|| Act::Call { piece: CALLED[drawn() % 4] });
        self.chosen = call.is_some();
        let acts = throw.into_iter().chain(act).chain(call).collect();
        Input { held: self.held, look: Some((self.yaw, 0.)), acts }
    }
}

struct Played {
    host: Host,
    pages: Vec<Page>,
    heard: Vec<Vec<Event>>,
    /// What the room's own run said to each, from the turns it took.
    said: Vec<Vec<Event>>,
    /// Where each page showed its own soldier at each tick, and where the room had them then.
    astray: Vec<Vec<f64>>,
    /// Bytes to each page.
    told: usize,
}

/// `seats` play for this many ticks over a link this late and uneven, the second of them, or one on their own, losing
/// it for a while where `drops` says.
fn play(seats: usize, mates: usize, ticks: u32, link: [f64; 2], drops: Option<[u32; 2]>) -> Played {
    flown([seats, seats], &manifest(seats, mates), ticks, link, drops)
}

/// The same for whoever `manifest` names: so many at their pages, of so many commanders.
fn flown(
    [seats, pads]: [usize; 2],
    manifest: &[u8],
    ticks: u32,
    [late, uneven]: [f64; 2],
    drops: Option<[u32; 2]>,
) -> Played {
    let (land, orders) = (ground(), orders(2));
    let mut host = Host::new(&land, &orders, manifest, SEED).expect("a room");
    (seats..pads).for_each(|pad| host.leave(pad));
    let page = |seat| Page::new(&land, &orders, manifest, SEED, seat).expect("a page");
    let mut pages: Vec<Page> = (0..seats).map(page).collect();
    let way = || Way { late, uneven, sent: VecDeque::new() };
    let mut up: Vec<Way> = (0..seats).map(|_| way()).collect();
    let mut down: Vec<Way> = (0..seats).map(|_| way()).collect();
    let mut hands: Vec<Hands> = (0..seats)
        .map(|seat| Hands {
            draw: Random { state: seat as u32 + 1 },
            wrist: Random { state: SEED + seat as u32 },
            chosen: false,
            held: Held::default(),
            yaw: 0.,
        })
        .collect();
    let (mut draw, unlucky) = (Random { state: 5 }, seats.min(2) - 1);
    let (mut heard, mut told) = (std::vec![Vec::new(); seats], 0);
    let mut shown: Vec<Vec<(u32, [f64; 2])>> = std::vec![Vec::new(); seats];
    for tick in 0..ticks {
        let now = f64::from(tick);
        let lost = |seat: usize| seat == unlucky && drops.is_some_and(|[from, to]| (from..to).contains(&tick));
        for (seat, way) in up.iter_mut().enumerate() {
            for bytes in way.come(now) {
                host.hear(seat, &bytes).expect("turns in order");
            }
        }
        host.tick();
        if tick % 2 == 1 {
            let news = host.news();
            told += news.len();
            for (seat, way) in down.iter_mut().enumerate().filter(|(seat, _)| !lost(*seat)) {
                let _ = seat;
                way.send(now, &mut draw, news.clone());
            }
        }
        for (seat, page) in pages.iter_mut().enumerate() {
            if let Some([from, to]) = drops.filter(|_| seat == unlucky) {
                if tick == from {
                    (up[seat].sent, down[seat].sent) = (VecDeque::new(), VecDeque::new());
                    host.leave(seat);
                } else if tick == to {
                    // The room sends what it missed, whole pieces, and the news from there on.
                    page.joined(host.received(seat));
                    while let Some(piece) = host.piece(page.wants()) {
                        assert!(page.hear(piece), "a piece does not follow");
                    }
                }
            }
            for bytes in down[seat].come(now) {
                assert!(page.hear(&bytes), "news that does not follow");
            }
            let said = page.tick(&hands[seat].input());
            if !said.is_empty() && !lost(seat) {
                up[seat].send(now, &mut draw, said);
            }
            heard[seat].extend(page.events());
            let me = page.shown.places().into_iter().find(|place| place.whom == Whom::Soldier(seat as u32));
            let at = me.expect("the player's own soldier").at;
            shown[seat].push((page.clock + page.own.len() as u32, [at[0], at[2]]));
        }
    }
    let (said, was) = replay(&host, &land, &orders, manifest, pads);
    let astray = shown.iter().enumerate().map(|(seat, shown)| {
        let off = |&(tick, [x, z]): &(u32, [f64; 2])| {
            was.get(tick as usize).map(|places| hypot(&[x - places[seat][0], z - places[seat][1]]))
        };
        shown.iter().filter_map(off).collect()
    });
    Played { astray: astray.collect(), host, pages, heard, said, told }
}

/// The room's run once more from the pieces it kept: what it said to each, and where everyone was after each tick.
fn replay(
    host: &Host,
    land: &[u8],
    orders: &[u8],
    manifest: &[u8],
    seats: usize,
) -> (Vec<Vec<Event>>, Vec<[[f64; 2]; SEATS]>) {
    let (mut run, _) = crate::host::start(land, orders, manifest, SEED).expect("a run");
    let (mut said, mut was) = (std::vec![Vec::new(); seats], Vec::new());
    let mut tick = 1;
    let places = |run: &Run| {
        let mut at = [[0.; 2]; SEATS];
        for place in run.places() {
            if let Whom::Soldier(pad) = place.whom {
                at[pad as usize] = [place.at[0], place.at[2]];
            }
        }
        at
    };
    was.push(places(&run));
    while let Some(piece) = host.piece(tick) {
        let (mut from, mut pen) = (Reader(piece), Pen::default());
        assert_eq!(from.number(), Some(tick));
        while !from.0.is_empty() {
            let mut frame = Frame::default();
            for (seat, turn) in frame.iter_mut().enumerate().take(seats) {
                *turn = pen.read(&mut from, seat).expect("a turn");
            }
            step(&mut run, &frame);
            let words = run.said();
            for (seat, said) in said.iter_mut().enumerate() {
                said.extend(run.heard_by(seat, &words));
            }
            was.push(places(&run));
            tick += 1;
        }
    }
    assert_eq!((tick - 1, run.fingerprint()), (host.clock(), host.run.fingerprint()));
    (said, was)
}

/// How many sounds and strikes of the names that begin so.
fn count(events: &[Event], name: &str) -> f64 {
    let is = |event: &&Event| match event {
        Event::Fx { name: said, .. } | Event::Ordnance { what: said, .. } => said.starts_with(name),
        _ => false,
    };
    events.iter().filter(is).count() as f64
}

/// Every page's run is the room's own as far as it was told of it, and nothing was heard twice or missed, but for
/// this share of it.
fn holds(played: &mut Played, slip: f64) {
    for (seat, page) in played.pages.iter().enumerate() {
        assert!(!page.parted(), "seat {seat} parted from the room");
        assert!(page.clock + 60 > played.host.clock(), "seat {seat} fell behind");
    }
    for (seat, heard) in played.heard.iter().enumerate() {
        let said = &played.said[seat];
        for name in ["fire", "reload", "step", "frag", "beacon", "shell", "beamOn", "slug"] {
            let (heard, said) = (count(heard, name), count(said, name));
            assert!(said > 0. || !["fire", "step", "beacon"].contains(&name), "nobody was heard to {name}");
            assert!((heard - said).abs() <= said * slip + 2., "seat {seat} heard {heard} of {said} {name}");
        }
    }
}

/// Each building that has broken in a run, by its number, and when it did.
fn broken(run: &Run) -> Vec<(f64, f64)> {
    let state = parse(&run.state_json()).expect("JSON");
    let Some(Value::Array(all)) = state.get("land").and_then(|land| land.get("buildings")) else { return Vec::new() };
    all.iter().filter_map(|one| Some((one.get("id")?.number()?, one.get("at")?.number()?))).collect()
}

fn worst(astray: &[f64], share: f64) -> f64 {
    let mut all = astray.to_vec();
    all.sort_by(f64::total_cmp);
    all[(all.len() as f64 * share) as usize - 1]
}

#[test]
fn a_page_shows_its_own_soldier_where_the_room_will_have_them() {
    let mut played = play(4, 0, 900, [4., 0.], None);
    holds(&mut played, 0.02);
    for astray in &played.astray {
        assert!(worst(astray, 0.95) < 0.05, "off by {}", worst(astray, 0.95));
    }
    // A page is told little: some 4 KB a second for four.
    assert!(played.told < 15 * 5000, "{} bytes", played.told);
}

#[test]
fn an_uneven_link_parts_no_page_from_the_room_and_doubles_no_sound() {
    let mut played = play(3, 1, 1200, [6., 5.], None);
    holds(&mut played, 0.08);
    for astray in &played.astray {
        assert!(worst(astray, 0.9) < 0.6, "off by {}", worst(astray, 0.9));
    }
}

#[test]
fn a_page_that_lost_the_room_comes_back_to_the_same_mission() {
    let mut played = play(2, 1, 1200, [4., 2.], Some([240, 700]));
    holds(&mut played, 0.3);
    // The stalls that came down while they were away are down for them too.
    let (room, theirs) = (broken(&played.host.run), broken(&played.pages[1].room));
    let away: Vec<_> = room.iter().filter(|(_, at)| (4. ..11.6).contains(at)).collect();
    assert!(!away.is_empty() && away.iter().all(|one| theirs.contains(one)), "{room:?} and {theirs:?}");
}

#[test]
fn a_page_that_stood_still_for_a_moment_is_eased_to_where_the_room_has_its_soldier() {
    let (land, orders, manifest) = (ground(), orders(2), manifest(2, 0));
    let mut host = Host::new(&land, &orders, &manifest, SEED).expect("a room");
    let mut page = Page::new(&land, &orders, &manifest, SEED, 0).expect("a page");
    let runs = Input { held: Held { z: 1., sprint: true, ..Held::default() }, look: None, acts: Vec::new() };
    let (mut last, mut steps): (Option<[f64; 2]>, Vec<f64>) = (None, Vec::new());
    for tick in 0..120 {
        host.tick();
        assert!(page.hear(&host.news()), "news that does not follow");
        // The room goes on with what they held while their page misses half a second.
        if (60..90).contains(&tick) {
            continue;
        }
        let said = page.tick(&runs);
        if !said.is_empty() {
            host.hear(0, &said).expect("turns in order");
        }
        let state = parse(&page.state(&mut Vec::new())).expect("JSON");
        let at = ["x", "z"].map(|axis| state.get("p").and_then(|me| me.get(axis)?.number()).expect("a place"));
        steps.extend(last.replace(at).map(|from| hypot(&[at[0] - from[0], at[1] - from[1]])));
    }
    let (before, after) = (steps[58], &steps[59..]);
    assert!(before > 0.1, "they were running");
    assert!(after.iter().sum::<f64>() > before * 20., "and are drawn where the room had them run to");
    assert!(after.iter().all(|&step| step < before * 4.), "with no jump: {after:?}");
}

#[test]
fn a_page_that_stood_still_looks_on_only_as_its_hand_does() {
    let (land, orders, manifest) = (ground(), orders(2), manifest(2, 0));
    let mut host = Host::new(&land, &orders, &manifest, SEED).expect("a room");
    let mut pages = [0, 1].map(|seat| Page::new(&land, &orders, &manifest, SEED, seat).expect("a page"));
    let walks = Input { held: Held { z: 1., ..Held::default() }, look: Some((1.2, 0.)), acts: Vec::new() };
    let mut look: Option<f64> = None;
    for tick in 0..270 {
        host.tick();
        let news = host.news();
        // The first page misses two and a half seconds, and their soldier turns to follow the other meanwhile.
        let away = (60..210).contains(&tick);
        for (seat, page) in pages.iter_mut().enumerate() {
            assert!(page.hear(&news), "news that does not follow");
            if seat == 0 && away {
                continue;
            }
            let looks = Input { look: look.map(|yaw| (yaw, 0.)), ..Input::default() };
            let said = page.tick(if seat == 0 { &looks } else { &walks });
            if !said.is_empty() {
                host.hear(seat, &said).expect("turns in order");
            }
        }
        if away {
            continue;
        }
        let state = parse(&pages[0].state(&mut Vec::new())).expect("JSON");
        let yaw = state.get("p").and_then(|me| me.get("yaw")?.number()).expect("a look");
        let off = look.map_or(0., |look| angle(yaw - look));
        assert!(off.abs() < 1e-6, "tick {tick}: drawn {off} off where the hand has it");
        // The page turns it on from where it is drawn.
        look = Some(angle(yaw + 0.002));
    }
}

#[test]
fn a_burst_keeps_a_tick_between_choosing_and_throwing_then_catches_up() {
    let mut host = Host::new(&ground(), &orders(2), &manifest(2, 0), SEED).expect("a room");
    let send = |host: &mut Host, sequence| {
        let acts = match sequence {
            3 => std::vec![Act::Call { piece: BEAM }],
            4 => std::vec![Act::Command(Command::Ordnance)],
            _ => Vec::new(),
        };
        let input = Input { acts, look: Some((f64::from(sequence) / 32., 0.)), ..Input::default() };
        let mut bytes = Vec::new();
        Pen::default().write(&mut bytes, 0, Some(&(sequence, Turn::of(&input))));
        host.hear(0, &bytes).expect("turns in order");
    };
    // The selection is partway through a burst. Once taken, too few turns remain to trigger
    // another burst, and the page keeps sending one turn each tick.
    for sequence in 1..=13 {
        send(&mut host, sequence);
    }
    host.tick();
    assert_eq!(host.run.support.selected, BEAM);
    assert!(host.run.support.flight.is_none());
    send(&mut host, 14);
    host.tick();
    assert_eq!(host.run.support.selected, 0);
    assert_eq!(host.run.support.flight.map(|flight| flight.slot), Some(BEAM));
    for sequence in 15..=26 {
        send(&mut host, sequence);
        host.tick();
    }
    assert!(host.run.player.yaw >= 25. / 32., "the room stayed behind");
}

#[test]
fn a_mission_of_one_is_played_as_they_played_it_over_any_link() {
    let mut played = play(1, 3, 1200, [6., 5.], None);
    holds(&mut played, 0.);
    assert_eq!(worst(&played.astray[0], 1.), 0., "something was corrected");
    // It misses what the link held up and no more.
    let clock = played.host.clock();
    assert!(clock > 1150, "{clock} ticks");
    let mut back = play(1, 3, 1200, [4., 2.], Some([300, 700]));
    holds(&mut back, 0.1);
    assert!((700..900).contains(&back.host.clock()), "it went on without them: {} ticks", back.host.clock());
}

#[test]
fn a_mission_of_one_waits_for_them_and_never_goes_faster_than_time_does() {
    let mut host = Host::new(&ground(), &orders(1), &manifest(1, 3), SEED).expect("a room");
    let mut page = Page::new(&ground(), &orders(1), &manifest(1, 3), SEED, 0).expect("a page");
    for _ in 0..100 {
        host.tick();
    }
    assert_eq!(host.clock(), 1, "the one that says it has begun");
    assert!(page.hear(&host.news()));
    // A page that sends all it can at once, which waits for no answer.
    let mut hurry = |host: &mut Host, turns: u32| {
        for _ in 0..turns {
            let said = page.tick(&Input::default());
            if !said.is_empty() {
                host.hear(0, &said).expect("a turn");
            }
            host.tick();
            assert!(page.hear(&host.news()));
        }
    };
    hurry(&mut host, 30);
    assert_eq!(host.clock(), 31);
    for sequence in 31..=130 {
        let mut said = Vec::new();
        Pen::default().write(&mut said, 0, Some(&(sequence, Turn::default())));
        host.hear(0, &said).expect("a turn");
    }
    host.tick();
    assert_eq!(host.clock(), 39, "so many of those it is behind by at a time");
    for _ in 0..200 {
        host.tick();
    }
    assert_eq!(host.clock(), 131, "all of them, as there was time enough");
    for sequence in 131..=30_000 {
        let mut said = Vec::new();
        Pen::default().write(&mut said, 0, Some(&(sequence, Turn::default())));
        host.hear(0, &said).expect("a turn");
        host.hear(0, &said).expect("one heard already");
        if sequence % 10 == 0 {
            host.tick();
        }
    }
    assert!(host.clock() < 131 + 2987 + 300 + 1, "ten times as fast: {} ticks", host.clock());
}

#[test]
fn a_page_that_begins_again_is_told_the_whole_mission() {
    let mut played = play(2, 0, 500, [3., 1.], None);
    let (land, orders, manifest) = (ground(), orders(2), manifest(2, 0));
    let mut page = Page::new(&land, &orders, &manifest, SEED, 1).expect("a page");
    while let Some(piece) = played.host.piece(page.wants()) {
        assert!(page.hear(piece));
    }
    while page.behind() > 0 {
        page.tick(&Input::default());
    }
    let mut expected = Vec::new();
    let mut marks = Vec::new();
    let exact = page.shown.seen_by(1, |run| run.state_after(&mut expected));
    assert!(page.state(&mut marks) == exact && marks == expected, "replay left an offset on the first live frame");
    assert_eq!(page.room.fingerprint(), played.host.run.fingerprint());
    assert_eq!(broken(&page.room), broken(&played.host.run));
    assert!(!page.waits() && parse(&page.state(&mut Vec::new())).is_some());
    // News of a later tick than the next leaves some out.
    played.host.tick();
    played.host.news();
    played.host.tick();
    assert!(!page.hear(&played.host.news()));
}

#[test]
fn turns_that_skip_one_or_say_nothing_are_refused() {
    let mut host = Host::new(&ground(), &orders(1), &manifest(1, 0), SEED).expect("a room");
    let mut page = Page::new(&ground(), &orders(1), &manifest(1, 0), SEED, 0).expect("a page");
    assert!(page.tick(&Input::default()).is_empty(), "the mission has not begun");
    host.tick();
    assert!(page.hear(&host.news()));
    let [first, second, third] = [(); 3].map(|()| page.tick(&Input::default()));
    assert_eq!(host.hear(0, &first), Ok(()));
    assert_eq!(host.hear(0, &first), Ok(()), "one heard already is let be");
    assert_eq!(host.hear(0, &third), Err(crate::Refused::OutOfOrder));
    assert_eq!(host.hear(0, &second), Ok(()));
    assert_eq!(host.hear(0, &[255]), Err(crate::Refused::NotTurns));
    assert_eq!(host.received(0), 2);
}

/// Two sealed compartments, including a second way home from the first one. Each gate fills a six-metre opening.
fn expedition_ground() -> Vec<u8> {
    const SIDE: usize = 129;
    let mut out = bytes(&[mission::land::FORM, -32_000, -64_000, 1000, SIDE as i32, SIDE as i32]);
    out.extend([0; SIDE * SIDE * 2]);
    out.extend([2; SIDE * SIDE]);
    out.extend(bytes(&[4, 0, 62_000, 1_570_796, 94_000, 3_141_593, 62_000, 4_712_389, 30_000]));
    let walls = [[15, -34, 62], [15, 15, 24], [15, 49, 32], [45, -34, 62], [45, 34, 62]];
    out.extend(bytes(&[walls.len() as i32]));
    for [x, z, depth] in walls {
        out.extend(bytes(&[0, x * 1000, 4000, z * 1000, 1000, 8000, depth * 1000, 0]));
    }
    out.extend(bytes(&[0]));
    out
}

/// The fourth page loses its connection while a different commander is winding the relay. It must see
/// the same enemies, charge, and open bulkhead after playing back the room's missing turns.
#[test]
fn four_pages_rejoin_an_expedition_during_charge() {
    let (land, manifest) = (expedition_ground(), manifest(4, 0));
    let mut orders = bytes(&[mission::expedition::FORM, 31, 4, 0, 1, 0, 0, 0]);
    let rooms = [[0, 0], [0, -1], [30, 0], [60, 0], [30, 30], [0, 30], [60, 30], [60, -30], [30, -30]];
    let metres = |point: [i32; 2]| bytes(&point.map(|metres| metres * 1000));
    for at in &rooms[..5] {
        orders.extend(metres(*at));
    }
    for at in [[15, 0], [45, 0], [15, 30]] {
        orders.extend(metres(at));
        orders.extend(bytes(&[0]));
    }
    orders.extend(bytes(&[rooms.len() as i32]));
    for (i, at) in rooms.into_iter().enumerate() {
        orders.extend(metres(at));
        orders.extend(bytes(&[i.min(5) as i32]));
    }
    orders.extend(bytes(&[1, 2, 1, 60_000, 4000]));
    let mut host = Host::new(&land, &orders, &manifest, SEED).expect("an expedition");
    let mut pages: Vec<Page> =
        (0..4).map(|seat| Page::new(&land, &orders, &manifest, SEED, seat).expect("a page")).collect();
    for tick in 0..900 {
        host.tick();
        let news = host.news();
        for (seat, page) in pages.iter_mut().enumerate() {
            if seat == 3 && tick == 180 {
                host.leave(seat);
            }
            if seat == 3 && (180..480).contains(&tick) {
                continue;
            }
            if seat == 3 && tick == 480 {
                page.joined(host.received(seat));
                while let Some(piece) = host.piece(page.wants()) {
                    assert!(page.hear(piece));
                }
            } else {
                assert!(page.hear(&news));
            }
            let mut input = Input::default();
            input.held.interact = seat == 0 && tick < 150;
            let said = page.tick(&input);
            if !said.is_empty() {
                host.hear(seat, &said).expect("turns in order");
            }
        }
    }
    for page in pages {
        assert_eq!(page.clock, host.clock());
        assert!(!page.parted());
        assert_eq!(page.room.fingerprint(), host.run.fingerprint());
        let state = parse(&page.room.state_json()).expect("a view");
        assert_eq!(state.get("expedition").and_then(|run| run.get("powered")), Some(&Value::Bool(true)));
    }
}

mod field_tests;
mod minds_tests;
