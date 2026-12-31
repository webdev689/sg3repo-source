//! A mission over open country, on 400 m of the tests' own level ground: a post, a light camp and a heavy one, a
//! machine, a cell to carry and nests to break, and the way out to the north.
mod common;

use common::country::{
    CACHE, CELL, DOCK, EXIT, HEAVY, LANDING, LEVEL, LIGHT, MACHINE, POST, deployed, land, orders, stand, walled,
};
use common::ground::{self, Bytes, Ground, Solid};
use common::{FIRE, IDLE, PLAIN, Rig, ticks};
use core::f64::consts::{FRAC_PI_2, PI};
use mission::flicker::Flicker;
use mission::json::{Value, parse};
use mission::land::Land;
use mission::maths::{hypot, max, min};
use mission::operation::Operation;
use mission::ordnance::{ARTILLERY, MEERKAT_CANNON, PANTHER};
use mission::parts::{Enemy, Frag, Status};
use mission::sortie::{FORM, Sortie};
use mission::squad::Kits;
use mission::tables::{Kind, Step};
use mission::{Act, Command, Held};

/// How many a heavy camp has on Normal.
const HEAVY_GUARDS: usize = 19;
const USE: Held = Held { interact: true, ..IDLE };

fn sortie(rig: &Rig) -> Value {
    parse(&rig.run.state_json()).expect("JSON").get("sortie").expect("a sortie").clone()
}
fn list(value: &Value, key: &str) -> Vec<Value> {
    let Some(Value::Array(items)) = value.get(key) else { panic!("no {key}") };
    items.clone()
}
fn number(value: &Value, key: &str) -> f64 {
    value.get(key).and_then(Value::number).expect(key)
}
fn text(value: &Value, key: &str) -> Option<String> {
    value.get(key).and_then(Value::text).map(Into::into)
}
fn job(rig: &Rig, id: usize) -> String {
    text(&list(&sortie(rig), "jobs")[id], "state").expect("a state")
}
fn exit(rig: &Rig) -> String {
    text(sortie(rig).get("exit").expect("a way out"), "phase").expect("a phase")
}
/// Ticks with every creature but a nest swept away as it comes, and nobody hurt.
fn swept(rig: &mut Rig, seconds: f64, held: Held) {
    for _ in 0..ticks(seconds) {
        rig.run.host.retain(|foe| foe.kind == Kind::Nest);
        rig.tick(held);
    }
}
fn walkers(rig: &Rig) -> usize {
    rig.run.host.iter().filter(|foe| foe.kind != Kind::Nest && foe.hp > 0.).count()
}
fn nearest(rig: &Rig) -> f64 {
    rig.run.host.iter().filter(|foe| foe.hp > 0.).map(|foe| rig.run.near(foe.x, foe.z)).fold(f64::INFINITY, min)
}

/// The ground open under those who heard a call.
fn opening(rig: &Rig) -> Option<Value> {
    sortie(rig).get("breach").cloned().filter(|breach| breach.get("mouths").is_some())
}
/// A mission in which a call from the heavy camp has just been heard.
fn breached(level: i32) -> Rig {
    let mut rig = deployed(9, level);
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 34.], 0.);
    for _ in 0..ticks(40.) {
        rig.run.player.hp = 100.;
        rig.tick(IDLE);
        if opening(&rig).is_some() {
            return rig;
        }
    }
    panic!("no one called")
}
/// Ticks with every living creature swept away as it comes.
fn swept_but_the_dead(rig: &mut Rig, seconds: f64) {
    for _ in 0..ticks(seconds) {
        rig.run.host.retain(|foe| foe.hp <= 0.);
        rig.tick(IDLE);
    }
}

#[test]
fn a_camp_is_there_once_a_soldier_nears_it_and_goes_about_its_day_unseen() {
    let mut rig = deployed(1, 1);
    assert_eq!(rig.run.step, Step::Operation);
    assert!(rig.run.host.is_empty(), "someone stood in the run 180 m off");
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 70.], 0.);
    let (nests, before) = (rig.run.host.len() - walkers(&rig), walkers(&rig));
    // The heaviest camp of all on Normal: its guards, and one stronger than they are.
    assert_eq!((nests, before), (3, HEAVY_GUARDS));
    rig.ticks(ticks(20.), IDLE);
    assert!(rig.run.host.iter().all(|foe| hypot(&[foe.x - HEAVY[0], foe.z - HEAVY[1]]) < 28.), "one left its camp");
    assert!(rig.run.host.iter().any(|foe| foe.status == Status::Walk), "none of them ever moved");
    assert!(!matches!(sortie(&rig).get("hunted"), Some(Value::Bool(true))));
    assert!((rig.run.player.hp - 100.).abs() < 1e-9);
}

#[test]
fn a_camp_put_away_and_come_back_to_has_who_was_left() {
    let mut rig = deployed(2, 1);
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 70.], 0.);
    let walks = |foe: &Enemy| foe.kind != Kind::Nest;
    let gone: Vec<u32> = rig.run.host.iter().filter(|foe| walks(foe)).take(4).map(|foe| foe.id).collect();
    rig.run.host.retain(|foe| !gone.contains(&foe.id));
    rig.run.host.iter_mut().find(|foe| foe.kind == Kind::Nest).expect("a nest").hp = 12.;
    rig.tick(IDLE);
    stand(&mut rig, [-190., 190.], 0.);
    rig.tick(IDLE);
    assert_eq!(rig.run.host.iter().filter(|foe| foe.kind == Kind::Nest).count(), 0);
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 70.], 0.);
    assert_eq!(walkers(&rig), HEAVY_GUARDS - 4);
    assert!(rig.run.host.iter().any(|foe| foe.kind == Kind::Nest && (foe.hp - 12.).abs() < 0.01));
}

#[test]
fn a_shot_near_a_camp_brings_it_and_one_far_off_does_not() {
    for (far, comes) in [(38., true), (70., false)] {
        let mut rig = deployed(3, 1);
        stand(&mut rig, [LIGHT[0], LIGHT[1] + far], PI);
        rig.tick(FIRE);
        let before = nearest(&rig);
        rig.ticks(ticks(6.), IDLE);
        assert_eq!(nearest(&rig) < before - 8., comes, "fired {far} m from it");
    }
}

#[test]
fn a_strike_from_orbit_brings_a_camp_a_shot_there_would_not() {
    let mut rig = deployed(3, 1);
    stand(&mut rig, [LIGHT[0], LIGHT[1] + 70.], PI);
    rig.run.support.calls.brought = [ARTILLERY, 2, 3, 4];
    rig.act(&Act::Call { piece: ARTILLERY });
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    let before = nearest(&rig);
    rig.ticks(ticks(11.), IDLE);
    assert!(nearest(&rig) < before - 8., "{} {before}", nearest(&rig));
}

/// Whether the light camp hunts a commander in a vehicle `far` from its nearest, a second after they do this in it.
fn hears(piece: u32, gunner: bool, held: Held, far: f64) -> bool {
    let mut rig = deployed(3, 1);
    // It comes down facing east, out of everyone's earshot.
    stand(&mut rig, [LIGHT[0] + 85., LIGHT[1] + 40.], FRAC_PI_2);
    rig.run.support.calls.brought = [piece, 2, 3, 4];
    rig.act(&Act::Call { piece });
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    rig.ticks(ticks(6.), IDLE);
    let car = rig.run.vehicles[0];
    stand(&mut rig, [car.x, car.z + car.frame.size()[0] + 1.], 0.);
    if gunner {
        rig.command(Command::SeatGun);
    } else {
        rig.ticks(ticks(0.5), USE);
    }
    rig.tick(IDLE);
    let near = |foe: &&Enemy| foe.hp > 0. && hypot(&[foe.x - LIGHT[0], foe.z - LIGHT[1]]) < 40.;
    let southmost = rig.run.host.iter().filter(near).max_by(|a, b| a.z.total_cmp(&b.z)).expect("a guard");
    (rig.run.vehicles[0].x, rig.run.vehicles[0].z) = (southmost.x, southmost.z + far);
    rig.tick(IDLE);
    let hunted = |rig: &Rig| sortie(rig).get("hunted") == Some(&Value::Bool(true));
    assert!(!hunted(&rig), "they know of it already");
    rig.ticks(ticks(1.), held);
    hunted(&rig)
}

#[test]
fn a_vehicle_is_heard_by_its_engine_and_by_its_guns_and_not_while_it_stands_silent() {
    let drive = Held { z: 1., ..IDLE };
    for (piece, gunner, held, far, heard) in [
        (PANTHER, true, IDLE, 33., false),
        (PANTHER, true, FIRE, 45., true),
        (PANTHER, true, FIRE, 55., false),
        (PANTHER, false, drive, 33., true),
        (PANTHER, false, drive, 40., false),
        (MEERKAT_CANNON, false, FIRE, 64., true),
        (MEERKAT_CANNON, false, FIRE, 76., false),
    ] {
        assert_eq!(hears(piece, gunner, held, far), heard, "{piece} at {far} m, {held:?}");
    }
}

#[test]
fn a_soldier_lying_low_is_made_out_from_half_as_far() {
    let noticed = |low: bool| {
        let mut rig = deployed(4, 1);
        if low {
            rig.command(Command::Crouch);
            rig.ticks(ticks(1.), IDLE);
        }
        assert_eq!(rig.run.player.motion.low, low);
        stand(&mut rig, [POST[0], POST[1] + 27.], 0.);
        rig.ticks(ticks(1.), IDLE);
        matches!(sortie(&rig).get("hunted"), Some(Value::Bool(true)))
    };
    assert!(noticed(false));
    assert!(!noticed(true));
}

#[test]
fn a_band_that_loses_a_soldier_looks_for_them_and_goes_home() {
    let mut rig = deployed(5, 0);
    stand(&mut rig, [POST[0], POST[1] + 25.], 0.);
    let guards = rig.run.n;
    rig.ticks(ticks(3.), IDLE);
    assert!(nearest(&rig) < 22., "they never came");
    // Gone, 100 m off.
    stand(&mut rig, [POST[0] + 100., POST[1]], 0.);
    rig.ticks(ticks(60.), IDLE);
    let home = |foe: &Enemy| hypot(&[foe.x - POST[0], foe.z - POST[1]]) < 14.;
    let own: Vec<_> = rig.run.host.iter().filter(|foe| foe.id <= guards).collect();
    assert!(!own.is_empty() && own.into_iter().all(home), "one never went home");
}

#[test]
fn a_nest_stops_bodies_takes_rounds_and_goes_to_one_frag() {
    let mut rig = deployed(6, 1);
    let nest = [HEAVY[0] - 3., HEAVY[1] + 4.];
    stand(&mut rig, [nest[0], nest[1] + 6.], 0.);
    swept(&mut rig, 3., Held { z: 1., ..IDLE });
    assert!(rig.run.player.z > nest[1] + 0.9, "a soldier walked through a nest");
    let health = |rig: &Rig| rig.run.host.iter().find(|foe| (foe.x - nest[0]).abs() < 0.1).map_or(0., |foe| foe.hp);
    rig.run.player.pitch = -0.4;
    swept(&mut rig, 0.1, FIRE);
    assert!(health(&rig) < 24., "it took no round");
    assert!(health(&rig) > 0.);
    // From the ground at its foot.
    rig.run.frag = Some(Frag {
        grenade: mission::parts::Grenade::default(),
        x: nest[0],
        y: LEVEL + 0.1,
        z: nest[1] + 1.6,
        vx: 0.,
        vy: 0.,
        vz: 0.,
        origin: [nest[0], LEVEL + 0.1, nest[1] + 1.6],
        yaw: 0.,
        pitch: 0.,
        age: 0.,
        born: rig.run.t - 0.5,
        hits: Vec::new(),
        ticks: 0,
        out: false,
        seed: 0.,
    });
    swept(&mut rig, 3., IDLE);
    assert!(health(&rig) <= 0., "a frag at its foot left it standing");
    assert_eq!(number(&list(&list(&sortie(&rig), "camps")[2], "nests")[0], "left"), 0.);
}

/// Whether a creature three metres behind a nest gets to a soldier so far past it, `turn` round it.
fn gets_past(rig: &mut Rig, [x, z]: [f64; 2], kind: Kind, turn: f64, far: f64) -> bool {
    let (sin, cos) = (libm::sin(turn), libm::cos(turn));
    stand(rig, [x + sin * far, z + cos * far], 0.);
    let at = rig.run.spawn(kind, x - sin * 3., z - cos * 3., 0.);
    let id = rig.run.host[at].id;
    for _ in 0..ticks(30.) {
        rig.run.host.retain(|foe| foe.kind == Kind::Nest || foe.id == id);
        rig.tick(IDLE);
        if rig.run.player.hp < 100. {
            rig.run.host.retain(|foe| foe.kind == Kind::Nest);
            return true;
        }
    }
    false
}

#[test]
fn a_nest_holds_nobody_up_and_its_ground_is_open_once_it_falls() {
    let nest = [LIGHT[0] - 3., LIGHT[1] + 4.];
    let mut rig = deployed(6, 1);
    for kind in [Kind::Husk, Kind::Skitter] {
        for far in [4., 8.] {
            for step in 0..12 {
                let turn = f64::from(step) * PI / 6.;
                assert!(gets_past(&mut rig, nest, kind, turn, far), "{kind:?} at {turn}, {far} m past it");
            }
        }
    }
    let standing = |foe: &&mut Enemy| foe.kind == Kind::Nest && hypot(&[foe.x - nest[0], foe.z - nest[1]]) < 1.;
    rig.run.host.iter_mut().find(standing).expect("the nest").hp = 0.;
    rig.tick(IDLE);
    stand(&mut rig, [nest[0], nest[1] + 8.], 0.);
    let at = rig.run.spawn(Kind::Husk, nest[0], nest[1] - 3., 0.);
    let id = rig.run.host[at].id;
    let mut least = f64::INFINITY;
    for _ in 0..ticks(5.) {
        rig.run.host.retain(|foe| foe.id == id);
        rig.tick(IDLE);
        let foe = &rig.run.host[0];
        least = min(least, hypot(&[foe.x - nest[0], foe.z - nest[1]]));
    }
    assert!(least < 0.5, "it goes round where the nest was, {least} m off");
}

#[test]
fn nests_gone_a_camp_is_clear_and_leaves_supplies_and_its_job_is_done() {
    let mut rig = deployed(7, 1);
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 20.], 0.);
    for _ in 0..3 {
        assert_eq!(job(&rig, 1), "open");
        let nest = rig.run.host.iter().position(|foe| foe.kind == Kind::Nest && foe.hp > 0.).expect("a nest");
        rig.run.host[nest].hp = 0.;
        rig.tick(IDLE);
    }
    assert_eq!(job(&rig, 1), "done");
    assert_eq!(rig.run.support.supplies, Some(HEAVY));
    // Its last creatures come after no one's nest again.
    swept(&mut rig, 30., IDLE);
    assert_eq!(walkers(&rig), 0);
}

#[test]
fn nests_hatch_more_only_while_their_camp_hunts() {
    let hatched = |fires: bool| {
        let mut rig = deployed(8, 2);
        stand(&mut rig, [LIGHT[0], LIGHT[1] + 46.], PI);
        for _ in 0..ticks(40.) {
            rig.run.player.hp = 100.;
            rig.run.host.retain(|foe| foe.kind == Kind::Nest || foe.t < 30. || foe.id % 2 == 0);
            rig.tick(if fires { FIRE } else { IDLE });
        }
        rig.log.count("bwHatch")
    };
    assert_eq!(hatched(false), 0);
    assert!(hatched(true) > 1);
}

#[test]
fn one_calls_for_more_unless_it_is_stopped() {
    for stopped in [false, true] {
        let mut rig = deployed(9, 2);
        stand(&mut rig, [HEAVY[0], HEAVY[1] + 34.], 0.);
        let calls = |rig: &Rig| sortie(rig).get("call").cloned().filter(|call| call.get("id").is_some());
        for _ in 0..ticks(20.) {
            rig.run.player.hp = 100.;
            rig.tick(IDLE);
            if calls(&rig).is_some() {
                break;
            }
        }
        let id = number(&calls(&rig).expect("no one called"), "id");
        if stopped {
            rig.run.host.retain(|foe| f64::from(foe.id) != id);
        }
        rig.ticks(ticks(3.), IDLE);
        assert_eq!(opening(&rig).is_some(), !stopped);
        if stopped {
            continue;
        }
        // They come up in surges, a few at a time, and a surge is no more than a quarter of them.
        let below = number(&opening(&rig).expect("a breach"), "below");
        let mut surges = Vec::new();
        for _ in 0..ticks(26.) {
            let was = opening(&rig).map_or(0., |breach| number(&breach, "below"));
            // Room for the next: whoever comes up is swept away again.
            rig.run.host.retain(|foe| foe.kind == Kind::Nest || foe.t < 0.);
            rig.run.player.hp = 100.;
            rig.tick(IDLE);
            let now = opening(&rig).map_or(0., |breach| number(&breach, "below"));
            if now < was {
                surges.push(was - now);
            }
        }
        assert_eq!(surges.iter().sum::<f64>(), below);
        assert!(surges.len() >= 4 && surges.iter().all(|surge| *surge <= (below / 4.).ceil()), "{surges:?}");
        assert!(opening(&rig).is_none(), "the ground never closed");
    }
}

#[test]
fn a_breach_opens_in_more_places_the_harder_it_is_and_holds_back_who_there_is_no_room_for() {
    let mouths = |level: i32| {
        let mut rig = breached(level);
        // Everyone there is room for is there already, and after a soldier.
        for _ in 0..ticks(9.) {
            rig.run.player.hp = 100.;
            rig.tick(IDLE);
        }
        let breach = opening(&rig).expect("a breach");
        (list(&breach, "mouths").len(), walkers(&rig))
    };
    let (few, some) = mouths(0);
    let (many, more) = mouths(4);
    assert!(few == 1 && many == 3, "{few} and {many}");
    assert!(more > some && more <= 72 + 40, "{some} and {more}");
}

#[test]
fn a_crowd_strikes_a_soldier_two_at_a_time() {
    let mut rig = deployed(13, 4);
    let [x, z] = [LANDING[0], LANDING[1]];
    for n in 0..24 {
        let turn = f64::from(n) * core::f64::consts::TAU / 24.;
        let kind = if n % 3 == 0 { Kind::Husk } else { Kind::Skitter };
        rig.run.spawn(kind, x + 7. * libm::sin(turn), z + 7. * libm::cos(turn), 0.);
    }
    let mut most = 0;
    for _ in 0..ticks(12.) {
        rig.run.player.hp = 100.;
        rig.tick(IDLE);
        most = most.max(rig.run.host.iter().filter(|foe| foe.hp > 0. && foe.status == Status::Attack).count());
    }
    assert_eq!(most, 2);
    assert!(rig.log.count("hurt") + rig.log.count("hit") > 0 || rig.run.player.hp < 100., "none of them struck");
}

#[test]
fn the_dead_sink_and_are_gone_and_no_more_than_forty_lie_at_once() {
    let mut rig = deployed(14, 1);
    for n in 0..60 {
        let foe = rig.run.spawn(Kind::Skitter, f64::from(n) - 30., 100., 0.);
        rig.run.host[foe].hp = 0.;
    }
    let lying = |rig: &Rig| rig.run.host.iter().filter(|foe| foe.hp <= 0.).count();
    swept_but_the_dead(&mut rig, 1.);
    assert_eq!(lying(&rig), 60);
    let sinking = list(&parse(&rig.run.state_json()).expect("the state"), "host");
    assert_eq!(sinking.iter().filter(|foe| foe.get("sunk").is_some()).count(), 20);
    swept_but_the_dead(&mut rig, 2.);
    assert_eq!(lying(&rig), 40);
    // What a strike burnt black is ash long before the rest are gone.
    rig.run.host.iter_mut().take(10).for_each(|foe| foe.ordeal.char = 1.);
    swept_but_the_dead(&mut rig, 5.);
    assert_eq!(lying(&rig), 30);
    swept_but_the_dead(&mut rig, 40.);
    assert_eq!(lying(&rig), 0);
}

#[test]
fn flickers_take_turns_at_a_soldier() {
    let mut rig = deployed(15, 4);
    for n in 0..4 {
        let foe = rig.run.spawn(Kind::Husk, LANDING[0] + 8. * f64::from(n) - 12., LANDING[1] - 24., 0.);
        rig.run.host[foe].flicker = Some(Flicker::new(1847 + n as u32, false));
    }
    let (mut most, mut fired) = (0, 0);
    for _ in 0..ticks(30.) {
        rig.run.player.hp = 100.;
        rig.tick(IDLE);
        let host = list(&parse(&rig.run.state_json()).expect("the state"), "host");
        let state = |foe: &Value| foe.get("flicker").and_then(|own| text(own, "state"));
        let aims = |foe: &&Value| matches!(state(foe).as_deref(), Some("charge" | "fire"));
        most = most.max(host.iter().filter(aims).count());
        fired = rig.log.count("flickerFire");
    }
    assert_eq!(most, 1);
    assert!(fired > 3, "{fired} shots in half a minute");
}

#[test]
fn a_crate_left_behind_keeps_no_one_from_calling_another() {
    let mut rig = deployed(16, 1);
    rig.run.support.supplies = Some([LANDING[0] - 150., LANDING[1]]);
    assert!(rig.run.available_support()[1]);
}

#[test]
fn waiting_at_the_landing_no_longer_draws_a_patrol_through_the_squad() {
    let mut rig = deployed(10, 1);
    let health = rig.run.player.hp;
    let mut passing = Vec::new();
    for tick in 0..ticks(260.) {
        rig.tick(IDLE);
        if tick % 60 == 0 {
            assert_eq!(sortie(&rig).get("hunted"), Some(&Value::Bool(false)));
        }
        if rig.run.host.is_empty() {
            continue;
        }
        // This seed has enough cover behind the machine for one passing group. No earned
        // travel crossing, second wave or pursuit may come from waiting at the drop.
        if passing.is_empty() {
            assert!(nearest(&rig) >= 45.);
            passing.extend(rig.run.host.iter().map(|foe| foe.id));
        }
        assert_eq!(rig.run.field_patrols(), 1);
        assert!(rig.run.host.iter().all(|foe| passing.contains(&foe.id)));
        assert!(nearest(&rig) > 30., "a patrol crossed the resting squad");
    }
    assert_eq!(passing.len(), 2);
    assert_eq!(rig.run.player.hp, health);
}

#[test]
fn the_jobs_in_any_order_then_the_way_out() {
    let mut rig = deployed(11, 1);
    assert_eq!(exit(&rig), "locked");
    // A cell is carried with no running, and anything else done puts it down.
    stand(&mut rig, [CELL[0], CELL[1] + 2.], FRAC_PI_2);
    swept(&mut rig, 0.7, USE);
    let cell = |rig: &Rig| list(&sortie(rig), "jobs")[2].clone();
    let held = |rig: &Rig| matches!(cell(rig).get("held"), Some(Value::Bool(true)));
    assert!(held(&rig));
    let from = rig.run.player.x;
    swept(&mut rig, 2., Held { z: 1., sprint: true, ..IDLE });
    let laden = rig.run.player.x - from;
    swept(&mut rig, 0.1, FIRE);
    assert!(!held(&rig), "it fired with its hands full");
    let from = rig.run.player.x;
    swept(&mut rig, 2., Held { z: 1., sprint: true, ..IDLE });
    assert!(rig.run.player.x - from > laden * 1.2, "a cell slows no one");
    let lies = cell(&rig).get("cell").map(|cell| [number(cell, "x"), number(cell, "z")]).expect("a cell");
    stand(&mut rig, lies, 0.);
    swept(&mut rig, 0.7, USE);
    stand(&mut rig, [DOCK[0], DOCK[1] + 2.], 0.);
    swept(&mut rig, 1.6, USE);
    assert_eq!(job(&rig, 2), "done");
    // A machine runs while someone is by it.
    stand(&mut rig, [MACHINE[0], MACHINE[1] + 3.], 0.);
    swept(&mut rig, 2.1, USE);
    assert_eq!(job(&rig, 0), "running");
    swept(&mut rig, 30., IDLE);
    stand(&mut rig, [MACHINE[0], MACHINE[1] + 40.], 0.);
    let left = number(&list(&sortie(&rig), "jobs")[0], "left");
    swept(&mut rig, 10., IDLE);
    assert!((number(&list(&sortie(&rig), "jobs")[0], "left") - left).abs() < 1e-9, "it ran with no one there");
    stand(&mut rig, [MACHINE[0], MACHINE[1] + 5.], 0.);
    swept(&mut rig, 31., IDLE);
    assert_eq!((job(&rig, 0).as_str(), exit(&rig).as_str()), ("done", "locked"));
    // Nests are the last, and the way out opens with them.
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 30.], 0.);
    for nest in &mut rig.run.host {
        nest.hp = 0.;
    }
    rig.tick(IDLE);
    assert_eq!((job(&rig, 1).as_str(), exit(&rig).as_str()), ("done", "ready"));
    stand(&mut rig, [EXIT[0], EXIT[1] + 2.], 0.);
    swept(&mut rig, 1.1, USE);
    assert_eq!(exit(&rig), "arriving");
    swept(&mut rig, 60.1, IDLE);
    assert_eq!(text(&sortie(&rig), "outcome").as_deref(), Some("out"));
    assert_eq!(rig.log.finished, 1);
    assert!(rig.log.saves.is_empty(), "it wrote to the player's file");
}

#[test]
fn a_technicians_hands_are_an_eighth_quicker_with_a_machine_and_no_more() {
    let starts = |skill: &str| {
        let mut rig = deployed(11, 1);
        let who = r#""handling":"","habit":"","conditioning":"","drills":[],"bionics":[],"effects":[]"#;
        let kits = format!(r#"{{"me":null,"mates":[],"soldiers":[{{{who},"skill":"{skill}"}}]}}"#);
        rig.run.muster(&Kits::read(kits.as_bytes()).expect("a crew"));
        stand(&mut rig, [MACHINE[0], MACHINE[1] + 3.], 0.);
        (0..ticks(3.)).find(|_| {
            swept(&mut rig, 0.01, USE);
            job(&rig, 0) == "running"
        })
    };
    let [usual, quick] = ["", "F6"].map(|skill| starts(skill).expect("it never started"));
    assert!((87..=89).contains(&(quick * 100 / usual)), "{quick} ticks against {usual}");
}

#[test]
fn a_soldier_carries_three_medpatches_and_supplies_fill_them_again() {
    let mut rig = deployed(12, 1);
    let stock = |rig: &Rig| {
        let state = parse(&rig.run.state_json()).expect("the state");
        state.get("utility").map_or(0., |slot| number(slot, "stock"))
    };
    assert!((stock(&rig) - 3.).abs() < 1e-9);
    rig.run.player.hp = 40.;
    rig.act(&Act::Command(Command::Utility));
    swept(&mut rig, 1.5, IDLE);
    assert!((stock(&rig) - 2.).abs() < 1e-9);
    assert!(rig.run.player.hp > 60., "it healed nothing");
    assert!(rig.log.saves.is_empty(), "a lent patch reached the player's file");
    stand(&mut rig, [CACHE[0] + 2., CACHE[1]], 0.);
    swept(&mut rig, 1.5, USE);
    assert!((stock(&rig) - 3.).abs() < 1e-9);
}

#[test]
fn a_cache_opens_once() {
    let mut rig = deployed(12, 1);
    stand(&mut rig, [CACHE[0] + 2., CACHE[1]], 0.);
    rig.run.player.hp = 40.;
    rig.run.frags = 0;
    swept(&mut rig, 1.1, USE);
    assert_eq!(rig.run.frags, 2);
    assert!(rig.run.player.hp >= 80.);
    rig.run.frags = 0;
    swept(&mut rig, 0.1, IDLE);
    swept(&mut rig, 2., USE);
    assert_eq!(rig.run.frags, 0);
}

#[test]
fn the_same_orders_play_the_same_and_others_do_not() {
    let played = |seed: i32| {
        let mut rig = deployed(seed, 3);
        stand(&mut rig, [HEAVY[0], HEAVY[1] + 40.], 0.);
        rig.ticks(ticks(30.), FIRE);
        rig.run.fingerprint()
    };
    assert_eq!(played(9), played(9));
    assert_ne!(played(9), played(10));
}

#[test]
fn orders_that_do_not_fit_the_ground_are_refused() {
    let read = |bytes: &[u8]| Sortie::read(bytes, &mut land()).is_some();
    let good = orders(1, 2);
    assert!(read(&good));
    assert!(!read(&good[..good.len() - 4]));
    assert!(!read(&[good.clone(), vec![0; 4]].concat()));
    let changed = |at: usize, value: i32| {
        let mut bytes = good.clone();
        bytes[at * 4..at * 4 + 4].copy_from_slice(&value.to_le_bytes());
        bytes
    };
    assert!(!read(&changed(0, 3)), "a form it does not know");
    assert!(!read(&changed(3, 5)), "a difficulty there is not");
    assert!(!read(&changed(8, 250_000)), "a way out past the edge");
    assert!(!read(&changed(10, 1)), "a camp with no nest");
}

#[test]
fn a_flicker_aims_shifts_and_strikes_on_open_ground() {
    let mut rig = Rig::kestrel(PLAIN);
    let rise = |x: f64, _: f64| LEVEL + x * 0.1;
    let bytes = ground::bytes(&Ground {
        west: -60,
        north: -60,
        side: 121,
        height: &rise,
        flags: &|_, _| 0,
        sides: &[(0., 56.), (90., 56.), (180., 56.), (270., 56.)],
        solids: &[],
    });
    let mut land = Land::read(&bytes).expect("a ground");
    let mut out = Bytes::default();
    for value in [FORM, 1, 45, 1] {
        out.whole(value);
    }
    for metres in [0., 0.] {
        out.metres(metres);
    }
    out.turn(0.);
    for metres in [40., 40.] {
        out.metres(metres);
    }
    for value in [0, 1, 0, 0, 30_000, 0, 0] {
        out.whole(value);
    }
    let sortie = Operation::read(&out.0, &mut land).expect("a sortie");
    rig.run.deploy(land, sortie);
    let foe = rig.run.spawn(Kind::Husk, 9., -9., 0.);
    rig.run.host[foe].flicker = Some(Flicker::new(1847, false));
    let mut furthest = 0_f64;
    for _ in 0..ticks(25.) {
        rig.run.player.hp = max(60., rig.run.player.hp);
        let before = rig.run.host.first().map(|foe| (foe.x, foe.z));
        rig.tick(IDLE);
        let foe = &rig.run.host[0];
        assert!((foe.lift - rise(foe.x, 0.)).abs() < 0.06, "its feet left the ground");
        furthest = max(furthest, before.map_or(0., |(x, z)| hypot(&[foe.x - x, foe.z - z])));
    }
    assert!(rig.log.count("flickerFire") > 1, "it never fired");
    assert!(rig.log.count("flickerShift") > 0 && furthest < 1.5, "it never shifted, or leapt: {furthest}");
    assert!(rig.log.count("hit") > 0, "it struck no one standing still");
}

#[test]
fn a_camp_after_a_soldier_is_not_put_away_behind_them() {
    let mut rig = deployed(2, 1);
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 40.], 0.);
    rig.tick(FIRE);
    let own: Vec<u32> = rig.run.host.iter().filter(|foe| foe.kind != Kind::Nest).map(|foe| foe.id).collect();
    // All of them have run after the soldier, further than the camp is kept from.
    let far = [-190., 190.];
    for (foe, turn) in rig.run.host.iter_mut().filter(|foe| foe.kind != Kind::Nest).zip(0..) {
        let turn = f64::from(turn);
        (foe.x, foe.z) = (far[0] + 12. + 3. * libm::cos(turn), far[1] - 12. + 3. * libm::sin(turn));
    }
    stand(&mut rig, far, 0.);
    rig.tick(IDLE);
    let there = |rig: &Rig| rig.run.host.iter().filter(|foe| own.contains(&foe.id) && foe.hp > 0.).count();
    assert_eq!(there(&rig), HEAVY_GUARDS);
    // Nor are there as many again at home. Once none of them is by a soldier the camp has whoever is left.
    let dead = own[0];
    rig.run.host.retain(|foe| foe.id != dead);
    rig.tick(IDLE);
    for foe in rig.run.host.iter_mut().filter(|foe| foe.kind != Kind::Nest) {
        (foe.x, foe.z) = (HEAVY[0] + 60., HEAVY[1]);
    }
    rig.tick(IDLE);
    assert_eq!(there(&rig), 0);
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 70.], 0.);
    assert_eq!(walkers(&rig), HEAVY_GUARDS - 1);
}

#[test]
fn guards_there_was_no_room_for_are_there_the_next_time() {
    let mut rig = deployed(2, 1);
    let guards = |rig: &Rig| number(&list(&sortie(rig), "camps")[2], "guards");
    for n in 0..200 {
        let at = rig.run.spawn(Kind::Husk, -190., 190. - f64::from(n % 20), 0.);
        rig.run.host[at].id = 9000 + at as u32;
    }
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 70.], 0.);
    let came = rig.run.host.iter().filter(|foe| foe.id < 9000 && foe.kind != Kind::Nest).count();
    assert!(came < HEAVY_GUARDS, "there was room after all");
    assert!((guards(&rig) - HEAVY_GUARDS as f64).abs() < 1e-9);
    rig.run.host.retain(|foe| foe.id < 9000);
    stand(&mut rig, [-190., 190.], 0.);
    rig.tick(IDLE);
    stand(&mut rig, [HEAVY[0], HEAVY[1] + 70.], 0.);
    assert_eq!(walkers(&rig), HEAVY_GUARDS);
}

#[test]
fn a_band_on_its_way_goes_on_without_standing_about() {
    let mut rig = deployed(4, 2);
    stand(&mut rig, [-150., 150.], 0.);
    let mut last: Vec<(u32, [f64; 2])> = Vec::new();
    let (mut went, mut stood) = (0, 0);
    for n in 0..ticks(150.) {
        rig.run.player.hp = 100.;
        rig.tick(IDLE);
        if n % 6 != 0 {
            continue;
        }
        let walks = |foe: &&Enemy| foe.hp > 0. && foe.status == Status::Walk && rig.run.near(foe.x, foe.z) > 46.;
        let now: Vec<_> = rig.run.host.iter().filter(walks).map(|foe| (foe.id, [foe.x, foe.z])).collect();
        for (id, [x, z]) in &now {
            let Some((_, was)) = last.iter().find(|(other, _)| other == id) else { continue };
            if hypot(&[x - was[0], z - was[1]]) < 0.02 { stood += 1 } else { went += 1 }
        }
        last = now;
    }
    assert!(went > 200, "only {went} steps");
    assert!(stood * 12 < went, "they stood for {stood} of {went}");
}

#[test]
fn nothing_is_asked_for_inside_a_wall_thinner_than_the_ground_is_known_to() {
    // Four plates a hand thick round the cell, each halfway between two samples of the ground.
    let [x, z] = CELL;
    let plate = |dx: f64, dz: f64, turn: f64| (0, [x + dx, LEVEL, z + dz], [9.2, 3., 0.12], turn);
    let across = core::f64::consts::FRAC_PI_2;
    let plates = [plate(0., 4.5, 0.), plate(0., -4.5, 0.), plate(4.5, 0., across), plate(-4.5, 0., across)];
    let read = |solids: &[Solid]| Operation::read(&orders(7, 1), &mut walled(solids)).is_some();
    assert!(read(&plates[..3]), "the side left open is a way in");
    assert!(!read(&plates), "a cell nobody can get to");
}
