//! The search manifest, a long sweep and a Normal Operation with the issued kit and one field find.
use super::*;
use crate::Run;
use crate::conquest::tests::deployed;
use crate::events::{Command, Held, Input};
use crate::json::{Value, parse};
use crate::land::field;
use crate::sortie::FORM;

/// The current launch catalog. Supplying all four gun slots selects the modern search path:
/// a missing item fails the search instead of silently becoming a Material.
fn manifest() -> Value {
    let mut supplies = Vec::new();
    let mut blank = |kind, width, height, limit, tier, gain| {
        supplies.push(format!(r#"{{"id":"{kind}-{tier}","kind":"{kind}","width":{width},"height":{height},"count":1,"tier":{tier},"limit":{limit},"yield":[{gain},0,0]}}"#));
    };
    for kind in CHEAP {
        blank(kind, if kind == "pocketRadio" { 2 } else { 1 }, 1, 5, 0, 0);
    }
    for kind in TRADE {
        blank(kind, if kind == "surveyCamera" { 2 } else { 1 }, 1, 3, 0, 0);
    }
    for kind in RARE {
        blank(kind, if kind == "brassTelescope" { 3 } else { 1 }, 1, 1, 0, 0);
    }
    for kind in SCRAP {
        let (width, height, limit, gain) = match kind {
            "seizedMotor" => (2, 1, 3, 2),
            "brokenPump" => (2, 2, 1, 3),
            _ => (1, 1, 5, 1),
        };
        blank(kind, width, height, limit, 0, gain);
    }
    for kind in BLADES {
        blank(kind, 2, 1, 1, 0, 0);
    }
    for kind in PROTECTION {
        blank(kind, 2, if kind.ends_with("Vest") { 2 } else { 1 }, 1, 0, 0);
    }
    for kind in PARTS {
        for tier in 0..5 {
            blank(kind, 1, 1, 1, tier, 1 + tier / 2);
        }
    }
    for kind in ["relic", "core", "repairTool"] {
        blank(kind, 2, 2, 1, 0, u32::from(kind == "repairTool"));
    }
    for kind in ["frag", "inferno", "vortex", "medkit"] {
        blank(kind, if kind == "medkit" { 2 } else { 1 }, 1, 3, 0, 1);
    }
    for (kind, limit) in
        [("material", 10), ("highGrade", 3), ("anomalous", 2), ("solar", 1), ("glacier", 1), ("dusk", 1)]
    {
        blank(kind, 1, 1, limit, 0, 0);
    }
    for kind in ["credits", "shards", "alloy"] {
        blank(kind, if kind == "alloy" { 2 } else { 1 }, 1, u32::MAX, 0, 1);
    }
    let guns = (0..GUNS).map(|n| format!(r#"{{"id":"field-f0-{n}","kind":"weapon","width":5,"height":2,"variant":2,"tier":0,"count":1,"yield":[1,0,0]}}"#)).collect::<Vec<_>>();
    parse(&format!(
        r#"{{"packs":[{{"width":5,"height":4,"items":[]}}],"weapons":[],"supplies":[{}],"containerGuns":[{}]}}"#,
        supplies.join(","),
        guns.join(",")
    ))
    .unwrap()
}

#[test]
fn four_guns_shown_even_if_every_container_is_left_full_and_opened_twice() {
    let (run, mut finds) = crate::spoils::tests::room();
    finds.load(&manifest(), &[0]).unwrap();
    let site = finds.all[0];
    finds.all = alloc::sync::Arc::new(vec![site; 1020]);
    finds.hide(133, 4);
    let mut serials = Vec::new();
    for id in 0..1020 {
        finds.take(&run, id);
        let grid = finds.seats[0].get(id).expect("complete catalog").grid.clone();
        let mut weapons = grid.items.iter().filter(|item| item.kind == "weapon");
        if let Some(weapon) = weapons.next() {
            assert!(!serials.contains(&weapon.id));
            serials.push(weapon.id.clone());
        }
        assert!(weapons.next().is_none());
        finds.close(0);
        finds.take(&run, id);
        assert_eq!(finds.seats[0].get(id).unwrap().grid, grid);
        assert_eq!(finds.seats[0].guns, serials.len());
    }
    assert_eq!(serials.len(), 4);
    assert!(finds.packs[0].items.is_empty());
}

fn finds(run: &Run) -> &Finds {
    run.operation.as_ref().unwrap().finds()
}

fn tick(run: &mut Run, held: Held) {
    run.tick(&Input { held, ..Input::default() });
    let _ = run.drain();
}

/// One guarded machine, with twenty ordinary lockers down the approach.
fn search() -> Run {
    let mut packet = vec![FORM, 7, 45, 1, 0, 150000, 0, 0, -85000];
    packet.extend([1, 0, 0, -25000, 0]); // a post
    packet.extend([1, 0, 3500, -25000]); // a machine within its perimeter
    packet.extend([0, 20]); // no resupply caches, twenty finds
    for n in 0..20 {
        packet.extend([3, 1, 0, 150000 - n * 2500, 0]);
    }
    let packet: Vec<_> = packet.into_iter().flat_map(i32::to_le_bytes).collect();
    let mut run = deployed(&mut field::land(&[]), &packet);
    run.operation.as_mut().unwrap().finds_mut().load(&manifest(), &[0]).unwrap();
    for id in 0..20 {
        for _ in 0..120 {
            if run.player.z <= 150. - id as f64 * 2.5 + 0.1 {
                break;
            }
            tick(&mut run, Held { z: 1., ..Held::default() });
        }
        assert_eq!(finds(&run).near(&run), Some(id));
        for _ in 0..30 {
            tick(&mut run, Held { interact: true, ..Held::default() });
        }
        assert_eq!(finds(&run).seats[0].open, Some((0, id)));
        let seat = &finds(&run).seats[0];
        let rows = &seat.get(id).unwrap().grid.items;
        // Carry the first patch only, even on a lucky route.
        if finds(&run).packs[0].items.is_empty()
            && let Some(index) = rows.iter().position(|item| item.kind == "medkit")
        {
            let word = (seat.revision << 17) | (1 << 15) | ((index as u32) << 9) | 256;
            run.cargo(word);
        }
        run.cargo(1);
        tick(&mut run, Held::default());
    }
    run
}

/// Stay put until the next patch is useful, then back away through its full animation.
/// No outgoing shots, scripted wounds or extra supplies. Every hit comes from the live post.
fn hold(run: &mut Run, hp: f64) {
    for _ in 0..900 {
        if run.player.hp <= hp {
            break;
        }
        tick(run, Held::default());
    }
    assert!(run.player.hp > 0. && run.player.hp <= hp, "no chance to patch at {} HP", run.player.hp);
}

fn retreat(run: &mut Run) {
    run.command(Command::Utility);
    for _ in 0..75 {
        tick(run, Held { z: -1., ..Held::default() });
    }
}

#[test]
#[expect(clippy::print_stdout, reason = "record the matched Normal playtest for the balance review")]
fn normal_field_medpatch_under_guard_pressure() {
    let mut run = search();
    assert_eq!(finds(&run).seats[0].sources.len(), 20);
    assert_eq!(finds(&run).spares(0, "medkit"), [0, 1, 0]);
    assert_eq!(run.profile.haul.field.medkit, [3, 0, 0, 0, 0]);
    assert_eq!(run.service.damage, 0.);
    // Walk into detection range of the machine's garrison.
    for _ in 0..1800 {
        if run.host.iter().any(|foe| run.near(foe.x, foe.z) < 14.) {
            break;
        }
        tick(&mut run, Held { z: 1., ..Held::default() });
    }
    assert_eq!(run.host.len(), 8);
    for left in (0..3).rev() {
        hold(&mut run, 75.);
        retreat(&mut run);
        assert_eq!(run.profile.haul.field.medkit[0], left);
        assert_eq!(finds(&run).spares(0, "medkit"), [0, 1, 0]);
    }
    hold(&mut run, 50.);
    let mut control = run.clone();
    // A locked item is still in the pack, but cannot be spent. Play both sides with the same inputs.
    control.cargo((finds(&run).seats[0].revision << 17) | (2 << 15));
    assert_eq!(finds(&control).spares(0, "medkit"), [0; 3]);
    let before = run.player.hp;
    retreat(&mut control);
    retreat(&mut run);
    assert_eq!(control.service.healed, 75.);
    assert_eq!(run.service.healed, 125.);
    assert!(finds(&run).packs[0].items.is_empty());
    assert_eq!(finds(&control).packs[0].items[0].count, 1);
    let mut ticks = 0;
    while !control.dead && ticks < 600 {
        tick(&mut control, Held::default());
        tick(&mut run, Held::default());
        ticks += 1;
    }
    std::println!(
        "Normal, 8 guards, 20 searches. At {before:.1} HP used the stowed Uncommon. After {} ticks: control {:.1} HP, patched {:.1} HP, actual damage {:.1}/{:.1}.",
        ticks + 75,
        control.player.hp,
        run.player.hp,
        control.service.damage,
        run.service.damage
    );
    assert!(control.dead && !run.dead);
    assert!(run.player.hp > 0. && run.service.damage > 175.);
}
