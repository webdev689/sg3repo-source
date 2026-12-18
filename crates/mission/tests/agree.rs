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
    let (mut broken, mut killed, mut emerged) = (0, 0, false);
    while pilot.fly() {
        for event in pilot.run.drain() {
            if let Event::Fx { name, voice, .. } = event {
                said.insert(name);
                said.extend(voice);
            }
        }
        broken = broken.max(pilot.run.pods_broken);
        killed = killed.max(pilot.run.brood_kills);
        emerged |= pilot.practice.is_some() && pilot.run.step == Step::Emerge;
    }
    for cue in ["bwSeed", "bwHatch", "bwRage", "bwDeath", "bwDeathR"] {
        assert!(said.contains(cue), "the flights never said {cue}");
    }
    assert!(broken > 0 && killed > 0, "pods shot {broken}, hatchlings killed {killed}");
    assert!(emerged, "the practice never reached the surface");
}
