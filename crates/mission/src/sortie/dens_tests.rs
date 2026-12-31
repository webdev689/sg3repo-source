use super::{Kind, Land, Run, Sortie, apart, fits, flat};
use crate::assault::library::Move;
use crate::destruction::field::building::Blow;
use crate::land::ground::{self, Bytes, Ground};
use crate::maths::min;
use crate::operation::Operation;
use crate::sortie::Band;
use crate::tick::DT;
use crate::{Input, Options, Profile};
use core::f64::consts::PI;

const PLOT: Ground<'_> = Ground {
    west: -35,
    north: -35,
    side: 71,
    height: &|_, _| 0.,
    flags: &|_, _| 0,
    sides: &[(0., 34.), (90., 34.), (180., 34.), (270., 34.)],
    solids: &[],
};

/// A mission with no camps, one machine, and this locker, with the nest beside it.
fn sortie(land: &mut Land, locker: [i32; 6]) -> Sortie {
    let mut orders = Bytes::default();
    for word in [crate::sortie::FORM, 17, 60, 0, -30000, 25000, 0, 25000, 25000] {
        orders.whole(word);
    }
    for word in [0, 1, 0, 12000, 12000, 0, 1, 9, 1].into_iter().chain(locker) {
        orders.whole(word);
    }
    let sortie = Sortie::read(&orders.0, land).expect("sortie");
    assert_eq!(sortie.quarters.dens.len(), 1);
    assert_eq!(sortie.reserved(), 1);
    sortie
}

fn house() -> (Land, Sortie) {
    // The first hit removes the locker. The next one takes the landing and its floor.
    let plot = Ground {
        solids: &[
            (7, [0., 0., 0.], [2.4, 3.2, 5.6], 0.),
            (3, [2., 3., -4.8], [12., 0.2, 4.], 0.),
            (3, [2.3, 3.2, -6.1], [1.2, 2., 0.8], 0.),
            (3, [-3., 0., -4.8], [0.4, 3., 0.4], 0.),
        ],
        ..PLOT
    };
    let map = ground::built(&plot, &[(0, &[3, 3, 1, 7], [12, 1, 0])]);
    let mut land = Land::read(&map).expect("furnished landing");
    let sortie = sortie(&mut land, [2300, -4350, 0, 3200, 1, 2]);
    (land, sortie)
}

#[test]
fn a_nest_on_the_ground_floor_holds_nobody_up_and_its_ground_is_open_once_it_falls() {
    let plot = Ground { solids: &[(3, [2.3, 0., -6.1], [1.2, 2., 0.8], 0.)], ..PLOT };
    let mut land = Land::read(&ground::bytes(&plot)).expect("a locker in a yard");
    let sortie = sortie(&mut land, [2300, -4350, 0, 0, 0, 0]);
    let [x, _, z] = sortie.quarters.dens[0].at;
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1);
    run.deploy(land, Operation::Sortie(sortie));
    let open = |run: &Run| run.land.as_ref().expect("a yard").reaches(x, z);
    assert!(!open(&run), "the ways lead through it");
    // One husk at a time, sent past the nest at a soldier who stands still.
    let sent = |run: &mut Run, turn: f64| {
        let (sin, cos) = (libm::sin(turn), libm::cos(turn));
        run.host.retain(|foe| foe.kind == Kind::Nest);
        let at = run.spawn(Kind::Husk, x - sin * 2.6, z - cos * 2.6, 0.);
        let id = run.host[at].id;
        run.player.hp = 100.;
        let mut least = f64::INFINITY;
        for _ in 0..900 {
            (run.player.x, run.player.z) = (x + sin * 4., z + cos * 4.);
            run.host.retain(|foe| foe.kind == Kind::Nest || foe.id == id);
            run.tick(&Input::default());
            let Some(foe) = run.host.iter().find(|foe| foe.id == id) else { break };
            least = min(least, apart([foe.x, foe.z], [x, z]));
            if run.player.hp < 100. {
                return Some(least);
            }
        }
        None
    };
    // From all round it, but for where the locker stands.
    for turn in (0..12).filter(|&step| step != 2).map(|step| f64::from(step) * PI / 6.) {
        assert!(sent(&mut run, turn).is_some(), "it stands at the nest, sent at {turn}");
    }
    run.host.iter_mut().find(|foe| foe.kind == Kind::Nest).expect("the nest").hp = 0.;
    run.tick(&Input::default());
    assert!(open(&run), "no way leads over the ground it stood on");
    let least = sent(&mut run, 0.).expect("it gets there");
    assert!(least < 0.5, "it goes round where the nest was, {least} m off");
}

#[test]
fn an_unalerted_keeper_descends_and_returns_to_the_locker() {
    let (land, sortie) = house();
    let den = sortie.quarters.dens[0].clone();
    assert!(fits(&land, den.room.at, 0.4) && !fits(&land, den.at, 0.2));
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1);
    run.deploy(land, Operation::Sortie(sortie));
    let mut down = false;
    for _ in 0..2400 {
        run.t += DT;
        run.tick_operation(DT);
        run.pursue(DT);
        let guard = run
            .host
            .iter()
            .find(|foe| foe.kind != Kind::Nest && foe.roam.is_some_and(|roam| roam.band == 0))
            .expect("resident keeper");
        let here = [guard.x, guard.z];
        down |= guard.lift < 0.1 && apart(here, flat(den.lower)) < 0.6;
        if down && guard.lift > 3.1 && apart(here, flat(den.room.at)) < 0.6 {
            return;
        }
    }
    panic!("no indoor circuit, reached the ground landing: {down}");
}

#[test]
fn a_wounded_nest_sleeps_hatches_and_loses_its_floor() {
    let (land, mut sortie) = house();
    let den = sortie.quarters.dens[0].clone();
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1);
    run.stand_on(land);
    (run.player.x, run.player.z) = (0., 10.);
    sortie.tend_dens(&mut run, DT);
    sortie.tend_bands(&mut run);
    let nest = run.host.iter_mut().find(|foe| foe.kind == Kind::Nest).expect("awake nest");
    assert_eq!(nest.lift, den.at[1]);
    nest.hp *= 0.5;
    run.player.x = 200.;
    sortie.t = 1.;
    sortie.tend_dens(&mut run, DT);
    assert!(!sortie.quarters.dens[0].awake && run.host.is_empty());
    run.player.x = 0.;
    sortie.t = 2.;
    sortie.tend_dens(&mut run, DT);
    sortie.tend_bands(&mut run);
    let nest = run.host.iter().find(|foe| foe.kind == Kind::Nest).expect("woken nest");
    assert_eq!(nest.hp, nest.full * 0.5);
    let keeper = run.host.iter_mut().find(|foe| foe.kind != Kind::Nest).expect("returned guard");
    [keeper.x, keeper.lift, keeper.z] = den.lower;
    sortie.bands[0].sent = true;
    sortie.t = 3.;
    sortie.tend_dens(&mut run, sortie.rules().hatch + DT);
    assert!(run.host.iter().any(|foe| foe.kind != Kind::Nest && foe.lift == den.room.at[1]));
    for (time, alive) in [(4., true), (5., false)] {
        let field = &mut run.land.as_mut().expect("house").field;
        assert_eq!(field.batter(den.at, Blow::of(6, 1., 2.), time).len(), 1);
        sortie.t = time;
        sortie.tend_dens(&mut run, DT);
        assert_eq!(run.host.iter().any(|foe| foe.kind == Kind::Nest), alive);
        assert_eq!(run.land.as_ref().expect("house").standing(den.body), alive);
    }
}

fn occupied_house() -> (Run, Sortie) {
    let (land, mut sortie) = house();
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1);
    run.stand_on(land);
    (run.player.x, run.player.z) = (0., 10.);
    sortie.tend_dens(&mut run, DT);
    sortie.tend_bands(&mut run);
    (run, sortie)
}

#[test]
fn the_last_tick_before_sleep_keeps_the_wounded_husk_and_drops_the_dead_guard() {
    let (mut run, mut sortie) = occupied_house();
    let lower = sortie.quarters.dens[0].lower;
    let keeper = run.host.iter_mut().find(|foe| foe.kind == Kind::Skitter).expect("keeper");
    [keeper.x, keeper.lift, keeper.z] = lower;
    sortie.bands[0].sent = true;
    sortie.t = 1.;
    sortie.tend_dens(&mut run, sortie.rules().hatch + DT);
    sortie.tend_bands(&mut run);
    assert_eq!(sortie.bands[0].count, 2);
    sortie.bands[0].sent = false;
    run.host.iter_mut().find(|foe| foe.kind == Kind::Skitter).expect("keeper").hp = 0.;
    run.host.iter_mut().find(|foe| foe.kind == Kind::Husk).expect("husk").hp = 0.75;
    run.player.x = 200.;
    sortie.t = 2.;
    sortie.tend_dens(&mut run, DT);
    assert!(run.host.is_empty());
    run.player.x = 0.;
    sortie.t = 3.;
    sortie.tend_dens(&mut run, DT);
    assert_eq!(run.host.iter().find(|foe| foe.kind == Kind::Husk).expect("same species").hp, 0.75);
    assert!(sortie.quarters.dens[0].waiting.is_empty());
    assert!(!run.host.iter().any(|foe| foe.kind == Kind::Skitter));
}

#[test]
fn the_hatch_checks_the_occupied_floor_and_cannot_release_after_the_hunt() {
    let (mut run, mut sortie) = occupied_house();
    let den = &sortie.quarters.dens[0];
    let [x, y, z] = den.room.at;
    let keeper = run.host.iter_mut().find(|foe| foe.kind == Kind::Skitter).expect("keeper");
    [keeper.x, keeper.lift, keeper.z] = den.lower;
    [run.player.x, run.player.motion.height, run.player.z] = [x, y, z];
    sortie.bands[0].sent = true;
    sortie.t = 1.;
    sortie.tend_dens(&mut run, sortie.rules().hatch + DT);
    assert_eq!(run.host.len(), 2, "no spawn on the soldier");
    run.player.motion.height = 0.;
    sortie.bands[0].sent = false;
    sortie.t = 2.;
    sortie.tend_dens(&mut run, DT);
    assert_eq!(run.host.len(), 2, "the threat has passed");
    sortie.bands[0].sent = true;
    sortie.t = 3.;
    sortie.tend_dens(&mut run, sortie.rules().hatch + DT);
    assert_eq!(run.host.iter().find(|foe| foe.kind == Kind::Husk).expect("clear floor").lift, y);
}

#[test]
fn a_wall_hides_a_still_soldier_and_steps_behind_it_only_prompt_a_search() {
    let (mut run, mut sortie) = occupied_house();
    let guard = run.host.iter().find(|foe| foe.kind == Kind::Skitter).expect("keeper");
    let mut roam = super::Roam::new(0);
    [run.player.x, run.player.y, run.player.z] = [guard.x, guard.lift + 1.61, -6.95];
    run.player.motion.height = guard.lift;
    sortie.observe(&run, guard, roam.band);
    sortie.lead(&run, guard, &mut roam);
    assert!(!sortie.bands[0].wary(sortie.t));
    run.player.vx = 1.;
    sortie.t += 0.25;
    sortie.observe(&run, guard, roam.band);
    let lead = sortie.lead(&run, guard, &mut roam);
    assert!(matches!(lead, super::Lead::Inspect(_)));
    assert!(!sortie.bands[0].hunts(sortie.t));
}

#[test]
fn last_seen_recall_uses_the_soldiers_landing_after_the_guard_descends() {
    let (mut run, mut sortie) = occupied_house();
    let den = &sortie.quarters.dens[0];
    let (at, lower) = (den.room.at, den.lower);
    let mut guard = run.host.iter().find(|foe| foe.kind == Kind::Skitter).expect("keeper").clone();
    let mut roam = super::Roam::new(0);
    [run.player.x, run.player.motion.height, run.player.z] = at;
    run.player.y = at[1] + 1.61;
    guard.x -= 1.1;
    sortie.observe(&run, &guard, roam.band);
    assert_eq!(sortie.lead(&run, &guard, &mut roam), super::Lead::Hunt);
    [guard.x, guard.lift, guard.z] = lower;
    run.player.x = 100.;
    sortie.t = 5.;
    let super::Lead::Inspect(target) = sortie.lead(&run, &guard, &mut roam) else {
        panic!("lost the report");
    };
    assert_eq!(flat(target), flat(at));
    assert!((target[1] - at[1]).abs() < 0.01);
}

#[test]
fn a_patrol_reveals_a_real_clutch_once_and_destroying_it_delays_the_next_breach() {
    let (land, mut sortie) = house();
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1);
    run.stand_on(land);
    sortie.trace_room(&mut run, false, false);
    assert!(sortie.quarters.trace.is_none());
    sortie.trace_room(&mut run, true, false);
    assert_eq!(sortie.quarters.trace.expect("marked").id, 0);
    (run.player.x, run.player.z) = (0., 10.);
    sortie.tend_dens(&mut run, DT);
    sortie.trace_room(&mut run, false, false);
    assert_eq!(sortie.quarters.trace.expect("warning").due, Some(sortie.t + 5.));
    sortie.t += 5.;
    sortie.trace_room(&mut run, false, false);
    assert!(sortie.quarters.trace.expect("hatch").hatched);
    let waiting = sortie.quarters.dens[0].waiting.len();
    assert!(waiting > 0);
    sortie.trace_room(&mut run, true, false);
    assert_eq!(sortie.quarters.dens[0].waiting.len(), waiting);
    sortie.quarters.dens[0].health = 0.;
    sortie.wait = 0.;
    sortie.trace_room(&mut run, true, false);
    assert_eq!(sortie.wait, 30.);
    sortie.wait = 2.;
    sortie.trace_room(&mut run, true, false);
    assert_eq!(sortie.wait, 2.);
}

#[test]
fn a_nest_hurries_a_hatchling_only_while_its_band_hunts() {
    let mut land = Land::read(&ground::bytes(&PLOT)).expect("a yard");
    let sortie = sortie(&mut land, [2300, -4350, 0, 0, 0, 0]);
    let [x, _, z] = sortie.quarters.dens[0].at;
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1);
    run.deploy(land, Operation::Sortie(sortie));
    (run.player.x, run.player.z) = (x, z + 1.2);
    run.tick(&Input::default());
    let k = run.host.iter().position(|foe| foe.kind == Kind::Nest).expect("an awake nest");
    let mut nest = run.host.remove(k);
    nest.t = 4.;
    let hatches = |run: &Run| {
        (100..612).any(|id| {
            let mut trial = nest.clone();
            trial.id = id;
            run.special(&mut trial) && trial.intent.cast.is_some_and(|cast| cast.action == Move::Hatch)
        })
    };
    assert!(!hatches(&run), "it has noticed nobody");
    run.with_operation(|operation, _| {
        let Operation::Sortie(sortie) = operation else { panic!("a sortie") };
        sortie.bands[0] = Band::called([x, z], sortie.t);
    });
    assert!(hatches(&run));
}
