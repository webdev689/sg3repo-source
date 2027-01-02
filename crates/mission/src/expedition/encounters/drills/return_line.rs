use super::*;
use crate::expedition::Use;
#[test]
fn single_switch_arrests_growth_and_keeps_the_exit_available() {
    let (mut job, mut run) = court(1, &[]);
    job.incident.panel = Some([0., -20.]);
    job.incident.isolated = true;
    job.incident.copied = true;
    // This powered court starts with both passages open and has no door solids.
    job.incident.intake = true;
    job.shortcut = true;
    job.advance(&mut run);
    job.t += 65.;
    run.player.x = job.relay[0];
    run.player.z = job.relay[1];
    let lane = [job.relay[0] + 5., job.relay[1] + 5.];
    assert!(job.footing(lane, 4.).0 < 3.9);
    assert_eq!(job.offers(&run), Some(Use::Drain(0)));
    for _ in 0..120 {
        job.work(&mut run, true, 1. / 60.);
    }
    assert_eq!(job.offers(&run), Some(Use::Drain(0)));
    for _ in 0..360 {
        job.work(&mut run, true, 1. / 60.);
    }
    assert_eq!(job.offers(&run), None);
    job.t += 7.;
    assert_eq!(job.footing(lane, 4.).0, 4.);
    run.player.x = 0.;
    assert_eq!(job.offers(&run), Some(Use::Call));
}
#[test]
fn a_second_press_alone_cannot_fake_help() {
    use crate::profile::Profile;
    use crate::squad::{Commander, Manifest};
    use crate::worlds::Worlds;
    let (mut job, mut field) = court(1, &[]);
    let commander = |alias: &str| {
        let mut profile = Profile::new_file();
        profile.alias = alias.into();
        profile.starter = Some(Gun::Jovian);
        Commander { profile, options: Options::default(), kit: Loadout::new(Gun::Jovian, 0, 0) }
    };
    let manifest = Manifest {
        cargo: None,
        commanders: vec![commander("Kestrel"), commander("Marlow")],
        mates: Vec::new(),
        soldiers: Vec::new(),
        worlds: Worlds::default(),
        minds: Default::default(),
    };
    let mut run =
        Run::company(*field.land.take().unwrap(), Operation::Expedition(Box::new(job.clone())), &manifest, 7).unwrap();
    job.incident.panel = Some([0., -20.]);
    job.incident.copied = true;
    // This powered court starts with both passages open and has no door solids.
    job.incident.intake = true;
    job.shortcut = true;
    job.advance(&mut run);
    run.player.x = job.relay[0];
    run.player.z = job.relay[1];
    job.hands[1].work(true, || Some((Use::Drain(1), 6.)), 0.5);
    assert!(!job.coupled(0, 0, &run));
    job.release = run.squadmates().next().unwrap().0;
    // A lost connection leaves the soldier holding the relay, but nobody at their switch.
    let mut absent = run.clone();
    absent.tick_company([Some(&crate::Input::default()), None, None, None]);
    let post = absent.squadmates().next().unwrap().0;
    assert_eq!(absent.at_station(post, 3., None), Some("mate"));
    assert_eq!(absent.at_station(post, 3., Some(1)), None);
    // A held command from a different seat must not borrow the operator’s position.
    job.hands[1] = Hands::empty();
    job.hands[2].work(true, || Some((Use::Drain(1), 6.)), 0.5);
    assert!(!job.coupled(0, 0, &run));
    job.hands[1].work(true, || Some((Use::Drain(1), 6.)), 0.5);
    assert!(job.coupled(0, 0, &run));
    assert!(!job.coupled(1, 0, &run));
    job.release_hands([true, false, false, false]);
    assert!(!job.coupled(0, 0, &run));
    job.hands[1].work(true, || Some((Use::Drain(1), 6.)), 0.5);
    for _ in 0..95 {
        job.work(&mut run, true, 1. / 60.);
    }
    assert_eq!(job.offers(&run), None);
}

#[test]
fn relay_needs_a_defender_on_its_deck_with_a_clear_path() {
    let (mut job, mut run) = court(1, &[(0, [25., DECK, 2.], [8., 3.5, 0.5], 0.)]);
    job.powered = false;
    job.next = 30.;
    job.charge = Some(12.);
    run.player.x = 25.;
    run.player.z = 4.;
    job.tick(&mut run, 0.5);
    assert_eq!(job.charge, Some(12.));
    run.player.z = 0.;
    run.player.motion.height = DECK + 3.;
    job.tick(&mut run, 0.5);
    assert_eq!(job.charge, Some(12.));
    run.player.motion.height = DECK;
    job.tick(&mut run, 0.5);
    assert_eq!(job.charge, Some(11.5));
}

#[test]
fn return_growth_and_the_register_spill_stay_below_the_walkway() {
    let (mut job, mut run) = court(1, &[]);
    job.incident.panel = Some([0., -20.]);
    job.incident.copied = true;
    job.shortcut = true;
    job.incident.intake = true;
    job.advance(&mut run);
    job.t += 20.;
    run.player.x = job.roll[0] + 5.;
    run.player.z = job.roll[1] + 5.;
    run.player.motion.height = DECK;
    assert!(job.deck_footing(&run, 4.).0 < 3.);
    run.player.motion.height += 2.;
    assert_eq!(job.deck_footing(&run, 4.), (4., [0.; 2]));
}
