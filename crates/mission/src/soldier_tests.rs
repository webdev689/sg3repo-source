use super::*;
use crate::armory::Loadout;
use crate::json::parse;
use crate::parts::{Action, Options};
use crate::profile::Intro;
use crate::run::Run;
use crate::tables::{Gun, Step};
use crate::tick::{CARRY, DT, WALK};
use crate::{Command, Held};

/// What a player reads for each mark, on the page itself.
const WORDS: &str = include_str!("../../../shared/crew/fieldSources.ts");
const ALONE: Company = Company { nearest: f64::INFINITY, anybody: f64::INFINITY };
const BESIDE: Company = Company { nearest: 8., anybody: 8. };
const BETWEEN: Company = Company { nearest: 10., anybody: 10. };
const AWAY: Company = Company { nearest: 13., anybody: 13. };

fn one(mark: Mark) -> Soldier {
    Soldier::default().with(mark)
}

fn limbed(mark: Mark, arm: bool) -> Soldier {
    let mut soldier = one(mark);
    soldier.arm = [Some(arm); 2];
    soldier
}

/// The sentence a player reads for `id`.
fn text(id: &str) -> &'static str {
    let entry = WORDS.split_once(&format!("  {id}: [")).unwrap().1;
    entry.split_once(']').unwrap().0
}

/// Whether `value` over `base` is the percentage in `id`'s words, up or down.
fn reads(id: &str, points: i32, value: f64, base: f64) {
    let change = (value / base - 1.) * 100.;
    assert!((change - f64::from(points)).abs() < 1e-9, "{id}: {change}% instead of {points}%");
    let said = format!("{}%", points.abs());
    assert!(text(id).contains(&said), "{id} says nothing of {said}: {}", text(id));
}

#[test]
fn every_mark_does_what_the_page_says_of_it() {
    let base = Soldier::default();
    assert_eq!((base.max_hp(), base.max_stamina(), base.cartridge()), (100., 100., 40.));
    assert_eq!((base.sprint_cost(false), base.stamina_regen(ALONE)), (13., 12.));
    reads("H1", -5, one(Mark::H1).recoil(), 1.);
    reads("H2", -25, one(Mark::H2).spread(true, false), 1.);
    reads("H2", -10, one(Mark::H2).reload_speed(), 1.);
    reads("H3", 15, one(Mark::H3).reload_speed(), 1.);
    reads("H3", 25, one(Mark::H3).spread(false, true), 1.);
    reads("H4", -15, one(Mark::H4).spread(false, false), 1.);
    reads("H4", 10, one(Mark::H4).spread(true, false), 1.);
    reads("H5", -15, one(Mark::H5).recoil(), 1.);
    reads("H5", 10, one(Mark::H5).aim_time(false), 1.);
    reads("H6", -15, one(Mark::H6).sprint_ready(ALONE), 1.);
    reads("H6", -15, one(Mark::H6).switch_ready(), 1.);
    reads("H6", 10, one(Mark::H6).recoil(), 1.);
    reads("F1", -10, one(Mark::F1).revive_time(), 1.);
    reads("F2", -25, one(Mark::F2).carry_penalty(), 1.);
    reads("F3", -12, one(Mark::F3).mantle_time(), 1.);
    reads("F4", -12, one(Mark::F4).throw_time(), 1.);
    reads("F5", 15, one(Mark::F5).search_speed(), 1.);
    reads("F6", -12, one(Mark::F6).repair_time(), 1.);
    reads("T1", 10, one(Mark::T1).stamina_regen(BESIDE), 12.);
    reads("T2", 8, one(Mark::T2).stamina_regen(AWAY), 12.);
    reads("T3", -15, one(Mark::T3).heard(), 1.);
    reads("T4", -10, one(Mark::T4).aim_time(true), 1.);
    reads("T5", -8, one(Mark::T5).sprint_cost(false), 13.);
    reads("C3", 15, one(Mark::C3).stamina_regen(BETWEEN), 12.);
    reads("C4", -10, one(Mark::C4).sprint_cost(true), 13.);
    reads("C4", -5, one(Mark::C4).stamina_regen(BETWEEN), 12.);
    reads("E1", -20, one(Mark::E1).carry_penalty(), 1.);
    reads("E2", 8, one(Mark::E2).sprint_ready(AWAY), 1.);
    reads("E3", 6, one(Mark::E3).sprint_cost(false), 13.);
    reads("E3", -10, one(Mark::E3).heard(), 1.);
    reads("E5", -12, one(Mark::E5).aid_ready(true), 1.);
    reads("E6", 10, one(Mark::E6).stamina_regen(ALONE), 12.);
    reads("B1", -20, one(Mark::B1).carry_penalty(), 1.);
    reads("B2", -6, limbed(Mark::B2, true).sprint_ready(ALONE), 1.);
    reads("B3", -8, one(Mark::B3).spread(true, true), 1.);
    reads("B4", -10, one(Mark::B4).sprint_ready(ALONE), 1.);
    reads("B5", 10, one(Mark::B5).stamina_regen(ALONE), 12.);
    reads("B6", 10, one(Mark::B6).stamina_regen(BESIDE), 12.);
    reads("B7", 8, limbed(Mark::B7, true).sprint_ready(ALONE), 1.);
    reads("B8", 10, one(Mark::B8).sprint_cost(false), 13.);
    for (id, points, soldier) in [("B2", -6, limbed(Mark::B2, false)), ("B7", 8, limbed(Mark::B7, false))] {
        reads(id, points, soldier.sprint_cost(false), 13.);
        assert_eq!(soldier.sprint_ready(ALONE), 1.);
    }
    let lifts = one(Mark::Rescue).lift_time();
    for drill in [lifts, one(Mark::Equipment).utility_time(), one(Mark::Movement).landing_time()] {
        assert!((drill - 0.9).abs() < 1e-9);
    }
    for id in ["Equipment", "Movement"] {
        assert!(text(id).contains("10% sooner"));
    }
    let [sturdy, runner] = [one(Mark::C1), one(Mark::C2)];
    assert_eq!((sturdy.max_hp(), sturdy.max_stamina()), (110., 95.));
    assert!(text("C1").contains("10 extra HP and 5 less stamina"));
    assert_eq!((runner.max_hp(), runner.max_stamina()), (95., 115.));
    assert!(text("C2").contains("15 extra stamina and 5 less HP"));
    assert_eq!((one(Mark::C3).max_stamina(), one(Mark::C5).max_stamina()), (95., 95.));
    assert!(text("C3").contains("5 less stamina") && text("C5").contains("5 less stamina"));
    assert_eq!(one(Mark::C5).cartridge(), 50.);
    assert!(text("C5").contains("up to 50 HP instead of 40"));
}

#[test]
fn a_mark_does_nothing_outside_its_own_moment() {
    for mark in [Mark::T1, Mark::B6] {
        assert_eq!([BETWEEN, AWAY, ALONE].map(|company| one(mark).stamina_regen(company)), [12.; 3]);
    }
    for mark in [Mark::T2, Mark::B5] {
        assert_eq!([BESIDE, BETWEEN].map(|company| one(mark).stamina_regen(company)), [12.; 2]);
    }
    assert_eq!(one(Mark::E6).stamina_regen(AWAY), 12.);
    assert_eq!(one(Mark::E2).sprint_ready(BETWEEN), 1.);
    // One on the ground is company to whoever has second thoughts, and to nobody else.
    assert_eq!(one(Mark::E2).sprint_ready(Company { nearest: f64::INFINITY, anybody: 3. }), 1.);
    assert_eq!(one(Mark::T4).aim_time(false), 1.);
    assert_eq!((one(Mark::B3).spread(true, false), one(Mark::B3).spread(false, true)), (1., 1.));
    assert_eq!(one(Mark::T5).sprint_cost(true), 13.);
    assert_eq!(one(Mark::E5).aid_ready(false), 1.);
}

#[test]
fn a_crews_file_is_read_whole_or_not_at_all() {
    let file = r#"{"handling":"H2","skill":"F3","habit":"T5","conditioning":"C1","drills":["Rescue","Movement"],
        "effects":[{"id":"B2","remaining":3,"limb":"left arm"},{"id":"E3","remaining":0},{"id":"E7","remaining":1}],
        "bionics":["left arm","right leg"]}"#;
    let read = |file: &str| parse(file).and_then(|raw| Soldier::read(&raw));
    let soldier = read(file).unwrap();
    let held = |mark: Mark| soldier.has(mark);
    assert!([Mark::H2, Mark::F3, Mark::T5, Mark::C1, Mark::Rescue, Mark::Movement, Mark::B2].into_iter().all(held));
    assert!(!held(Mark::E3) && !held(Mark::Equipment));
    assert!(soldier.bionic_arm());
    let swapped = file.replace("H2", "C3").replace("Rescue", "F1").replace("E7", "H4");
    let clean = read(&swapped).unwrap();
    assert!([Mark::C3, Mark::F1, Mark::H4].into_iter().all(|mark| !clean.has(mark)));
    assert!(clean.has(Mark::F3) && clean.has(Mark::Movement));
    assert_eq!(soldier.arm[0], Some(true));
    // A limb they no longer have a fitting for counts for nothing, and one of two is nobody's guess.
    let lost = read(&file.replace(r#""limb":"left arm""#, r#""limb":"left leg""#)).unwrap();
    let vague = read(&file.replace(r#","limb":"left arm""#, "")).unwrap();
    assert_eq!((lost.arm[0], vague.arm[0]), (None, None));
    let leg = read(&file.replace(r#","limb":"left arm""#, "").replace(r#""left arm","#, "")).unwrap();
    assert_eq!((leg.arm[0], leg.bionic_arm()), (Some(false), false));
    for broken in [
        "{}".into(),
        file.replace(r#""habit":"T5","#, ""),
        file.replace("right leg", "tail"),
        file.replace(r#""remaining":3,"#, ""),
    ] {
        assert!(read(&broken).is_none(), "{broken}");
    }
}

#[test]
fn an_opening_recruit_holds_the_traits_their_page_shows() {
    // `openingRecruit` of `client/src/platform/fieldIdentity.test.ts`, for the same seeds.
    for (seed, ids) in OPENING {
        let held = MARKS.iter().filter(|(_, mark)| Soldier::opening(seed).has(*mark)).map(|(id, _)| *id);
        assert_eq!(held.collect::<Vec<_>>().join(" "), ids, "seed {seed}");
    }
}

/// Seeds, and the traits the page draws for each.
const OPENING: [(u32, &str); 10] = [
    (1, "C3"),
    (2, "T6 C4"),
    (3, "F4 T2 C1"),
    (4, "F4 C5"),
    (5, "H4 F3 T2 C1"),
    (6, "F5 C5"),
    (7, "F6 T1 C4"),
    (42, "F5"),
    (77777, "H1 T5"),
    (4_294_967_285, "H4 F5 T5 C6"),
];

/// A soldier at the breach with nobody about.
fn field(soldier: Soldier) -> Run {
    let mut file = Profile::new_file();
    file.alias = "Marlow".into();
    file.starter = Some(Gun::Dorset);
    file.armory = Loadout::new(Gun::Dorset, 0, 0);
    file.save = Step::Breach;
    let mut run = Run::new(file, None, Options::default(), 41);
    run.soldier = soldier;
    run.start(Step::Breach);
    run.t = 1.;
    run.pose(Action::Idle);
    run
}

fn ticks(run: &mut Run, held: &Held, count: usize) {
    for _ in 0..count {
        run.host.clear();
        run.step_by(DT, held);
    }
}

const SPRINT: Held = Held {
    x: 0.,
    z: 1.,
    turn: 0.,
    tilt: 0.,
    sprint: true,
    aim: false,
    fire: false,
    interact: false,
    brake: false,
    mend: false,
    orbitals: false,
};

#[test]
fn a_soldier_starts_with_their_own_health_and_stamina_and_heals_up_to_it() {
    let mut run = field(one(Mark::C1));
    assert_eq!((run.player.hp, run.player.stam), (110., 95.));
    run.player.hp = 60.;
    run.restore(40.);
    run.restore(40.);
    assert_eq!((run.player.hp, run.amount, run.service.healed), (110., Some(10.), 50.));
    run.harm(crate::squad::Cause::Claws, 0., 0., 30.);
    assert_eq!((run.service.damage, run.service.downs), (30., 0));
    run.harm(crate::squad::Cause::Claws, 0., 0., 300.);
    assert_eq!((run.service.damage, run.service.downs), (110., 1));
}

#[test]
fn a_gun_carried_through_a_sprint_comes_up_before_it_fires() {
    let first = |soldier: Soldier| {
        let mut run = field(soldier);
        ticks(&mut run, &SPRINT, 30);
        assert!(run.sprint);
        // One tap, let go of at once: it is remembered, and the sprint does not take the gun down again.
        ticks(&mut run, &Held { fire: true, ..SPRINT }, 1);
        let mut count = 0;
        while run.rounds(Gun::Dorset) == Some(36) && count < 40 {
            assert!(!run.sprint);
            ticks(&mut run, &SPRINT, 1);
            count += 1;
        }
        count
    };
    let [usual, quick, slow] = [Soldier::default(), one(Mark::H6), limbed(Mark::B7, true)].map(first);
    assert_eq!([quick, usual, slow], [11, 12, 13], "0.17, 0.2 and 0.216 seconds, in whole ticks");
}

#[test]
fn a_held_trigger_uses_up_the_shot_waiting_for_the_end_of_a_sprint() {
    let mut run = field(Soldier::default());
    ticks(&mut run, &SPRINT, 30);
    assert!(run.sprint);
    // The carbine fires on tick 13 and would fire again on tick 18 if still held.
    ticks(&mut run, &Held { fire: true, ..SPRINT }, 17);
    assert_eq!(run.rounds(Gun::Dorset), Some(35));
    ticks(&mut run, &SPRINT, 1);
    assert_eq!(run.rounds(Gun::Dorset), Some(35), "a release fired a second shot");
    assert!(run.sprint);
}

#[test]
fn a_reload_and_a_change_of_weapon_take_as_long_as_the_hands_do() {
    let spent = |soldier: Soldier, act: fn(&mut Run)| {
        let mut run = field(soldier);
        run.shoot();
        ticks(&mut run, &Held::default(), 60);
        act(&mut run);
        let from = run.t;
        while run.action != Action::Idle {
            ticks(&mut run, &Held::default(), 1);
        }
        run.t - from
    };
    let reload: fn(&mut Run) = |run| run.command(Command::Reload);
    let equip: fn(&mut Run) = |run| run.pose(Action::Equip);
    let [usual, restless, patient] = [Soldier::default(), one(Mark::H3), one(Mark::H2)].map(|who| spent(who, reload));
    assert!((usual / restless - 1.15).abs() < 0.02 && (usual / patient - 0.9).abs() < 0.02);
    let [usual, quick] = [Soldier::default(), one(Mark::H6)].map(|who| spent(who, equip));
    assert!(usual - 0.2 < DT + 1e-9 && quick < usual - DT / 2., "{usual} {quick}");
}

#[test]
fn the_corners_are_checked_after_two_seconds_and_not_again_for_five() {
    let mut run = field(one(Mark::T4));
    let walk = Held { z: 0.4, ..Held::default() };
    let aim = Held { aim: true, ..Held::default() };
    let look = |run: &mut Run| {
        ticks(run, &aim, 1);
        let time = run.aim_time();
        ticks(run, &Held::default(), 1);
        time
    };
    ticks(&mut run, &walk, 60);
    assert_eq!(look(&mut run), 1.);
    ticks(&mut run, &walk, 121);
    assert_eq!(look(&mut run), 0.9);
    ticks(&mut run, &walk, 121);
    assert_eq!(look(&mut run), 1.);
    ticks(&mut run, &walk, 180);
    assert_eq!(look(&mut run), 0.9);
}

#[test]
fn whoever_keeps_count_is_shown_the_nearest_rounds_once_they_run_low() {
    let shown = |run: &Run| parse(&run.state_json()).unwrap().get("soldier").unwrap().get("supply").cloned();
    let low = |run: &mut Run| {
        run.load(Gun::Gatling, 18);
        run.gun = Some(Gun::Gatling);
    };
    let mut run = field(one(Mark::T6));
    assert!(shown(&run).is_none());
    low(&mut run);
    assert_eq!(shown(&run), Some(Value::Null));
    run.support.supplies = Some([3., 9.]);
    assert_eq!(shown(&run), Some(Value::Array(vec![Value::Number(3.), Value::Number(9.)])));
    let mut other = field(Soldier::default());
    low(&mut other);
    assert!(shown(&other).is_none());
}

#[test]
fn a_load_slows_a_bearer_less() {
    assert_eq!(Soldier::default().carrying(CARRY), CARRY);
    assert!((one(Mark::F2).carrying(CARRY) - (WALK - (WALK - CARRY) * 0.75)).abs() < 1e-9);
}

#[test]
fn a_climb_and_a_landing_play_their_clips_through_sooner() {
    let landed = |soldier: Soldier| {
        let mut run = field(soldier);
        ticks(&mut run, &Held::default(), 5);
        run.command(Command::Jump);
        let (mut touched, mut count) = (false, 0);
        for _ in 0..200 {
            ticks(&mut run, &Held::default(), 1);
            let resting = run.player.motion.landing.is_some();
            touched |= resting;
            count += u32::from(resting);
            if touched && !resting {
                break;
            }
        }
        assert!(touched);
        count
    };
    let [usual, drilled] = [Soldier::default(), one(Mark::Movement)].map(landed);
    assert!(drilled < usual, "{drilled} {usual}");
}

#[test]
fn the_openings_seed_and_no_practice_make_a_soldier() {
    let mut file = Profile::new_file();
    assert_eq!(Soldier::of(&file), Soldier::default());
    file.intro = Some(Intro::new(9));
    assert!(Soldier::of(&file).has(Mark::C6));
    file.practice = true;
    assert_eq!(Soldier::of(&file), Soldier::default());
}

#[test]
fn the_room_applies_worn_equipment_on_top_of_a_soldiers_conditioning() {
    let read = |hp, stamina| {
        let raw = format!(
            r#"{{"handling":"","skill":"","habit":"","conditioning":"C2","effects":[],"bionics":[],"drills":[],"protection":{{"hp":{hp},"stamina":{stamina}}}}}"#
        );
        Soldier::read(&parse(&raw).unwrap())
    };
    let siege = read(50, -12).unwrap();
    assert_eq!((siege.max_hp(), siege.max_stamina()), (145., 103.));
    let scout = read(-3, 43).unwrap();
    assert_eq!((scout.max_hp(), scout.max_stamina()), (92., 158.));
    for (hp, stamina) in [(51, 0), (0, -13), (-4, 0), (0, 44)] {
        assert!(read(hp, stamina).is_none());
    }
}
