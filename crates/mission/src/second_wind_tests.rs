use super::*;
use crate::parts::Options;
use crate::profile::{Intro, Profile};
use crate::soldier::Soldier;
use crate::squad::Harm;
use crate::tables::Step;
use crate::tick::DT;

/// Seeds below 200 whose recruit holds Second Wind. The page's `fieldIdentity.test.ts` holds the same list.
const HELD: [u32; 16] = [9, 18, 40, 43, 50, 60, 75, 78, 95, 116, 127, 135, 139, 165, 177, 195];

/// A recruit of `seed` in the pumps with `hp` left and nobody about.
fn wounded(seed: u32, hp: f64) -> Run {
    let mut file = Profile::new_file();
    file.alias = "Marlow".into();
    file.intro = Some(Intro::new(seed));
    let mut run = Run::new(file, None, Options::default(), 17);
    run.start(Step::Breach);
    run.player.hp = hp;
    run
}

fn holds(seed: u32) -> bool {
    let mut file = Profile::new_file();
    file.intro = Some(Intro::new(seed));
    Soldier::of(&file).has(Mark::C6)
}

fn rest(run: &mut Run, seconds: f64) {
    for _ in 0..(seconds / DT) as u32 {
        run.host.clear();
        run.step_by(DT, &crate::Held::default());
    }
}

#[test]
fn the_rules_and_the_page_agree_on_who_holds_second_wind() {
    assert_eq!((0..200).filter(|&seed| holds(seed)).collect::<Vec<_>>(), HELD);
    assert!(holds(4_294_967_285) && !holds(4_294_967_295));
}

#[test]
fn no_other_soldier_regains_health_however_long_they_rest() {
    for hp in [12., 49., 80.] {
        let mut run = wounded(10, hp);
        rest(&mut run, 60.);
        assert_eq!(run.player.hp, hp);
        let mut unknown = wounded(9, hp);
        unknown.profile.intro = None;
        unknown.soldier = Soldier::of(&unknown.profile);
        rest(&mut unknown, 60.);
        assert_eq!(unknown.player.hp, hp);
    }
    let mut practice = wounded(9, 12.);
    practice.profile.practice = true;
    practice.soldier = Soldier::of(&practice.profile);
    rest(&mut practice, 60.);
    assert_eq!(practice.player.hp, 12.);
}

#[test]
fn second_wind_waits_eight_seconds_then_gives_two_a_second_and_twenty_in_all() {
    let mut run = wounded(9, 12.);
    rest(&mut run, 7.9);
    assert_eq!(run.player.hp, 12.);
    rest(&mut run, 5.1);
    assert!((run.player.hp - 22.).abs() < 0.1, "{}", run.player.hp);
    rest(&mut run, 30.);
    assert!((run.player.hp - 32.).abs() < 1e-9, "{}", run.player.hp);
    run.player.hp = 12.;
    rest(&mut run, 30.);
    assert_eq!(run.player.hp, 12., "the deployment's twenty are spent");
    run.start(Step::Breach);
    run.player.hp = 12.;
    rest(&mut run, 30.);
    assert!((run.player.hp - 32.).abs() < 1e-9, "a checkpoint begins the twenty again");
}

#[test]
fn second_wind_stops_at_fifty_and_never_starts_above_it() {
    let mut run = wounded(9, 45.);
    rest(&mut run, 30.);
    assert!((run.player.hp - 50.).abs() < 1e-9, "{}", run.player.hp);
    let mut hale = wounded(9, 50.);
    rest(&mut hale, 30.);
    assert_eq!(hale.player.hp, 50.);
}

#[test]
fn damage_an_attack_and_a_sprint_each_start_the_wait_again() {
    let stir: [fn(&mut Run); 4] = [
        |run| run.harm(0., 0., 1., Harm::Claws),
        |run| run.pose(Action::Fire),
        |run| run.pose(Action::Frag),
        |run| {
            run.step_by(DT, &crate::Held { z: 1., sprint: true, ..Default::default() });
            assert!(run.sprint);
        },
    ];
    for act in stir {
        let mut run = wounded(9, 20.);
        rest(&mut run, 7.);
        act(&mut run);
        let hp = run.player.hp;
        run.catch_wind(DT);
        run.pose(Action::Idle);
        rest(&mut run, 7.5);
        assert_eq!(run.player.hp, hp);
        rest(&mut run, 2.);
        assert!(run.player.hp > hp);
    }
}
