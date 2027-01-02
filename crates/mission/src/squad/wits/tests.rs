//! What AI commanders who go down with a mind learn there, what they make of each other, and that whoever goes down
//! with none is as they were.
use super::cues::cue;
use super::others::deed;
use super::{Minds, PUTS_OFF, Task, Wits, act};
use crate::armory::Loadout;
use crate::events::Input;
use crate::json::{Value, parse};
use crate::land::field;
use crate::operation::Operation;
use crate::parts::Options;
use crate::profile::Profile;
use crate::run::Run;
use crate::soldier::{Role, Soldier};
use crate::squad::Squad;
use crate::squad::company::{Commander, Manifest};
use crate::tables::{Gun, Kind};
use ::mind::{Came, GAIN, Mind, PLAIN};
use alloc::boxed::Box;
use alloc::vec::Vec;
use core::f64::consts::FRAC_PI_3;

/// A player who stands still where they landed, and AI commanders who go down with these minds, or with none.
fn company(minds: &[Option<Mind>]) -> Run {
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    let roles = [None, Some(Role::Medic), Some(Role::Scout), Some(Role::Gunner)];
    let one = |alias: &str| {
        let mut profile = Profile::new_file();
        (profile.starter, profile.alias) = (Some(Gun::Jovian), alias.into());
        Commander { profile, kit: Loadout::new(Gun::Jovian, 0, 0), options: Options::default() }
    };
    let soldier = |role: &Option<Role>| {
        let mut soldier = Soldier::default();
        soldier.role = *role;
        soldier
    };
    let all = &["Kestrel", "Marlow", "Vale", "Rook"][..=minds.len()];
    let with = |mind: &Option<Mind>| mind.clone().map(|mind| Box::new(Wits::new(mind, PLAIN)));
    let manifest = Manifest {
        commanders: all.iter().copied().map(one).collect(),
        mates: Vec::new(),
        soldiers: roles[..all.len()].iter().map(soldier).collect(),
        cargo: None,
        worlds: Default::default(),
        minds: Minds(core::array::from_fn(|pad| with(minds.get(pad.checked_sub(1)?)?))),
    };
    let mut run = Run::company(land, sortie, &manifest, 7).expect("they go down");
    run.host.clear();
    run
}

fn step(run: &mut Run, ticks: usize) {
    let idle = Input::default();
    for _ in 0..ticks {
        run.tick_company([Some(&idle), None, None, None]);
    }
}

fn squad(run: &Run) -> &Squad {
    run.squad.as_deref().expect("a squad")
}

fn mind(run: &Run, pad: usize) -> &Mind {
    &squad(run).wits[pad].as_ref().expect("a mind").mind
}

/// So many of them about a place, all awake.
fn pack(run: &mut Run, kind: Kind, [x, z]: [f64; 2], far: f64, many: usize) {
    for n in 0..many {
        let turn = n as f64 * 0.7;
        let index = run.spawn(kind, x + far * libm::sin(turn), z - far * libm::cos(turn), 0.);
        run.host[index].t = 1.;
    }
}

/// A fight where they stand, a few more coming every five seconds.
fn fight(run: &mut Run, seconds: usize) {
    for n in 0..seconds {
        if n % 5 == 0 {
            let at = squad(run).mates[0].at();
            pack(run, Kind::Skitter, at, 16., 4);
        }
        step(run, 60);
    }
}

fn good(worth: f64) -> Came {
    let mut came = [0.; 3];
    came[GAIN] = worth;
    came
}

#[test]
fn a_mind_nobody_can_read_stays_at_home_and_its_soldier_goes_without() {
    let text = Mind::default().write();
    let said = alloc::format!(
        r#"{{"soldiers":[{{}},{{"mind":"{text}","nature":"{}"}},{{"mind":"{text}"}},{{"mind":"b.?","nature":""}}]}}"#,
        PLAIN.write()
    );
    let read = Minds::read(&parse(&said).expect("JSON"));
    assert_eq!(read.0.each_ref().map(|one| one.is_some()), [false, true, true, false]);
    assert_eq!(read.0[1], read.0[2], "nobody in particular is as plain as can be");
    assert_eq!(Minds::read(&parse("{}").expect("JSON")), Minds::default());
    let mut run = company(&[None, None]);
    fight(&mut run, 10);
    assert!(squad(&run).wits.iter().all(Option::is_none) && !run.result_json().contains("\"mind\""));
}

#[test]
fn they_learn_by_what_comes_of_it_and_take_it_home() {
    let mut run = company(&[Some(Mind::default()), None, Some(Mind::default())]);
    fight(&mut run, 20);
    let said = parse(&run.result_json()).expect("a result");
    let Some(Value::Array(team)) = said.get("team") else { panic!("a team") };
    let home: Vec<Option<Mind>> = team.iter().map(|one| Mind::read(one.get("mind")?.text()?)).collect();
    assert_eq!(home.iter().map(Option::is_some).collect::<Vec<_>>(), [false, true, false, true]);
    for mind in home.iter().flatten() {
        let tried: u32 = (act::WORK..=act::SHIELD).map(|act| mind.times(act)).sum();
        assert!(tried >= 5 && mind.links().len() > 20, "{tried} things tried, {} links", mind.links().len());
    }
    assert_ne!(home[1], home[3], "each has a mind of their own");
}

/// A page plays every tick again and again, and one that comes back plays the whole mission from its start.
#[test]
fn a_run_played_again_from_anywhere_comes_to_the_same() {
    let began = || company(&[Some(Mind::default()), Some(Mind::default()), Some(Mind::default())]);
    let (mut run, mut again) = (began(), began());
    fight(&mut run, 10);
    let mut copy = run.clone();
    for run in [&mut run, &mut copy] {
        fight(run, 10);
    }
    fight(&mut again, 10);
    fight(&mut again, 10);
    assert_eq!([copy.fingerprint(), again.fingerprint()], [run.fingerprint(); 2]);
    assert_eq!(squad(&copy).wits, squad(&run).wits);
    assert_eq!(squad(&again).wits, squad(&run).wits);
    // Minds that have not learned the same are told apart.
    let mut other = run.clone();
    let wits = other.squad.as_mut().expect("a squad").wits[1].as_mut().expect("a mind");
    wits.learn(1., &[cue::CLOSE], act::PRESS, &[1., 0., 0.]);
    assert_ne!(other.fingerprint(), run.fingerprint());
}

/// A mind that has seen one thing go well and everything else go badly.
fn taught(well: u16) -> Mind {
    let mut mind = Mind::default();
    for _ in 0..12 {
        for act in act::WORK..=act::SHIELD {
            mind.see(&PLAIN, &[], act, &[if act == well { 0. } else { 1. }, 0., 0.]);
        }
    }
    mind
}

#[test]
fn what_came_of_it_before_decides_what_they_do_now() {
    for well in [act::GUARD, act::BACK, act::WORK] {
        let mut run = company(&[Some(taught(well))]);
        let at = squad(&run).mates[0].at();
        pack(&mut run, Kind::Skitter, at, 14., 5);
        step(&mut run, 40);
        let wits = squad(&run).wits[1].as_ref().expect("a mind");
        assert_eq!(wits.beat.as_ref().map(|beat| beat.act), Some(well));
    }
}

#[test]
fn nobody_who_lies_there_is_put_off_for_long_whatever_they_have_learned() {
    // Somebody lies ten metres off, in a fight with an enemy that never gets any nearer.
    let goes_after = |mind: Option<Mind>| {
        let mut run = company(&[mind, None]);
        step(&mut run, 1);
        let mates = &mut run.squad.as_mut().expect("a squad").mates;
        let [x, z] = mates[0].at();
        (mates[1].body.x, mates[1].body.z) = (x + 10., z);
        run.drop_mate(1);
        for tick in 0..60 * 20 {
            run.host.clear();
            pack(&mut run, Kind::Husk, [x, z], 24., 1);
            run.squad.as_mut().expect("a squad").hot = run.t + 1.;
            step(&mut run, 1);
            if squad(&run).helper_of(2) == Some(1) {
                return tick as f64 / 60.;
            }
        }
        f64::INFINITY
    };
    let [plain, willing, unwilling] = [None, Some(taught(act::HELP)), Some(taught(act::GUARD))].map(goes_after);
    assert!(willing < plain + 1., "after {willing:.1} s, and after {plain:.1} s with no mind of their own");
    assert!(unwilling > PUTS_OFF && unwilling < plain + PUTS_OFF + 1., "{unwilling:.1} s");
}

/// How often each of them has learned what came of something the squad settled.
fn settled(run: &Run) -> [u32; 3] {
    [1, 2, 3].map(|pad| (super::call::WORK..super::call::WORK + 4).map(|act| mind(run, pad).times(act)).sum())
}

#[test]
fn what_they_settle_together_is_learned_once_and_by_whoever_it_cost_their_life_too() {
    let mut run = company(&[Some(Mind::default()), Some(Mind::default()), Some(Mind::default())]);
    fight(&mut run, 8);
    let before = settled(&run);
    let lost = &mut run.squad.as_mut().expect("a squad").mates[1];
    (lost.body.hp, lost.out) = (0., true);
    run.host.clear();
    step(&mut run, 600);
    let after = settled(&run);
    assert!(before[0] > 0 && after == before.map(|times| times + 1), "{before:?}, then {after:?}");
}

#[test]
fn whoever_comes_to_help_is_counted_on() {
    let mut run = company(&[Some(Mind::default()), None, None]);
    step(&mut run, 1);
    run.drop_mate(0);
    step(&mut run, 60 * 15);
    assert!(squad(&run).mates[0].up(), "somebody came");
    let mut trusts = [0, 2, 3].map(|pad| squad(&run).trusts(1, pad, true));
    trusts.sort_by(f64::total_cmp);
    assert!(trusts[2] > 0.4 && trusts[2] > trusts[1] * 1.2, "one of them more than the others: {trusts:?}");
}

/// Somebody who always came and then stands by is somebody they were wrong about, and it takes more than one good deed
/// to put that right.
#[test]
fn whoever_never_failed_them_and_then_does_is_not_trusted_as_before() {
    let mut friend = Mind::default();
    for when in 0..15 {
        friend.learn(&PLAIN, when, &[cue::WHO, cue::MINE], deed::COMES, &good(1.));
    }
    let mut run = company(&[Some(friend)]);
    let before = squad(&run).trusts(1, 0, true);
    step(&mut run, 1);
    run.drop_mate(0);
    step(&mut run, 60 * 16);
    let after = squad(&run).trusts(1, 0, true);
    assert!(before > 0.9 && after < before / 2., "from {before:.2} to {after:.2}");
    let wits = run.squad.as_mut().expect("a squad").wits[1].as_mut().expect("a mind");
    wits.learn(40., &[cue::WHO, cue::MINE], deed::COMES, &good(1.));
    let now = squad(&run).trusts(1, 0, true);
    assert!(now > after && now < before - 0.1, "one good deed does not put it right: {now:.2}");
}

/// A mind that has seen somebody on one side of wherever they were sent, so often.
fn looks_for(who: u16, side: u16, times: usize) -> Mind {
    let mut mind = Mind::default();
    for _ in 0..times {
        mind.see(&PLAIN, &[who], deed::STANDS + side, &good(0.25));
    }
    mind
}

/// The side somebody takes at each of so many places the mission sends them to, one after another to the north, who
/// would like the third best. The player comes along.
fn takes(run: &mut Run, posts: usize) -> Vec<usize> {
    (1..=posts)
        .map(|n| {
            let centre = [0., 150. - 20. * n as f64];
            (run.player.x, run.player.z) = (centre[0], centre[1]);
            run.t += 10.;
            let took = run.with_squad(|squad, run| {
                let took = squad.take_post(run, 0, centre, 2. * FRAC_PI_3).expect("a side");
                run.t += 10.;
                squad.look_round(run, 0);
                took
            });
            libm::round(took.expect("a squad") / FRAC_PI_3) as usize
        })
        .collect()
}

#[test]
fn a_gap_is_left_where_somebody_stood_who_is_gone_until_nobody_looks_for_them_any_more() {
    let gap = |times: usize| {
        let took = takes(&mut company(&[Some(looks_for(cue::GONE, 2, times))]), 90);
        let gap = took.iter().take_while(|&&side| side != 2).count();
        assert!(took[gap..].iter().all(|&side| side == 2), "once closed it stays so: {took:?}");
        gap
    };
    assert_eq!(takes(&mut company(&[Some(Mind::default())]), 3), [2; 3], "nobody is missed");
    let (short, long) = (gap(4), gap(30));
    assert!((1..12).contains(&short) && (15..90).contains(&long), "{short} and {long} places");
}

#[test]
fn whoever_fell_in_this_mission_is_looked_for_where_they_stood() {
    let mut run = company(&[Some(looks_for(cue::WHO + 2, 2, 20)), None]);
    step(&mut run, 1);
    let mut alive = run.clone();
    run.drop_mate(1);
    assert_ne!(takes(&mut run, 1), [2]);
    // With them there, on another side, nobody has to leave them any room.
    let mate = &mut alive.squad.as_mut().expect("a squad").mates[1];
    (mate.body.x, mate.body.z) = (0., 124.);
    assert_eq!(takes(&mut alive, 1), [2]);
}

#[test]
fn somebody_who_is_played_learns_nothing_of_what_their_player_does() {
    let mut run = company(&[Some(Mind::default())]);
    let idle = Input::default();
    let at = squad(&run).mates[0].at();
    pack(&mut run, Kind::Skitter, at, 14., 5);
    for _ in 0..600 {
        run.tick_company([Some(&idle), Some(&idle), None, None]);
    }
    assert_eq!(mind(&run, 1), &Mind::default());
    let goal = run.with_squad(|squad, run| squad.by_choice(run, 0, Task::Work).is_some());
    step(&mut run, 600);
    assert_ne!((goal, mind(&run, 1)), (None, &Mind::default()), "and learns again once they have it back");
}

#[test]
fn how_it_ended_is_what_they_expect_of_going_down_with_the_same_people_again() {
    let mut run = company(&[Some(Mind::default()), None]);
    step(&mut run, 60);
    let exit = run.operation.as_mut().expect("a mission").exit_mut();
    exit.unlock();
    exit.call();
    for mate in &mut run.squad.as_mut().expect("a squad").mates {
        (mate.body.x, mate.body.z) = (field::EXIT[0], field::EXIT[1]);
    }
    for _ in 0..60 * 70 {
        run.host.clear();
        step(&mut run, 1);
    }
    // The player stood where they landed and was left behind.
    assert_eq!(run.ended(), Some(true));
    let home = squad(&run).mind_of(&run, 1).and_then(|text| Mind::read(&text)).expect("a mind");
    let guess = home.expect(&PLAIN, &[cue::WHO, cue::WHO + 2], deed::HOME);
    assert!(guess.worth[GAIN] > 0.2 && guess.worth[::mind::KIN] < -0.2, "{guess:?}");
}
