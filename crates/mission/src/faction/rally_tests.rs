//! Exercise rally demand through actual rifleman decisions.
use crate::tables::{Kind, Step};
use crate::{Options, Profile, Run};

#[test]
fn only_an_obstructed_rally_keeps_the_yard_field_awake() {
    let mut run = Run::new(Profile::new_file(), None, Options { assist: false, steady: false, story: false }, 1847);
    run.start(Step::Pad);
    run.host.clear();
    run.player.x = -43.;
    run.player.z = -89.1;
    run.spawn(Kind::Soldier, 25., -126., 0.);
    let mut guided = 0;
    let dt = 1. / 60.;
    for _ in 0..900 {
        run.t += dt;
        let foe = &run.host[0];
        let before = run.route_direction(foe.x, foe.z);
        let asked = run.yard_route_until;
        run.pursue(dt);
        let foe = &run.host[0];
        if run.yard_route_until > asked
            && let Some((dx, dz)) = before
            && (dx, dz) != (0., 0.)
            && foe.rifle.expect("rifle").course == [dx, dz]
        {
            guided += 1;
        }
        if crate::maths::hypot(&[foe.x, foe.z + 101.]) < 1.2 {
            break;
        }
    }
    assert!(guided > 0, "the rifleman must actually steer using a settled direction");
    let foe = &run.host[0];
    assert!(crate::maths::hypot(&[foe.x, foe.z + 101.]) < 1.2);
    for _ in 0..36 {
        run.t += dt;
        run.pursue(dt);
    }
    assert!(run.routing.is_none(), "the unobstructed rifleman must release the field");
}
