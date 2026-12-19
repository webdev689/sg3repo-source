//! Pursuit across a gallery, its bulkhead, the connecting spine and a second gallery.
mod common;

use common::{IDLE, PLAIN, Rig};
use mission::tables::{Kind, Step};

fn chase(kind: Kind, at: [f64; 2], to: [f64; 2]) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    if to[1] < 100. {
        rig.start(Step::Survivors);
        rig.at_archive();
    } else {
        rig.start(Step::Breach);
    }
    rig.run.host.clear();
    (rig.run.player.x, rig.run.player.z) = (to[0], to[1]);
    rig.run.spawn(kind, at[0], at[1], 0.0);
    rig
}

#[test]
fn husks_break_the_barricade_and_skitters_flank_it() {
    for kind in [Kind::Skitter, Kind::Husk] {
        let mut rig = chase(kind, [8.6, 196.0], [13.5, 196.0]);
        assert!(rig.run.cover_at(10.0, 196.0) > 0.0);
        for _ in 0..600 {
            rig.tick(IDLE);
            let foe = &rig.run.host[0];
            assert_eq!(rig.run.cover_at(foe.x, foe.z), 0.0, "stepped through a solid panel");
            if rig.run.player.hp < 100.0 {
                break;
            }
        }
        assert_eq!(rig.run.cover_at(10.0, 196.0) > 0.0, kind == Kind::Skitter);
        assert!(rig.run.player.hp < 100.0, "{kind:?} failed to reach the player");
    }
}

#[test]
fn a_chase_between_galleries_takes_the_central_doorway() {
    let mut rig = chase(Kind::Skitter, [16.0, 196.0], [-15.0, 70.0]);
    let mut doorways = [false; 2];
    let mut sloped = false;
    for _ in 0..common::ticks(115.) {
        rig.tick(IDLE);
        let foe = &rig.run.host[0];
        for (seen, z) in doorways.iter_mut().zip([189., 77.]) {
            if (foe.z - z).abs() < 0.2 {
                *seen = true;
                assert!(foe.x.abs() <= 3.4, "cut through a bulkhead at {foe:?}");
            }
        }
        if let Some((x, radius, y)) = mission::passages::section(foe.z) {
            assert!((foe.x - x).abs() <= radius, "left the corridor at {foe:?}");
            assert!(foe.lift >= y - 0.001, "fell below a sloping deck at {foe:?}");
            sloped |= y > 2.;
        }
        assert_eq!(rig.run.cover_at(foe.x, foe.z), 0.0);
        if rig.run.player.hp < 100.0 {
            break;
        }
    }
    assert!(doorways == [true; 2] && sloped && rig.run.player.hp < 100.0, "pursuer stopped at {:?}", rig.run.host[0]);
}

#[test]
fn hunters_can_round_both_hull_corners_and_clear_a_raised_conduit() {
    for (kind, start, target) in [
        (Kind::Husk, [-11.5, 65.9], [26., 70.]),
        (Kind::Skitter, [-9.1, 72.], [-26., 70.]),
        (Kind::Husk, [12.5, 74.3], [-26., 70.]),
    ] {
        let mut rig = chase(kind, start, target);
        rig.run.route.alerted = [true; 2];
        let mut vaulted = false;
        for _ in 0..2400 {
            rig.tick(IDLE);
            let foe = &rig.run.host[0];
            assert_eq!(rig.run.cover_at(foe.x, foe.z), 0.);
            assert!(rig.run.wall_at(foe.x, foe.z, 0.) <= foe.lift + 0.001, "clipped the hull");
            vaulted |= foe.lift >= 1.83;
            if rig.run.player.hp < 100. {
                break;
            }
        }
        assert!(vaulted && rig.run.player.hp < 100., "{kind:?} snagged between {start:?} and {target:?}");
    }
}

#[test]
fn the_frag_seal_keeps_a_husk_out_until_the_door_opens() {
    let mut rig = chase(Kind::Husk, [-19.99, 196.], [-22.01, 196.]);
    rig.run.route.alerted = [true; 2];
    rig.ticks(180, IDLE);
    assert_eq!(rig.run.player.hp, 100.);
    assert!(rig.run.host[0].x > -20.1);
    rig.run.breach_at = Some(rig.run.t);
    rig.until(3., IDLE, |run| run.player.hp < 100.);
}
