use super::*;
use mission::agreement::{OPTIONS, SEED};

#[test]
fn a_run_is_made_at_the_title_and_steps_with_an_input() {
    assert_eq!(tick(b"{}"), Ticked::NoRun);
    assert_eq!(state(), "null");
    assert_eq!(make(br#"{"saved":null,"options":{"assist":true},"seed":1847}"#), Made::Made);
    let said = events();
    assert!(said.contains(r#""kind":"scene","step":"title","prev":"title""#), "{said}");
    assert_eq!(tick(br#"{"acts":["begin"]}"#), Ticked::Ticked);
    assert!(state().starts_with(r#"{"step":"crossing","t":0.016666666666666666,"#), "{}", state());
    assert!(profile().starts_with(r#"{"version":3,"seenVault":false,"#));
    assert_eq!(events(), r#"[{"kind":"scene","step":"crossing","prev":"title"}]"#);
    assert_eq!(events(), "[]");
}

#[test]
fn what_is_not_a_start_or_an_input_changes_nothing() {
    assert_eq!(make(br#"{"saved":null,"options":{},"seed":3}"#), Made::Made);
    let before = state();
    for start in [&b"not json"[..], br#"{"seed":-1}"#, br#"{"seed":1,"options":{"story":1}}"#, b"\xff"] {
        assert_eq!(make(start), Made::NotAStart, "{start:?}");
    }
    for input in [&b"[1]"[..], br#"{"x":"left"}"#, br#"{"acts":["dance"]}"#, br#"{"look":[1]}"#] {
        assert_eq!(tick(input), Ticked::NotAnInput, "{input:?}");
    }
    assert_eq!(state(), before);
}

#[test]
fn a_saved_file_is_resumed_by_the_crossing() {
    let saved = r#"{"version":3,"alias":"Returned","save":"breach","starter":"Dorset"}"#;
    let start = format!(r#"{{"saved":{saved},"options":{{"steady":true}},"seed":1}}"#);
    assert_eq!(make(start.as_bytes()), Made::Made);
    for _ in 0..30 {
        assert_eq!(tick(br#"{"acts":["begin"]}"#), Ticked::Ticked);
    }
    assert!(state().starts_with(r#"{"step":"breach""#), "{}", state());
    assert!(profile().contains(r#""alias":"Returned""#));
}

#[test]
fn the_door_fingerprints_the_run_as_the_crate_does() {
    assert_eq!((OPTIONS.assist, SEED), (true, 1847));
    assert_eq!(make(br#"{"saved":null,"options":{"assist":true},"seed":1847}"#), Made::Made);
    let mut fresh = Run::new(Profile::new_file(), None, OPTIONS, SEED);
    fresh.enter(Step::Title);
    assert_eq!(mission_fingerprint(), fresh.fingerprint());
    assert_eq!(mission_agreement(), mission::agreement::fingerprint());
}
