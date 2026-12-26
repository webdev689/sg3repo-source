//! Several commanders with one vehicle: its hull pays once for what hits it, however many it carries, and two that are
//! called to one place come down side by side.
mod common;

use common::IDLE;
use common::party::{Party, USE};
use mission::ordnance::{ARTILLERY, BEAM, LOBBER, Landed, MEERKAT_CANNON, PANTHER, STRAFE};
use mission::vehicle::Vehicle;
use mission::{Act, Command, Held};

/// One of them throws a piece where they look: where its beacon is shown to land, or nothing where there is no room.
fn throws(party: &mut Party, seat: usize, piece: u32) -> Option<[f64; 2]> {
    party.run.seen_by(seat, |run| run.support.calls.brought = [piece, 2, 3, 4]);
    party.play(&[], &[(seat, Act::Call { piece })]);
    party.command(seat, Command::Ordnance);
    party.run.seen_by(seat, |run| run.support.flight.map(|flight| [flight.x, flight.z]))
}

fn throw(party: &mut Party, seat: usize, piece: u32) {
    assert!(throws(party, seat, piece).is_some(), "{piece} was not thrown");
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

/// How far a hull that faces along the map reaches from its middle, east and south.
fn spans(car: &Vehicle) -> [f64; 2] {
    let [half, _, long] = car.frame.size();
    if libm::sin(car.yaw).abs() < 0.5 { [half, long] } else { [long, half] }
}

#[test]
fn two_vehicles_called_to_one_place_come_down_beside_each_other() {
    let east = core::f64::consts::FRAC_PI_2;
    for [one, two] in [[PANTHER, MEERKAT_CANNON], [MEERKAT_CANNON, PANTHER], [PANTHER, PANTHER]] {
        for apart in [0, 5, 20, 40] {
            // The first looks 30 m north. The second stands beside them, or looks across at it a little aside.
            for (from, yaw) in [([1.5, 150.], 0.), ([-30., 123.7], east)] {
                let mut party = Party::new(2, &[]);
                for (seat, at, yaw) in [(0, [0., 150.], 0.), (1, from, yaw)] {
                    party.put(seat, at);
                    party.run.seen_by(seat, |run| (run.player.yaw, run.player.pitch) = (yaw, libm::asin(10. / 24.)));
                }
                let shown = throws(&mut party, 0, one).expect("there is room");
                for _ in 0..apart {
                    party.tick(&[]);
                }
                throw(&mut party, 1, two);
                party.ticks(5., &[]);
                let [first, other] = &party.run.vehicles[..] else { panic!("both land") };
                let case = format!("{one} and {two}, {apart} ticks apart, the second at {yaw}");
                let off = libm::hypot(first.x - shown[0], first.z - shown[1]);
                assert!(off < 1e-9, "{case}: the first lands {off} m from where it was shown");
                let ([wide, deep], [half, long]) = (spans(first), spans(other));
                let gaps = [(first.x - other.x).abs() - wide - half, (first.z - other.z).abs() - deep - long];
                assert!(gaps.iter().any(|&gap| gap > 0.9), "{case}: {gaps:?} between them");
            }
        }
    }
}

#[test]
fn a_vehicle_with_no_room_beside_one_that_is_coming_down_is_not_thrown() {
    for apart in [0, 5, 40] {
        let mut party = Party::new(2, &[]);
        for seat in 0..2 {
            party.put(seat, [1.5 * seat as f64, 150.]);
            party.run.seen_by(seat, |run| (run.player.yaw, run.player.pitch) = (0., libm::asin(-10. / 24.)));
        }
        throw(&mut party, 0, PANTHER);
        for _ in 0..apart {
            party.tick(&[]);
        }
        // Ten metres off, the second would have to land on the first or on whoever calls it.
        assert_eq!(throws(&mut party, 1, PANTHER), None, "{apart} ticks apart");
    }
}
