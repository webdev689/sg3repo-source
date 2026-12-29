//! Drive the real crew trigger and flight clock on a flat deployment, without moving its target.
use super::*;
use crate::conquest::tests::{change, conquest, deployed, orders, quiet, stand, ticks};
use crate::events::Held;
use crate::land::ground::{self, Ground};
use crate::vehicle::arms::{Arms, Trigger};

const DT: f64 = 1. / 60.;
const GUNS: [(Arms, u32, u32); 9] = [
    (Arms::Roof, 600, 6),
    (Arms::Rack, 8, 0),
    (Arms::Autocannon, 200, 6),
    (Arms::Cannon, 31, 1),
    (Arms::Launcher, 48, 2),
    (Arms::Machine, 240, 10),
    (Arms::Repeater, 120, 5),
    (Arms::Siege, 20, 1),
    (Arms::Salvo, 36, 3),
];

fn range(arms: Arms, side: Side) -> (Run, Crew) {
    static START: std::sync::OnceLock<Run> = std::sync::OnceLock::new();
    let mut run = START
        .get_or_init(|| {
            let bytes = ground::bytes(&Ground {
                west: -360,
                north: -360,
                side: 181,
                height: &|_, _| 0.,
                flags: &|_, _| 0,
                sides: &[(0., 354.), (90., 354.), (180., 354.), (270., 354.)],
                solids: &[],
            });
            let mut land = Land::read(&bytes).unwrap();
            land.step = 4.;
            let mut run = deployed(&mut land, &orders(7, 1, true));
            ticks(&mut run, 1, Held::default());
            stand(&mut run, [-300., -300.]);
            run
        })
        .clone();
    change(&mut run, |fight, run| {
        run.host.clear();
        fight.friends.clear();
        fight.armour.falls.push(Fall { arms, side, spot: [140., 192.], yaw: 0., at: run.t - LANDS - 1. });
        fight.land_vehicles(run);
    });
    let mut crew = conquest(&run).armour.crews[0];
    crew.cool = 0.;
    run.car(crew.id).unwrap().running = true;
    (run, crew)
}

fn target(run: &mut Run, crew: Crew, distance: f64) -> u32 {
    let at = run.vehicle(crew.id).unwrap().point([0., 0., -distance]);
    run.n += 1;
    let mut hull = Vehicle::new(run.n, Frame::Meerkat, None, at, 0.);
    hull.hostile = crew.side == Side::Ours;
    run.vehicles.push(hull);
    hull.id
}

fn step(run: &mut Run, crew: &mut Crew, fire: bool) {
    run.t += DT;
    change(run, |fight, run| {
        fight.t += DT;
        if fire {
            fight.crew_fires(run, crew, DT);
        }
        fight.shells_land(run);
    });
    run.fly_rounds(DT);
}

#[test]
fn each_army_uses_the_fitted_gun_stock_cycle_and_real_projectile() {
    for side in Side::BOTH {
        for (arms, stock, burst) in GUNS {
            let (mut run, mut crew) = range(arms, side);
            let id = crew.id;
            let car = *run.vehicle(id).unwrap();
            assert_eq!(car.arms(), Some(arms));
            assert_eq!(crew.gear.or(car.roam).unwrap().arms, arms);
            assert_eq!(car.rounds(), [stock, stock]);
            let foe = target(&mut run, crew, 38.);
            let mut fired = 0;
            let mut last = -10.;
            let mut warned = false;
            let mut flew = false;
            for _ in 0..300 {
                let firing = burst == 0 || fired < burst;
                step(&mut run, &mut crew, firing);
                warned |= crew.duty == Duty::Warn;
                flew |= run.works.rounds.iter().any(|round| round.by == Trigger::Crew(side));
                let gun = run.vehicle(id).unwrap().turret;
                if gun.spent != fired {
                    assert!(warned && run.t >= arms.warning(), "{arms:?} skipped its warning");
                    assert!(run.t - last >= arms.gun().gap - 1e-8, "{arms:?} fired before ready");
                    assert_eq!(gun.wait, arms.gun().gap);
                    assert!(gun.heat >= arms.gun().heat);
                    last = run.t;
                    fired += 1;
                    if fired == burst {
                        let pause = if car.frame == Frame::Meerkat { Duty::Open } else { Duty::Hold };
                        assert_eq!(crew.duty, pause, "{arms:?} burst should end here");
                    }
                }
            }
            assert_eq!(warned, arms != Arms::Rack);
            assert_eq!(flew, !matches!(arms, Arms::Rack | Arms::Roof | Arms::Cannon), "{side:?} {arms:?}");
            assert_eq!(run.vehicle(id).unwrap().rounds(), [stock - burst, stock], "{side:?} {arms:?}");
            let hit = run.vehicle(foe).unwrap();
            assert_eq!(hit.hp < hit.full, arms != Arms::Rack, "{side:?} {arms:?} missed");
            assert_eq!((run.kills, run.hit), (0, 0.));
        }
    }
}

#[test]
fn an_unreachable_lob_or_a_friendly_at_the_impact_point_cancels_the_warning() {
    for arms in [Arms::Launcher, Arms::Salvo] {
        let (mut run, mut crew) = range(arms, Side::Ours);
        let id = target(&mut run, crew, 80.);
        let car = *run.vehicle(crew.id).unwrap();
        assert!(!car.ranges(car.point([0., 1.3, -80.])));
        for _ in 0..90 {
            step(&mut run, &mut crew, true);
        }
        assert_eq!(crew.mark, None);
        run.car(id).unwrap().z = car.z - 36.;
        for _ in 0..90 {
            step(&mut run, &mut crew, true);
            if crew.duty == Duty::Warn {
                break;
            }
        }
        assert_eq!(crew.duty, Duty::Warn);
        stand(&mut run, [car.x + 2., car.z - 36.]);
        for _ in 0..150 {
            step(&mut run, &mut crew, true);
        }
        assert_eq!(crew.duty, Duty::Hold);
        assert_eq!(run.vehicle(crew.id).unwrap().turret.spent, 0);
    }
}

#[test]
fn a_crew_explosion_keeps_its_side_when_the_shooter_changes_hands_in_flight() {
    for side in Side::BOTH {
        for arms in [Arms::Launcher, Arms::Siege, Arms::Salvo] {
            let (mut run, mut crew) = range(arms, side);
            let id = target(&mut run, crew, 32.);
            for _ in 0..180 {
                step(&mut run, &mut crew, true);
                if !run.works.rounds.is_empty() {
                    break;
                }
            }
            assert_eq!(run.works.rounds.len(), 1);
            let old = run.car(crew.id).unwrap();
            old.hostile = !old.hostile;
            let enemy = *run.vehicle(id).unwrap();
            let mut ally = enemy;
            ally.id = id + 1;
            ally.hostile = !enemy.hostile;
            ally.x += 4.;
            run.vehicles.push(ally);
            stand(&mut run, [enemy.x - 1., enemy.z + 3.]);
            run.player.y = 1.6;
            let health = run.player.hp;
            for _ in 0..150 {
                step(&mut run, &mut crew, false);
            }
            assert!(run.vehicle(id).unwrap().hp < enemy.hp, "{side:?} {arms:?}");
            assert_eq!(run.vehicle(ally.id).unwrap().hp, ally.hp);
            assert_eq!(run.player.hp < health, side == Side::Theirs);
            assert_eq!((run.kills, run.hit), (0, 0.));
        }
    }
}

#[test]
fn a_hot_field_weapon_must_cool_before_warning_and_only_spends_its_last_round_once() {
    for arms in [Arms::Machine, Arms::Autocannon, Arms::Repeater, Arms::Launcher, Arms::Salvo] {
        let (mut run, mut crew) = range(arms, Side::Theirs);
        target(&mut run, crew, 34.);
        let car = run.car(crew.id).unwrap();
        car.turret.spent = car.rounds()[1] - 1;
        car.turret.heat = 1.1;
        car.turret.locked = true;
        for _ in 0..480 {
            step(&mut run, &mut crew, true);
            let car = run.vehicle(crew.id).unwrap();
            if car.turret.locked {
                assert_eq!(crew.duty, Duty::Hold);
                assert_eq!(car.rounds()[0], 1);
            }
        }
        let car = run.vehicle(crew.id).unwrap();
        assert_eq!(car.turret.spent, arms.stock(1), "{arms:?}");
    }
}

#[test]
fn a_recruit_on_the_roof_requires_a_clear_sightline_and_a_real_gun() {
    let (mut run, crew) = range(Arms::Roof, Side::Ours);
    let id = target(&mut run, crew, 30.);
    let mut roof = *run.vehicle(crew.id).unwrap();
    let foe = run.vehicle(id).unwrap();
    assert_eq!(conquest(&run).roof_target(&run, &roof), Some([foe.x, foe.y + 1.3, foe.z]));
    roof.field_arms = Some(Arms::Rack);
    assert_eq!(conquest(&run).roof_target(&run, &roof), None);
    roof.field_arms = Some(Arms::Roof);
    let friendly = target(&mut run, crew, 15.);
    run.car(friendly).unwrap().hostile = false;
    assert_eq!(conquest(&run).roof_target(&run, &roof), None);
}

#[test]
fn boarding_preserves_every_armament_and_a_supply_rack_cannot_fire() {
    for (arms, stock, _) in GUNS {
        let (mut run, crew) = range(arms, Side::Ours);
        let id = crew.id;
        run.car(id).unwrap().running = false;
        quiet(&mut run, 1., Held::default());
        let hull = run.car(id).unwrap();
        hull.turret.spent = 1;
        hull.turret.wait = 1.5;
        let [x, _, z] = hull.point([hull.frame.size()[0] + 0.8, 0., 0.]);
        stand(&mut run, [x, z]);
        quiet(&mut run, 0.6, Held { interact: true, ..Held::default() });
        let gunner = run.gunner.expect("boarded the field vehicle");
        let car = *run.vehicle(id).unwrap();
        assert_eq!(gunner.car, id);
        assert_eq!(gunner.guns(&car), arms != Arms::Rack);
        assert_eq!(car.arms(), Some(arms));
        assert_eq!(car.rounds(), [stock - 1, stock]);
        assert!(run.pull(id).is_none(), "same reload, {arms:?}");
        quiet(&mut run, 1.1, Held { fire: true, brake: true, ..Held::default() });
        let after = run.vehicle(id).unwrap();
        assert_eq!(after.rounds()[0] < stock - 1, arms != Arms::Rack, "{arms:?}");
    }
}

#[test]
fn a_field_tank_has_one_real_suspension_and_an_open_plate_after_each_shot() {
    for arms in [Arms::Autocannon, Arms::Launcher] {
        let (mut run, crew) = range(arms, Side::Ours);
        let id = crew.id;
        run.car(id).unwrap().running = false;
        quiet(&mut run, 0.8, Held::default());
        let mut driver = conquest(&run).armour.crews[0];
        driver.handoff = run.t + 10.;
        run.car(id).unwrap().running = true;
        assert!(run.pull(id).is_some());
        change(&mut run, |fight, run| fight.drives_on(run, &mut driver, DT));
        let after = run.vehicle(id).unwrap();
        assert!(after.roam.is_none() && driver.gear.is_some());
        assert_eq!(after.plate, 1.);
        assert!(after.motion.speed < -0.02, "the shot pushes the hull back");
        run.t += OPEN + DT;
        change(&mut run, |fight, run| fight.drives_on(run, &mut driver, DT));
        assert_eq!(run.vehicle(id).unwrap().plate, SHUT);
    }
}

#[test]
fn a_drill_reaches_the_field_crews_detached_running_gear() {
    let (mut run, crew) = range(Arms::Roof, Side::Ours);
    let id = crew.id;
    let hull = *run.vehicle(id).unwrap();
    assert!(hull.roam.is_none());
    let [x, _, z] = hull.point([hull.frame.size()[0] + 0.8, 0., 0.]);
    stand(&mut run, [x, z]);
    change(&mut run, |fight, _| {
        fight.crew_gear_mut(id).expect("army chassis").condition.sides[1] = 0.8;
    });
    run.tool = Some(crate::repairs::Carried::new(0));
    assert_eq!(run.mendable(), Some(id));
    run.command(crate::Command::Utility);
    for _ in 0..150 {
        run.t += DT;
        run.mend(&Held { fire: true, ..Held::default() });
    }
    assert!(!conquest(&run).crew_gear(id).unwrap().condition.needs_mending());
    assert_eq!(run.vehicle(id).unwrap().hp, hull.hp);
    assert!(run.vehicle(id).unwrap().roam.is_none());
}
