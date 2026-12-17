//! The mission agrees to the bit wherever it runs: the pilot's campaign moves to the fingerprint pinned in
//! `crates/mission/agreed.txt`, which the page's test of the same through WebAssembly holds too.

use mission::agreement::{Pilot, fingerprint};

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
