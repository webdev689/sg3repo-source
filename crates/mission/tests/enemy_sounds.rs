//! Every sound an enemy makes is said where that enemy is, for the page to play it there.

use mission::Event;
use mission::agreement::Pilot;
use mission::tables::Kind;
use std::collections::BTreeSet;

const ENEMY: [&str; 6] = ["bw", "flicker", "dorset", "husk", "skitter", "flesh"];
/// What they strike as they break in, said where they strike it.
const STRUCK: [&str; 2] = ["vent", "door"];

#[test]
fn every_enemy_sound_of_the_campaign_is_said_beside_an_enemy_or_its_pod() {
    let mut pilot = Pilot::new();
    let mut heard = BTreeSet::new();
    while pilot.fly() {
        for event in pilot.run.drain() {
            let Event::Fx { name, voice: Some(voice), pan, at } = event else { continue };
            if STRUCK.iter().any(|kind| voice.starts_with(kind)) {
                assert!(at.is_some(), "{voice} comes from nowhere");
                heard.insert(voice);
                continue;
            }
            // The crane's load lands with the Bulwark's slam.
            let crane = name == "bwSlam" && !pilot.run.host.iter().any(|foe| foe.kind == Kind::Bulwark);
            if crane || !ENEMY.iter().any(|kind| voice.starts_with(kind)) {
                continue;
            }
            let [x, z] = at.unwrap_or_else(|| panic!("{voice} comes from nowhere"));
            let foes = pilot.run.host.iter().map(|foe| (foe.x, foe.z));
            let pods = pilot.run.brood.iter().map(|pod| (pod.x, pod.z));
            let near = foes.chain(pods).any(|(fx, fz)| libm::hypot(fx - x, fz - z) < 5.);
            assert!(near, "{voice} is said at {x:.1}, {z:.1}, far from any enemy");
            assert!(pan.abs() <= 0.8);
            heard.insert(voice);
        }
    }
    for voice in [
        "husk",
        "skitter",
        "flesh",
        "skitterDown",
        "bwWindup",
        "bwSlam",
        "bwHit",
        "bwDeath",
        "flickerCharge",
        "ventWest",
        "doorBreak",
    ] {
        assert!(heard.contains(voice), "the campaign never said {voice}: {heard:?}");
    }
}
