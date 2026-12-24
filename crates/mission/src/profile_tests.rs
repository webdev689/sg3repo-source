use super::*;
use crate::json::parse;

/// `newFile()` as logic.js writes it, `JSON.stringify` for `JSON.stringify`.
const NEW_FILE: &str = r#"{"version":3,"seenVault":false,"tags":0,"alias":"","look":{"face":0,"skin":2,"hair":1,"beard":1,"color":1,"headset":0,"outfit":4},"origin":0,"path":0,"starter":"","pledge":null,"planet":"Raum","save":"survey","cleared":false}"#;

/// A fresh file named Kestrel with `overrides`' keys put over its own, each in its place or after the rest, as
/// `{...file, ...overrides}` makes it.
fn kestrel(overrides: &str) -> Value {
    let Some(Value::Object(mut pairs)) = parse(&NEW_FILE.replace(r#""alias":"""#, r#""alias":"Kestrel""#)) else {
        unreachable!()
    };
    let Some(Value::Object(over)) = parse(overrides) else { panic!("{overrides} is no object") };
    for (key, value) in over {
        match pairs.iter_mut().find(|(name, _)| *name == key) {
            Some(pair) => pair.1 = value,
            None => pairs.push((key, value)),
        }
    }
    Value::Object(pairs)
}

/// The file `overrides` normalizes to, as JSON.
fn normalized(overrides: &str) -> String {
    normalize(&kestrel(overrides)).unwrap_or_else(|| panic!("{overrides} was refused")).json()
}

#[test]
fn a_new_file_is_the_references_to_the_key() {
    assert_eq!(Profile::new_file().json(), NEW_FILE);
    let file = Profile::new_file();
    assert_eq!(normalize(&parse(&file.json()).unwrap()), None, "no alias, no file");
}

#[test]
fn the_missions_flown_are_kept_as_they_came_for_the_crew_to_read() {
    let flown = r#"{"sorties":[{"id":"m1","at":1766600000000,"place":"A \"quiet\" hold","primary":true,"team":[{"id":"s1","damage":12.5,"limb":null,"rescued":[]}]}]}"#;
    let kept = normalized(flown);
    assert!(kept.ends_with(&flown[1..]), "{kept}");
    let again = normalize(&parse(&kept).unwrap()).unwrap();
    assert_eq!(again.json(), kept, "and again the next time it is kept");
    let long = format!(r#"{{"sorties":["{}"]}}"#, "m".repeat(SORTIES_MOST));
    for none in [r#"{"sorties":{}}"#, r#"{"sorties":"m1"}"#, r#"{"sorties":null}"#, &long] {
        assert_eq!(normalized(none), normalized("{}"), "{none}");
    }
}

#[test]
fn soldier_service_survives_checkpoint_normalization_without_changing_legacy_files() {
    let legacy = NEW_FILE.replace(r#""alias":"""#, r#""alias":"Kestrel""#);
    assert_eq!(normalized("{}"), legacy);
    for value in ["0", "-1", "2.5", "4294967296", r#""12""#, "true", "null", "[]", "{}"] {
        let source = format!(r#"{{"soldierServicePoints":{value}}}"#);
        assert_eq!(normalized(&source), legacy, "{value}");
    }
    for points in [1, 2, 6, 12, 20, 31, u32::MAX] {
        let source = format!(r#"{{"soldierServicePoints":{points},"starter":"Dorset","save":"vault"}}"#);
        let pilot = normalize(&kestrel(&source)).unwrap();
        assert_eq!(pilot.soldier_service_points, points);
        assert!(pilot.json().contains(&format!(r#""soldierServicePoints":{points}"#)));
        assert_eq!(pilot.normalized().as_ref(), Some(&pilot));
    }
}

#[test]
fn what_is_no_file_of_this_version_is_refused() {
    for overrides in [
        r#"{"alias":"ab"}"#,
        r#"{"alias":"aaaaaaaaaaaaaaaaaaa"}"#,
        r#"{"alias":"Bad Name"}"#,
        r#"{"alias":"<invalid>"}"#,
        r#"{"alias":5}"#,
        r#"{"version":2}"#,
        r#"{"version":999}"#,
        r#"{"version":"3"}"#,
        r#"{"save":"boss"}"#,
        r#"{"save":"title"}"#,
        r#"{"save":7}"#,
    ] {
        assert_eq!(normalize(&kestrel(overrides)), None, "{overrides}");
    }
    for raw in ["null", "{}", "[]", "3", r#""file""#] {
        assert_eq!(normalize(&parse(raw).unwrap()), None, "{raw}");
    }
}

#[test]
fn the_tags_keep_their_low_three_bits_of_a_whole_number_only() {
    for (tags, kept) in [
        ("-1", 7),
        ("1099511627781", 5),
        ("1e+300", 0),
        ("15", 7),
        ("-6", 2),
        ("2.5", 0),
        (r#""7""#, 0),
        (r#""untrusted""#, 0),
        ("true", 0),
        ("null", 0),
    ] {
        assert!(normalized(&format!(r#"{{"tags":{tags}}}"#)).contains(&format!(r#""tags":{kept},"#)), "{tags}");
    }
}

#[test]
fn the_origin_the_path_and_the_look_are_numbers_cut_to_their_bounds() {
    for (overrides, origin, path) in [
        (r#"{"origin":"3","path":[4]}"#, 3, 4),
        (r#"{"origin":true,"path":null}"#, 1, 0),
        (r#"{"origin":" 0x10 ","path":"1e1"}"#, 8, 5),
        (r#"{"origin":-2,"path":2.9}"#, 0, 2),
        (r#"{"origin":"Infinity","path":"-Infinity"}"#, 8, 0),
        (r#"{"origin":[],"path":[1,2]}"#, 0, 0),
        (r#"{"origin":{},"path":"  "}"#, 0, 0),
        (r#"{"origin":"0b11","path":"0o4"}"#, 3, 4),
        (r#"{"origin":"4x","path":false}"#, 0, 0),
        (r#"{"path":9999}"#, 0, 5),
    ] {
        assert!(normalized(overrides).contains(&format!(r#""origin":{origin},"path":{path},"#)), "{overrides}");
    }
    let looks = [
        (r#"{"headset":0,"outfit":4}"#, r#""headset":0,"outfit":4}"#),
        // A file from when every piece was free may name one its commander does not have.
        (r#"{"headset":2,"outfit":1}"#, r#""headset":0,"outfit":4}"#),
        (r#"{"headset":3,"outfit":3}"#, r#""headset":0,"outfit":4}"#),
        (r#"{"skin":9999,"hair":"2","eyes":-1}"#, r#""look":{"face":0,"skin":5,"hair":2,"beard":0,"#),
        ("null", r#""look":{"face":0,"skin":0,"hair":0,"beard":0,"color":0,"headset":0,"outfit":4}"#),
        (r#"{"skin":1.7}"#, r#""look":{"face":0,"skin":1,"hair":0,"#),
    ];
    for (look, kept) in looks {
        assert!(normalized(&format!(r#"{{"look":{look}}}"#)).contains(kept), "{look}");
    }
}

#[test]
fn a_file_keeps_the_clothes_bought_and_what_is_worn_of_them() {
    for (wardrobe, look, bought) in [
        (r#"{"headset":4,"outfit":2}"#, r#""headset":2,"outfit":1}"#, r#""wardrobe":{"headset":4,"outfit":2}"#),
        (r#"{"headset":4}"#, r#""headset":2,"outfit":4}"#, r#""wardrobe":{"headset":4,"outfit":0}"#),
        // Only the pieces there are, and only whole numbers.
        (r#"{"headset":255,"outfit":-1}"#, r#""headset":2,"outfit":4}"#, r#""wardrobe":{"headset":15,"outfit":0}"#),
    ] {
        let file = normalized(&format!(r#"{{"look":{{"headset":2,"outfit":1}},"wardrobe":{wardrobe}}}"#));
        assert!(file.contains(look) && file.contains(bought), "{wardrobe}: {file}");
    }
    assert!(!normalized("{}").contains("wardrobe"));
}

#[test]
fn the_planet_starter_and_flags_are_kept_only_as_they_should_be() {
    assert!(normalized(r#"{"planet":"Other Orbit"}"#).contains(r#""planet":"Other Orbit""#));
    for planet in [r#""""#, r#""xxxxxxxxxxxxxxxxxxxxxxxxxxx""#, "5", r#""<invalid>""#] {
        assert!(normalized(&format!(r#"{{"planet":{planet}}}"#)).contains(r#""planet":"Raum""#), "{planet}");
    }
    assert!(normalized(r#"{"starter":"Jovian"}"#).contains(r#""starter":"Jovian""#));
    for starter in [r#""Gatling""#, r#""Deep Reach""#, "1"] {
        assert!(normalized(&format!(r#"{{"starter":{starter}}}"#)).contains(r#""starter":"","#), "{starter}");
    }
    for (frags, kept) in [("5", Some(2)), ("-3", Some(0)), ("1", Some(1)), ("1.5", None), (r#""2""#, None)] {
        let file = normalize(&kestrel(&format!(r#"{{"vaultFrags":{frags}}}"#))).unwrap();
        assert_eq!(file.vault_frags, kept, "{frags}");
    }
    assert!(normalized(r#"{"vaultFrags":5}"#).ends_with(r#""cleared":false,"vaultFrags":2}"#));
    assert!(normalized(r#"{"seenVault":"true","cleared":1}"#).contains(r#""seenVault":false,"#));
    assert!(normalized(r#"{"seenVault":"true","cleared":1}"#).ends_with(r#""cleared":false}"#));
    assert!(normalized(r#"{"seenVault":true}"#).contains(r#""seenVault":true,"#));
    let practice = normalized(r#"{"practice":true,"drill":true,"steel":false,"pledge":"Deep Reach","password":"x"}"#);
    assert_eq!(practice, NEW_FILE.replace(r#""alias":"""#, r#""alias":"Kestrel""#));
}

#[test]
fn a_checkpoint_past_the_history_needs_a_starter_and_a_cleared_file_returns_to_orbit() {
    for (overrides, save) in [
        (r#"{"save":"breach"}"#, "history"),
        (r#"{"save":"search"}"#, "history"),
        (r#"{"save":"history"}"#, "history"),
        (r#"{"save":"create"}"#, "create"),
        (r#"{"save":"breach","starter":"Dorset"}"#, "breach"),
        (r#"{"save":"orbit","starter":"Dorset"}"#, "history"),
        (r#"{"save":"pad","cleared":true}"#, "orbit"),
        (r#"{"save":"exit","planet":"<invalid>","path":9999,"look":{"skin":9999}}"#, "history"),
    ] {
        assert!(normalized(overrides).contains(&format!(r#""save":"{save}","#)), "{overrides}");
    }
    let cleared = normalize(&kestrel(r#"{"save":"pad","cleared":true}"#)).unwrap();
    assert!(cleared.cleared && cleared.save == Step::Orbit);
}

#[test]
fn a_normalized_file_normalizes_to_itself() {
    let file = normalize(&kestrel(
        r#"{"tags":5,"origin":7,"path":5,"starter":"Saturnian","save":"vault","vaultFrags":1,"seenVault":true}"#,
    ))
    .unwrap();
    assert_eq!(file.normalized().as_ref(), Some(&file));
    assert_eq!(file.normalized().unwrap().json(), file.json());
}

#[test]
fn a_path_names_its_starter_and_the_others_none() {
    assert_eq!(
        [0, 1, 2, 3, 4, 5].map(path_starter),
        [None, Some(Gun::Crimson), Some(Gun::Jovian), Some(Gun::Saturnian), Some(Gun::Dorset), None]
    );
}
