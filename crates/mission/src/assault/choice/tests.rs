use super::*;
use crate::assault::library::ALL;
use crate::faction::Rifle;
use crate::flicker::Flicker;
use crate::foes::steps::{CONTACT_CLOSE, RECOVER_CLOSE, harm, reach, rest};
use crate::traversal::Motion;
use crate::{Options, Profile, Run};

fn pair(kind: Kind) -> (Enemy, Player) {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 71);
    let index = run.spawn(kind, 0., 0., 0.);
    let mut foe = run.host.remove(index);
    foe.cool = 0.;
    foe.lift = 0.;
    let me = Player { x: 0., z: 1., vx: 0., vz: 0., hp: 100., motion: Motion::IDLE, ..run.player };
    (foe, me)
}

fn view<'a>(foe: &'a Enemy, target: &'a Player) -> Context<'a> {
    Context {
        foe,
        target,
        level: 1,
        seed: 0,
        last: None,
        exposed: 1.2,
        allies: 0,
        clustered: false,
        wall: false,
        hidden: false,
        restrained: false,
        roused: true,
    }
}

fn decisions(ctx: Context<'_>) -> impl Iterator<Item = Move> {
    (0..1024).filter_map(move |seed| select(&Context { seed, ..ctx }))
}

fn sees(ctx: Context<'_>, action: Move) -> bool {
    decisions(ctx).any(|choice| choice == action)
}

#[test]
fn page_and_room_name_every_move_once_and_in_order() {
    let shared = include_str!("../../../../../shared/attackNames.ts");
    let names = shared.split_once("attackNames = [").unwrap().1.split_once(']').unwrap().0;
    let mut names = names.split(',').map(|name| name.trim().trim_matches(['\'', '"'])).filter(|name| !name.is_empty());
    for (i, action) in ALL.iter().enumerate() {
        assert_eq!(names.next(), Some(action.name()));
        assert!(!ALL[..i].iter().any(|old| old.name() == action.name()));
    }
    assert_eq!(names.next(), None);
}

#[test]
fn warnings_keep_the_existing_claw_clock_and_enough_time_to_read_a_gun() {
    for (action, bug) in [(Bite, true), (Swipe, false)] {
        let spec = action.spec();
        assert_eq!(
            (spec.wind, spec.damage, spec.radius, spec.cooldown),
            (CONTACT_CLOSE, harm(bug), reach(bug), rest(bug))
        );
        assert!((spec.wind + spec.active + spec.recovery - RECOVER_CLOSE).abs() < 1e-9);
    }
    for (class, drills) in [
        (Class::Light, &[Grenade, Advance, Flank][..]),
        (Class::Heavy, &[Suppress, Brace, Breach][..]),
        (Class::Scout, &[Predict, Trap, Mark, Photon, Torrent, Lance, Salvo][..]),
    ] {
        for drill in drills {
            assert!(drill.spec().wind >= class.issue().ready, "{drill:?}");
        }
    }
    for &action in ALL {
        let spec = action.spec();
        if spec.damage > 0. {
            assert!(spec.wind >= CONTACT_CLOSE);
        }
        if matches!(
            action,
            Throw
                | Stomp
                | Debris
                | ChainRush
                | WallRebound
                | Execution
                | Tendril
                | Detonate
                | Corruption
                | Order
                | Barrage
                | Guard
        ) {
            assert!(spec.wind > 0.5);
        }
    }
}

#[test]
fn every_special_is_reachable_with_the_correct_actor_on_normal() {
    let mut found = Vec::new();
    let mut check = |foe: &Enemy, target: Player, expected: &[Move]| {
        let ctx = Context { wall: true, allies: 2, ..view(foe, &target) };
        let mut seen = Vec::new();
        for action in decisions(ctx) {
            assert!(expected.contains(&action), "unexpected {action:?} for {expected:?}");
            if !seen.contains(&action) {
                seen.push(action);
            }
            if !found.contains(&action) {
                found.push(action);
            }
        }
        for action in expected {
            assert!(seen.contains(action), "unreachable {action:?} in {seen:?}");
        }
    };
    let (mut bug, me) = pair(Kind::Skitter);
    check(&bug, me, &[Latch, Rake]);
    bug.lift = 1.2;
    check(&bug, Player { z: 4., ..me }, &[Pounce, Ambush]);
    let (mut husk, _) = pair(Kind::Husk);
    check(&husk, Player { z: 6., ..me }, &[Charge]);
    husk.hp = husk.full * 0.32;
    check(&husk, me, &[Flurry, Grab, Slam, Desperation]);
    husk.flicker = Some(Flicker::new(123, false));
    check(&husk, me, &[Discharge]);
    check(&husk, Player { z: 11., ..me }, &[Sweep, Pulse, Eruption, FlankShot]);
    let (mut boss, _) = pair(Kind::Bulwark);
    let close = Player { z: 3.5, ..me };
    check(&boss, close, &[Throw, Stomp, Debris]);
    boss.form = 1;
    check(&boss, close, &[ChainRush, WallRebound, Execution]);
    boss.form = 2;
    check(&boss, close, &[Tendril, Detonate, Corruption]);
    boss.form = 3;
    check(&boss, close, &[Order, Barrage, Guard]);
    let (nest, _) = pair(Kind::Nest);
    check(&nest, me, &[Whip, Hatch, Rupture]);

    let (mut soldier, _) = pair(Kind::Soldier);
    for (faction, drill) in
        [(Gun::Crimson, Photon), (Gun::Jovian, Torrent), (Gun::Saturnian, Lance), (Gun::Dorset, Salvo)]
    {
        let arm = |class| {
            let mut gun = Rifle::new(soldier.id, class);
            gun.faction = faction;
            gun
        };
        soldier.rifle = Some(arm(Class::Light));
        check(&soldier, Player { z: 12., ..me }, &[Advance, Roll, Flank, Grenade, drill]);
        soldier.rifle = Some(arm(Class::Heavy));
        check(&soldier, me, &[Bash]);
        check(&soldier, Player { z: 7., ..me }, &[Breach, Suppress, Brace, drill]);
        soldier.rifle = Some(arm(Class::Scout));
        check(&soldier, Player { z: 10., vx: 3., ..me }, &[Trap, Relocate, Mark, Predict, drill]);
    }
    for &action in ALL {
        assert_eq!(found.contains(&action), !matches!(action, Bite | Swipe), "{action:?}");
    }
}

#[test]
fn losing_shoulders_or_a_rebound_surface_changes_the_guardians_options() {
    let (mut foe, mut me) = pair(Kind::Bulwark);
    me.z = 3.5;
    foe.form = 1;
    assert!(!sees(view(&foe, &me), WallRebound));
    assert!(sees(Context { wall: true, ..view(&foe, &me) }, WallRebound));
    for (form, move_needing_an_arm) in [(0, Throw), (1, Execution), (2, Tendril), (3, Guard)] {
        foe.form = form;
        foe.mask = 1;
        assert!(sees(view(&foe, &me), move_needing_an_arm));
        foe.mask = 3;
        assert!(!sees(view(&foe, &me), move_needing_an_arm));
        assert!(decisions(view(&foe, &me)).next().is_some());
    }
}

#[test]
fn holds_respect_immunity_and_jump_and_an_ambush_needs_cover_or_height() {
    for (kind, hold) in [(Kind::Husk, Grab), (Kind::Skitter, Latch), (Kind::Bulwark, Throw)] {
        let (foe, mut me) = pair(kind);
        assert!(sees(view(&foe, &me), hold));
        assert!(!sees(Context { restrained: true, ..view(&foe, &me) }, hold));
        assert!(!sees(Context { hidden: true, ..view(&foe, &me) }, hold));
        me.motion.kind = Travel::Jump;
        assert!(!sees(view(&foe, &me), hold));
    }
    let (mut bug, mut me) = pair(Kind::Skitter);
    me.z = 4.;
    assert!(!sees(view(&bug, &me), Ambush));
    assert!(sees(Context { hidden: true, ..view(&bug, &me) }, Ambush));
    bug.lift = 1.;
    assert!(sees(view(&bug, &me), Ambush));
}

#[test]
fn no_orders_for_an_empty_pack_and_no_predictions_without_observed_motion() {
    let (mut tyrant, mut me) = pair(Kind::Bulwark);
    tyrant.form = 3;
    me.z = 11.;
    assert!(!sees(view(&tyrant, &me), Order));
    let (mut scout, _) = pair(Kind::Soldier);
    let gun = Rifle::new(scout.id, Class::Scout);
    scout.rifle = Some(gun);
    assert!(!sees(view(&scout, &me), Mark));
    assert!(!sees(view(&scout, &me), Predict));
    me.vx = 2.;
    assert!(sees(view(&scout, &me), Predict));
    scout.rifle.as_mut().unwrap().reloading = true;
    assert_eq!(decisions(view(&scout, &me)).next(), None);
    scout.rifle = Some(gun);
    scout.rifle.as_mut().unwrap().suppressed = 1.;
    assert_eq!(decisions(view(&scout, &me)).next(), None);
    let (nest, _) = pair(Kind::Nest);
    assert!(!sees(Context { allies: 5, ..view(&nest, &me) }, Hatch));
    assert!(!sees(Context { roused: false, ..view(&nest, &me) }, Hatch), "nobody to hatch for");
}

#[test]
fn the_same_decision_replays_and_a_harder_fight_keeps_basic_attacks() {
    let (mut foe, mut me) = pair(Kind::Husk);
    let baseline = view(&foe, &me);
    let mut previous = 0;
    for level in 0..5 {
        let ctx = Context { level, ..baseline };
        let count = decisions(ctx).count();
        assert!(count > previous && count < 1024);
        previous = count;
        for seed in [0, 1, 17, 337, 1009, u32::MAX] {
            let chosen = select(&Context { seed, ..ctx });
            assert_eq!(chosen, select(&Context { seed, ..ctx }));
        }
    }
    assert!(!sees(Context { last: Some(Slam), ..baseline }, Slam));
    assert!(!sees(baseline, Desperation));
    let minor = decisions(baseline).count();
    assert!(decisions(Context { exposed: 3., ..baseline }).count() > minor);
    foe.rank = Rank::Major;
    assert!(decisions(view(&foe, &me)).count() > minor);
    me.z = 80.;
    assert_eq!(decisions(view(&foe, &me)).next(), None);
    me.z = 1.;
    me.hp = 0.;
    assert_eq!(decisions(view(&foe, &me)).next(), None);
    me.hp = 100.;
    foe.hp = 0.;
    assert_eq!(decisions(view(&foe, &me)).next(), None);
}

#[test]
fn injured_husks_keep_their_other_attacks_and_can_still_fight_at_low_health() {
    let (mut husk, me) = pair(Kind::Husk);
    let far = Player { z: 5., ..me };
    for injury in [0, 1, 2, 3] {
        husk.intent.disabled = injury;
        let near = view(&husk, &me);
        assert_eq!(sees(near, Grab), injury & 1 == 0);
        assert_eq!(sees(near, Flurry), injury & 1 == 0);
        assert_eq!(sees(view(&husk, &far), Charge), injury & 2 == 0);
        assert!(sees(near, Slam));
        assert!(!sees(near, Desperation));
    }
    husk.hp = 1.;
    assert!(sees(view(&husk, &me), Desperation));
}

#[test]
fn a_flicker_sweeps_strafers_and_eruptions_favour_a_stationary_target() {
    let (mut foe, mut me) = pair(Kind::Husk);
    foe.flicker = Some(Flicker::new(123, false));
    me.z = 10.;
    let moving = Player { vx: 3., ..me };
    let stationary = view(&foe, &me);
    let crossing = view(&foe, &moving);
    let count = |ctx, action| decisions(ctx).filter(|&selected| selected == action).count();
    assert!(count(crossing, Sweep) > count(stationary, Sweep));
    assert!(count(crossing, Eruption) < count(stationary, Eruption));
}

#[test]
fn a_pack_arriving_together_includes_both_ordinary_and_special_attacks() {
    let (mut foe, mut me) = pair(Kind::Skitter);
    me.z = 5.;
    let mut leaps = 0;
    for id in 1..=20 {
        foe.id = id;
        if select(&view(&foe, &me)) == Some(Pounce) {
            leaps += 1;
        }
    }
    assert!((1..20).contains(&leaps));
}
