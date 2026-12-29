//! The weapons and the pack brought down to a mission, against the figures of the trial pages the owner approved:
//! how each is taken, what it fires and how long that lasts, and what fills it again.
mod common;

use common::deployed::{LEVEL, at, creature, deployed, state};
use common::{IDLE, Rig, ticks};
use mission::json::Value;
use mission::ordnance::{FLAMETHROWER, LOBBER, PACK};
use mission::parts::Action;
use mission::support::{BOOST, GATLING};
use mission::tables::{Gun, Kind};
use mission::traversal::Travel;
use mission::{Act, Command, Held};

const FIRE: Held = Held { fire: true, ..IDLE };

fn heavy(rig: &Rig, key: &str) -> Option<f64> {
    state(rig).get("heavy")?.get(key)?.number()
}
fn hold(rig: &mut Rig, held: Held, seconds: f64) {
    for _ in 0..ticks(seconds) {
        rig.tick(held);
    }
}
/// Calls a piece, walks to where it landed and takes it.
fn take(rig: &mut Rig, piece: u32) {
    rig.act(&Act::Call { piece });
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    hold(rig, IDLE, 1.39 + 0.35 + 1.5);
    let landed = rig.run.works.landed.first().copied().expect("a link brought it");
    assert_eq!(landed.piece, piece);
    (rig.run.player.x, rig.run.player.z) = (landed.at[0], landed.at[1] + 1.);
    rig.command(Command::Use);
    assert_eq!(rig.run.works.landed.len(), 1, "not before the link has drawn it");
    hold(rig, IDLE, 0.15);
    rig.command(Command::Use);
    assert_eq!(rig.run.works.landed.len(), 0);
    (rig.run.player.x, rig.run.player.z) = (0., 40.);
    hold(rig, IDLE, 0.4);
    assert_eq!(rig.run.action, Action::Idle);
}
fn health(rig: &Rig, id: u32) -> f64 {
    rig.run.host.iter().find(|foe| foe.id == id).map_or(0., |foe| foe.hp)
}

#[test]
fn the_jump_pack_requires_a_pickup_every_deployment_and_cannot_stack_with_refills() {
    let mut rig = deployed(&[], [BOOST, GATLING, 2, 5]);
    let double_jump = |rig: &mut Rig| {
        rig.command(Command::Jump);
        rig.ticks(8, IDLE);
        rig.command(Command::Jump);
        rig.tick(IDLE);
        let kind = rig.run.player.motion.kind;
        hold(rig, IDLE, 1.5);
        kind
    };
    assert_eq!(double_jump(&mut rig), Travel::Jump);
    rig.act(&Act::Call { piece: PACK });
    assert_eq!(rig.run.support.selected, 0);
    assert!(rig.run.available_support()[3]);
    take(&mut rig, BOOST);
    assert!(!rig.run.available_support()[3]);
    assert!(rig.run.cooldowns()[3] > 410.);
    assert_eq!(rig.log.count("packOn"), 1);
    assert!(rig.log.saves.is_empty());
    assert_eq!(double_jump(&mut rig), Travel::Boost);
    // The other commander has brought a refill pack. Taking it gives up the booster immediately.
    let at = [rig.run.player.x, rig.run.player.z];
    rig.run.works.landed.push(mission::ordnance::Landed { piece: PACK, rank: 1, at, born: 0. });
    rig.command(Command::Use);
    assert_eq!(heavy(&rig, "pack"), Some(4.));
    assert!(state(&rig).get("profile").unwrap().get("boostPack").is_none());
    hold(&mut rig, IDLE, 3.);
    assert_eq!(double_jump(&mut rig), Travel::Jump);
    rig.command(Command::SelectBoost);
    assert_eq!(rig.run.support.selected, 0);
    rig.run.t += 420.;
    assert!(rig.run.available_support()[3]);
    take(&mut rig, BOOST);
    assert_eq!(heavy(&rig, "pack"), None);
    assert_eq!(double_jump(&mut rig), Travel::Boost);
    let mut land = common::field::land(&[]);
    let op = mission::operation::Operation::read(&common::field::orders(1), &mut land).expect("a sortie");
    rig.run.deploy(land, op);
    assert!(state(&rig).get("profile").unwrap().get("boostPack").is_none());
    assert_eq!(rig.run.cooldowns()[3], 0.);
    assert!(rig.run.available_support()[3]);
    assert_eq!(double_jump(&mut rig), Travel::Jump);
}

#[test]
fn a_called_gatling_drops_a_husk_in_three_rounds() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, GATLING]);
    take(&mut rig, GATLING);
    let husk = creature(&mut rig, Kind::Husk, 0., 28.);
    rig.run.player.pitch = -0.05;
    for left in [3.25, 1.5, 0.] {
        rig.tick(FIRE);
        assert_eq!(health(&rig, husk), left);
        hold(&mut rig, IDLE, 0.15);
    }
    assert_eq!(rig.run.rounds(Gun::Gatling), Some(69));
}

#[test]
fn the_gatling_spins_down_once_when_it_is_let_go_and_not_into_a_reload() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, GATLING]);
    take(&mut rig, GATLING);
    hold(&mut rig, FIRE, 0.6);
    assert_eq!((rig.log.count("gatling"), rig.log.count("gatlingCoast")), (5, 0), "it still turns");
    hold(&mut rig, IDLE, 1.);
    assert_eq!(rig.log.count("gatlingCoast"), 1);
    rig.until(12., FIRE, |run| run.action == Action::Reload);
    hold(&mut rig, IDLE, 3.);
    assert_eq!((rig.log.count("reloadGatling"), rig.log.count("gatlingCoast")), (1, 1));
    assert_eq!(rig.log.count("magout"), 0, "one recording from the first touch to the lock");
}

#[test]
fn a_spent_gatling_clicks_once_per_pull() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, GATLING]);
    take(&mut rig, GATLING);
    hold(&mut rig, FIRE, 36.);
    assert_eq!(rig.log.count("gatling"), 3 * 72);
    assert_eq!(rig.log.count("reloadGatling"), 2);
    assert_eq!(rig.log.count("dryClick"), 1);
    rig.tick(IDLE);
    hold(&mut rig, FIRE, 1.);
    assert_eq!(rig.log.count("dryClick"), 2);
}

#[test]
fn a_short_jet_pays_for_every_drop_even_after_release() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, GATLING]);
    take(&mut rig, FLAMETHROWER);
    // Fire up into open air so that every drop is still in flight as pressure falls away.
    rig.run.player.pitch = 0.42;
    hold(&mut rig, FIRE, 0.2);
    let released = rig.run.rounds(Gun::Flamethrower).expect("a tank");
    hold(&mut rig, IDLE, 0.35);
    let left = rig.run.rounds(Gun::Flamethrower).expect("a tank");
    assert!(left < released && released < 352);
    assert_eq!(heavy(&rig, "press"), Some(0.));
    let snapshot = state(&rig);
    let Some(Value::Array(drops)) = snapshot.get("fire").and_then(|fire| fire.get("globs")) else {
        panic!("fuel in flight");
    };
    assert_eq!(drops.len(), (352 - left) as usize);
}

#[test]
fn the_direct_jet_drops_a_close_husk_in_just_over_a_second() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, GATLING]);
    take(&mut rig, FLAMETHROWER);
    let husk = creature(&mut rig, Kind::Husk, 0., 37.);
    rig.run.player.pitch = -0.09;
    hold(&mut rig, FIRE, 0.85);
    assert!(health(&rig, husk) > 0.);
    hold(&mut rig, FIRE, 0.3);
    assert_eq!(health(&rig, husk), 0.);
}

#[test]
fn a_tank_burns_for_eight_seconds_and_a_spare_takes_its_place() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, FLAMETHROWER);
    assert_eq!((rig.run.gun, rig.run.rounds(Gun::Flamethrower)), (Some(Gun::Flamethrower), Some(352)));
    assert_eq!(heavy(&rig, "spares"), Some(2.));
    let begun = rig.run.t;
    while rig.run.rounds(Gun::Flamethrower) != Some(0) {
        rig.tick(FIRE);
    }
    let burned = rig.run.t - begun;
    assert!((8. ..9.5).contains(&burned), "a tank lasted {burned}");
    // Held through, the trigger changes the tank, and that takes the Gatling's own 2.72 seconds.
    while rig.run.action != Action::Reload {
        rig.tick(FIRE);
    }
    hold(&mut rig, IDLE, 1.88);
    assert_eq!(rig.run.rounds(Gun::Flamethrower), Some(0));
    hold(&mut rig, IDLE, 0.08);
    assert_eq!((rig.run.rounds(Gun::Flamethrower), heavy(&rig, "spares")), (Some(352), Some(1.)));
    assert_eq!(rig.run.action, Action::Reload);
    hold(&mut rig, IDLE, 0.8);
    assert_eq!(rig.run.action, Action::Idle);
}

#[test]
fn a_change_cut_short_leaves_the_weapon_empty() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, LOBBER);
    hold(&mut rig, FIRE, 0.1);
    hold(&mut rig, IDLE, 0.6);
    assert_eq!(rig.run.rounds(Gun::Lobber), Some(5));
    rig.command(Command::Reload);
    hold(&mut rig, IDLE, 1.);
    assert_eq!(rig.run.rounds(Gun::Lobber), Some(5));
    hold(&mut rig, IDLE, 0.2);
    assert_eq!((rig.run.rounds(Gun::Lobber), heavy(&rig, "spares")), (Some(0), Some(2.)));
    rig.command(Command::Primary);
    rig.tick(IDLE);
    assert_ne!(rig.run.gun, Some(Gun::Lobber));
    hold(&mut rig, IDLE, 3.);
    assert_eq!((rig.run.rounds(Gun::Lobber), heavy(&rig, "spares")), (Some(0), Some(2.)));
}

#[test]
fn only_the_pack_fills_the_spares_and_it_does_so_four_times() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 2]);
    take(&mut rig, LOBBER);
    rig.command(Command::Refill);
    assert_eq!(rig.run.action, Action::Idle, "no pack is worn");
    take(&mut rig, PACK);
    assert_eq!((heavy(&rig, "pack"), rig.run.gun), (Some(4.), Some(Gun::Lobber)));
    rig.command(Command::Refill);
    assert_eq!((rig.run.action, heavy(&rig, "pack")), (Action::Idle, Some(4.)), "the spares are full");
    for left in [3., 2., 1., 0.] {
        // Two drums go, and part of a third.
        for _ in 0..2 {
            hold(&mut rig, FIRE, 0.1);
            hold(&mut rig, IDLE, 0.6);
            rig.command(Command::Reload);
            hold(&mut rig, IDLE, 2.8);
        }
        assert_eq!(heavy(&rig, "spares"), Some(0.));
        rig.command(Command::Reload);
        hold(&mut rig, FIRE, 0.1);
        rig.command(Command::Refill);
        assert_eq!(rig.run.action, Action::Fire, "not while the drum turns");
        hold(&mut rig, IDLE, 0.6);
        rig.command(Command::Refill);
        hold(&mut rig, IDLE, 1.2);
        assert_eq!((rig.run.action, heavy(&rig, "spares")), (Action::Fill, Some(0.)));
        hold(&mut rig, IDLE, 0.4);
        assert_eq!((heavy(&rig, "spares"), heavy(&rig, "pack")), (Some(2.), Some(left)));
    }
    hold(&mut rig, FIRE, 0.1);
    hold(&mut rig, IDLE, 0.6);
    rig.command(Command::Reload);
    hold(&mut rig, IDLE, 2.8);
    rig.command(Command::Refill);
    assert_eq!(rig.run.action, Action::Idle, "the pack is empty");
}

#[test]
fn a_supply_crate_has_nothing_for_an_ordnance_weapon() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 2]);
    take(&mut rig, LOBBER);
    hold(&mut rig, FIRE, 0.1);
    hold(&mut rig, IDLE, 0.6);
    rig.run.support.supplies = Some([0., 39.]);
    rig.command(Command::Use);
    assert_eq!(rig.run.support.supplies, None);
    assert_eq!(rig.run.note.as_ref().map(|note| note.text.as_str()), Some("Ammo crates don't fit the Lobber."));
    assert_eq!((rig.run.rounds(Gun::Lobber), heavy(&rig, "spares")), (Some(5), Some(2.)));
}

#[test]
fn a_held_trigger_uses_both_spare_drums() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, GATLING]);
    take(&mut rig, LOBBER);
    for left in [1., 0.] {
        rig.until(5., FIRE, |run| run.rounds(Gun::Lobber) == Some(0));
        rig.until(3., FIRE, |run| run.rounds(Gun::Lobber) == Some(6));
        assert_eq!(heavy(&rig, "spares"), Some(left));
    }
}

#[test]
fn half_a_drum_on_target_breaks_a_nest() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, GATLING]);
    take(&mut rig, LOBBER);
    let nest = creature(&mut rig, Kind::Nest, 0., 27.);
    for left in [16., 8., 0.] {
        rig.tick(FIRE);
        hold(&mut rig, IDLE, 0.65);
        assert_eq!(health(&rig, nest), left);
    }
    assert_eq!(rig.run.rounds(Gun::Lobber), Some(3));
}

#[test]
fn a_grenade_goes_off_on_the_first_thing_it_meets_once_it_has_armed() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, LOBBER);
    let near = creature(&mut rig, Kind::Husk, 0., 12.);
    let beside = creature(&mut rig, Kind::Skitter, 2.2, 12.);
    let far = creature(&mut rig, Kind::Husk, 6., 12.);
    rig.run.player.pitch = 0.12;
    hold(&mut rig, FIRE, 0.1);
    for _ in 0..ticks(2.) {
        rig.tick(IDLE);
        if !at(&rig, "lob").is_empty() {
            break;
        }
    }
    let [([_, _, z], _)] = at(&rig, "lob")[..] else { panic!("one blast") };
    assert!((12. ..14.4).contains(&z), "it went off at {z}");
    assert_eq!((health(&rig, near), health(&rig, beside)), (0., 0.));
    assert_eq!(health(&rig, far), 5.);
}

#[test]
fn set_to_bounce_it_waits_for_its_fuse() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, LOBBER);
    rig.command(Command::Fuse);
    rig.run.player.pitch = -0.2;
    hold(&mut rig, FIRE, 0.1);
    hold(&mut rig, IDLE, 3.);
    let (struck, burst) = (at(&rig, "lobBounce")[0].1, at(&rig, "lob")[0].1);
    assert!((burst - struck - 1.48).abs() < 0.03, "it went off {} after it struck", burst - struck);
}

#[test]
fn too_near_to_arm_it_thumps_and_drops() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, LOBBER);
    let husk = creature(&mut rig, Kind::Husk, 0., 36.5);
    hold(&mut rig, FIRE, 0.15);
    assert_eq!((at(&rig, "lobThump").len(), at(&rig, "lob").len()), (1, 0));
    assert_eq!(health(&rig, husk), 3.);
}

#[test]
fn its_blast_hurts_the_player_by_how_near_it_is_and_does_not_kill_from_full_health() {
    // It comes back off a wall and lies a metre and a half behind the player.
    let wall = (0, [0., LEVEL, 37.], [6., 4., 0.4], 0.);
    let mut rig = deployed(&[wall], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, LOBBER);
    rig.command(Command::Fuse);
    rig.run.player.pitch = -0.6;
    let whole = rig.run.player.hp;
    hold(&mut rig, FIRE, 0.1);
    rig.run.player.z = 43.5;
    hold(&mut rig, IDLE, 2.);
    let lost = whole - rig.run.player.hp;
    assert!((15. ..=45.).contains(&lost), "it took {lost}");
}

#[test]
fn the_bead_shows_where_the_grenade_comes_down() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, LOBBER);
    rig.run.player.pitch = -0.02;
    rig.tick(IDLE);
    let ahead = state(&rig).get("ahead").expect("a bead").clone();
    let bead = ["x", "z"].map(|key| ahead.get(key).and_then(Value::number).expect("a place"));
    hold(&mut rig, FIRE, 0.1);
    hold(&mut rig, IDLE, 2.);
    let [x, _, z] = at(&rig, "lob")[0].0;
    assert!(libm::hypot(x - bead[0], z - bead[1]) < 0.7, "it came down at {x} {z}, not {bead:?}");
}

#[test]
fn the_fuel_burns_what_it_reaches_about_twenty_metres_off() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, FLAMETHROWER);
    let near = creature(&mut rig, Kind::Husk, 0., 28.);
    let far = creature(&mut rig, Kind::Husk, 0., 8.);
    hold(&mut rig, FIRE, 1.5);
    assert_eq!(health(&rig, far), 5.);
    hold(&mut rig, IDLE, 5.);
    assert_eq!(health(&rig, near), 0.);
}

#[test]
fn fuel_underfoot_sets_the_player_alight_and_they_burn_on_a_little_after() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, FLAMETHROWER);
    let alight = |rig: &Rig| state(rig).get("fire").and_then(|fire| fire.get("alight")?.number()).unwrap_or(0.);
    rig.run.player.pitch = -1.35;
    while alight(&rig) < 0.5 {
        rig.tick(FIRE);
    }
    let start = rig.run.player.hp;
    // The last of the pressure goes well away from their feet.
    (rig.run.player.x, rig.run.player.z, rig.run.player.pitch) = (12., 40., 0.3);
    let left = alight(&rig);
    hold(&mut rig, IDLE, 1.6 + 0.3);
    assert!(alight(&rig) <= 0.);
    let lost = start - rig.run.player.hp;
    // What the fuel itself had done is told a quarter of a second late.
    assert!((left * 9. ..left * 9. + 6.).contains(&lost), "burned {lost} in {left}");
}
#[test]
fn a_weapon_taken_replaces_the_one_carried_and_keeps_the_pack() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, PACK);
    take(&mut rig, FLAMETHROWER);
    take(&mut rig, 1);
    assert_eq!(rig.run.gun, Some(Gun::Gatling));
    assert_eq!((rig.run.rounds(Gun::Flamethrower), rig.run.rounds(Gun::Gatling)), (None, Some(72)));
    assert_eq!((heavy(&rig, "pack"), heavy(&rig, "spares")), (Some(4.), Some(2.)));
}

#[test]
fn two_runs_given_the_same_keys_stay_alike() {
    let play = || {
        let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 1]);
        take(&mut rig, FLAMETHROWER);
        for x in [-2., 0., 2.] {
            creature(&mut rig, Kind::Husk, x, 26.);
        }
        hold(&mut rig, FIRE, 1.);
        take(&mut rig, LOBBER);
        hold(&mut rig, FIRE, 1.4);
        (rig.run.state_json(), rig.run.fingerprint())
    };
    assert_eq!(play(), play());
}

#[test]
fn a_direct_hit_breaks_cover_and_open_ground_is_left_with_a_hole() {
    let crate_at = (1, [0., LEVEL, 30.], [1.2, 1.2, 1.2], 0.);
    let mut rig = deployed(&[crate_at], [FLAMETHROWER, LOBBER, PACK, 1]);
    take(&mut rig, LOBBER);
    rig.run.player.pitch = -0.08;
    hold(&mut rig, FIRE, 0.1);
    hold(&mut rig, IDLE, 1.);
    assert!(rig.run.state_json().contains(r#""parts":[{"id":0,"hp":0,"#));
    rig.run.player.yaw = 0.4;
    rig.run.player.pitch = -0.1;
    hold(&mut rig, FIRE, 0.1);
    hold(&mut rig, IDLE, 1.);
    let [x, _, z] = at(&rig, "lob")[1].0;
    assert!(rig.run.crater_depth(x, z) > 0.4);
}

#[test]
fn a_full_belt_reloads_an_empty_drum_without_wasting_a_charge() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, GATLING]);
    take(&mut rig, LOBBER);
    take(&mut rig, PACK);
    hold(&mut rig, FIRE, 0.1);
    hold(&mut rig, IDLE, 0.6);
    rig.command(Command::Reload);
    hold(&mut rig, IDLE, 1.2);
    rig.command(Command::Primary);
    hold(&mut rig, IDLE, 3.);
    rig.command(Command::Secondary);
    hold(&mut rig, IDLE, 3.);
    assert_eq!((rig.run.rounds(Gun::Lobber), heavy(&rig, "spares")), (Some(0), Some(2.)));
    rig.command(Command::Refill);
    assert_eq!(rig.run.action, Action::Reload);
    hold(&mut rig, IDLE, 3.);
    assert_eq!(
        (rig.run.rounds(Gun::Lobber), heavy(&rig, "spares"), heavy(&rig, "pack")),
        (Some(6), Some(1.), Some(4.))
    );
}

#[test]
fn one_charge_never_multiplies_with_the_size_of_the_belt() {
    for (weapon, pack, charges) in [(1, 4, 6.), (4, 1, 4.), (4, 4, 6.)] {
        let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, GATLING]);
        rig.run.support.calls.ranks[LOBBER as usize - 1] = weapon;
        rig.run.support.calls.ranks[PACK as usize - 1] = pack;
        take(&mut rig, LOBBER);
        take(&mut rig, PACK);
        for _ in 0..if weapon == 1 { 2 } else { 4 } {
            hold(&mut rig, FIRE, 0.1);
            hold(&mut rig, IDLE, 0.6);
            rig.command(Command::Reload);
            hold(&mut rig, IDLE, 2.8);
        }
        assert_eq!(heavy(&rig, "spares"), Some(0.));
        rig.command(Command::Refill);
        hold(&mut rig, IDLE, 1.6);
        assert_eq!((heavy(&rig, "spares"), heavy(&rig, "pack")), (Some(2.), Some(charges - 1.)));
    }
}

#[test]
fn the_orbital_list_cannot_spend_a_pack_charge_or_make_a_spare() {
    let mut rig = deployed(&[], [FLAMETHROWER, LOBBER, PACK, 2]);
    take(&mut rig, LOBBER);
    take(&mut rig, PACK);
    hold(&mut rig, FIRE, 0.1);
    hold(&mut rig, IDLE, 0.6);
    rig.command(Command::Reload);
    hold(&mut rig, IDLE, 2.8);
    let before = (heavy(&rig, "pack"), heavy(&rig, "spares"));
    assert_eq!(before, (Some(4.), Some(1.)));
    rig.command(Command::Refill);
    hold(&mut rig, IDLE, 1.2);
    assert_eq!(rig.run.action, Action::Fill);
    hold(&mut rig, Held { orbitals: true, ..IDLE }, 2.);
    assert_eq!(rig.run.action, Action::Orbitals);
    hold(&mut rig, IDLE, 0.4);
    assert_eq!(rig.run.action, Action::Idle);
    assert_eq!((heavy(&rig, "pack"), heavy(&rig, "spares")), before);
}
