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
