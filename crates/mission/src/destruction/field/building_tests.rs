use super::super::{Action, Field, Kind};
use super::{Blow, Fall, Make, Stage};

const WALL: Make = Make { strength: 40, least: 8, metal: false, stays: false };
/// A tower of 12 metres whose top two storeys go first, and which then leaves a stump and a low bank beside it.
fn tower(make: Make) -> Field {
    let mut field = Field::default();
    for (at, size) in [
        ([0., 3., 0.], [10., 6., 10.]),
        ([0., 9., 0.], [10., 6., 10.]),
        ([-2., 1.5, 0.], [6., 3., 10.]),
        ([3., 0.5, 0.], [4., 1., 10.]),
    ] {
        assert!(field.register(at, size, 0., Kind::Piece));
    }
    assert!(field.build(0, &[3, 1, 4, 4], make));
    field
}
fn strike(field: &mut Field, force: u8, at: f64) -> Vec<Fall> {
    field.batter([0., 1., 8.], Blow::of(force, 4., 12.), at)
}
fn stands(field: &Field, x: f64, y: f64) -> bool {
    field.blocked([x, y, 0.], 0.3, 1.)
}

#[test]
fn a_building_is_torn_open_and_then_comes_down_to_a_ruin_that_still_stands() {
    let mut field = tower(WALL);
    assert!(stands(&field, 0., 0.) && stands(&field, 0., 8.));
    let torn = strike(&mut field, 20, 1.);
    assert_eq!((torn.len(), torn[0].stage, torn[0].high), (1, Stage::Torn, 12.));
    assert!(stands(&field, 0., 0.) && !stands(&field, 0., 8.));
    let fell = strike(&mut field, 20, 2.);
    assert_eq!((fell.len(), fell[0].stage, fell[0].high), (1, Stage::Fallen, 6.));
    // The stump and the bank are there, and over the bank is open.
    assert!(stands(&field, -2., 1.) && stands(&field, 3., 0.) && !stands(&field, 3., 1.2) && !stands(&field, 0., 5.));
    for at in 3..40 {
        assert!(strike(&mut field, 250, f64::from(at)).is_empty());
    }
    assert!(stands(&field, -2., 1.));
}

#[test]
fn one_great_blow_brings_it_straight_down_and_says_which_way_it_went() {
    let mut field = tower(WALL);
    let fell = strike(&mut field, 40, 1.);
    assert_eq!((fell.len(), fell[0].stage, fell[0].high, fell[0].at), (1, Stage::Fallen, 12., [0., 0., 0.]));
    assert_eq!(fell[0].way, [0., -1.]);
    assert!(field.under(&fell[0], 4.9, 0., 0.) && !field.under(&fell[0], 7., 0., 0.4));
}

#[test]
fn rifles_never_wear_it_down_and_light_blows_do_nothing() {
    let mut field = tower(WALL);
    for at in 0..200 {
        assert!(!field.fire([0., 1.6, 20.], [0., 0., -1.], 60., Action::Shot, f64::from(at), false));
        assert!(strike(&mut field, 7, f64::from(at)).is_empty());
    }
    assert!(field.blast([0., 1., 6.], 12., 1.).is_empty());
    assert!(stands(&field, 0., 8.));
    assert_eq!(field.broken(), 0);
}

#[test]
fn a_blow_fades_with_its_distance_from_the_nearest_wall() {
    let blow = Blow::of(30, 4., 12.);
    assert_eq!([0., 4., 8., 12., 12.1].map(|gap| blow.felt(gap)), [30, 30, 20, 10, 0]);
}

#[test]
fn one_that_stays_is_torn_and_never_falls() {
    let mut field = tower(Make { stays: true, ..WALL });
    assert_eq!(strike(&mut field, 250, 1.)[0].stage, Stage::Torn);
    assert!(strike(&mut field, 250, 2.).is_empty());
    assert!(stands(&field, 0., 0.));
}

#[test]
fn a_heat_that_never_lets_up_is_felt_only_as_often_as_its_pause() {
    let mut field = tower(WALL);
    let heat = Blow { pause: 0.5, ..Blow::of(10, 1., 2.) };
    let mut fell = Vec::new();
    for tick in 0..19_u32 {
        fell.extend(
            field.batter([0., 1., 5.5], heat, f64::from(tick) * 0.1).into_iter().map(|fall| (tick, fall.stage)),
        );
    }
    assert_eq!(fell, [(5, Stage::Torn), (15, Stage::Fallen)]);
}

#[test]
fn what_changed_is_told_so_that_the_ways_round_it_open() {
    let mut field = tower(WALL);
    strike(&mut field, 40, 1.);
    assert_eq!(field.broken_since(0).count(), 4);
    let state = field.state();
    assert!(state.contains(r#""buildings":[{"id":0,"stage":2,"left":0,"at":1,"dx":0,"dz":-1}]"#), "{state}");
    assert!(state.contains(r#""parts":[]"#), "{state}");
}

#[test]
fn a_car_rings_as_metal_and_a_house_as_a_wall() {
    let (house, car) = (tower(WALL), tower(Make { metal: true, ..WALL }));
    assert_eq!([house.stuff(0), car.stuff(0)], ["wall", "metal"]);
}

#[test]
fn a_building_is_of_pieces_that_are_no_others_and_leaves_something_behind() {
    let mut field = tower(WALL);
    assert!(!field.build(2, &[7], WALL), "its pieces are another's");
    assert!(field.register([40., 2., 0.], [4., 4., 4.], 0., Kind::Piece));
    assert!(!field.build(4, &[3], WALL), "nothing of it is left");
    assert!(!field.build(4, &[7, 7], WALL), "it has not so many pieces");
    assert!(!field.build(4, &[7], Make { strength: 0, ..WALL }));
    assert!(field.build(4, &[3], Make { stays: true, ..WALL }));
    assert!(field.register([60., 2., 0.], [4., 4., 4.], 0., Kind::Shell));
    assert!(!field.build(5, &[7], WALL), "a shell is no piece");
}
