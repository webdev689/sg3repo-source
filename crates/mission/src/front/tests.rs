//! Drive the ordinary orders reader, terrain, soldier inputs and operation clock together.
use super::*;
use crate::Input;
use crate::conquest::tests::deployed;
use crate::events::Held;
use crate::land::ground::{self, Ground};
use crate::tick::DT;

fn map() -> Land {
    Land::read(&ground::bytes(&Ground {
        west: -225,
        north: -225,
        side: 451,
        height: &|_, _| 4.,
        flags: &|_, _| 0,
        sides: &[(0., 219.), (90., 219.), (180., 219.), (270., 219.)],
        solids: &[],
    }))
    .expect("open ground")
}
fn words(values: &[i32]) -> Vec<u8> {
    values.iter().flat_map(|n| n.to_le_bytes()).collect()
}
fn orders(hold: bool, level: i32, region: Option<i32>) -> Vec<u8> {
    let mut order = if hold {
        words(&[1, 17, 100, level, 0, 170000, 0, 0, 0, 0, -156000, 2, 0, -58000, 0, 0, 0, 58000, 3141593, 0, 0])
    } else {
        words(&[2, 17, 100, level, 0, 170000, 0, 0, -156000, 1, 2, 0, -68000, 1, 0, -68000, 1, 0, 62000, 0, 0, 0])
    };
    if let Some(region) = region {
        order.extend(words(&[0x4652_4e54, region, 1, 4, -96000, -30000, 75000, -95000, 90000, 64000, -90000, 74000]));
    }
    order
}

fn play(hold: bool, level: i32, region: i32) -> Run {
    let mut run = deployed(&mut map(), &orders(hold, level, Some(region)));
    ticks(&mut run, 1.);
    run
}
fn ticks(run: &mut Run, seconds: f64) {
    for _ in 0..(seconds / DT) as usize {
        run.tick(&Input { held: Held::default(), look: None, acts: Vec::new() });
        let _ = run.drain();
    }
}
fn front(run: &Run) -> &Front {
    run.front.as_ref().expect("garrison")
}
fn stand(run: &mut Run, [x, z]: Point) {
    run.reset_player(z, x);
    run.player.motion.height = run.grade(x, z);
    run.player.y += run.player.motion.height;
}
#[test]
fn legacy_order_and_invalid_extensions() {
    let mut land = map();
    assert!(deployed(&mut land, &orders(false, 1, None)).front.is_none());
    for parts in [
        &[0][..],
        &[0x4652_4e54, 5, 1, 0],
        &[0x4652_4e54, 2, -1, 0],
        &[0x4652_4e54, 0, 1, 5],
        &[0x4652_4e54, 0, 1, 1, 1],
        &[0x4652_4e54, 1, 1, 1, i32::MAX, 0],
    ] {
        assert!(Survey::read(&mut Reader(&words(parts)), 9).is_none());
    }
}
#[test]
fn regional_strength_and_guardian_are_bounded() {
    let held = play(false, 2, 0);
    let lost = play(false, 2, 3);
    assert_eq!(front(&held).base_count(), 4);
    assert!(front(&held).line().count() > front(&lost).line().count());
    assert!(front(&held).line().all(|soldier| soldier.rifle.is_some_and(|gun| gun.faction == front(&held).ours)));
    for (level, region, count) in [(1, 4, 0), (2, 4, 1), (4, 1, 0)] {
        let run = play(false, level, region);
        assert_eq!(run.host.iter().filter(|soldier| soldier.kind == Kind::Bulwark).count(), count);
    }
}
#[test]
fn a_remote_attack_still_happens_while_the_landing_is_quiet() {
    let mut run = play(false, 1, 1);
    let hp = run.player.hp;
    ticks(&mut run, 1.);
    assert!(front(&run).quiet());
    assert_eq!(front(&run).patrol_scale(), 0.);
    assert!(run.host.iter().any(threat));
    assert!(run.host.iter().all(|foe| run.near(foe.x, foe.z) > 70.));
    ticks(&mut run, 9.);
    assert!(
        front(&run).line().any(|soldier| soldier.rifle.is_some_and(|rifle| rifle.fired.is_some()))
            || front(&run).blue_losses > 0
    );
    assert_eq!(run.kills, 0);
    assert_eq!(run.player.hp, hp);
    run.front.as_mut().expect("deployed fixture").noise(95.);
    ticks(&mut run, 0.4);
    assert!(!front(&run).quiet());
    assert!(front(&run).patrol_scale() > 0.);
    ticks(&mut run, 78.);
    assert!(front(&run).quiet());
    assert_eq!(front(&run).deployment, 3);
    assert!(run.vehicles.iter().filter(|car| car.fielded && car.running).count() >= 2);
}
#[test]
fn rescue_requires_a_second_press_and_a_living_escort() {
    let mut run = play(false, 1, 1);
    let survivor = front(&run).sites[1].at;
    stand(&mut run, survivor);
    assert!(run.work_front(true, 2.1));
    assert_eq!(front(&run).sites[1].task, Task::Escort);
    assert!(run.work_front(true, 2.1));
    assert_eq!(front(&run).sites[1].state, State::Open);
    run.work_front(false, DT);
    assert!(run.work_front(true, 1.3));
    assert_eq!(front(&run).sites[1].state, State::Moving);
    let exit = front(&run).exit;
    stand(&mut run, exit);
    ticks(&mut run, 3.);
    assert_eq!(front(&run).sites[1].state, State::Moving);
    let mut line = run.front.take().expect("deployed fixture");
    let id = line.sites[1].actor.expect("deployed fixture");
    line.strike_line(&mut run, id, 1000.);
    run.front = Some(line);
    ticks(&mut run, 0.5);
    assert_eq!(front(&run).sites[1].state, State::Lost);
    let intel = front(&run).sites.iter().find(|site| site.task == Task::Intel).expect("deployed fixture").at;
    stand(&mut run, intel);
    run.work_front(false, DT);
    assert!(run.work_front(true, 1.1));
    assert_eq!(front(&run).held(), 1);
    assert_eq!(run.operation.as_ref().expect("deployed fixture").exit().phase, Exit::Locked);
}
#[test]
fn defense_preparation_and_extraction_recall_use_the_same_survivors() {
    let mut run = play(true, 2, 0);
    assert!(front(&run).quiet());
    assert!(run.host.is_empty());
    let post = front(&run).sites[0].at;
    stand(&mut run, post);
    ticks(&mut run, 9.);
    assert_eq!(front(&run).sites[0].state, State::Held);
    assert_eq!(front(&run).arrival_force(), -1);
    assert_eq!(run.operation.as_ref().expect("deployed fixture").exit().phase, Exit::Locked);
    run.operation.as_mut().expect("deployed fixture").exit_mut().call();
    ticks(&mut run, 0.5);
    let line = front(&run);
    assert_eq!(line.pulse.name(), "evac");
    assert!(line.details.iter().filter(|detail| detail.home == 0).all(|detail| detail.route == line.base_count()));
}

#[test]
fn distant_armour_does_not_spend_the_squads_respite() {
    let mut run = play(false, 2, 0);
    // Inject between the tick reset and the band update, when vehicles post their sounds.
    for _ in 0..3 {
        run.works.noises.push(([-96., 4., -30.], 95.));
        run.tick_operation(DT);
        ticks(&mut run, 0.5);
    }
    assert!(front(&run).quiet());
    run.works.noises.push(([run.player.x, 4., run.player.z], 95.));
    run.tick_operation(DT);
    ticks(&mut run, 0.4);
    assert!(!front(&run).quiet());
}

#[test]
fn the_stabilised_soldier_walks_the_route_and_holds_the_transmitter() {
    let mut run = play(false, 1, 0);
    let start = front(&run).sites[1].at;
    let exit = front(&run).exit;
    stand(&mut run, start);
    assert!(run.work_front(true, 2.1));
    run.work_front(false, DT);
    assert!(run.work_front(true, 1.3));
    let id = front(&run).sites[1].actor;
    let mut previous = start;
    for _ in 0..100 {
        let survivor = front(&run).line().find(|actor| Some(actor.id) == id).expect("escort alive");
        let at = here(survivor);
        assert!(gap(at, previous) < 3., "escort skipped a section of the road");
        previous = at;
        stand(&mut run, [at[0] + 1., at[1] + 1.]);
        ticks(&mut run, 0.5);
        if front(&run).sites[1].state == State::Held {
            break;
        }
    }
    assert!(gap(previous, exit) < 10.);
    assert_eq!(front(&run).sites[1].state, State::Held);
    assert_eq!(run.operation.as_ref().expect("open mission").exit().phase, Exit::Locked);
}

#[test]
fn cover_repairs_the_original_hull_and_keeps_the_primary_locked() {
    let mut run = play(false, 1, 2);
    let site = front(&run).sites.iter().find(|site| site.hull.is_some()).expect("stranded crew");
    let id = site.hull.expect("hull id");
    let car = *run.vehicle(id).expect("standing vehicle");
    assert!(!car.running);
    stand(&mut run, [car.x + 5.5, car.z]);
    ticks(&mut run, 4.);
    let progress = front(&run).sites.iter().find(|site| site.hull == Some(id)).expect("same crew").progress;
    assert!((0.4..0.65).contains(&progress), "repair progress {progress}");
    ticks(&mut run, 5.);
    assert!(run.vehicle(id).is_some_and(|hull| hull.running && hull.hp > car.hp));
    assert!(front(&run).sites.iter().any(|site| site.hull == Some(id) && site.state == State::Held));
    assert_eq!(run.operation.as_ref().expect("open mission").exit().phase, Exit::Locked);
}
