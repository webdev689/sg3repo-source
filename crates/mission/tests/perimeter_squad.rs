//! Boundary handling when someone disconnects, is carried or is still being drawn at an earlier position.
//! The flat test field ends at 200 m. Its mission line is at 196 m.

mod common;

use common::IDLE;
use common::party::{Party, USE, down, gap, number, place};
use mission::squad::{Place, Whom};
use mission::tables::Kind;
use mission::{Command, Held};

const SOUTH: f64 = 196.;

// Back up to just inside the boundary, then stop. The follower is free to
// choose a position, so the test remains valid after a formation fix.
fn approach_line(party: &mut Party) {
    let south = Held { z: -1., ..IDLE };
    assert!(party.until(16., &[(0, south)], |team| team.at(0)[1] > 195.25));
    assert!(party.at(0)[1] < SOUTH);
    assert!(party.view(0).get("returnToArea").is_none());
}

#[test]
fn an_absent_commander_must_not_be_downed_by_forming_up_on_an_in_bounds_leader() {
    let mut party = Party::new(2, &[]);
    party.here[1] = false;
    approach_line(&mut party);
    party.ticks(3., &[]);
    party.ticks(12., &[]);
    assert!(party.at(0)[1] < SOUTH);
    assert!(!down(&party.squad(1)), "AI walked a disconnected commander out of bounds");
}

#[test]
fn following_an_in_bounds_leader_does_not_consume_the_squad_revives() {
    let mut party = Party::new(2, &[0]);
    let original = number(&party.squad(0), "charges");
    party.here[1] = false;
    approach_line(&mut party);
    for _ in 1..=75 {
        party.ticks(1., &[]);
        assert_eq!(number(&party.squad(0), "charges"), original);
        assert!(party.at(0)[1] < SOUTH && party.view(0).get("returnToArea").is_none());
    }
}

#[test]
fn a_fallen_ai_squadmate_is_inside_the_line() {
    let mut party = Party::new(1, &[0]);
    approach_line(&mut party);
    party.ticks(3., &[]);
    party.command(0, Command::HoldPosition);
    party.ticks(5., &[(0, Held { z: 1., ..IDLE })]);
    party.ticks(6., &[]);
    let [x, z] = place(&party.other(0, 1));
    // Keep the Husks in this fixture using the test harness's reserved IDs.
    for (east, south) in [(0., -1.2), (1.2, 0.), (-1.2, 0.)] {
        let at = party.run.spawn(Kind::Husk, x + east, z + south, 0.);
        let foe = &mut party.run.host[at];
        (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (9000 + at as u32, 1e6, 1e6, 1., 1.);
    }
    assert!(party.until(60., &[], |team| down(&team.other(0, 1))));
    party.run.host.clear();
    party.ticks(1., &[]);
    let body = place(&party.other(0, 1));
    assert!(body[1] <= SOUTH, "AI casualty still at {body:?}");
}

#[test]
fn a_render_correction_cannot_hide_the_final_warning() {
    let mut party = Party::new(2, &[]);
    party.put(1, [196.02, 20.]);
    for _ in 0..599 {
        party.tick(&[]);
    }
    let before = party.view(1);
    let warning = before.get("returnToArea").expect("last tick");
    // Company applies these offsets only while it draws a corrected state.
    let offsets = [Place { whom: Whom::Soldier(1), at: [-0.05, 0., 0., 0.] }];
    let shown = party.run.eased(&offsets, |run| run.seen_by(1, |run| run.state_after(&mut Vec::new())));
    party.tick(&[]);
    assert!(down(&party.squad(1)));
    let shown = mission::json::parse(&shown).expect("corrected view");
    assert_eq!(shown.get("returnToArea"), Some(warning), "5 cm of display correction changed a live warning");
}

#[test]
fn a_carrier_timeout_places_the_two_casualties_separately() {
    let mut party = Party::new(3, &[]);
    party.spend();
    party.put(2, [10., 150.]);
    party.fell(2);
    let [x, z] = party.at(2);
    party.put(1, [x + 1., z]);
    party.ticks(0.1, &[]);
    party.ticks(2.35, &[(1, USE)]);
    party.put(1, [198., 150.]);
    party.ticks(0.1, &[]);
    assert!(party.at(2)[0] > 196., "the carrier did not lift the casualty");
    party.ticks(10., &[]);
    assert!(down(&party.squad(1)) && down(&party.squad(2)));
    let (a, b) = (party.at(1), party.at(2));
    assert!(a[0] <= 196. && b[0] <= 196.);
    assert!(gap(a, b) > 0.8, "carrier at {a:?}, patient at {b:?}");
}

#[test]
fn putting_down_a_casualty_avoids_a_third_soldier() {
    let mut party = Party::new(3, &[]);
    party.spend();
    party.fell(1);
    let [x, z] = party.at(1);
    party.put(0, [x + 1., z]);
    party.ticks(0.2, &[]);
    party.ticks(2.3, &[(0, USE)]);
    party.put(0, [198., 120.]);
    party.put(2, [194., 120.]);
    party.ticks(0.2, &[]);
    assert!(party.at(1)[0] > 196.);
    party.ticks(2.1, &[(0, USE)]);
    let (body, bystander) = (party.at(1), party.at(2));
    assert!(body[0] < 196.);
    assert!(gap(body, bystander) > 0.8, "patient at {body:?}, teammate at {bystander:?}");
}

#[test]
fn four_simultaneous_expiries_end_the_mission() {
    let mut party = Party::new(4, &[]);
    for seat in 0..4 {
        party.put(seat, [197., 120. + seat as f64]);
    }
    party.ticks(10., &[]);
    assert!(party.run.dead);
}
