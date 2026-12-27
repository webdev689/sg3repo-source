use super::{CANNON, RAM, ROUND};
use crate::land::Land;
use crate::land::ground::{self, Building, Ground, Solid};
use crate::run::Run;
use crate::stage::Stage;
use crate::tables::Kind;
use crate::{Event, Input, Options, Profile};

/// A home of two storeys: torn, its upper one is gone, and fallen, it is a stump and a bank of rubble.
const HOME: [Solid; 4] = [
    (3, [0., 0., 0.], [8., 3., 8.], 0.),
    (3, [0., 3., 0.], [8., 3., 8.], 0.),
    (3, [-2., 0., 0.], [4., 2., 7.], 0.),
    (3, [1., 0., 0.], [2., 0.9, 7.], 0.),
];
const CAR: Solid = (3, [0., 0., 0.], [4.5, 1.5, 1.9], 0.);

fn street(solids: &[Solid], building: Building<'_>) -> Run {
    let ground = Ground {
        west: -60,
        north: -60,
        side: 121,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 58.), (90., 58.), (180., 58.), (270., 58.)],
        solids,
    };
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1847);
    run.stage = Stage { play: true, combat: true, outside: true, field_support: true, mission: 1, ..Stage::default() };
    let mut land = Land::read(&ground::built(&ground, &[building])).expect("a ground");
    land.lead(0., 40., 2.);
    run.stand_on(land);
    (run.player.x, run.player.z, run.player.motion.height) = (0., 40., 0.);
    run
}
fn home() -> Run {
    street(&HOME, (0, &[3, 1, 4, 4], [24, 7, 0]))
}
fn told(run: &Run, said: &str) -> usize {
    run.events.iter().filter(|event| matches!(event, Event::Ordnance { what, .. } if *what == said)).count()
}

#[test]
fn a_grenade_wrecks_a_parked_car_and_leaves_a_home_be() {
    let mut run = street(&[CAR], (0, &[7], [10, 2, 3]));
    run.blast_cover(0., 2., 0.3);
    assert_eq!(told(&run, "wrecked"), 1);
    run.blast_cover(0., 2., 0.3);
    assert_eq!(told(&run, "wrecked"), 1, "a wreck is a wreck");
    let field = &run.land.as_ref().expect("land").field;
    assert!(field.blocked([0., 0., 0.], 0.3, 1.2) && field.stuff(0) == "metal");

    let mut run = home();
    for _ in 0..20 {
        run.blast_cover(0., 5., 0.3);
    }
    assert_eq!(told(&run, "torn") + told(&run, "collapse"), 0);
}

#[test]
fn three_autocannon_rounds_or_one_knock_from_a_hull_wreck_a_car() {
    let mut run = street(&[CAR], (0, &[7], [10, 2, 3]));
    for left in [0, 0, 1] {
        run.pummel([0., 1., 0.96], ROUND);
        assert_eq!(told(&run, "wrecked"), left);
    }
    let mut run = street(&[CAR], (0, &[7], [10, 2, 3]));
    run.pummel([2.3, 1., 0.], RAM);
    assert_eq!(told(&run, "wrecked"), 1);
}

#[test]
fn a_cannon_opens_a_home_and_then_fells_it() {
    let mut run = home();
    for (torn, fallen) in [(0, 0), (1, 0), (1, 1)] {
        run.pummel([0., 1.5, 4.1], CANNON);
        assert_eq!((told(&run, "torn"), told(&run, "collapse")), (torn, fallen));
    }
}

#[test]
fn whoever_is_beside_it_or_on_its_roof_is_hurt_and_those_further_off_are_not() {
    for (x, high, hurt) in [(0., 6., true), (6., 0., true), (14., 0., false)] {
        let mut run = home();
        (run.player.x, run.player.z, run.player.motion.height) = (x, 0., high);
        run.tick(&Input::default());
        let (hp, stood) = (run.player.hp, run.player.motion.height);
        assert!((stood - high).abs() < 0.1, "it stands at {stood}");
        run.spawn(Kind::Husk, -x, 5.5, 0.);
        let husk = run.host.last_mut().expect("a creature");
        (husk.t, husk.appearance) = (1., 1.);
        let whole = husk.hp;
        for _ in 0..3 {
            run.pummel([0., 1.5, 4.1], CANNON);
        }
        assert_eq!(run.host[0].hp < whole, x < 10., "the creature at {x}");
        for _ in 0..90 {
            run.tick(&Input::default());
        }
        assert_eq!(run.player.hp < hp - 30., hurt, "the player at {x}");
        if high > 0. {
            assert!(run.player.motion.height < 2.1, "it came down with its roof");
        }
    }
}

#[test]
fn what_is_left_opens_a_way_that_the_building_shut() {
    let mut run = home();
    let open = |run: &Run, x: f64| run.land.as_ref().expect("land").passable(x, 0., 0.4);
    assert!(!open(&run, 3.));
    run.pummel([0., 1.5, 4.1], super::KINETIC);
    assert!(open(&run, 3.) && !open(&run, 1.) && !open(&run, -2.));
    assert_eq!(told(&run, "collapse"), 1);
}

#[test]
fn debris_reaches_the_roof_but_spares_a_nest_far_above_it_next_door() {
    let mut run = home();
    let roof = run.spawn(Kind::Nest, 0., 0., 0.);
    let above = run.spawn(Kind::Nest, 5.5, 0., 0.);
    run.host[roof].lift = 6.;
    run.host[above].lift = 12.;
    run.pummel([0., 1.5, 4.1], super::KINETIC);
    assert_eq!(told(&run, "collapse"), 1);
    assert!(run.host[roof].hp < run.host[roof].full);
    assert_eq!(run.host[above].hp, run.host[above].full);
}
