//! A vehicle and somebody on foot on the two floors of a road's bridge, on the same course as the other vehicles.
use super::{Frame, Run, Solid, Vehicle, car, flat};
use crate::traversal::Motion;

const DECK: Solid = (8, [0., 4., 0.], [12., 1., 80.], 0.);

fn stands(run: &mut Run, [x, z]: [f64; 2], feet: f64) {
    (run.player.x, run.player.z) = (x, z);
    run.player.motion = Motion::standing(feet);
    run.player.y = feet + 1.61;
}

#[test]
fn a_hull_on_one_floor_of_a_bridge_is_nothing_to_whoever_is_on_the_other() {
    let aside = |x: f64, z: f64| Some([x + 3., z]);
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        for (hull, feet) in [(5., 0.), (0., 5.), (0., 0.), (5., 5.)] {
            let mut run = flat(&[DECK]);
            let it = Vehicle { y: hull, ..car(&run, frame, [0., 0.]) };
            run.vehicles.push(it);
            stands(&mut run, [0.3, 0.], feet);
            let meets = hull == feet;
            let said = format!("{frame:?} at {hull} and a soldier at {feet}");
            assert_eq!(run.support_from(0.3, 0., feet) > feet, meets, "{said}");
            assert_eq!(run.push_squad(&it, aside).len(), usize::from(meets), "{said}");
            assert_eq!(run.player.x == 0.3, !meets, "{said}");
        }
    }
}

#[test]
fn a_gun_on_a_bridge_is_offered_on_its_deck_and_not_under_it() {
    let mut run = flat(&[DECK]);
    run.stage.play = true;
    let it = Vehicle::new(1, Frame::Panther, None, [0., 5., 0.], 0.);
    let beside = [Frame::Panther.size()[0] + 0.8, 0.];
    for (feet, offered) in [(5., true), (0., false)] {
        stands(&mut run, beside, feet);
        assert_eq!(run.could_man(&it), offered, "from {feet} m up");
    }
}
