//! Which soldier whoever looks for one finds.
use super::*;
use crate::Options;
use crate::land::ground;
use crate::operation::Operation;

#[allow(dead_code, reason = "the squad's other tests use the rest of it")]
#[path = "../../tests/common/field.rs"]
mod field;

#[test]
fn the_nearest_on_their_feet_is_found_the_first_of_two_as_near_and_the_player_where_nobody_stands() {
    let mut run = Run::at_title(None, Options::default(), 1);
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    run.deploy(land, sortie);
    run.muster(&Kits { mates: field::kits(2), ..Kits::default() });
    (run.player.x, run.player.z) = (10., 0.);
    for (mate, x) in run.squad.as_mut().expect("a squad").mates.iter_mut().zip([-10., 10.]) {
        (mate.body.x, mate.body.z) = (x, 0.);
    }
    // Who is found from between them: 0 is the player, and the squadmates come after.
    let found = |run: &Run| {
        let (found, squad) = (run.soldier_by([0.; 2]), run.squad.as_ref().expect("a squad"));
        let mut everyone = core::iter::once(&run.player).chain(squad.mates.iter().map(|mate| &mate.body));
        everyone.position(|body| core::ptr::eq(body, found)).expect("one of them")
    };
    assert_eq!(found(&run), 0);
    run.player.x = 10.01;
    assert_eq!(found(&run), 1);
    run.drop_mate(0);
    assert_eq!(found(&run), 2);
    run.drop_mate(1);
    assert_eq!(found(&run), 0);
    run.dead = true;
    assert_eq!(found(&run), 0);
}

#[test]
fn a_guest_rifle_trace_is_visual_but_the_ai_taking_over_can_still_wake_a_patrol() {
    use crate::profile::Profile;
    use crate::tables::Gun;
    use crate::worlds::Worlds;
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    let mut profile = Profile::new_file();
    profile.starter = Some(Gun::Jovian);
    let kit = Loadout::new(Gun::Jovian, 0, 0);
    let manifest = Manifest {
        commanders: ["Kestrel", "Marlow"]
            .into_iter()
            .map(|alias| {
                let mut profile = profile.clone();
                profile.alias = alias.into();
                Commander { profile, kit, options: Options::default() }
            })
            .collect(),
        mates: Vec::new(),
        soldiers: Vec::new(),
        cargo: None,
        worlds: Worlds::default(),
    };
    let mut run = Run::company(land, sortie, &manifest, 7).expect("two commanders");
    let idle = crate::Input { held: crate::events::Held::default(), look: None, acts: Vec::new() };
    run.tick_company([Some(&idle), Some(&idle), None, None]);
    let trace =
        |born| Some(Trace { x: 3., y: 1., z: 8., born, beam: false, kind: Gun::Jovian, impact: false, organic: false });
    run.squad.as_mut().expect("squad").mates[0].trace = trace(run.t);
    assert_eq!(run.mates_shots().count(), 0);
    run.tick_company([Some(&idle), None, None, None]);
    run.squad.as_mut().expect("squad").mates[0].trace = trace(run.t);
    assert_eq!(run.mates_shots().count(), 1);
}

fn guardian(solids: &[ground::Solid]) -> Run {
    let mut run = Run::at_title(None, Options::default(), 19);
    let mut land = field::land(solids);
    let mission = Operation::read(&field::orders(1), &mut land).unwrap();
    run.deploy(land, mission);
    run.muster(&Kits { mates: field::kits(1), ..Kits::default() });
    let mate = &mut run.squad.as_mut().unwrap().mates[0];
    mate.body = run.player;
    mate.order = Order::Hold(mate.at());
    run.player.x = 5.;
    run.host.clear();
    run.hatch_guardian(3, 0., 138., 0.);
    run.host[0].appearance = 1.;
    run.host[0].t = 1.;
    run
}

#[test]
fn a_squadmate_takes_the_visible_shoulder_and_holds_fire_when_both_are_covered() {
    let mark = |run: &Run| run.squad.as_ref().unwrap().mark(run, 0, &run.host[0]);
    let mut run = guardian(&[(0, [-1., 12., 141.], [1.8, 5., 0.4], 0.)]);
    let (point, part) = mark(&run).unwrap();
    assert_eq!(part, Some(1));
    assert!(point[0] > 0.);
    run.host[0].mask = 2;
    run.host[0].parts[1] = 0.;
    assert_eq!(mark(&run), None);
    run.host[0].mask = 3;
    run.host[0].parts[0] = 0.;
    assert_eq!(mark(&run).unwrap().1, Some(2));
}

#[test]
fn a_squadmate_breaks_both_shoulders_before_hitting_the_core_and_never_skips_a_meter() {
    let mut run = guardian(&[]);
    let mut previous = run.host[0].hp;
    for _ in 0..18_000 {
        run.t += crate::tick::DT;
        run.lead_squad(false, crate::tick::DT);
        let foe = &run.host[0];
        assert_eq!(foe.hp, foe.parts.iter().sum::<f64>());
        assert!(foe.hp <= previous);
        if foe.mask & 3 != 3 {
            assert_eq!(foe.parts[2], 54.);
        }
        previous = foe.hp;
        if foe.hp == 0. {
            assert_eq!(foe.wounds.len(), 2);
            return;
        }
        run.drain();
    }
    panic!("the rifle never finished the stationary guardian, parts {:?}", run.host[0].parts);
}
