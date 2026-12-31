use super::*;
use crate::land::field;
use crate::operation::Operation;
use crate::sortie::Band;
use crate::vehicle::{Frame, Vehicle};

fn post(check: impl FnOnce(&mut Sortie, &mut Run)) {
    let mut land = field::land(&[]);
    let orders = Operation::read(&field::orders(1), &mut land).expect("field");
    let mut run = Run::at_title(None, crate::Options::default(), 7);
    run.deploy(land, orders);
    run.with_operation(|operation, run| {
        let Operation::Sortie(sortie) = operation else { panic!("field") };
        run.host.clear();
        sortie.camps = alloc::vec![Camp::new(Size::Post, 0., 0., 8)];
        sortie.bands = alloc::vec![Band::new([0., 0.])];
        sortie.populate(run.land.as_deref().expect("ground"));
        [run.player.x, run.player.z] = [0., 50.];
        check(sortie, run);
    });
}

#[test]
fn a_drop_in_the_middle_of_a_post_cannot_clear_it_without_a_fight() {
    post(|sortie, run| {
        run.player.z = 0.;
        for _ in 0..4 {
            sortie.t += 1.1;
            sortie.tend_camps(run, 0.);
            assert!(run.host.is_empty());
            assert!(sortie.camps[0].cleared.is_none());
            assert_eq!(sortie.camps[0].guards, 8);
        }
        run.player.z = 50.;
        sortie.t += 1.1;
        sortie.tend_camps(run, 0.);
        assert_eq!(run.host.len(), 8);
        run.host.clear();
        sortie.tend_camps(run, 0.);
        assert!(sortie.camps[0].cleared.is_some());
    });
}

#[test]
fn a_partial_post_never_discards_unadmitted_guards_or_respawns_casualties() {
    post(|sortie, run| {
        // Fill the total body limit. An idle guard does not take a pursuit slot.
        while sortie.room(run) > 1 {
            run.hatch(Kind::Husk, Rank::Minor, 160., 160., 0.);
            assert!(run.host.len() < 256);
        }
        assert_eq!(sortie.room(run), 1);
        sortie.tend_camps(run, 0.);
        assert_eq!(sortie.room(run), 0);
        run.host.clear();
        sortie.t += 1.1;
        sortie.tend_camps(run, 0.);
        assert!(sortie.camps[0].cleared.is_none());
        assert_eq!(run.host.len(), 7);
        assert_eq!(sortie.camps[0].guards, 7);
        for _ in 0..4 {
            sortie.t += 1.1;
            sortie.tend_camps(run, 0.);
            assert_eq!(run.host.len(), 7);
        }
    });
}

#[test]
fn guards_keep_space_for_the_vehicle_and_each_other() {
    post(|sortie, run| {
        // Park where the first roll would put a guard, independent of the layout seed.
        let mut preview = run.clone();
        sortie.clone().tend_camps(&mut preview, 0.);
        let first = &preview.host[0];
        run.vehicles.push(Vehicle::new(3, Frame::Panther, None, [first.x, 12., first.z], 0.));
        sortie.tend_camps(run, 0.);
        assert!(!run.host.is_empty());
        for (i, foe) in run.host.iter().enumerate() {
            assert!(run.vehicles[0].gap(foe.x, foe.z) >= 1.);
            assert!(run.host[..i].iter().all(|other| apart([foe.x, foe.z], [other.x, other.z]) >= 1.2));
        }
    });
}
