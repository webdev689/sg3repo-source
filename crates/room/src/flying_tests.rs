//! Players in ships: one room holds them beside players on foot, steps each ship among its own drones as its page
//! predicts it, and shows the others' ships.

use super::*;
use flight::targets::FULL_HP;

/// Full ahead, blasters held.
const FIRING: flight::Controls = flight::Controls {
    forward: 1.0,
    strafe: 0.0,
    lift: 0.0,
    yaw: 0.0,
    pitch: 0.0,
    roll: 0.0,
    boost: false,
    gear: false,
    blaster: true,
    missile: false,
    phaser: false,
};

fn input(sequence: u32, controls: impl Into<Held>) -> Input {
    Input { sequence, seen: 0, controls: controls.into() }
}

#[test]
fn a_ship_is_stepped_by_its_inputs_as_its_page_predicts_it_and_its_bolts_strike_its_own_drones() {
    let mut room = Room::default();
    let pilot = room.join_flying().unwrap();
    let mut foreseen = flight::start();
    for sequence in 1..=240 {
        room.input(pilot, input(sequence, FIRING)).unwrap();
        room.tick();
        foreseen = flight::step(&foreseen, &FIRING);
        assert_eq!(room.players[&pilot].ship.as_deref(), Some(&foreseen), "after input {sequence}");
    }
    let drones = &room.players[&pilot].ship.as_ref().unwrap().targets;
    assert!(drones.iter().any(|drone| drone.hp < FULL_HP), "the room judged the bolts on the drones");
}

#[test]
fn controls_for_what_a_player_does_not_ride_are_refused() {
    let mut room = Room::default();
    let (walker, pilot) = (room.join().unwrap(), room.join_flying().unwrap());
    assert_eq!(room.input(walker, input(1, FIRING)), Err(Refused::NotTheirs));
    assert_eq!(room.input(pilot, input(1, combat::Controls::default())), Err(Refused::NotTheirs));
    assert_eq!(room.received(walker), Some(0), "and nothing of it taken");
}

#[test]
fn a_ship_stalled_for_want_of_inputs_flies_on_holding_nothing() {
    let mut room = Room::default();
    let pilot = room.join_flying().unwrap();
    room.input(pilot, input(1, FIRING)).unwrap();
    for _ in 0..60 {
        room.tick();
    }
    let craft = room.players[&pilot].ship.as_ref().unwrap().craft;
    assert!(craft.place[1] > 0.0, "it flew on from its one push, as the flight drifts");
}

#[test]
fn a_snapshot_shows_others_ships_and_the_viewers_own_whole_world() {
    let mut room = Room::default();
    let (walker, pilot, wing) = (room.join().unwrap(), room.join_flying().unwrap(), room.join_flying().unwrap());
    room.tick();
    let seen = room.snapshot_for(pilot).unwrap();
    assert_eq!(
        seen.world.as_ref().and_then(OwnWorld::whole),
        room.players[&pilot].ship.as_ref(),
        "whole, drones and all"
    );
    assert_eq!(seen.crafts.iter().map(|(player, _)| *player).collect::<Vec<_>>(), [wing], "the others' ships alone");
    assert_eq!(seen.fighters.iter().map(|(player, _)| *player).collect::<Vec<_>>(), [walker]);
    let walking = room.snapshot_for(walker).unwrap();
    assert_eq!(walking.world, None);
    assert_eq!(walking.crafts.len(), 2, "one on foot sees the ships too");
    // Built on a tick the pilot's page holds, a ship that stood still is not sent again; their own world always is.
    room.players.get_mut(&pilot).unwrap().holds = room.clock();
    room.tick();
    let after = room.snapshot_for(pilot).unwrap();
    assert!(after.crafts.is_empty(), "the wing still parked: {:?}", after.crafts);
    assert!(after.world.is_some());
}

#[test]
fn built_on_a_snapshot_the_page_holds_a_ship_sends_only_what_changed_and_lays_over_it_to_the_bit() {
    let mut room = Room::default();
    let (pilot, wing) = (room.join_flying().unwrap(), room.join_flying().unwrap());
    let firing = |room: &mut Room, ticks: u32| {
        for _ in 0..ticks {
            for flier in [pilot, wing] {
                let player = room.players.get_mut(&flier).unwrap();
                player.ship = Some(Box::new(flight::step(player.ship.as_deref().unwrap(), &FIRING)));
            }
            room.tick();
        }
    };
    firing(&mut room, SNAPSHOT_EVERY);
    assert!(room.snapshots_due());
    let (held, wing_held) = (room.players[&pilot].ship.clone().unwrap(), room.players[&wing].ship.clone().unwrap());
    room.players.get_mut(&pilot).unwrap().holds = room.clock();
    firing(&mut room, SNAPSHOT_EVERY);
    let Some(Sent::Changed(Changes { numbers, .. })) = room.snapshot_for(pilot).unwrap().world.clone() else {
        panic!("sent whole")
    };
    assert!(numbers.len() < flight::layout::HITS_AT / 4, "{} numbers of {}", numbers.len(), flight::layout::HITS_AT);
    let sent = room.snapshot_for(pilot).unwrap().world.unwrap();
    let laid = sent.laid_over(&held).unwrap();
    let now = room.players[&pilot].ship.as_deref().unwrap();
    // What the craft shows a world read back makes afresh, as the page's flight does; the rest is the room's, exact.
    let crossing = |world: &flight::World| {
        let shows = flight::layout::CRAFT_THRUST..=flight::layout::CRAFT_BEAM;
        let floats = world.to_floats();
        let numbers = floats[..flight::layout::HITS_AT].iter().enumerate().filter(|(at, _)| !shows.contains(at));
        numbers.map(|(_, number)| number.to_bits()).collect::<Vec<_>>()
    };
    assert_eq!(crossing(&laid), crossing(now), "the held world and the changes make the room's, to the bit");
    let [(seen, craft)] = room.snapshot_for(pilot).unwrap().crafts.try_into().unwrap();
    let Sent::Changed(changes) = &craft else { panic!("the wing's craft sent whole") };
    assert!(changes.numbers.len() < flight::layout::CRAFT_FLOATS / 2, "{} numbers", changes.numbers.len());
    let shown = |craft: flight::Craft| {
        let shows = flight::layout::CRAFT_THRUST..=flight::layout::CRAFT_BEAM;
        let numbers = craft.to_floats().into_iter().enumerate().filter(|(at, _)| !shows.contains(at));
        numbers.map(|(_, number)| number.to_bits()).collect::<Vec<_>>()
    };
    let laid = shown(craft.laid_over(&wing_held.craft).unwrap());
    assert_eq!((seen, laid), (wing, shown(room.players[&wing].ship.as_ref().unwrap().craft)), "the wing's, to the bit");
    // A tick no snapshot went after is none a page holds: built on it, the world goes whole.
    room.players.get_mut(&pilot).unwrap().holds = room.clock() - 1;
    assert!(room.snapshot_for(pilot).unwrap().world.unwrap().whole().is_some());
}
