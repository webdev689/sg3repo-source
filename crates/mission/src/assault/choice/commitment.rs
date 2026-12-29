//! Reaching the selector alone does not guarantee that a move gets a legal path,
//! a readable warning and room to escape. Exercise those gates on actual ground.
use super::*;
use crate::faction::Rifle;
use crate::flicker::Flicker;
use crate::land::Land;
use crate::land::ground::{self, Ground, Solid};
use crate::parts::Status;
use crate::traversal::Motion;
use crate::{Options, Profile, Run};

fn floor(solids: &[Solid]) -> Run {
    let map = ground::bytes(&Ground {
        west: -30,
        north: -30,
        side: 61,
        height: &|_, _| 2.,
        flags: &|_, _| 2,
        sides: &[(0., 29.), (90., 29.), (180., 29.), (270., 29.)],
        solids,
    });
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 46);
    let mut land = Land::read(&map).unwrap();
    land.lead(0., 0., 2.);
    run.stand_on(land);
    run.stage.outside = true;
    run.stage.combat = true;
    run.stage.play = true;
    run.stage.stand_down = false;
    run.stage.strafe = false;
    run.host.clear();
    run.t = 8.;
    run.player =
        Player { x: 0., z: 1., y: 3.6, hp: 100., vx: 0., vz: 0., yaw: 0., motion: Motion::standing(2.), ..run.player };
    run
}

fn actor(run: &mut Run, kind: Kind) -> Enemy {
    let index = run.spawn(kind, 0., 0., 0.);
    let mut foe = run.host.remove(index);
    foe.t = 4.;
    foe.round = 1;
    foe.cool = 0.;
    foe
}

/// Each trial starts from the same state with a different decision number. No
/// forced moves, grants of ammunition or bypasses of a path or escape check.
fn reaches(run: &Run, foe: &Enemy, actions: &[Move]) {
    let mut left = actions.to_vec();
    for attempt in 0..512 {
        let mut trial = foe.clone();
        trial.intent.attempt = attempt;
        if run.special(&mut trial) {
            let cast = trial.intent.cast.as_ref().unwrap();
            assert_eq!(cast.born, run.t);
            assert_eq!(cast.beat, 0);
            assert_eq!(trial.status, Status::Attack);
            left.retain(|&action| action != cast.action);
            if left.is_empty() {
                return;
            }
        }
    }
    panic!("could not commit {left:?} at {} m", run.player.z);
}

#[test]
fn a_horde_can_commit_short_and_long_attacks_without_changing_the_target() {
    let mut run = floor(&[]);
    let skitter = actor(&mut run, Kind::Skitter);
    reaches(&run, &skitter, &[Rake, Latch]);
    let mut husk = actor(&mut run, Kind::Husk);
    husk.hp = 1.;
    reaches(&run, &husk, &[Flurry, Grab, Slam, Desperation]);
    let mut flicker = actor(&mut run, Kind::Husk);
    flicker.flicker = Some(Flicker::new(11, false));
    reaches(&run, &flicker, &[Discharge]);
    let nest = actor(&mut run, Kind::Nest);
    reaches(&run, &nest, &[Hatch, Whip, Rupture]);
    run.player.z = 5.;
    reaches(&run, &husk, &[Charge]);
    run.player.yaw = core::f64::consts::PI;
    reaches(&run, &skitter, &[Pounce, Ambush]);
    run.player.z = 12.;
    reaches(&run, &flicker, &[Pulse, Sweep, Eruption, FlankShot]);
}

#[test]
fn each_guardian_can_reach_its_specials_in_a_room_with_a_side_wall() {
    let mut run = floor(&[(0, [6.8, 2., 4.], [0.6, 7., 12.], 0.)]);
    let mut boss = actor(&mut run, Kind::Bulwark);
    run.player.z = 3.8;
    reaches(&run, &boss, &[Throw, Stomp, Debris]);
    run.player.z = 7.;
    boss.form = 1;
    reaches(&run, &boss, &[ChainRush, WallRebound, Execution]);
    boss.form = 2;
    let corpse = run.spawn(Kind::Husk, 0.5, 7., 0.);
    run.host[corpse].status = Status::Death;
    run.host[corpse].down_at = Some(run.t - 1.);
    run.host[corpse].hp = 0.;
    run.host[corpse].age = 1.;
    reaches(&run, &boss, &[Detonate, Tendril, Corruption]);
    boss.form = 3;
    run.spawn(Kind::Skitter, -4., 3., 0.);
    reaches(&run, &boss, &[Guard, Order, Barrage]);
}

#[test]
fn a_loaded_section_can_commit_each_drill_with_a_clear_lane() {
    let mut run = floor(&[]);
    let mut guard = actor(&mut run, Kind::Soldier);
    run.enlist(Class::Heavy, Rank::Minor, -4., 2., 0.);
    run.player.z = 12.;
    reaches(&run, &guard, &[Roll, Advance, Flank, Grenade, Salvo]);
    for (faction, action) in [(Gun::Crimson, Photon), (Gun::Jovian, Torrent), (Gun::Saturnian, Lance)] {
        guard.rifle.as_mut().unwrap().faction = faction;
        reaches(&run, &guard, &[action]);
    }
    guard.rifle = Some(Rifle::new(guard.id, Class::Heavy));
    reaches(&run, &guard, &[Suppress, Brace]);
    run.player.z = 1.8;
    reaches(&run, &guard, &[Bash]);
    guard.rifle = Some(Rifle::new(guard.id, Class::Scout));
    run.player.z = 10.;
    run.player.vx = 3.;
    reaches(&run, &guard, &[Relocate, Mark, Predict, Trap]);
}

#[test]
fn a_heavy_can_commit_a_breach_at_the_panel_between_two_soldiers() {
    let mut run = floor(&[(1, [0., 2., 2.6], [3.2, 2.1, 0.3], 0.)]);
    let mut guard = actor(&mut run, Kind::Soldier);
    guard.rifle = Some(Rifle::new(guard.id, Class::Heavy));
    run.player.z = 5.;
    reaches(&run, &guard, &[Breach]);
}

#[test]
fn a_skitter_fits_below_its_vent_but_a_ravager_cannot_rush_under_a_low_beam() {
    let mut run = floor(&[(0, [0., 6.6, 0.], [8., 0.3, 8.], 0.)]);
    let mut skitter = actor(&mut run, Kind::Skitter);
    let drop = crate::foes::spoor::drop_from(&run, [0., 0.]).unwrap();
    skitter.lift += drop - skitter.size();
    run.player.z = 5.;
    assert!(run.vent_ambush(&mut skitter));
    assert_eq!(skitter.intent.cast.as_ref().unwrap().action, Ambush);

    let mut run = floor(&[(0, [0., 4.25, 4.], [12., 0.3, 1.], 0.)]);
    let mut boss = actor(&mut run, Kind::Bulwark);
    boss.form = 1;
    run.player.z = 8.;
    let target = super::super::sole(&run.player);
    assert!(run.route_end(super::super::feet(&boss), target, 0.36).is_some());
    for action in [ChainRush, Execution] {
        let mut cast = super::super::Cast::base(&boss, action, run.t, 0, target);
        assert!(!run.chart_assault(&boss, &mut cast, run.player));
    }
}
