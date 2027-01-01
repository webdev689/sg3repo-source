//! The mission agrees to the bit wherever it runs: the pilot's campaign and vault practice move to the fingerprint
//! pinned in `crates/mission/agreed.txt`, which the page's test of the same through WebAssembly holds too; and what
//! they fly through covers the Bulwark's brood, its roar and both its deaths.

use mission::Event;
use mission::agreement::{Pilot, fingerprint};
use mission::tables::Step;
use std::collections::BTreeSet;

/// The value pinned under `name` in the one file both languages read: lines of a name, a space, then the value.
fn pinned(name: &str) -> &'static str {
    let pins = include_str!("../agreed.txt");
    pins.lines().find_map(|line| line.strip_prefix(name)?.strip_prefix(' ')).expect(name)
}

#[test]
fn the_campaign_moves_to_its_pinned_fingerprint() {
    // Both languages' tests hold this value; a change to what the mission does changes it in both, on purpose.
    assert_eq!(format!("{:016x}", fingerprint()), pinned("mission.agreement"));
}

#[test]
fn the_fingerprint_is_the_same_flight_twice_and_moves_with_the_run() {
    assert_eq!(fingerprint(), fingerprint());
    let mut pilot = Pilot::new();
    let before = pilot.run.fingerprint();
    assert!(pilot.fly());
    assert_ne!(pilot.run.fingerprint(), before);
}

#[test]
fn the_flights_meet_the_brood_the_roar_and_both_deaths() {
    let mut pilot = Pilot::new();
    let mut said = BTreeSet::new();
    let mut gallery = Vec::new();
    let (mut broken, mut killed, mut emerged) = (0, 0, false);
    while pilot.fly() {
        for event in pilot.run.drain() {
            if let Event::Fx { name, voice, .. } = event {
                if name.starts_with("flicker") {
                    gallery.push(name);
                }
                said.insert(name);
                said.extend(voice);
            }
        }
        broken = broken.max(pilot.run.pods_broken);
        killed = killed.max(pilot.run.brood_kills);
        emerged |= pilot.practice.is_some() && pilot.run.step == Step::Emerge;
    }
    assert!(gallery.starts_with(&["flickerIdle", "flickerCharge", "flickerFire", "flickerShift"]), "{gallery:?}");
    assert_eq!(gallery.last(), Some(&"flickerDeath"));
    assert!(said.contains("shrikeDown"), "the pilot missed the roof encounter after the recorders");
    for cue in ["bwSeed", "bwHatch", "bwRage", "bwDeath", "bwDeathR"] {
        assert!(said.contains(cue), "the flights never said {cue}");
    }
    assert!(broken > 0 && killed > 0, "pods shot {broken}, hatchlings killed {killed}");
    assert!(emerged, "the practice never reached the surface");
}

#[test]
fn the_pilot_boards_from_the_finished_meeting_and_walks_before_practice() {
    let mut pilot = Pilot::new();
    let mut recruit = None;
    while !pilot.run.debriefed() {
        assert!(pilot.fly() && pilot.practice.is_none(), "the campaign never finished");
        let step = pilot.run.step;
        if let Some(intro) = &pilot.run.profile.intro {
            assert_eq!(intro.seed, *recruit.get_or_insert(intro.seed), "the recruit changed during {step:?}");
            assert_eq!(intro.commander, step == Step::Meeting, "commander status at {step:?}");
            if matches!(step, Step::Foundries | Step::Pledge | Step::Meeting) {
                assert_eq!((&*intro.vessel, intro.livery), ("Wayfarer", 2));
            } else {
                assert!(intro.vessel.is_empty(), "premature commission at {step:?}");
            }
        } else {
            assert!(matches!(step, Step::Crossing | Step::Account), "missing recruit at {step:?}");
        }
        pilot.run.drain();
    }
    assert!(pilot.run.paused && pilot.run.profile.cleared);
    let commander = pilot.run.profile.clone();
    let checkpoint = pilot.run.saved.clone().expect("the campaign saved the commander's return");
    assert_eq!(checkpoint.save, Step::Orbit);
    assert!(pilot.fly());
    assert_eq!(pilot.run.step, Step::Orbit);
    assert!(pilot.run.playable() && pilot.run.gun.is_none());
    assert_eq!((pilot.run.player.x, pilot.run.player.z), (0.0, -6.15));
    let arrival = pilot.run.drain();
    assert!(arrival.iter().any(|event| matches!(event, Event::Scene { step: Step::Orbit, .. })));
    assert!(!arrival.iter().any(|event| matches!(event, Event::Save { .. })));
    for _ in 0..60 {
        if pilot.run.player.z >= -4.5 {
            break;
        }
        assert!(pilot.fly());
        assert_eq!(pilot.run.step, Step::Orbit);
        assert!(pilot.practice.is_none());
        assert!(!pilot.run.drain().iter().any(|event| matches!(event, Event::Save { .. })));
    }
    assert!(pilot.run.player.z >= -4.5, "the pilot never stepped into the passage");
    assert_eq!(pilot.run.profile, commander);
    assert_eq!(pilot.run.saved, Some(checkpoint));
    assert!(pilot.fly());
    assert!(pilot.practice.is_some());
    assert_eq!(pilot.run.step, Step::Vault);
}
