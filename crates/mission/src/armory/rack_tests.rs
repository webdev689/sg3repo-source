use super::*;
use crate::json::{Value, parse};
use crate::profile::Intro;
use crate::tables::Gun;
use crate::{Act, Command, Held, Input, Options, Profile, Step};
use core::f64::consts::PI;

fn search(seed: u32) -> Run {
    let mut file = Profile::new_file();
    file.alias = "SearchFour".into();
    file.intro = Some(Intro::new(seed));
    file.rescue_done = true;
    let mut run = Run::new(file, None, Options::default(), 17);
    run.start(Step::Search);
    run.reset_player(304., 0.);
    run.tick(&Input::default());
    run
}

fn rack(run: &Run) -> Value {
    parse(&run.state_json()).unwrap().get("rack").unwrap().clone()
}

fn wait(run: &mut Run, ticks: usize) {
    for _ in 0..ticks {
        run.tick(&Input::default());
    }
}

fn breach(run: &mut Run) {
    run.player.yaw = 0.;
    run.player.pitch = -0.18;
    run.command(Command::Frag);
    wait(run, 130);
    assert!(run.rack_at.is_some());
    assert_eq!(run.breach_at, None);
}

#[test]
fn every_seed_offers_a_valid_kit_of_every_type_and_every_maker_without_duplicates() {
    for seed in (0..128).map(|n: u32| n.wrapping_mul(0x9e37_79b9)) {
        let kits = stock(seed);
        assert_eq!(kits, stock(seed));
        assert_ne!(kits, stock(seed + 1));
        for foundry in FACTION_KEYS {
            assert!(kits.iter().any(|kit| kit.foundry == foundry));
        }
        for (index, kit) in kits.iter().enumerate() {
            assert_eq!(Loadout::new(kit.foundry, index as u32, kit.sight), Some(*kit));
            assert!(kits[..index].iter().all(|other| other.model().name != kit.model().name));
        }
    }
}

#[test]
fn the_weld_stops_a_sprint_jump_and_a_ray_without_showing_what_is_behind_it() {
    let mut run = search(4);
    let input = Input { held: Held { z: 1., sprint: true, ..Held::default() }, ..Input::default() };
    run.command(Command::Jump);
    for _ in 0..90 {
        run.tick(&input);
    }
    assert!((300.5..300.7).contains(&run.player.z));
    assert_eq!(run.scout_at, None);
    assert!(run.host.is_empty());
    assert_eq!(rack(&run).get("slots"), Some(&Value::Array(vec![])));
    assert!(run.wall_hit([0., 1.6, 304.], [0., 0., -1.], 10.).is_some());
    assert_eq!(run.wall_at(0., 300., 0.), 4.83);
    assert_eq!(run.wall_at(-3., 294., 0.), 3.3);
    assert_eq!(run.wall_at(3., 294., 0.), 3.3);
    assert_eq!(run.wall_at(0., 294., 0.), 0.);

    // Even pressed against the weld, a real throw rebounds and the blast reaches the seam.
    run.player.pitch = 0.;
    run.command(Command::Frag);
    wait(&mut run, 130);
    assert_eq!(run.player.hp, 100.);
    assert!(run.frag.as_ref().unwrap().hits.iter().any(|hit| hit.z < 300.3));
    assert_eq!(run.wall_at(0., 300., 0.), 0.);
    assert_eq!(run.wall_hit([0., 1.6, 304.], [0., 0., -1.], 10.), None);
    assert!(run.wall_hit([0., 1.6, 294.], [0., 0., -1.], 12.).is_some());
    assert_eq!(run.scout_at, None);
    for _ in 0..50 {
        run.tick(&input);
    }
    assert!(run.scout_at.is_some());
    assert_eq!(run.host.len(), 2);
    assert!(run.player.z < 298.);
}

#[test]
fn a_miss_refills_one_charge_after_the_fuse_but_a_success_ends_the_supply() {
    let mut run = search(52);
    assert!(run.gun.is_none() && run.can_frag());
    run.player.yaw = PI;
    run.command(Command::Frag);
    wait(&mut run, 75);
    assert_eq!(run.frags, 0);
    assert!(run.live_frag());
    assert!(!run.can_frag());
    wait(&mut run, 110);
    assert!(run.rack_closed());
    assert_eq!(run.frags, 1);
    assert_eq!(run.player.hp, 100.);
    breach(&mut run);
    wait(&mut run, 90);
    assert_eq!(run.frags, 0);
    assert!(!run.can_frag());
    assert_eq!(run.player.hp, 100.);
}

#[test]
fn streaming_the_blast_opens_routes_to_every_mount_but_keeps_the_pressure_shutter_closed() {
    use crate::foes::mesh::{Body, Wreck, at, colliders};
    use crate::navigation::{Bounds, Flow, Stream, TileMap, Travel};

    let mut run = search(17);
    let bounds = Bounds { min_x: -4., max_x: 4., min_y: 280., max_y: 308. };
    let mut stream = Stream::new(TileMap::new(bounds, Body::Soldier.agent(), 16).unwrap());
    stream.focus(bounds);
    for open in [false, true] {
        if open {
            breach(&mut run);
        }
        stream.sync(&colliders(&run));
        assert!(stream.pending() > 0);
        stream.advance(&Wreck, usize::MAX);
        assert_eq!(stream.failed(), 0);
        let map = stream.map();
        let start = map.cell(at(0., 304.)).unwrap();
        let flow = Flow::from(map, start, &Travel::default()).unwrap();
        for index in 0..SLOTS {
            let (x, z) = mount(index);
            let goal = map.cell(at(x.signum() * 1.96, z)).unwrap();
            assert_eq!(flow.path(map, goal).is_some(), open, "mount {index}");
        }
        let beyond = map.cell(at(0., 282.)).unwrap();
        assert!(flow.path(map, beyond).is_none());
    }
}

#[test]
fn neither_the_paused_menu_nor_the_old_aisle_pickup_can_skip_the_wall_or_select_a_frame() {
    let mut run = search(99);
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: Gun::Crimson, variant: 0, sight: 0 });
    run.act(&Act::Pause);
    run.reset_player(294., 0.);
    run.command(Command::Use);
    assert_eq!(run.step, Step::Search);
    assert_eq!(run.gun, None);
    assert_eq!(run.profile.armory, None);
    run.reset_player(304., 0.);
    breach(&mut run);
    run.reset_player(294., 0.);
    run.command(Command::Use);
    assert_eq!(run.step, Step::Search);
    assert_eq!(run.gun, None);
    assert_eq!(rack(&run).get("near"), Some(&Value::Number(-1.)));
}

#[test]
fn every_mount_issues_exactly_its_displayed_weapon_and_survives_the_checkpoint() {
    for (index, kit) in stock(71).into_iter().enumerate() {
        let mut run = search(71);
        breach(&mut run);
        wait(&mut run, 72);
        let (x, z) = mount(index);
        run.reset_player(z, x.signum() * 1.96);
        run.tick(&Input::default());
        let before = run.random;
        let display = rack(&run);
        assert_eq!(run.random, before);
        assert_eq!(display.get("near"), Some(&Value::Number(index as f64)));
        assert_eq!(display.get("taken"), Some(&Value::Number(-1.)));
        let Some(Value::Array(slots)) = display.get("slots") else { panic!("no weapon display") };
        assert_eq!(slots.len(), SLOTS);
        assert_eq!(slots[index].get("weapon").unwrap().text(), Some(kit.model().name));
        assert_eq!(Loadout::read(&slots[index], Some(kit.foundry)), Some(kit));
        run.command(Command::Use);
        assert_eq!(run.step, Step::Breach);
        assert_eq!(run.frags, 2);
        assert_eq!(run.gun, Some(kit.foundry));
        assert_eq!(run.profile.armory, Some(kit));
        assert_eq!(run.rounds(kit.foundry), Some(kit.stats().mag));
        assert_eq!(run.breach_at, None);
        assert_eq!(run.wall_at(-21., 196., 0.), 4.83);
        let file = run.saved.clone().unwrap();
        assert_eq!(file.save, Step::Breach);
        assert_eq!(file.intro.as_ref().unwrap().rack, Some(index as u32));
        run.mount(file, Step::Breach);
        assert_eq!(run.gun, Some(kit.foundry));
        assert_eq!(run.profile.armory, Some(kit));
        assert_eq!(run.wall_at(0., 300., 0.), 0.);
        let restored = rack(&run);
        assert_eq!(restored.get("slots"), display.get("slots"));
        assert_eq!(restored.get("taken"), Some(&Value::Number(index as f64)));
        let (other, z) = mount(index ^ 1);
        run.reset_player(z, other.signum() * 1.96);
        run.command(Command::Use);
        assert_eq!(run.profile.armory, Some(kit));
        assert_eq!(rack(&run).get("near"), Some(&Value::Number(-1.)));
    }
}

#[test]
fn a_paused_refit_preserves_the_empty_mount_and_the_rest_of_the_room() {
    let mut run = search(83544);
    breach(&mut run);
    wait(&mut run, 72);
    run.reset_player(298.2, -1.96);
    run.command(Command::Use);
    let issued = rack(&run);
    assert_eq!(issued.get("taken"), Some(&Value::Number(0.)));
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: Gun::Dorset, variant: 8, sight: 0 });
    let file = run.saved.clone().unwrap();
    assert_eq!(file.armory, Loadout::new(Gun::Dorset, 8, 0));
    run.mount(file, Step::Breach);
    let restored = rack(&run);
    assert_eq!(restored.get("taken"), issued.get("taken"));
    assert_eq!(restored.get("slots"), issued.get("slots"));
    assert_eq!(run.gun, Some(Gun::Dorset));
}

#[test]
fn legacy_files_keep_the_old_pickup_and_the_throw_drill_keeps_its_own_supply() {
    let mut profile = Profile::new_file();
    profile.rescue_done = true;
    profile.starter = Some(Gun::Saturnian);
    let mut run = Run::new(profile, None, Options::default(), 17);
    run.start(Step::Search);
    assert!(!run.has_rack());
    assert_eq!(run.wall_at(0., 300., 0.), 0.);
    run.reset_player(294., 0.);
    run.command(Command::Use);
    assert_eq!(run.gun, Some(Gun::Saturnian));
    assert_eq!(run.profile.armory, None);
    assert_eq!(run.step, Step::Breach);
    let mut drill = Run::at_title(None, Options::default(), 17);
    drill.act(&Act::ThrowDrill);
    assert!(!drill.has_rack());
    assert!(drill.can_frag());
}

#[test]
fn the_first_weapon_cannot_be_announced_or_taken_blind_during_the_blast() {
    let mut run = search(47);
    breach(&mut run);
    run.reset_player(298.2, -1.96);
    run.player.yaw = -PI / 2.;
    let announced = |run: &mut Run| {
        run.drain()
            .into_iter()
            .filter(|event| matches!(event, crate::Event::Announce { text } if text.contains("Armory")))
            .count()
    };
    assert_eq!(announced(&mut run), 0);
    assert_eq!(rack(&run).get("near"), Some(&Value::Number(-1.)));
    run.command(Command::Use);
    assert_eq!(run.gun, None);
    wait(&mut run, 72);
    assert_eq!(announced(&mut run), 1);
    assert_eq!(rack(&run).get("near"), Some(&Value::Number(0.)));
    wait(&mut run, 30);
    assert_eq!(announced(&mut run), 0);
    run.command(Command::Use);
    assert_eq!(run.profile.armory, Some(stock(47)[0]));
}

#[test]
fn facing_between_two_mounts_picks_the_one_in_view_and_never_the_one_behind() {
    for (angle, expected) in [(PI / 2., None), (-PI / 4., Some(2)), (-3. * PI / 4., Some(0))] {
        let mut run = search(77);
        breach(&mut run);
        wait(&mut run, 72);
        run.reset_player(297.2, -1.96);
        run.player.yaw = angle;
        let active = rack(&run);
        assert_eq!(active.get("near"), Some(&Value::Number(expected.map_or(-1., f64::from))));
        run.command(Command::Use);
        assert_eq!(run.profile.armory, expected.map(|index| stock(77)[index as usize]));
    }
}
