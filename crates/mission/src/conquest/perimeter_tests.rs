//! A crewed vehicle is driven after the soldiers have moved. Use the hull at the end of this tick.
use super::*;

#[test]
fn a_field_panther_can_return_on_the_last_tick() {
    let (mut run, id) = with(Frame::Panther, Side::Ours, 30.);
    manned(&mut run, id);
    assert!(crew(&run, id).gear.is_some());
    let z = 394.04;
    let y = run.soil(0., z);
    let hull = run.car(id).expect("the Panther");
    (hull.x, hull.y, hull.z, hull.yaw) = (0., y, z, 0.);
    hull.motion.speed = 10.;
    run.service.beyond = 10 * rules::TICK_HZ - 1;
    ticks(&mut run, 1, Held { z: 1., ..Held::default() });
    assert!(car(&run, id).z < 394.);
    assert_eq!(run.service.beyond, 0);
    assert!(run.gunner.is_some() && !run.fallen() && !run.dead);
}

#[test]
fn field_vehicles_cross_the_line_but_stop_at_buildings_and_the_end_of_the_terrain() {
    let (mut run, id) = range(Frame::Panther, true);
    manned(&mut run, id);
    quiet(&mut run, 5., Held { z: 1., ..Held::default() });
    let stopped = car(&run, id);
    assert!(stopped.z > 158. && stopped.z < 162., "stopped at {}", stopped.z);
    assert!(crew(&run, id).gear.expect("detached running gear").condition.sides[0] > 0.);
    let reverse = Held { z: -1., ..Held::default() };
    for _ in 0..31 {
        quiet(&mut run, 1., reverse);
        if run.service.beyond > 0 {
            break;
        }
    }
    quiet(&mut run, 2., reverse);
    let edge = car(&run, id);
    assert!(edge.z > 354. && edge.z + edge.frame.size()[2] <= 360.4, "edge at {}", edge.z);
    assert!(run.service.beyond > 0 && run.gunner.is_some());
}
