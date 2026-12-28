//! drill.cjs and play.cjs's device tests where they test the rules, through the acts the shell's keys, buttons and
//! forms become: the throw drill's frags and beacons and its hand, the vault practice, the forms, the pause, and the
//! way back to the title, none of which touches the saved file.

mod common;

use common::{IDLE, Log, PLAIN, Rig, SEED, file, ticks};
use mission::parts::Action;
use mission::tables::{Gun, LOOK_DEFAULTS, Step};
use mission::{Act, Command, Held, Input, Profile, Run};

#[test]
fn wardrobe_changes_only_among_what_was_bought_and_persists_on_boarding() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    rig.act(&Act::Pause);
    let started = rig.run.profile.look;
    for (outfit, headset) in [(0, 0), (1, 0), (2, 0), (4, 1), (4, 2), (4, 3)] {
        rig.act(&Act::Wardrobe { outfit, headset });
        assert_eq!(rig.run.profile.look, started, "nothing is bought yet");
    }
    // Every hat, and the flight jacket.
    rig.run.profile.bought = [0b1110, 0b10];
    let mut expected = rig.run.profile.clone();
    for (outfit, headset) in [(4, 1), (1, 2), (1, 3), (4, 0)] {
        let edit = Act::Wardrobe { outfit, headset };
        let saves = rig.log.saves.len();
        rig.act(&edit);
        rig.act(&edit);
        expected.look[5..].copy_from_slice(&[headset, outfit]);
        assert_eq!(rig.log.saves.len(), saves + 1);
        assert_eq!(rig.log.last_save(), expected);
        assert_eq!(rig.run.profile, expected);
        assert_eq!(rig.run.saved.as_ref(), Some(&expected));
        assert!(rig.run.paused);
    }
    rig.act(&Act::Pause);
    rig.enter(Step::Meeting);
    rig.act(&Act::Command(Command::Skip));
    rig.act(&Act::Wardrobe { outfit: 1, headset: 2 });
    rig.act(&Act::BoardVessel);
    assert_eq!(rig.run.step, Step::Orbit);
    assert_eq!(rig.run.profile.look[5..], [2, 1]);
    rig.act(&Act::Wardrobe { outfit: 4, headset: 3 });
    assert_eq!(rig.log.last_save().look[5..], [3, 4]);
    for outfit in [0, 2] {
        rig.act(&Act::Wardrobe { outfit, headset: 1 });
        assert_eq!(rig.run.profile.look[5..], [3, 4], "not bought");
    }
}

#[test]
fn wardrobe_cannot_alter_identity_creation_practice_or_active_combat() {
    let edit = Act::Wardrobe { outfit: LOOK_DEFAULTS[6], headset: 1 };
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    let original = rig.run.profile.look;
    rig.act(&edit);
    assert_eq!(rig.run.profile.look, original);
    rig.act(&Act::Pause);
    for invalid in [Act::Wardrobe { outfit: 3, headset: 1 }, Act::Wardrobe { outfit: LOOK_DEFAULTS[6], headset: 4 }] {
        rig.act(&invalid);
        assert_eq!(rig.run.profile.look, original);
    }
    for step in [Step::Survey, Step::Descent, Step::Wake, Step::Create, Step::Eyes, Step::History] {
        let mut run = rig.run.clone();
        run.step = step;
        run.stage = step.stage();
        run.act(&edit);
        assert_eq!(run.profile.look, original);
    }
    for flag in [0, 1, 2] {
        let mut run = rig.run.clone();
        run.profile.practice = flag == 0;
        run.profile.drill = flag == 1;
        run.dead = flag == 2;
        run.act(&edit);
        assert_eq!(run.profile.look, original);
    }
    for fields in [
        r#""outfit":3,"headset":1"#,
        r#""outfit":0,"headset":4"#,
        r#""outfit":0,"headset":1,"skin":0"#,
        r#""headset":1"#,
    ] {
        let raw = format!(r#"{{"acts":[{{"wardrobe":{{{fields}}}}}]}}"#);
        assert!(Input::from_json(&mission::json::parse(&raw).unwrap()).is_none());
    }
}

#[test]
fn a_commander_home_wears_the_title_they_chose_until_they_take_it_off() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    rig.act(&Act::WearTitle { title: 7 });
    assert_eq!(rig.run.profile.title, 0, "no commander is home yet");
    rig.enter(Step::Meeting);
    rig.act(&Act::Command(Command::Skip));
    let saves = rig.log.saves.len();
    for title in [7, 7, 26, 0] {
        rig.act(&Act::WearTitle { title });
        assert_eq!(rig.log.last_save().title, title);
        assert_eq!(rig.run.saved.as_ref().map(|file| file.title), Some(title));
    }
    assert_eq!(rig.log.saves.len(), saves + 3, "the same title again writes nothing");
    let said = |raw: &str| Input::from_json(&mission::json::parse(raw).unwrap());
    assert!(said(r#"{"acts":[{"wearTitle":255}]}"#).is_some());
    for bad in ["256", "-1", "1.5", "true", "{}"] {
        assert!(said(&format!(r#"{{"acts":[{{"wearTitle":{bad}}}]}}"#)).is_none(), "{bad}");
    }
}

/// A run at the title, with `saved` the file the crossing resumes.
fn at_title(saved: Option<Profile>) -> Rig {
    let mut rig = Rig { run: Run::new(Profile::new_file(), saved, PLAIN, SEED), log: Log::default() };
    rig.enter(Step::Title);
    rig
}

fn existing() -> Profile {
    let mut existing = file("Existing", Some(Gun::Dorset));
    existing.save = Step::Vault;
    existing
}

#[test]
fn the_drill_throws_frags_and_beacons_from_either_hand_and_keeps_the_saved_file() {
    let mut rig = at_title(Some(existing()));
    rig.act(&Act::ThrowDrill);
    let run = &rig.run;
    assert!(run.profile.drill && run.profile.practice);
    assert_eq!((run.step, run.gun), (Step::Throw, Some(Gun::Crimson)));
    assert_eq!(run.rounds(Gun::Crimson), Some(Gun::Crimson.arms().mag));
    assert_eq!((run.player.z, run.player.pitch), (-4.6, -0.16));
    rig.log.fx.clear();
    for steel in [false, true] {
        if rig.run.profile.steel != Some(steel) {
            rig.act(&Act::Steel);
        }
        rig.act(&Act::Command(Command::Frag));
        assert_eq!(rig.run.action, Action::Frag);
        for act in [Act::Command(Command::Ordnance), Act::Steel, Act::Command(Command::Frag)] {
            rig.act(&act);
        }
        assert_eq!(rig.run.action, Action::Frag);
        assert_eq!(rig.run.profile.steel, Some(steel), "the hand changed mid-throw");
        rig.ticks(135, IDLE);
        assert!(rig.run.frag.as_ref().is_some_and(|flying| flying.age >= 1.48));
        assert_eq!(rig.run.player.hp, 100.0);
    }
    assert_eq!((rig.log.count("fragDraw"), rig.log.count("fragBurst")), (2, 2));
    rig.log.fx.clear();
    for steel in [false, true, false] {
        if rig.run.profile.steel != Some(steel) {
            rig.act(&Act::Steel);
        }
        assert_eq!(rig.run.profile.steel, Some(steel));
        let stage = rig.run.step;
        rig.act(&Act::Command(Command::Ordnance));
        assert_eq!(rig.run.step, stage, "the drill needs a new selection for each beacon");
        rig.act(&Act::Command(Command::SelectGatling));
        rig.tick(IDLE);
        rig.act(&Act::Command(Command::Ordnance));
        assert_eq!((rig.run.step, rig.run.action), (Step::Inbound, Action::Throw));
        assert!(rig.run.thrown.is_none(), "a stale beacon");
        rig.act(&Act::Command(Command::Ordnance));
        rig.act(&Act::Steel);
        assert_eq!(rig.run.profile.steel, Some(steel), "the hand changed during a throw");
        for _ in 0..180 {
            if rig.run.step != Step::Inbound {
                break;
            }
            rig.tick(IDLE);
        }
        assert_eq!(rig.run.step, Step::Heavy);
        assert!(rig.run.thrown.is_some_and(|thrown| thrown.z.is_finite()));
    }
    let beats = ["beaconDraw", "throw", "beaconLock", "beaconDrop"];
    let said: Vec<_> = rig.log.fx.iter().map(|(name, ..)| *name).filter(|name| beats.contains(name)).collect();
    assert_eq!(said, beats.repeat(3));
    rig.act(&Act::Pause);
    assert!(rig.run.paused);
    rig.act(&Act::Title { save: true });
    assert_eq!(rig.run.step, Step::Title);
    assert_eq!(rig.run.saved, Some(existing()), "practice touched the saved file");
}

#[test]
fn the_vault_practice_plays_the_boss_on_a_file_it_throws_away() {
    let mut rig = at_title(Some(existing()));
    rig.act(&Act::PracticeVault);
    assert_eq!(rig.run.step, Step::Vault);
    assert!(rig.run.profile.practice);
    rig.run.player.z = -53.26;
    rig.tick(IDLE);
    assert_eq!(rig.run.step, Step::Awaken);
    rig.act(&Act::Command(Command::Skip));
    assert_eq!(rig.run.step, Step::Boss);
    rig.tick(IDLE);
    assert_eq!(rig.run.rounds(Gun::Gatling), Some(72));
    rig.act(&Act::Pause);
    rig.act(&Act::Title { save: true });
    assert_eq!(rig.run.step, Step::Title);
    assert_eq!(rig.run.saved, Some(existing()));
}

#[test]
fn the_forms_make_the_file_and_the_crossing_resumes_it() {
    let mut rig = at_title(None);
    rig.act(&Act::Begin);
    assert_eq!(rig.run.step, Step::Crossing);
    rig.until(2.5, IDLE, |run| run.step == Step::Account);
    rig.act(&Act::Account { alias: "<invalid>".to_owned() });
    assert_eq!(rig.run.step, Step::Account, "an invalid alias was taken");
    rig.act(&Act::Account { alias: "InputTest".to_owned() });
    assert_eq!(rig.run.step, Step::Survey);
    assert!(rig.run.saved.as_ref().is_some_and(|saved| saved.alias == "InputTest" && saved.save == Step::Survey));
    let seed = rig.run.profile.intro.as_ref().expect("expedition").seed;
    for next in [Step::Descent, Step::Wake, Step::Eyes] {
        rig.act(&Act::Command(Command::Skip));
        assert_eq!(rig.run.step, next);
    }
    rig.until(2.2, IDLE, |run| run.step == Step::Radio);
    rig.act(&Act::Command(Command::Skip));
    rig.act(&Act::Look { look: [1; 7] });
    rig.act(&Act::History { origin: 8, path: 2 });
    rig.act(&Act::Pause);
    rig.act(&Act::Wardrobe { outfit: 0, headset: 3 });
    assert_eq!(rig.run.profile.look, LOOK_DEFAULTS);
    assert_eq!(rig.run.profile.starter, None);
    assert_eq!(rig.run.profile.path, 0);
    rig.act(&Act::Title { save: true });
    rig.act(&Act::Begin);
    rig.until(2.5, IDLE, |run| run.step == Step::Search);
    assert_eq!(rig.run.profile.intro.as_ref().expect("expedition").seed, seed);
    assert!(rig.run.profile.armory.is_none() && rig.run.gun.is_none());
}

#[test]
fn old_survey_files_keep_the_legacy_forms_and_issue() {
    let mut rig = at_title(Some(file("InputTest", None)));
    rig.act(&Act::Begin);
    rig.until(2.5, IDLE, |run| run.step == Step::Survey);
    for next in [Step::Descent, Step::Wake, Step::Create] {
        rig.act(&Act::Command(Command::Skip));
        assert_eq!(rig.run.step, next);
    }
    let look = [1, 3, 2, 2, 2, 3, 1];
    assert_eq!(&rig.run.profile.look[5..], &LOOK_DEFAULTS[5..]);
    rig.act(&Act::Look { look });
    assert_eq!(rig.run.step, Step::Eyes);
    assert_eq!(&rig.run.profile.look[..5], &look[..5]);
    assert_eq!(&rig.run.profile.look[5..], &LOOK_DEFAULTS[5..]);
    rig.until(2.2, IDLE, |run| run.step == Step::History);
    rig.act(&Act::EditLook { origin: 1, path: 1 });
    assert_eq!(rig.run.step, Step::Create);
    rig.act(&Act::Look { look });
    rig.until(2.2, IDLE, |run| run.step == Step::History);
    assert_eq!((rig.run.profile.origin, rig.run.profile.path), (1, 1));
    rig.act(&Act::History { origin: 1, path: 1 });
    assert_eq!(rig.run.step, Step::Radio);
    assert_eq!(rig.run.profile.starter, Some(Gun::Crimson));
    rig.act(&Act::Command(Command::Skip));
    assert_eq!(rig.run.step, Step::Search);
}

#[test]
fn a_pause_holds_the_player_and_the_title_saves_and_resumes_at_the_checkpoint() {
    let mut pad = file("PadTest", Some(Gun::Jovian));
    pad.save = Step::Breach;
    let mut rig = at_title(None);
    rig.run.mount(pad, Step::Breach);
    rig.log.take(&mut rig.run);
    rig.run.host.clear();
    rig.act(&Act::Pause);
    assert!(rig.run.paused);
    let z = rig.run.player.z;
    rig.ticks(18, Held { z: 1.0, ..IDLE });
    assert_eq!(rig.run.player.z, z);
    rig.act(&Act::Pause);
    assert!(!rig.run.paused);
    rig.act(&Act::Pause);
    let saves = rig.log.saves.len();
    rig.act(&Act::Title { save: true });
    assert_eq!(rig.log.saves.len(), saves + 1);
    assert_eq!(rig.run.step, Step::Title);
    rig.act(&Act::Begin);
    rig.until(2.5, IDLE, |run| run.step != Step::Crossing);
    assert_eq!(rig.run.step, Step::Breach);
    assert_eq!(rig.run.profile.alias, "PadTest");
    let forms = [Step::Account, Step::Create, Step::History, Step::Commission, Step::Pledge];
    for refused in [Step::Title, Step::Crossing].into_iter().chain(forms) {
        rig.run.step = refused;
        rig.run.stage = refused.stage();
        rig.act(&Act::Pause);
        assert!(!rig.run.paused, "{refused:?} paused");
    }
}

#[test]
fn a_paused_or_fallen_run_stands_still_through_every_tick_whatever_it_holds() {
    let mut rig = at_title(None);
    rig.run.mount(file("Waiting", Some(Gun::Jovian)), Step::Breach);
    rig.log.take(&mut rig.run);
    let held = Held {
        x: 1.0,
        z: 1.0,
        turn: 0.5,
        tilt: 0.5,
        sprint: true,
        aim: true,
        fire: true,
        interact: true,
        brake: true,
        mend: true,
        orbitals: true,
    };
    for fallen in [false, true] {
        // Paused first, then unpaused and down.
        rig.act(&Act::Pause);
        if fallen {
            (rig.run.player.hp, rig.run.dead) = (0.0, true);
        }
        assert_eq!((rig.run.paused, rig.run.dead), (!fallen, fallen));
        let (before, print) = (rig.run.clone(), rig.run.fingerprint());
        for _ in 0..ticks(31.0) {
            rig.run.tick(&Input { held, look: Some((1.0, 0.5)), acts: Vec::new() });
        }
        assert_eq!(rig.run.fingerprint(), print, "fallen: {fallen}");
        assert_eq!(rig.run, before, "fallen: {fallen}");
    }
}

#[test]
fn a_cleared_file_crosses_from_the_title_to_orbit() {
    let mut returned = file("Returned", Some(Gun::Dorset));
    (returned.cleared, returned.planet, returned.save) = (true, "Other Orbit".to_owned(), Step::Orbit);
    let mut rig = at_title(Some(returned));
    rig.act(&Act::Begin);
    assert_eq!(rig.run.step, Step::Crossing);
    for _ in 0..180 {
        if rig.run.step != Step::Crossing {
            break;
        }
        rig.tick(IDLE);
    }
    assert_eq!(rig.run.step, Step::Orbit);
    assert_eq!(rig.run.profile.planet, "Other Orbit");
}

#[test]
fn board_after_the_meeting_opens_the_walkable_deck_once_without_rewriting_the_file() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.enter(Step::Meeting);
    let saved = rig.run.saved.clone();
    let changes = rig.log.saves.len();
    rig.act(&Act::BoardVessel);
    assert_eq!(rig.run.step, Step::Meeting, "the film has not yet finished");
    rig.act(&Act::Command(Command::Skip));
    assert!(rig.run.paused && rig.run.debriefed());
    for (practice, cleared) in [(true, true), (false, false)] {
        let mut denied = rig.run.clone();
        (denied.profile.practice, denied.profile.cleared) = (practice, cleared);
        denied.act(&Act::BoardVessel);
        assert_eq!(denied.step, Step::Meeting);
    }
    let commander = rig.run.profile.clone();
    rig.act(&Act::BoardVessel);
    assert_eq!(rig.run.step, Step::Orbit);
    assert!(rig.run.playable() && rig.run.gun.is_none());
    assert_eq!(rig.run.profile, commander);
    assert_eq!(rig.run.saved, saved);
    assert_eq!(rig.log.saves.len(), changes);
    let start = rig.run.player.z;
    rig.ticks(30, Held { z: -1.0, ..Held::default() });
    let walked = rig.run.player.z;
    assert!(walked > start + 1.0);
    rig.act(&Act::BoardVessel);
    assert_eq!(rig.run.player.z, walked);
    let mut at_menu = at_title(saved);
    at_menu.act(&Act::BoardVessel);
    assert_eq!(at_menu.run.step, Step::Title);
}
