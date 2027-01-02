//! AI commanders who go down with a mind of their own, which changes with everything that comes of what they do: the
//! room and every page hold the same one.
use super::{flown, holds, manifest};
use mission::json::{Value, parse};
use std::format;
use std::string::String;
use std::vec::Vec;

/// A mind that knows nothing yet, as it is written down.
const NEW: &str = "b.0.0.0.0.0.0.";

/// Two players, and two AI commanders after them.
fn party() -> Vec<u8> {
    let four = String::from_utf8(manifest(4, 0)).expect("text");
    let plain = r#"{"handling":"","skill":"","habit":"","conditioning":"C1","bionics":[],"drills":[],"effects":[]"#;
    let minded = ["Medic", "Scout"].map(|role| format!(r#"{plain},"role":"{role}","mind":"{NEW}"}}"#)).join(",");
    four.replacen('{', &format!(r#"{{"soldiers":[null,null,{minded}],"#), 1).into_bytes()
}

#[test]
fn a_mind_changes_in_the_room_as_it_does_on_every_page() {
    let mut played = flown([2, 4], &party(), 2400, [5., 4.], Some([600, 1100]));
    holds(&mut played, 0.3);
    let said = parse(&played.host.run.result_json()).expect("a result");
    let Some(Value::Array(team)) = said.get("team") else { panic!("a team") };
    let minds: Vec<Option<&str>> = team.iter().map(|one| one.get("mind").and_then(Value::text)).collect();
    assert!(minds[0].is_none() && minds[1].is_none(), "a player's mind is their own");
    for mind in &minds[2..] {
        assert!(mind.is_some_and(|mind| mind.len() > NEW.len() + 100), "they had nothing to learn by: {minds:?}");
    }
    assert_ne!(minds[2], minds[3]);
}
