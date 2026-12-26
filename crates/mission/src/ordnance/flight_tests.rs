//! Sweep tighter than the game tick. A pose that jumps over a ridge between ticks must fail too.
use super::{Attack, BOMB_END, Fletcher, GUN_END, LOCK, OPENS, OVER, RELEASE, unit_of};
use crate::land::Land;
use crate::land::ground::{Ground, bytes};
use crate::maths::hypot;

#[test]
fn the_fletcher_dives_levels_out_and_banks_away_on_the_original_clocks() {
    for attack in [Attack::Guns, Attack::Bomb, Attack::Observer] {
        let guns = attack == Attack::Guns;
        let path = Fletcher::plan(None, [0.; 3], if guns { 0. } else { -0.3 }, attack);
        let entry = path.craft(if attack == Attack::Observer { 0. } else { LOCK });
        assert!(entry.at[1] > 170. && (200.0..490.0).contains(&entry.at[2]) && entry.axes[2][1] < -0.6);
        if guns {
            assert_eq!(path.craft(OPENS).at, [0., 42., 86.]);
            assert!((path.craft(OPENS + 2.4).at[1] - 18.).abs() < 1e-8);
        } else {
            let release = path.craft(RELEASE);
            let [_, y, z] = release.place([0., -1.5, 0.]);
            assert!((z - 22.88).abs() < 1e-8 && y == 17.5 && release.axes[2][1] == 0.);
            assert_eq!(path.craft(OVER).at, [0., 19., 0.]);
        }
        let exit = path.craft(if guns { GUN_END } else { BOMB_END });
        assert!(exit.at[1] > 650. && exit.at[2] < -400. && exit.axes[2][1] > 0.9);
        let turn = if guns { OPENS + 2.4 } else { OVER };
        let bank = path.craft(turn + 1.);
        assert!(bank.axes[0][1] < -0.15 && bank.at[0] < -4. && bank.axes[2][0] < 0.);
        assert!(exit.at[0] < -120. && exit.axes[0][1].abs() < 0.001);
    }
}

#[test]
fn a_closed_ridge_a_wingtip_mast_and_a_far_cliff_are_cleared_in_one_smooth_pass() {
    let land = Land::read(&bytes(&Ground {
        west: -190,
        north: -190,
        side: 381,
        height: &|_, z| {
            if z == 109. {
                126.
            } else if z == -155. {
                204.
            } else {
                0.
            }
        },
        flags: &|_, z| u8::from(z == 109. || z == -155.),
        sides: &[(0., 180.), (90., 180.), (180., 180.), (270., 180.)],
        solids: &[(0, [8.4, 0., -8.35], [0.15, 38., 0.15], 0.48)],
    }))
    .expect("ground");
    assert!(!land.open(0., 109.));
    for attack in [Attack::Guns, Attack::Bomb, Attack::Observer] {
        let guns = attack == Attack::Guns;
        let path = Fletcher::plan(Some(&land), [0.; 3], if guns { 0. } else { -0.3 }, attack);
        assert!(path.dive > 0. && path.climb > 0.);
        let at = if guns { OPENS + 86. / 62. } else { OVER };
        let overhead = path.craft(at);
        assert!(overhead.at[2].abs() < 1e-6 && (path.crossing_y() - overhead.at[1]).abs() < 1e-6);
        let end = if guns { GUN_END } else { BOMB_END };
        let mut t = if attack == Attack::Observer { 0. } else { LOCK };
        while t <= end {
            let craft = path.craft(t);
            let [x, y, z] = craft.at;
            assert!(y >= land.flight_top(x, z, 9.5) + 14.99, "{guns} at {t}: {:?}", craft.at);
            let before = path.craft(t - 0.0001).at;
            let after = path.craft(t + 0.0001).at;
            let tangent = unit_of(core::array::from_fn(|i| after[i] - before[i]));
            let error: [f64; 3] = core::array::from_fn(|i| tangent[i] - craft.axes[2][i]);
            assert!(hypot(&error) < 0.001, "{guns} at {t}: {error:?}");
            t += 1. / 240.;
        }
    }
}

#[test]
fn the_attack_only_rises_when_the_departure_alone_cannot_clear_a_cliff() {
    // Span both turns. At 240 m every jet can climb in time. At 200 m the gunner needs a higher attack.
    for distance in [240., 200.] {
        let land = Land::read(&bytes(&Ground {
            west: -128,
            north: -258,
            side: 257,
            height: &|_, z| if z < -distance { 300. } else { 0. },
            flags: &|_, _| 1,
            sides: &[(0., 12.), (90., 12.), (180., 12.), (270., 12.)],
            solids: &[],
        }))
        .expect("cliff");
        for attack in [Attack::Guns, Attack::Bomb, Attack::Observer] {
            let guns = attack == Attack::Guns;
            let path = Fletcher::plan(Some(&land), [0.; 3], if guns { 0. } else { -0.3 }, attack);
            assert_eq!(path.lift > 0., guns && distance == 200.);
            assert_eq!(path.dive, 0.);
            assert!(path.climb > 0.);
            let mut age = if guns { OPENS + 2.4 } else { OVER };
            while path.craft(age).at[2] >= -258. {
                let [x, y, z] = path.craft(age).at;
                assert!(y >= land.flight_top(x, z, 10.) + 14.99);
                age += 1. / 240.;
            }
        }
    }
}

#[test]
fn a_mast_under_the_departing_wing_picks_the_clear_turn() {
    for attack in [Attack::Bomb, Attack::Guns, Attack::Observer] {
        let yaw = if attack == Attack::Guns { 0. } else { -0.3 };
        let clear = Fletcher::plan(None, [0.; 3], yaw, attack);
        let turn = if attack == Attack::Guns { OPENS + 2.4 } else { OVER };
        let [x, _, z] = clear.craft(turn + 1.8).at;
        let land = Land::read(&bytes(&Ground {
            west: -100,
            north: -260,
            side: 261,
            height: &|_, _| 0.,
            flags: &|_, _| 0,
            sides: &[(0., 240.), (90., 240.), (180., 240.), (270., 240.)],
            solids: &[(0, [x, 0., z], [0.5, 245., 0.5], 0.25)],
        }))
        .expect("tower to the right");
        let left = Fletcher::plan(Some(&land), [0.; 3], yaw, attack);
        assert_eq!(left.turn, -1.);
        assert_eq!((left.climb, left.lift), (0., 0.));
        assert_eq!(left.craft(turn).at, clear.craft(turn).at);
        assert!(left.craft(turn + 1.).axes[0][1] > 0.);
        assert!(left.craft(turn + 1.8).at[0] > 20.);
    }
}
