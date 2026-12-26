//! The ordnance brought to a mission: each piece's limits, and what each strike does to the ground, the cover and the
//! creatures round its beacon, against the figures the owner approved on its trial page.
mod common;

use common::deployed::{LEVEL, at, creature, deployed, state, wait};
use common::{IDLE, Rig, ticks};
use mission::json::Value;
use mission::ordnance::{ARTILLERY, BARRAGE, BEAM, RAILCANNON, STRAFE, WALKING};
use mission::parts::{Action, Ordnance};
use mission::tables::Kind;
use mission::worlds::{World, Worlds};
use mission::{Act, Command, Held, Input};

/// The seconds the Fletcher is away.
const REARM: f64 = 150.;

/// Throws a piece where the player looks, and says whether it went.
fn call(rig: &mut Rig, piece: u32) -> bool {
    rig.act(&Act::Call { piece });
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    let thrown = rig.run.ordnance == Ordnance::Inbound;
    if !thrown {
        rig.command(Command::CancelOrbital);
    }
    thrown
}
fn standing(rig: &Rig, id: u32) -> bool {
    rig.run.host.iter().any(|foe| foe.id == id && foe.hp > 0.)
}
#[test]
fn each_orbital_obeys_its_own_field_cooldown_and_beams_run_out() {
    let mut rig = deployed(&[], [BARRAGE, WALKING, RAILCANNON, BEAM]);
    for (piece, seconds) in [(BARRAGE, 240.), (WALKING, 210.), (RAILCANNON, 150.)] {
        assert!(call(&mut rig, piece));
        let thrown = rig.run.t;
        wait(&mut rig, 2.);
        assert!(!call(&mut rig, piece));
        rig.run.t = thrown + seconds - 0.1;
        assert!(!call(&mut rig, piece));
        rig.run.t = thrown + seconds + 0.1;
        assert!(call(&mut rig, piece));
        wait(&mut rig, 2.);
    }
    // The beam has three a mission.
    for left in [true, true, true, false] {
        rig.run.t += 301.;
        assert_eq!(call(&mut rig, BEAM), left);
        wait(&mut rig, 2.);
    }
}

#[test]
fn storm_worlds_send_one_more_of_whatever_runs_out_and_frost_worlds_shorten_every_wait() {
    let mut rig = deployed(&[], [ARTILLERY, STRAFE, BEAM, BARRAGE]);
    rig.run.support.calls.worlds = Worlds::default().with(World::Storm).with(World::Frost);
    for (piece, more) in [(ARTILLERY, 2), (BEAM, 4)] {
        for left in (0..=more).rev() {
            rig.run.t += 271.;
            assert_eq!(call(&mut rig, piece), left > 0, "piece {piece}, {left} left");
            wait(&mut rig, 2.);
        }
    }
    let thrown = rig.run.t;
    assert!(call(&mut rig, BARRAGE));
    wait(&mut rig, 2.);
    rig.run.t = thrown + 215.;
    assert!(!call(&mut rig, BARRAGE));
    rig.run.t = thrown + 217.;
    assert!(call(&mut rig, BARRAGE), "a tenth sooner");
}

#[test]
fn the_jet_rearms_once_nothing_is_left_or_when_it_is_sent_away() {
    let mut rig = deployed(&[], [ARTILLERY, STRAFE, 2, 3]);
    for _ in 0..3 {
        assert!(call(&mut rig, STRAFE));
        wait(&mut rig, 2.);
        rig.run.t += 15.;
    }
    // Three passes are gone and the bomb is left. Asking for a fourth sends the jet away, bomb and all.
    let away = rig.run.t;
    assert!(!call(&mut rig, STRAFE) && !call(&mut rig, ARTILLERY));
    rig.run.t = away + REARM + 0.1;
    assert!(call(&mut rig, ARTILLERY));
    wait(&mut rig, 2.);
    assert!(!call(&mut rig, STRAFE), "the jet is turning after the bomb");
    rig.run.t += 15.;
    for _ in 0..3 {
        assert!(call(&mut rig, STRAFE));
        wait(&mut rig, 2.);
        assert!(!call(&mut rig, STRAFE));
        rig.run.t += 15.;
    }
    // Now nothing is left, and it went by itself with the last pass.
    assert!(!call(&mut rig, ARTILLERY));
    rig.run.t += REARM - 17.;
    assert!(call(&mut rig, ARTILLERY));
    wait(&mut rig, 2.);
    assert!(!call(&mut rig, STRAFE));
    rig.run.t += 15.;
    assert!(call(&mut rig, STRAFE));
}

#[test]
fn the_hand_holds_the_beacon_up_until_it_is_thrown_or_put_away() {
    let mut rig = deployed(&[], [ARTILLERY, STRAFE, 2, 3]);
    let hand = |rig: &Rig| (rig.run.action, (rig.run.act * 100.).round());
    rig.act(&Act::Call { piece: ARTILLERY });
    wait(&mut rig, 3.);
    assert_eq!((hand(&rig), rig.log.count("beaconDraw")), ((Action::Throw, 24.), 1));
    rig.command(Command::CancelOrbital);
    assert_eq!((rig.run.action, rig.run.support.selected), (Action::Equip, 0));
    wait(&mut rig, 1.);
    assert_eq!(rig.run.action, Action::Idle);
    // Put away, it was never spent. Held up, the throw goes on from there.
    rig.act(&Act::Call { piece: ARTILLERY });
    wait(&mut rig, 1.);
    rig.command(Command::Ordnance);
    assert!(rig.run.support.flight.is_some_and(|flight| flight.age >= 0.24));
    wait(&mut rig, 0.44);
    assert!(rig.run.thrown.is_some(), "it leaves the hand 0.66 s into the throw");
    wait(&mut rig, 0.6);
    assert_eq!((rig.run.action, rig.log.count("beaconDraw")), (Action::Idle, 2));
}

#[test]
fn a_piece_not_brought_cannot_be_called() {
    let mut rig = deployed(&[], [1, 2, 3, 4]);
    assert!(!call(&mut rig, ARTILLERY) && !call(&mut rig, BEAM));
    let mut rig = deployed(&[], [ARTILLERY, STRAFE, BEAM, 2]);
    rig.command(Command::SelectStrike);
    assert_eq!(rig.run.support.selected, 0);
    rig.command(Command::SelectSupply);
    assert_eq!(rig.run.support.selected, 2);
}

#[test]
fn the_bomb_lands_on_time_kills_what_is_near_and_throws_what_is_further_off() {
    let mut rig = deployed(&[], [ARTILLERY, 2, 3, 4]);
    // They come at a run, some eight metres before it lands.
    let [near, middle, out] = [1., 7.5, 26.].map(|far| creature(&mut rig, Kind::Husk, far, 11.));
    assert!(call(&mut rig, ARTILLERY));
    let from = rig.run.t;
    wait(&mut rig, 3.3);
    assert!(at(&rig, "bomb").is_empty());
    wait(&mut rig, 0.2);
    let bomb = at(&rig, "bomb");
    assert!((bomb[0].1 - from - 3.4).abs() < 0.03, "{bomb:?} {from}");
    let find = |rig: &Rig, id| rig.run.host.iter().find(|foe| foe.id == id).cloned().expect("it is still there");
    assert!(find(&rig, near).ordeal.gone.is_some());
    let thrown = find(&rig, middle);
    assert!(thrown.hp <= 0. && thrown.ordeal.up() > 0. && thrown.ordeal.char > 0.4, "{thrown:?}");
    assert!(find(&rig, out).hp == 5. && find(&rig, out).ordeal.toss.is_none());
    // It digs a hole a man can stand in, with soil thrown up round it.
    assert!(rig.run.crater_depth(0., 20.) > 1.4);
    assert!(rig.run.crater_depth(6.6, 20.) < -0.2);
    assert_eq!(rig.run.crater_depth(9., 20.), 0.);
    wait(&mut rig, 4.);
    assert!(rig.run.works.strikes.is_empty());
}

#[test]
fn the_strafing_run_walks_its_lane_and_leaves_what_is_beside_it() {
    let mut rig = deployed(&[], [STRAFE, 2, 3, 4]);
    let inside = [17., 12., 7., 2., -3., -8.].map(|z| creature(&mut rig, Kind::Husk, 0.4, z));
    let beside = creature(&mut rig, Kind::Husk, 14., 5.);
    assert!(call(&mut rig, STRAFE));
    let from = rig.run.t;
    wait(&mut rig, 3.);
    let first = at(&rig, "guns")[0].1 - from;
    assert!((2.55..2.63).contains(&first), "{first}");
    wait(&mut rig, 3.);
    let killed = inside.iter().filter(|id| !standing(&rig, **id)).count();
    assert!(killed >= 5, "{killed}");
    assert!(standing(&rig, beside));
    let hits = ["roundHit", "roundOff", "roundFlesh"].map(|what| at(&rig, what).len());
    assert_eq!(hits.iter().sum::<usize>(), 156, "{hits:?}");
    for (place, _) in at(&rig, "roundHit") {
        assert!(place[0].abs() < 4.6 && (-17.0..=24.).contains(&place[2]), "{place:?}");
    }
}

#[test]
fn a_tall_mast_beside_the_lane_raises_the_guns_without_losing_rounds() {
    let mast = (0, [8.35, LEVEL, 12.], [0.2, 214., 0.2], 0.45);
    let mut rig = deployed(&[mast], [STRAFE, 2, 3, 4]);
    assert!(call(&mut rig, STRAFE));
    wait(&mut rig, 7.);
    assert!(at(&rig, "guns")[0].0[1] > LEVEL + 214.);
    let hits = ["roundHit", "roundOff"].map(|what| at(&rig, what));
    assert_eq!(hits.iter().map(Vec::len).sum::<usize>(), 156);
    for ([x, y, _], _) in hits.into_iter().flatten() {
        assert!((y - LEVEL).abs() < 0.01 && x.abs() < 4.6);
    }
}

#[test]
fn the_beam_burns_for_eight_seconds_follows_what_is_near_and_keeps_off_the_player() {
    let mut rig = deployed(&[], [BEAM, 2, 3, 4]);
    let ids = [(6., 18.), (-7., 12.), (9., 10.), (2., 8.)].map(|(x, z)| creature(&mut rig, Kind::Husk, x, z));
    assert!(call(&mut rig, BEAM));
    let (from, hp) = (rig.run.t, rig.run.player.hp);
    wait(&mut rig, 12.);
    let ([on], [off]) = (&at(&rig, "beamOn")[..], &at(&rig, "beamOff")[..]) else { panic!("one beam") };
    assert!((on.1 - from - 3.4).abs() < 0.03 && (off.1 - on.1 - 8.).abs() < 0.03);
    assert_eq!(ids.iter().filter(|id| standing(&rig, **id)).count(), 0);
    assert!(at(&rig, "ash").len() >= 3, "{:?}", rig.log.ordnance);
    assert!(rig.run.player.hp == hp);
    // It leaves a furrow of melted soil behind it.
    let Some(Value::Array(cuts)) = state(&rig).get("craters").cloned() else { panic!("no craters") };
    assert!(cuts.len() >= 4);
}

#[test]
fn the_barrages_fire_fifteen_shells_and_the_walking_one_goes_forward() {
    for (piece, first) in [(BARRAGE, 9.84), (WALKING, 6.84)] {
        let mut rig = deployed(&[], [piece, 2, 3, 4]);
        assert!(call(&mut rig, piece));
        let from = rig.run.t;
        wait(&mut rig, 0.7);
        rig.run.player.z = 78.;
        wait(&mut rig, 35.);
        let hits = at(&rig, "shellHit");
        assert_eq!(hits.len(), 15);
        assert!((hits[0].1 - from - first).abs() < 0.03, "{} {first}", hits[0].1 - from);
        if piece == WALKING {
            let middle = |salvo: usize| hits[salvo * 3..][..3].iter().map(|(at, _)| at[2]).sum::<f64>() / 3.;
            assert!(middle(0) - middle(4) > 75.);
        } else {
            assert!(hits.iter().all(|([x, _, z], _)| (x * x + (z - 20.) * (z - 20.)).sqrt() <= 37.));
        }
        assert!(rig.run.works.strikes.is_empty());
    }
}

#[test]
fn the_railcannon_takes_the_biggest_enemy_near_its_beacon() {
    let mut rig = deployed(&[], [RAILCANNON, 2, 3, 4]);
    creature(&mut rig, Kind::Skitter, 1., 20.);
    let husk = creature(&mut rig, Kind::Husk, 9., 8.);
    assert!(call(&mut rig, RAILCANNON));
    let from = rig.run.t;
    wait(&mut rig, 2.);
    let Some(Value::Array(works)) = state(&rig).get("works").cloned() else { panic!("a strike") };
    assert_eq!(works[0].get("target").and_then(Value::number), Some(f64::from(husk)));
    wait(&mut rig, 1.);
    let hit = at(&rig, "slugHit");
    assert!((hit[0].1 - from - 2.64).abs() < 0.03);
    assert!(!standing(&rig, husk));
}

#[test]
fn a_roof_takes_what_falls_from_the_sky_before_the_ground_under_it() {
    // A roof four metres up, 30 m across, beside the beacon's place.
    let roof = (0, [22., LEVEL + 4., 20.], [30., 0.5, 30.], 0.);
    let mut rig = deployed(&[roof], [BARRAGE, 2, 3, 4]);
    assert!(call(&mut rig, BARRAGE));
    wait(&mut rig, 0.7);
    rig.run.player.z = 78.;
    wait(&mut rig, 30.);
    let hits = at(&rig, "shellHit");
    let on = hits.iter().filter(|(at, _)| (at[1] - LEVEL - 4.5).abs() < 0.01).count();
    let ground = hits.iter().filter(|(at, _)| at[1] < LEVEL + 0.4).count();
    assert!(on > 0 && on + ground == 15, "{hits:?}");
}

#[test]
fn a_blast_throws_the_player_and_its_harm_falls_away() {
    let mut rig = deployed(&[], [ARTILLERY, 2, 3, 4]);
    assert!(call(&mut rig, ARTILLERY));
    wait(&mut rig, 0.7);
    rig.run.player.z = 30.;
    let hp = rig.run.player.hp;
    wait(&mut rig, 2.75);
    assert!(rig.run.player.hp < hp && rig.run.player.hp > 0., "{}", rig.run.player.hp);
    assert!(rig.run.player.motion.height > LEVEL);
    wait(&mut rig, 1.5);
    assert!(rig.run.player.z > 31.5, "{}", rig.run.player.z);
    assert!((rig.run.player.motion.height - LEVEL).abs() < 1e-6);
}

#[test]
fn a_mission_with_strikes_in_it_steps_the_same_twice() {
    let play = || {
        let crate_at = (1, [3., LEVEL, 18.], [2., 1.2, 1.], 0.4);
        let mut rig = deployed(&[crate_at], [ARTILLERY, STRAFE, BEAM, WALKING]);
        for i in 0..14 {
            let kind = if i % 3 == 0 { Kind::Husk } else { Kind::Skitter };
            creature(&mut rig, kind, f64::from(i % 5) * 3. - 6., 4. + f64::from(i));
        }
        let mut seen = Vec::new();
        for piece in [STRAFE, BEAM, ARTILLERY, WALKING] {
            if piece == ARTILLERY {
                assert!(!call(&mut rig, piece), "the gun run still has the jet");
                wait(&mut rig, 12.);
            }
            assert!(call(&mut rig, piece));
            for _ in 0..ticks(1.6) {
                rig.run.tick(&Input { held: Held { x: 0.4, ..IDLE }, ..Input::default() });
            }
            seen.push((rig.run.state_json(), rig.run.fingerprint()));
        }
        wait(&mut rig, 20.);
        seen.push((rig.run.state_json(), rig.run.fingerprint()));
        seen
    };
    assert_eq!(play(), play());
}

#[test]
fn a_shell_ends_a_nest_where_it_stands_and_the_railcannon_leaves_it_be() {
    let mut rig = deployed(&[], [ARTILLERY, RAILCANNON, 2, 3]);
    let nest = creature(&mut rig, Kind::Nest, 1., 20.);
    let find = |rig: &Rig| rig.run.host.iter().find(|foe| foe.id == nest).cloned().expect("the nest");
    let husk = creature(&mut rig, Kind::Husk, 12., -4.);
    assert!(call(&mut rig, RAILCANNON));
    wait(&mut rig, 3.);
    assert!(!standing(&rig, husk) && standing(&rig, nest));
    assert!(call(&mut rig, ARTILLERY));
    wait(&mut rig, 3.5);
    let dead = find(&rig);
    assert!(dead.hp <= 0. && dead.ordeal.toss.is_none() && dead.ordeal.gone.is_none(), "{dead:?}");
    assert_eq!((dead.x, dead.z), (1., 20.));
}

#[test]
fn mixed_ranks_pay_for_the_racks_used_and_share_the_aircraft() {
    // A rank 4 bomb must not shorten the rank 1 guns' service, whether dropped or still aboard.
    for bombing in [false, true] {
        let mut rig = deployed(&[], [ARTILLERY, STRAFE, 1, 2]);
        rig.run.support.calls.ranks[ARTILLERY as usize - 1] = 4;
        if bombing {
            for _ in 0..2 {
                assert!(call(&mut rig, ARTILLERY));
                wait(&mut rig, 2.);
                assert!(!call(&mut rig, STRAFE));
                rig.run.t += 14.;
            }
        }
        for _ in 0..3 {
            assert!(call(&mut rig, STRAFE));
            wait(&mut rig, 2.);
            rig.run.t += 14.;
        }
        if !bombing {
            assert!(!call(&mut rig, STRAFE)); // Manually rearm the empty gun rack.
        }
        let return_at = rig.run.t + 150. - if bombing { 16. } else { 0. };
        rig.run.t = return_at - 0.2;
        assert!(!call(&mut rig, ARTILLERY));
        rig.run.t = return_at + 0.2;
        assert!(call(&mut rig, ARTILLERY));
    }
    // Leaving the slower rack untouched doesn't take away the purchased faster bomb service.
    let mut rig = deployed(&[], [ARTILLERY, STRAFE, 1, 2]);
    rig.run.support.calls.ranks[ARTILLERY as usize - 1] = 4;
    for _ in 0..2 {
        assert!(call(&mut rig, ARTILLERY));
        wait(&mut rig, 2.);
        rig.run.t += 14.;
    }
    assert!(!call(&mut rig, ARTILLERY));
    rig.run.t += 119.;
    assert!(!call(&mut rig, STRAFE));
    rig.run.t += 2.;
    assert!(call(&mut rig, STRAFE));
}

#[test]
fn a_strike_runs_along_the_throw_wherever_its_caller_looks_after_it() {
    for piece in [STRAFE, WALKING] {
        let mut rig = deployed(&[], [piece, 2, 3, 4]);
        assert!(call(&mut rig, piece));
        rig.until(1., IDLE, |run| run.thrown.is_some());
        rig.run.player.yaw = core::f64::consts::FRAC_PI_2;
        wait(&mut rig, 1.);
        let [strike] = &rig.run.works.strikes[..] else { panic!("it is on its way") };
        assert!(strike.piece == piece && strike.yaw == 0., "{piece} runs along {}", strike.yaw);
    }
}
