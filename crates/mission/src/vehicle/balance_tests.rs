//! Thirty seconds at the trigger on a cold gun, then individual hits on flesh and armour.
use super::{Arms, DT, Frame, Roam, Run, Vehicle, car, flat, hunted};
use crate::maths::max;
use crate::squad::Cause;
use crate::tables::Kind;

fn armed(run: &Run, arms: Arms, at: [f64; 2]) -> Vehicle {
    let mut mine = car(run, arms.frame(), at);
    mine.roam = Some(Roam::new(arms, 0));
    mine
}

#[test]
fn a_hot_gun_locks_then_allows_another_burst() {
    for (arms, first, total) in [
        (Arms::Roof, 15, 98),
        (Arms::Autocannon, 71, 143),
        (Arms::Cannon, 0, 15),
        (Arms::Launcher, 33, 44),
        (Arms::Machine, 47, 171),
        (Arms::Repeater, 18, 83),
        (Arms::Siege, 0, 13),
        (Arms::Salvo, 13, 36),
    ] {
        let mut run = flat(&[]);
        let mine = armed(&run, arms, [0., 0.]);
        run.vehicles.push(mine);
        let (mut locked, mut last) = (0, 0);
        for _ in 0..1800 {
            run.t += DT;
            run.vehicles[0].cycle(DT);
            if let Some(fired) = run.pull(mine.id)
                && fired.turret.locked
            {
                assert!(fired.turret.spent > last + 1, "{arms:?} jammed after a single round");
                last = fired.turret.spent;
                if locked == 0 {
                    locked = last;
                }
            }
        }
        assert_eq!((locked, run.vehicles[0].turret.spent), (first, total), "{arms:?}");
    }
}

/// Fire one round at the target's near face and let it land.
fn hit(run: &mut Run, arms: Arms, near: f64) {
    let mut mine = armed(run, arms, [2., 24.]);
    for _ in 0..90 {
        mine.lay([2., 1.2, near], DT);
    }
    run.vehicles.push(mine);
    let fired = run.pull(mine.id).expect("one cold shot");
    run.shell(&fired);
    for _ in 0..120 {
        run.t += DT;
        run.fly_rounds(DT);
    }
}

#[test]
fn only_explosives_ignore_a_closed_tanks_plate() {
    for (arms, body, hull) in [
        (Arms::Machine, 1.5, 0.8),
        (Arms::Autocannon, 2.2, 2.),
        (Arms::Cannon, 14., 90.),
        (Arms::Launcher, 7., 28.),
        (Arms::Repeater, 3.2, 3.),
        (Arms::Siege, 17., 120.),
        (Arms::Salvo, 7., 28.),
    ] {
        let mut run = flat(&[]);
        let foe = run.spawn(Kind::Husk, 2., 0., 0.);
        (run.host[foe].hp, run.host[foe].full, run.host[foe].t) = (100., 100., 1.);
        hit(&mut run, arms, 0.);
        let harm = 100. - run.host[foe].hp;
        assert!((harm - body).abs() < 1e-9, "{arms:?} took {harm} of the husk");

        let (mut run, id) = hunted(Frame::Meerkat);
        run.car(id).expect("tank").plate = 0.25;
        hit(&mut run, arms, Frame::Meerkat.size()[2]);
        let harm = Frame::Meerkat.hull() - run.vehicle(id).expect("tank").hp;
        // Blasts begin just outside the armour and lose a little to distance.
        assert!((hull * 0.97..=hull + 1e-9).contains(&harm), "{arms:?} took {harm} of the tank");
    }
}

#[test]
fn the_covered_ring_protects_the_supply_crew() {
    for (arms, loss) in [(Arms::Roof, 60.), (Arms::Rack, 52.)] {
        let mut run = flat(&[]);
        let mine = armed(&run, arms, [0., 0.]);
        run.vehicles.push(mine);
        run.stage.play = true;
        (run.player.x, run.player.z, run.player.motion.height) = (-2., 0., mine.y);
        for _ in 0..26 {
            run.t += DT;
            run.work_door(true, DT);
        }
        assert!(run.riding());
        run.hull_takes(Cause::Gunfire, [0., -1.], 100.);
        assert!((mine.hp - run.vehicles[0].hp - loss).abs() < 1e-9, "{arms:?}");
        // Cabin protection applies to gunfire. A direct attack meets the same plate with either roof.
        let before = run.vehicles[0].hp;
        run.hull_takes(Cause::Claws, [0., -1.], 13.);
        run.hull_takes(Cause::Beam, [0., -1.], 25.);
        assert!((before - run.vehicles[0].hp - 38.).abs() < 1e-9);
        run.options.story = true;
        run.hull_takes(Cause::Claws, [0., -1.], 13.);
        assert!((before - run.vehicles[0].hp - 38. - 13. * 0.45).abs() < 1e-9);
    }
}

fn scoped(run: &mut Run, gun: crate::tables::Gun, cadence: &str, sight: u32) -> crate::armory::Loadout {
    let kit = crate::armory::Loadout::parse(
        &crate::json::parse(&format!(
            r#"{{"foundry":"{}","variant":4,"sight":{sight},"archetype":"{cadence}"}}"#,
            gun.name()
        ))
        .expect("issued rifle"),
    )
    .expect("valid rifle");
    run.stage.outside = true;
    run.t = 1.;
    run.profile.armory = Some(kit);
    run.gun = Some(gun);
    run.issue_primary(gun);
    run.pose(crate::parts::Action::Idle);
    (run.player.x, run.player.y, run.player.z, run.player.yaw, run.player.pitch, run.aim) = (0., 1.6, 0., 0., 0., 1.);
    kit
}

fn enemy_hull(run: &mut Run, frame: Frame, at: f64, plate: f64) {
    let mut car = Vehicle::new(71, frame, None, [0., 0., -at - frame.size()[2]], 0.);
    (car.hostile, car.plate) = (true, plate);
    run.vehicles.push(car);
}

#[test]
fn every_marksman_rifle_hits_the_near_face_at_its_own_range_and_beyond() {
    use crate::tables::FACTION_KEYS;
    let field = flat(&[]);
    for gun in FACTION_KEYS {
        for cadence in ["low", "medium", "burst"] {
            for sight in 0..4 {
                for (frame, plate) in
                    [(Frame::Panther, 1.), (Frame::Meerkat, 0.25), (Frame::Meerkat, 1.), (Frame::Mastiff, 1.)]
                {
                    for range in [9., 60., 60.01, 85., 124.] {
                        let mut run = field.clone();
                        let kit = scoped(&mut run, gun, cadence, sight);
                        enemy_hull(&mut run, frame, range, plate);
                        run.shoot();
                        let falloff = 1. - 0.65 * (range / kit.reach() - 1.).clamp(0., 1.);
                        let points = kit.power() * falloff * plate;
                        let loss = frame.hull() - run.vehicles[0].hp;
                        assert!(
                            (loss * 14. - points).abs() < 1e-8,
                            "{gun:?} {cadence} sight {sight} {frame:?} {range} m, lost {loss}, expected {points} points"
                        );
                        let trace = run.trace.expect("a shot");
                        assert!(trace.impact && !trace.organic && (trace.z + range).abs() < 1e-8);
                        let mut hits = run.events.iter().filter_map(|event| match event {
                            crate::Event::Damage { id: 71, amount, .. } => Some(*amount),
                            _ => None,
                        });
                        assert!((hits.next().expect("displayed loss") - points).abs() < 1e-8);
                        assert_eq!(hits.next(), None);
                    }
                }
            }
        }
    }
}

#[test]
fn the_nearest_hull_wall_ridge_or_body_stops_a_scoped_round() {
    use crate::tables::Gun;
    let field = flat(&[]);
    for blocker in ["clear", "ally", "wreck", "enemy", "wall", "ridge", "husk", "behind", "empty"] {
        let mut run = match blocker {
            "wall" => flat(&[(0, [0., 0., -75.], [4., 4., 1.], 0.)]),
            "ridge" => super::course(&[], &|_, z| max(0., 5. - (z + 76.).abs()), 2),
            _ => field.clone(),
        };
        scoped(&mut run, Gun::Dorset, "low", 0);
        enemy_hull(&mut run, Frame::Meerkat, 90., 0.25);
        if blocker == "empty" {
            run.vehicles[0].running = false;
        }
        if matches!(blocker, "ally" | "wreck" | "enemy") {
            let mut near = Vehicle::new(72, Frame::Panther, None, [0., 0., -73.], 0.);
            near.hostile = blocker != "ally";
            if blocker == "wreck" {
                near.wrecked = Some(0.);
            }
            run.vehicles.push(near);
        }
        if matches!(blocker, "husk" | "behind") {
            let index = run.spawn(Kind::Husk, 0., if blocker == "husk" { -70. } else { -100. }, 0.);
            run.host[index].t = 1.;
        }
        run.shoot();
        assert_eq!(
            run.vehicles[0].hp < Frame::Meerkat.hull(),
            matches!(blocker, "clear" | "behind" | "empty"),
            "{blocker}"
        );
        assert_eq!(run.vehicles.get(1).is_some_and(|car| car.hp < car.full), blocker == "enemy", "{blocker}");
        assert_eq!(run.host.iter().any(|foe| foe.hp < foe.full), blocker == "husk", "{blocker}");
    }
}

#[test]
fn running_down_lattice_costs_hull_once_per_contact_and_uses_the_impact_side() {
    let field = flat(&[]);
    for (arms, pace, count, kind, expected) in [
        (Arms::Cannon, 11., 1, Kind::Husk, 8.),
        (Arms::Cannon, 11., 3, Kind::Husk, 24.),
        (Arms::Roof, 11., 3, Kind::Skitter, 14.88),
        (Arms::Machine, 5., 1, Kind::Husk, 6.),
        (Arms::Rack, -5., 1, Kind::Husk, 6.),
        (Arms::Cannon, 2., 1, Kind::Husk, 0.),
        (Arms::Cannon, 11., 1, Kind::Soldier, 0.),
    ] {
        let mut run = field.clone();
        let mut mine = armed(&run, arms, [0., 0.]);
        mine.motion.speed = pace;
        run.vehicles.push(mine);
        let z = -(mine.frame.size()[2] - 0.02) * pace.signum();
        for x in [0., -0.95, 0.95].into_iter().take(count) {
            let index = run.spawn(kind, x, z, 0.);
            run.host[index].lift = 0.;
        }
        run.runs_down(mine);
        let after = run.vehicles[0];
        assert!((mine.hp - after.hp - expected).abs() < 1e-8, "{arms:?} {kind:?} {pace}: {}", mine.hp - after.hp);
        if expected > 0. {
            assert!(after.hit_from[1] * pace > 0.);
            assert_eq!(after.struck, Some(run.t));
            assert!(after.motion.speed.abs() < pace.abs());
        }
        run.runs_down(after);
        assert_eq!(run.vehicles[0].hp, after.hp);
    }
}

#[test]
fn a_shot_stops_at_a_ridge_between_a_distant_body_and_a_second_body() {
    let mut run = super::course(&[], &|_, z| max(0., 4. - (z + 72.).abs()), 2);
    scoped(&mut run, crate::tables::Gun::Dorset, "low", 0);
    let [front, back] = [-65., -85.].map(|z| run.spawn(Kind::Husk, 0., z, 0.));
    run.shoot();
    assert!(run.host[front].hp < run.host[front].full);
    assert_eq!(run.host[back].hp, run.host[back].full);
}

#[test]
fn rifle_falloff_uses_metres_to_the_face_on_both_slopes() {
    for slope in [0.5, -0.5] {
        let mut run = flat(&[]);
        let kit = scoped(&mut run, crate::tables::Gun::Dorset, "low", 0);
        let depth = kit.reach() * 0.98;
        enemy_hull(&mut run, Frame::Panther, depth, 1.);
        run.player.pitch = libm::atan(slope);
        if slope > 0. {
            run.vehicles[0].y = depth * slope;
        } else {
            run.player.y -= depth * slope;
        }
        run.shoot();
        let trace = run.trace.expect("shot");
        assert!(trace.impact && (trace.z + depth).abs() < 1e-8);
        let metres = crate::maths::hypot(&[trace.z, trace.y - run.player.y]);
        let expected = kit.power() * (1. - 0.65 * (metres / kit.reach() - 1.));
        assert!(expected < kit.power());
        let loss = run.vehicles[0].full - run.vehicles[0].hp;
        assert!((14. * loss - expected).abs() < 1e-8, "{slope} slope at {metres} m");
    }
}

fn pilot(run: &mut Run, arms: Arms) -> Vehicle {
    let mine = armed(run, arms, [0., 0.]);
    run.vehicles.push(mine);
    run.stage.play = true;
    run.stage.outside = true;
    (run.player.x, run.player.z, run.player.motion.height) = (-mine.frame.size()[0] - 0.75, 0., mine.y);
    for _ in 0..26 {
        run.t += DT;
        run.work_door(true, DT);
    }
    assert!(run.riding());
    mine
}

#[test]
fn a_fatal_ram_preempts_fire_and_only_the_wreck_ejects_the_driver() {
    let mut run = flat(&[]);
    let mine = pilot(&mut run, Arms::Cannon);
    let pilot_hp = run.player.hp;
    run.vehicles[0].hp = 1.;
    run.vehicles[0].motion.speed = 8.;
    let victim = run.spawn(Kind::Husk, 0., -mine.frame.size()[2], 0.);
    run.host[victim].lift = 0.;
    run.host[victim].hurt = 0.16; // A recent bullet cannot make a body intangible.
    let held = crate::events::Held { fire: true, z: 1., ..Default::default() };
    run.man(&held, DT);
    let lost = run.vehicles[0];
    assert_eq!(lost.hp, 0.);
    assert!(run.host[victim].hp < run.host[victim].full);
    assert_eq!(lost.rounds(), mine.rounds());
    assert!(run.works.rounds.is_empty());
    assert!(run.pull(mine.id).is_none());
    run.man(&held, DT);
    assert_eq!(run.vehicles[0], lost, "no more driving after a lethal blow");
    run.vehicles[0].motion.speed = 0.;
    run.work_door(false, DT);
    for _ in 0..26 {
        run.work_door(true, DT);
    }
    assert!(run.riding(), "manual exit cannot skip the ejection");
    run.advance_motors(DT);
    assert!(!run.riding() && !run.vehicles[0].alive());
    let injured = run.player.hp;
    assert!(injured > 0. && injured < pilot_hp);
    run.advance_motors(DT);
    assert_eq!(run.player.hp, injured);
}

#[test]
fn a_walker_can_clear_a_skitter_and_a_continuous_contact_costs_only_once() {
    let mut run = flat(&[]);
    let mut mine = armed(&run, Arms::Machine, [0., 0.]);
    mine.motion.speed = 5.;
    mine.y = 1.5;
    run.vehicles.push(mine);
    let index = run.spawn(Kind::Skitter, 0., 0., 0.);
    let foe = &mut run.host[index];
    (foe.lift, foe.hp, foe.full) = (0., 100., 100.);
    run.runs_down(mine);
    assert_eq!(run.vehicles[0].hp, mine.hp);
    run.vehicles[0].y = 0.;
    run.runs_down(run.vehicles[0]);
    let charged = run.vehicles[0].hp;
    assert!(charged < mine.hp);
    // Even a pinned creature surviving the initial hit cannot recharge the
    // collision every time the damage flash wears off.
    let foe = &mut run.host[index];
    (foe.x, foe.z, foe.lift, foe.hurt) = (0., 0., 0., 0.);
    run.runs_down(run.vehicles[0]);
    assert_eq!(run.vehicles[0].hp, charged);
    run.host[index].x = 10.;
    run.runs_down(run.vehicles[0]);
    let foe = &mut run.host[index];
    assert_eq!(foe.crushed_by, None);
    assert!(foe.hp > 0. && foe.ordeal.up() == 0.);
    // The hull pushes even an already charged creature past its nearest edge.
    // Bring it all the way back inside on both axes for the next collision.
    (foe.x, foe.z, foe.lift) = (0., 0., 0.);
    run.runs_down(run.vehicles[0]);
    assert!(run.vehicles[0].hp < charged, "a new contact costs hull");
}

/// Pursuit requires the navigation field built when a mission is deployed.
/// Keep it local to this encounter, including when the ridge replaces flat ground.
fn hunting_ground(height: &dyn Fn(f64, f64) -> f64) -> crate::land::Land {
    use crate::land::{Land, ground};
    let bytes = ground::bytes(&ground::Ground {
        west: -32,
        north: -32,
        side: 65,
        height,
        flags: &|_, _| 0,
        sides: &[(0., 32.), (90., 32.), (180., 32.), (270., 32.)],
        solids: &[],
    });
    let mut land = Land::read(&bytes).expect("hunting ground");
    land.lead(0., 0., 1.5);
    land
}

#[test]
fn only_attacks_committed_to_the_occupied_hull_share_its_cap_and_land() {
    use crate::parts::Status;
    let mut run = flat(&[]);
    run.stand_on(hunting_ground(&|_, _| 0.));
    let mine = pilot(&mut run, Arms::Rack);
    let other = run.spawn(Kind::Husk, 0., -24., 0.);
    run.host[other].status = Status::Attack;
    let near = run.spawn(Kind::Husk, 0., -mine.frame.size()[2] - 0.75, 0.);
    run.host[near].cool = 0.;
    run.pursue(DT);
    assert_eq!(run.host[near].claw_hull, Some(mine.id), "an unrelated strike cannot occupy the face");
    let mut dismounted = run.clone();
    dismounted.leave_gun();
    let foe = &dismounted.host[near];
    (dismounted.player.x, dismounted.player.z, dismounted.player.motion.height) = (foe.x, foe.z - 0.5, foe.lift);
    let before = dismounted.player.hp;
    for _ in 0..30 {
        run.pursue(DT);
        dismounted.pursue(DT);
    }
    assert_eq!(run.vehicles[0].hp, mine.hp - 13.);
    assert_eq!(dismounted.player.hp, before, "no transfer to a soldier leaving the vehicle");
    assert_eq!(dismounted.vehicles[0].hp, mine.hp);
}

#[test]
fn a_locked_flicker_beam_hits_the_hull_once_and_stops_at_rising_ground() {
    use crate::flicker::Flicker;
    let mut field = flat(&[]);
    field.stand_on(hunting_ground(&|_, _| 0.));
    for (shift, ridge, expected) in [(0., false, 25.), (1., false, 25.), (4., false, 0.), (0., true, 0.)] {
        let mut run = field.clone();
        let mine = pilot(&mut run, Arms::Rack);
        let index = run.spawn(Kind::Husk, 0., -13., 0.);
        run.host[index].flicker = Some(Flicker::new(1847, false));
        for _ in 0..120 {
            run.pursue(DT);
            if run.host[index].flicker.as_ref().is_some_and(Flicker::locked) {
                break;
            }
        }
        assert!(run.host[index].flicker.as_ref().is_some_and(Flicker::locked));
        assert_eq!(run.vehicles[0].hp, mine.hp);
        run.vehicles[0].x = shift;
        if ridge {
            run.stand_on(hunting_ground(&|_, z| max(0., 4. - (z + 7.).abs())));
        }
        for _ in 0..50 {
            run.pursue(DT);
        }
        assert_eq!(mine.hp - run.vehicles[0].hp, expected, "shift {shift} ridge {ridge}");
    }
}
