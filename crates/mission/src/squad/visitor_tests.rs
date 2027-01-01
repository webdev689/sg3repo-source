//! Visiting soldiers a commander cannot order: they help each other, and they get where they are going by themselves.
use super::{Kits, Run, apart};
use crate::land::{
    Land, field,
    ground::{self, Ground},
};
use crate::operation::Operation;
use crate::soldier::Role;
use crate::tick::DT;
use crate::{Command, Options};

fn step(run: &mut Run, ticks: u32) {
    for _ in 0..ticks {
        run.t += DT;
        run.tick_squad(false, DT);
    }
}

fn visitors(run: &mut Run, count: usize) {
    run.muster(&Kits { mates: field::kits(count), ..Kits::default() });
    run.host.clear();
    for (mate, role) in run.squad.as_mut().expect("team").mates.iter_mut().zip([Role::Medic, Role::Scout, Role::Gunner])
    {
        mate.soldier.role = Some(role);
    }
}

#[test]
fn a_visitor_with_no_commander_of_their_own_is_helped_up_by_the_others() {
    let mut run = Run::at_title(None, Options::default(), 1);
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    run.deploy(land, sortie);
    visitors(&mut run, 3);
    step(&mut run, 240);
    run.drop_mate(0);
    let squad = run.squad.as_ref().expect("team");
    let charges = squad.left();
    assert!(squad.mates[0].fall.is_some() && squad.mates[0].own.is_none());
    step(&mut run, 60 * 30);
    let squad = run.squad.as_ref().expect("team");
    assert!(squad.mates[0].fall.is_none(), "left lying with {} revives in hand", squad.left());
    assert_eq!(squad.left(), charges - 1);
}

#[test]
fn nobody_walks_up_onto_the_side_of_a_ramp_from_the_ground_beside_it() {
    // A ramp 2.4 m wide that stands in the open, its foot to the south.
    let solids = [(7, [0., 0., 0.], [2.4, 3.2, 5.6], 0.), (3, [0., 3., -3.8], [2.4, 0.2, 2.], 0.)];
    let open = Ground {
        west: -20,
        north: -20,
        side: 41,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 19.), (90., 19.), (180., 19.), (270., 19.)],
        solids: &solids,
    };
    use crate::conquest::tests::{deployed, land, orders};
    for (from, to) in [(-4., 4.), (4., -4.), (-2.5, 2.5)] {
        for along in [-2., 0.75, 1., 1.25, 1.375, 1.75, 2.] {
            let mut run = deployed(&mut land(5), &orders(7, 1, true));
            let mut ground = Land::read(&ground::bytes(&open)).expect("a ramp");
            ground.lead(0., 12., 1.);
            run.stand_on(ground);
            (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (to, along, 0., 1.61);
            run.muster(&Kits { mates: field::kits(1), ..Kits::default() });
            run.host.clear();
            assert!(run.squad_command(Command::HoldPosition));
            let mate = &mut run.squad.as_mut().expect("team").mates[0];
            (mate.body.x, mate.body.z, mate.body.motion.height, mate.body.y) = (from, along, 0., 1.61);
            mate.order = super::Order::Hold([to, 0., along]);
            let mut top: f64 = 0.;
            for _ in 0..60 * 12 {
                run.chart();
                step(&mut run, 1);
                top = crate::maths::max(top, run.body(1).expect("the squadmate").motion.height);
            }
            let end = run.squad.as_ref().expect("team").mates[0].at();
            assert!(top < 0.36, "{from} at {along}: {top:.2} m up the side, at {end:.2?}");
            assert!(apart(end, [to, along]) < 1.5, "{from} at {along}: still at {end:.2?}");
        }
    }
}
