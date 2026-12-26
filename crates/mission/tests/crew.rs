//! Several commanders with one vehicle: its hull pays once for what hits it, however many it carries.
mod common;

use common::IDLE;
use common::party::{Party, USE};
use mission::ordnance::{ARTILLERY, BEAM, LOBBER, Landed, PANTHER, STRAFE};
use mission::vehicle::Vehicle;
use mission::{Act, Command, Held};

/// One of them throws a piece where they look.
fn throw(party: &mut Party, seat: usize, piece: u32) {
    party.run.seen_by(seat, |run| run.support.calls.brought = [piece, 2, 3, 4]);
    party.play(&[], &[(seat, Act::Call { piece })]);
    party.command(seat, Command::Ordnance);
    assert!(party.run.seen_by(seat, |run| run.support.flight.is_some()), "{piece} was not thrown");
}

fn look(party: &mut Party, seat: usize, yaw: f64) {
    party.run.seen_by(seat, |run| (run.player.yaw, run.player.pitch) = (yaw, 0.));
}

/// Four commanders by a Panther that the first of them called down.
fn delivered() -> (Party, Vehicle) {
    let mut party = Party::new(4, &[]);
    for seat in 0..4 {
        party.put(seat, [3. * seat as f64, 150.]);
        look(&mut party, seat, 0.);
    }
    throw(&mut party, 0, PANTHER);
    party.ticks(7., &[]);
    let car = *party.run.vehicles.last().expect("it is down");
    (party, car)
}

/// The first so many of them get in, one at its wheel, and the rest go far off.
fn board(party: &mut Party, car: &Vehicle, crew: usize) {
    for seat in 0..4 {
        let beside = [car.x - 2.4, car.z + 0.4 * seat as f64 - 0.6];
        party.put(seat, if seat < crew { beside } else { [60., 150.] });
    }
    party.tick(&[]);
    let chairs = [Command::SeatGun, Command::SeatLeft, Command::SeatRight].map(Act::Command);
    party.play(&[(0, USE)], &(1..crew).zip(chairs).collect::<Vec<_>>());
    party.ticks(0.5, &[(0, USE)]);
    party.tick(&[]);
    for seat in 0..4 {
        assert_eq!(party.view(seat).get("ride").is_some(), seat < crew, "seat {seat} of {crew}");
    }
}

fn hull(party: &Party, car: &Vehicle) -> f64 {
    party.run.vehicle(car.id).map_or(0., |car| car.hp)
}

/// What the hull loses to one piece a commander calls down `south` of it, with so many of the four in it as it lands.
fn struck(piece: u32, caller: usize, south: f64, crew: usize) -> f64 {
    let (mut party, car) = delivered();
    party.put(caller, [car.x, car.z + 20. + south]);
    look(&mut party, caller, 0.);
    throw(&mut party, caller, piece);
    party.ticks(1.5, &[]);
    board(&mut party, &car, crew);
    party.ticks(12., &[]);
    car.hp - hull(&party, &car)
}

/// What it loses to one grenade a fourth commander puts into its side.
fn shelled(crew: usize) -> f64 {
    let (mut party, car) = delivered();
    board(&mut party, &car, crew);
    party.put(3, [car.x - 12., car.z]);
    party.run.seen_by(3, |run| run.support.calls.brought = [LOBBER, 2, 3, 4]);
    let born = party.run.t - 3.;
    party.run.works.landed.push(Landed { piece: LOBBER, rank: 1, at: [car.x - 12., car.z], born });
    party.command(3, Command::Use);
    party.ticks(1., &[]);
    look(&mut party, 3, core::f64::consts::FRAC_PI_2);
    party.tick(&[(3, Held { fire: true, ..IDLE })]);
    party.ticks(2., &[]);
    car.hp - hull(&party, &car)
}

fn alike(lost: &[f64]) -> bool {
    lost[0] > 1. && lost.iter().all(|other| (other - lost[0]).abs() < 0.02 * lost[0])
}

#[test]
fn a_blast_and_a_burn_take_as_much_of_a_hull_however_many_ride_in_it() {
    // The driver's own strafe puts rounds straight into others of the crew than the first of them.
    for (piece, caller, south) in [(ARTILLERY, 3, 9.), (STRAFE, 3, 0.), (BEAM, 3, 3.), (STRAFE, 0, 0.)] {
        let lost = [1, 2, 3, 4].map(|crew| struck(piece, caller, south, crew));
        assert!(alike(&lost), "{piece} of {caller}: {lost:?}");
    }
    let lost = [1, 2, 3].map(shelled);
    assert!(alike(&lost), "a grenade: {lost:?}");
}
