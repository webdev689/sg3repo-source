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
    assert_eq!(seen.world.as_deref(), room.players[&pilot].ship.as_deref(), "their own world, drones and all");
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
