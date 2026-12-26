//! A post on the street, a locker one flight up, and a transmitter close enough to rule out a nest.
mod common;

use common::ground::{self, Bytes, Ground};
use common::{IDLE, PLAIN, Rig};
use mission::land::Land;
use mission::operation::Operation;
use mission::sortie::FORM;
use mission::tables::Kind;

#[test]
fn a_post_sends_a_scout_upstairs_and_back_without_a_nest_or_a_shot() {
    let plot = Ground {
        west: -35,
        north: -35,
        side: 71,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 34.), (90., 34.), (180., 34.), (270., 34.)],
        solids: &[
            (7, [0., 0., 0.], [2.4, 3.2, 5.6], 0.),
            (3, [2., 3., -4.8], [12., 0.2, 4.], 0.),
            (3, [2.3, 3.2, -6.1], [1.2, 2., 0.8], 0.),
            (3, [-3., 0., -4.8], [0.4, 3., 0.4], 0.),
        ],
    };
    let map = ground::built(&plot, &[(0, &[3, 3, 1, 7], [12, 1, 0])]);
    let mut land = Land::read(&map).expect("furnished landing");
    let mut orders = Bytes::default();
    // The squad lands well beyond sight of the post. A single machine is the only objective.
    for word in [FORM, 17, 60, 1, -30000, 25000, 0, 6000, 6000, 1, 0, 3800, 5200, 0] {
        orders.whole(word);
    }
    for word in [1, 0, 12000, 12000, 0, 1, 9, 1, 2300, -4350, 0, 3200, 1, 2] {
        orders.whole(word);
    }
    let mission = Operation::read(&orders.0, &mut land).expect("street patrol");
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.deploy(land, mission);
    rig.tick(IDLE);
    let sentries: Vec<_> = rig.run.host.iter().map(|foe| (foe.id, foe.x, foe.z)).collect();
    assert!(!sentries.is_empty());
    let mut inside = None;
    let mut descended = None;
    for tick in 0..3600 {
        rig.tick(IDLE);
        for foe in &rig.run.host {
            assert_ne!(foe.kind, Kind::Nest);
            let Some(&(_, x, z)) = sentries.iter().find(|&&(id, _, _)| id == foe.id) else { continue };
            if inside.is_none() && foe.lift > 3.1 && (foe.x - 2.3).abs() < 0.6 && (foe.z + 4.35).abs() < 0.6 {
                inside = Some(foe.id);
            }
            if Some(foe.id) != inside || foe.lift >= 0.1 {
                continue;
            }
            if foe.z > 2.8 {
                descended.get_or_insert(tick);
            }
            if let Some(bottom) = descended {
                let near_step = foe.x.abs() < 0.75 && (foe.z - 3.55).abs() < 0.9;
                assert!(tick - bottom < 120 || !near_step, "scout camped on the landing");
                let (dx, dz) = (foe.x - x, foe.z - z);
                if !near_step && dx * dx + dz * dz < 0.65 * 0.65 {
                    return;
                }
            }
        }
    }
    panic!("no return to the street from the locker, visitor: {inside:?}");
}
