use super::*;
use crate::tables::{Gun, Step};
use crate::tick::DT;
use crate::{Options, Profile};

const POSTS: [(&str, [f64; 2]); 3] = [("One", [6., -112.]), ("Two", [-6., -106.]), ("Three", [30., -99.])];

fn landed() -> Run {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
    run.profile.starter = Some(Gun::Crimson);
    run.start(Step::Repair);
    run.host.clear();
    run.send_allies([0., -101.], &POSTS);
    run
}

fn act(run: &mut Run, seconds: f64) {
    for _ in 0..(seconds / DT) as u32 {
        run.t += DT;
        run.allies_act(DT);
    }
}

#[test]
fn they_step_out_one_after_another_and_reach_their_posts() {
    let mut run = landed();
    act(&mut run, 0.5);
    assert_eq!(run.allies.iter().filter(|ally| ally.t >= 0.).count(), 1);
    act(&mut run, 12.);
    for ally in &run.allies {
        let off = hypot(&[ally.x - ally.post[0], ally.z - ally.post[1]]);
        assert!(off < 0.3 && !ally.moving, "{} is {off} m from its post", ally.name);
    }
}

#[test]
fn they_shoot_the_enemy_and_the_player_gets_no_streak_for_it() {
    let mut run = landed();
    act(&mut run, 6.);
    run.probe();
    for foe in &mut run.host {
        (foe.t, foe.z) = (1., -124.);
    }
    let kills = run.kills;
    act(&mut run, 20.);
    assert!(run.host.iter().any(|foe| foe.hp <= 0.), "nobody fell");
    assert!(run.allies.iter().any(|ally| ally.fired.is_some()));
    assert_eq!((run.kills, run.chain), (kills, 0));
}

#[test]
fn they_climb_aboard_when_told_to() {
    let mut run = landed();
    act(&mut run, 12.);
    let id = run.vehicles[0].id;
    run.board_allies(id);
    act(&mut run, 12.);
    assert!(run.allies.iter().all(|ally| ally.aboard), "{:?}", run.allies);
}
