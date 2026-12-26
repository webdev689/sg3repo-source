//! Thirty seconds at the trigger on a cold gun, then individual hits on flesh and armour.
use super::{Arms, DT, Frame, Roam, Run, Vehicle, car, flat, hunted};
use crate::squad::Cause;
use crate::tables::Kind;

fn armed(run: &Run, arms: Arms, at: [f64; 2]) -> Vehicle {
    let frame = match arms {
        Arms::Roof | Arms::Rack => Frame::Panther,
        Arms::Machine => Frame::Mastiff,
        Arms::Autocannon | Arms::Cannon | Arms::Launcher => Frame::Meerkat,
    };
    let mut mine = car(run, frame, at);
    mine.roam = Some(Roam::new(arms, 0));
    mine
}

#[test]
fn a_hot_gun_locks_then_allows_another_burst() {
    for (arms, first, total) in [
        (Arms::Roof, 15, 98),
        (Arms::Autocannon, 71, 143),
        (Arms::Cannon, 0, 15),
        (Arms::Launcher, 33, 44),
        (Arms::Machine, 47, 171),
    ] {
        let mut run = flat(&[]);
        let mine = armed(&run, arms, [0., 0.]);
        run.vehicles.push(mine);
        let (mut locked, mut last) = (0, 0);
        for _ in 0..1800 {
            run.t += DT;
            run.vehicles[0].cycle(DT);
            if let Some(fired) = run.pull(mine.id)
                && fired.turret.locked
            {
                assert!(fired.turret.spent > last + 1, "{arms:?} jammed after a single round");
                last = fired.turret.spent;
                if locked == 0 {
                    locked = last;
                }
            }
        }
        assert_eq!((locked, run.vehicles[0].turret.spent), (first, total), "{arms:?}");
    }
}

/// Fire one round at the target's near face and let it land.
fn hit(run: &mut Run, arms: Arms, near: f64) {
    let mut mine = armed(run, arms, [2., 24.]);
    for _ in 0..90 {
        mine.lay([2., 1.2, near], DT);
    }
    run.vehicles.push(mine);
    let fired = run.pull(mine.id).expect("one cold shot");
    run.shell(&fired);
    for _ in 0..120 {
        run.t += DT;
        run.fly_rounds(DT);
    }
}

#[test]
fn only_the_two_explosives_ignore_a_closed_tanks_plate() {
    for (arms, body, hull) in
        [(Arms::Machine, 1.5, 0.8), (Arms::Autocannon, 2.2, 2.), (Arms::Cannon, 14., 90.), (Arms::Launcher, 7., 28.)]
    {
        let mut run = flat(&[]);
        let foe = run.spawn(Kind::Husk, 2., 0., 0.);
        (run.host[foe].hp, run.host[foe].full, run.host[foe].t) = (100., 100., 1.);
        hit(&mut run, arms, 0.);
        let harm = 100. - run.host[foe].hp;
        assert!((harm - body).abs() < 1e-9, "{arms:?} took {harm} of the husk");

        let (mut run, id) = hunted(Frame::Meerkat);
        run.car(id).expect("tank").plate = 0.25;
        hit(&mut run, arms, Frame::Meerkat.size()[2]);
        let harm = Frame::Meerkat.hull() - run.vehicle(id).expect("tank").hp;
        // Blasts begin just outside the armour and lose a little to distance.
        assert!((hull * 0.97..=hull + 1e-9).contains(&harm), "{arms:?} took {harm} of the tank");
    }
}

#[test]
fn the_covered_ring_protects_the_supply_crew() {
    for (arms, loss) in [(Arms::Roof, 60.), (Arms::Rack, 52.)] {
        let mut run = flat(&[]);
        let mine = armed(&run, arms, [0., 0.]);
        run.vehicles.push(mine);
        run.stage.play = true;
        (run.player.x, run.player.z, run.player.motion.height) = (-2., 0., mine.y);
        for _ in 0..26 {
            run.t += DT;
            run.work_door(true, DT);
        }
        assert!(run.riding());
        run.hull_takes(Cause::Claws, [0., -1.], 100.);
        assert!((mine.hp - run.vehicles[0].hp - loss).abs() < 1e-9, "{arms:?}");
    }
}
