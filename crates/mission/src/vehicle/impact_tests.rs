//! A head-on stop compared with a side hit. Use the same ground, contact normal and knock as a mission.
use super::{AHEAD, DT, Frame, Ground, Knock, car, flat};

#[test]
fn hitting_steel_uses_the_hulls_normal_speed_and_names_it_in_the_event() {
    for (frame, rebound) in [(Frame::Panther, 0.96), (Frame::Meerkat, 0.35)] {
        let mut run = flat(&[(0, [0., 0., -10.], [20., 4., 1.], 0.)]);
        let mut hull = car(&run, frame, [0., 0.]);
        hull.motion.speed = 10.;
        run.vehicles.push(hull);
        for _ in 0..85 {
            run.roams(hull.id, AHEAD, false, DT);
            if run.events.iter().any(|event| {
                matches!(
                    event, crate::events::Event::Ordnance { what:"bump", vehicle:Some(id), .. } if *id == hull.id
                )
            }) {
                break;
            }
        }
        let stopped = run.vehicle(hull.id).expect("the vehicle");
        assert!(stopped.motion.speed <= 0. && stopped.motion.speed > -rebound, "{stopped:?}");
        assert!(stopped.motion.rates[0] < 0.);
        assert!(run.events.iter().any(|event| matches!(
            event, crate::events::Event::Ordnance { what:"bump", vehicle:Some(id), .. } if *id == hull.id
        )));
    }
}

#[test]
fn a_glancing_hit_keeps_the_slide_and_loads_the_struck_side() {
    for frame in [Frame::Panther, Frame::Meerkat] {
        let run = flat(&[(0, [5., 0., 0.], [1., 4., 28.], 0.)]);
        let mut hull = car(&run, frame, [4.49 - frame.size()[0], 0.]);
        hull.motion.speed = 8.;
        hull.motion.slip = 5.;
        let knock = hull.step(AHEAD, false, &Ground::about(&run, &hull), DT / 2.);
        assert!(matches!(knock, Some(Knock::Struck { .. })), "{knock:?}");
        assert!(hull.motion.speed > 7.5 && hull.motion.slip.abs() < 0.24, "{:?}", hull.motion);
        let [pitch, roll] = hull.motion.rates;
        assert!(roll < -0.12 && pitch.abs() < roll.abs() * 0.25, "{pitch} / {roll}");
    }
}
