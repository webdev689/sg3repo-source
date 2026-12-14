//! Combat agrees to the bit wherever it runs: the scripted run moves to the fingerprint pinned in
//! `crates/combat/agreed.txt`, which the page's test of the same through WebAssembly holds too.

use combat::Weapon;
use combat::agreement::{SCRIPT, fingerprint, run};
use combat::aim::{PITCH_LIMIT, RAISE_TICKS};
use combat::blade::Way;
use combat::rifle::{Action, PLACEHOLDER_ROUNDS};

/// The value pinned under `name` in the one file both languages read: lines of a name, a space, then the value.
fn pinned(name: &str) -> &'static str {
    let pins = include_str!("../agreed.txt");
    pins.lines().find_map(|line| line.strip_prefix(name)?.strip_prefix(' ')).expect(name)
}

#[test]
fn the_scripted_run_moves_to_its_pinned_fingerprint() {
    // Both languages' tests hold this value; a change to what combat does changes it in both, on purpose.
    assert_eq!(format!("{:016x}", fingerprint()), pinned("combat.agreement"));
}

#[test]
fn the_script_draws_and_puts_away_both_weapons_and_swings_every_way() {
    let run = run();
    assert_eq!(run.len(), SCRIPT.iter().map(|(ticks, _)| *ticks as usize).sum::<usize>());
    for weapon in Weapon::ALL {
        assert!(
            run.iter().any(|fighter| fighter.arms.moving.is_some_and(|moving| moving.weapon == weapon && moving.draw))
        );
        assert!(
            run.iter().any(|fighter| fighter.arms.moving.is_some_and(|moving| moving.weapon == weapon && !moving.draw))
        );
    }
    for way in Way::CHAIN {
        assert!(
            run.iter().any(|fighter| fighter.arms.blade.swinging.is_some() && fighter.arms.blade.way == way),
            "{way:?}"
        );
    }
    assert!(run.iter().filter(|fighter| fighter.arms.did.landed).count() >= 6);
    assert!(run.last().is_some_and(|fighter| fighter.arms.hand.is_none() && fighter.arms.moving.is_none()));
}

#[test]
fn the_script_spends_and_changes_a_magazine_asks_a_change_mid_shot_and_aims_to_the_sights() {
    let run = run();
    assert!(run.iter().any(|fighter| fighter.arms.rifle.spent == PLACEHOLDER_ROUNDS));
    assert!(run.iter().any(|fighter| fighter.arms.rifle.asked));
    let reloads = run.windows(2).filter(|pair| {
        pair[0].arms.rifle.action != Action::Reloading && pair[1].arms.rifle.action == Action::Reloading
    });
    assert!(reloads.count() >= 3, "a change asked mid-shot, one on the last round and one on the key");
    let pulled = run.iter().filter(|fighter| fighter.arms.did.pulled).count();
    let shot = run.iter().filter(|fighter| fighter.arms.did.shot).count();
    assert!(pulled > usize::try_from(PLACEHOLDER_ROUNDS).unwrap() && pulled == shot, "{pulled} pulled, {shot} shot");
    assert!(run.iter().any(|fighter| fighter.arms.aim.raised == RAISE_TICKS && fighter.arms.aim.holding));
    let ran = run
        .iter()
        .any(|fighter| fighter.body.pose() == walker::Pose::Running && fighter.arms.ready() == Some(Weapon::Rifle));
    assert!(ran, "never ran with the rifle in hand");
    let turned = run.iter().any(|fighter| fighter.arms.aim.yaw < 0.0 && fighter.arms.aim.pitch < 0.0);
    let limited = run.iter().any(|fighter| fighter.arms.aim.pitch == PITCH_LIMIT);
    assert!(turned && limited, "the look never wrapped and tilted up, or never met its limit");
}

#[test]
fn every_fighter_of_the_run_comes_back_from_its_numbers_but_for_what_it_did() {
    for (tick, fighter) in run().into_iter().enumerate() {
        let back = combat::Fighter::from_floats(&fighter.to_floats());
        let undone = combat::Fighter { arms: combat::Arms { did: combat::Did::default(), ..fighter.arms }, ..fighter };
        assert_eq!(back, Some(undone), "tick {tick}: {:?}", fighter.arms);
    }
}
