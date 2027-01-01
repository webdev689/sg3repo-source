//! Aligned sources, modelled exactly as the page sends them into an operation.
use super::cargo::rows;
use super::*;
use crate::Options;
use crate::json::Value;
use crate::json::{Text, parse};
use crate::land::ground::{self, Bytes, Ground};
use crate::profile::Profile;

pub(super) fn room() -> (Run, Finds) {
    let ground = Ground {
        west: -10,
        north: -10,
        side: 21,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 9.), (90., 9.), (180., 9.), (270., 9.)],
        solids: &[
            (0, [0., 0., -1.75], [1.2, 2., 0.8], 0.),
            (1, [0., 3.2, -1.75], [1.2, 2., 0.8], 0.),
            (0, [0., 3., 0.], [8., 0.2, 8.], 0.),
        ],
    };
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1);
    run.stand_on(Land::read(&ground::bytes(&ground)).expect("two floors"));
    (run.player.x, run.player.z, run.player.motion.height) = (0., 0., 0.);
    let mut bytes = Bytes::default();
    // The Shard disappears. Solid 0 and 1 share their horizontal position.
    for word in [3, 1, 1, 2000, 0, 9, 1, 0, 0, 0, 0, 0, 0, 9, 1, 0, 0, 0, 3200, 1, 1] {
        bytes.whole(word);
    }
    let mut finds = Finds::read(&mut Reader(&bytes.0)).expect("two lockers");
    finds.hide(1, 1);
    let items = ["medkit", "material", "repairTool", "frag", "inferno", "vortex"].map(|kind| {
        format!(r#"{{"id":"{kind}","kind":"{kind}","count":1,"width":1,"height":1,"tier":0,"yield":[0,0,0]}}"#)
    });
    let manifest =
        format!(r#"{{"packs":[{{"width":6,"height":6,"items":[]}}],"weapons":[],"supplies":[{}]}}"#, items.join(","));
    finds.load(&parse(&manifest).expect("manifest"), &[0]).expect("stock");
    (run, finds)
}

fn view(run: &Run, finds: &Finds) -> Value {
    let mut text = Text::default();
    let mut out = Writer::new(&mut text);
    out.open("", "{");
    finds.write(&mut out, run, finds.near(run));
    out.close("}");
    parse(&text.0).expect("a view")
}

#[test]
fn every_pack_and_every_commanders_searches_are_in_the_fingerprint() {
    let (mut run, mut finds) = room();
    run.seat = 1;
    finds.take(&run, 0);
    run.seat = 0;
    let print = |finds: &Finds| {
        let mut print = crate::json::Fingerprint::default();
        finds.write(&mut Writer::new(&mut print), &run, None);
        print.0
    };
    let as_it_was = print(&finds);
    let found = finds.seats[1].get(0).expect("searched").grid.items[0].clone();
    let changes: [fn(&mut Finds, cargo::Slot); 5] = [
        |finds, item| finds.packs[1].items.push(item),
        |finds, _| finds.seats[1].sources[0].grid.items.clear(),
        |finds, _| finds.seats[1].sources[0].taken = Some(2.),
        |finds, _| finds.seats[1].serial += 1,
        |finds, _| finds.seats[1].revision += 1,
    ];
    for (number, change) in changes.into_iter().enumerate() {
        let mut other = finds.clone();
        change(&mut other, found.clone());
        assert_ne!(print(&other), as_it_was, "change {number}");
    }
}

#[test]
fn stacked_lockers_keep_separate_stock_and_close_on_change_of_floor() {
    let (mut run, mut finds) = room();
    assert!(finds.within(run.land.as_ref().expect("land"), |_| false));
    assert_eq!(finds.near(&run), Some(0));
    finds.take(&run, 1);
    assert!(finds.seats[0].open.is_none());
    finds.take(&run, 0);
    let snapshot = view(&run, &finds);
    let visible = rows(&snapshot, "finds").expect("sources");
    assert!(visible.iter().all(|locker| locker.get("ore").is_none()));
    assert_eq!(visible[0].get("searched"), Some(&Value::Bool(true)));
    assert_eq!(visible[1].get("searched"), None);
    let first = finds.seats[0].get(0).expect("lower").grid.clone();
    let transfer = |revision: u32| (revision << 17) | (1 << 15) | 256;
    let stale = transfer(finds.seats[0].revision);
    run.player.motion.height = 3.2;
    assert_eq!(finds.near(&run), Some(1));
    finds.order(&mut run, 0, stale);
    finds.check_contact(&run);
    assert!(finds.packs[0].items.is_empty());
    assert!(finds.seats[0].open.is_none());
    finds.take(&run, 1);
    let visible = view(&run, &finds);
    assert_eq!(visible.get("cargo").and_then(|cargo| cargo.get("index")), Some(&Value::Number(1.)));
    let displayed = rows(&visible, "finds").expect("sources");
    assert_eq!(displayed[1].get("target"), Some(&Value::Bool(true)));
    finds.order(&mut run, 0, stale);
    assert!(finds.packs[0].items.is_empty());
    let word = transfer(finds.seats[0].revision);
    finds.order(&mut run, 0, word);
    assert_eq!(finds.packs[0].items[0].id, "field-0-1-0");
    run.player.motion.height = 0.;
    finds.check_contact(&run);
    finds.take(&run, 0);
    assert_eq!(finds.source(&run, 0), Some(0));
    assert_eq!(finds.seats[0].get(0).expect("still there").grid, first);
}

#[test]
fn lost_furniture_cannot_be_searched_or_keep_a_grid_open() {
    let (mut run, mut finds) = room();
    run.player.motion.height = 3.2;
    finds.take(&run, 1);
    assert_eq!(finds.source(&run, 0), Some(1));
    let land = run.land.as_mut().expect("land");
    land.field.shoot([0., 4., 0.], [0., 0., -1.], 3., 20, 2.);
    assert!(!land.standing(1));
    assert_eq!(finds.near(&run), None);
    finds.check_contact(&run);
    assert!(finds.seats[0].open.is_none());
    assert_eq!(rows(&view(&run, &finds), "finds").expect("sources").len(), 1);
}

#[test]
fn a_large_city_uses_the_visible_index_for_cargo_and_the_mission_id_for_inventory() {
    let (run, mut finds) = room();
    let actual = finds.all[0];
    let distant = Find { x: 120., ..actual };
    let all = Arc::make_mut(&mut finds.all);
    all.clear();
    all.resize(1536, distant);
    all.push(actual);
    finds.hide(1, 1);
    assert_eq!(finds.near(&run), Some(1536));
    finds.take(&run, 1536);
    let visible = view(&run, &finds);
    assert_eq!(rows(&visible, "finds").expect("sources").len(), 1);
    assert_eq!(visible.get("cargo").and_then(|cargo| cargo.get("index")), Some(&Value::Number(0.)));
    assert_eq!(finds.seats[0].sources.len(), 1);
    assert_eq!(finds.seats[0].get(1536).expect("actual").grid.items[0].id, "field-0-1536-0");
}

#[test]
fn supply_crates_and_ordnance_cannot_be_taken_through_a_floor_or_locker() {
    let (mut run, _) = room();
    run.stage.outside = true;
    let at = [0., 0.];
    run.support.supplies = Some(at);
    run.works.landed.push(crate::ordnance::Landed { piece: crate::ordnance::PACK, rank: 1, at, born: -3. });
    for (floor, z) in [(3.2, 0.), (0., -2.5)] {
        (run.player.motion.height, run.player.z) = (floor, z);
        assert!(!run.take_landed());
        assert!(!run.collect_supplies());
    }
    run.player.z = 1.;
    assert!(run.take_landed());
    assert!(run.collect_supplies());
}

#[test]
fn two_commanders_combining_the_same_ground_pile_and_private_alloy_pay_each_unit_once() {
    let (mut run, mut finds) = room();
    let entry = Find { kind: Kind::Alloy, count: 2, container: None, fixed: None, ..finds.all[0] };
    finds.all = Arc::new(alloc::vec![entry; 3]);
    finds.hide(1, 1);
    let source = r#"{"packs":[{"width":2,"height":1,"items":[]},{"width":2,"height":1,"items":[]}],"weapons":[],
       "supplies":[{"id":"field","kind":"alloy","count":1,"tier":0,"limit":10,"width":2,"height":1,"yield":[1,0,0]}]}"#;
    finds.load(&parse(source).unwrap(), &[0, 1]).unwrap();
    let private = finds.stock.one("alloy", "field-0-4-0".into(), 9, 0).unwrap();
    assert!(finds.packs[0].stow(private));
    finds.take(&run, 0);
    let take = (finds.seats[0].revision << 17) | (1 << 15) | 256;
    finds.order(&mut run, 0, take);
    finds.order(&mut run, 0, take);
    assert_eq!(finds.haul(Kind::Alloy), 10);
    let left = finds.seats[0].get(0).unwrap();
    assert_eq!(left.grid.items[0].count, 1);
    assert_eq!(left.taken, None);
    let visible = view(&run, &finds);
    let sites = rows(&visible, "finds").expect("ore sites");
    assert_eq!(sites[0].get("ore").and_then(Value::text), Some("broken"));
    assert_eq!(sites[0].get("item").and_then(|item| item.get("count")).and_then(Value::number), Some(1.));
    assert_eq!(sites[0].get("searched"), Some(&Value::Bool(true)));
    assert_eq!(sites[1].get("ore").and_then(Value::text), Some("intact"));
    let mut text = Text::default();
    let mut out = Writer::new(&mut text);
    out.open("", "{");
    run.loot.write(&mut out);
    out.close("}");
    let feed = parse(&text.0).unwrap();
    let receipts = rows(feed.get("loot").unwrap(), "receipts").unwrap();
    assert_eq!(receipts[0].get("count").unwrap().number(), Some(1.));
    for id in 0..3 {
        let mut pile = finds.stock.loose(&entry, id, 1).unwrap();
        assert!(cargo::apply((1 << 15) | 256, &mut finds.packs[1], Some(&mut pile), |_| None));
    }
    assert_eq!(finds.packs[1].items[0].count, 6);
    assert_eq!(finds.haul(Kind::Alloy), 15);
    let back = (finds.seats[0].revision << 17) | (1 << 15) | 128 | 8;
    finds.order(&mut run, 0, back);
    assert_eq!(finds.haul(Kind::Alloy), 6);
}

// The same encoded words as Bytes.finds. One search location keeps this test
// about authority, with floor and travel exercised separately by the walks.
pub(super) fn caches(sites: &[(i32, i32)], seed: u32) -> Option<Finds> {
    let mut bytes = Bytes::default();
    bytes.whole(sites.len() as i32);
    for &(kind, profile) in sites {
        let (height, solid) = if profile == 6 { (3200, 1) } else { (0, 0) };
        for value in [21 + kind, 1, 0, 0, 0, height, solid, solid, profile] {
            bytes.whole(value);
        }
    }
    let mut finds = Finds::read(&mut Reader(&bytes.0))?;
    finds.hide(seed, 1);
    let names = [
        "medkit",
        "repairTool",
        "material",
        "highGrade",
        "frag",
        "inferno",
        "vortex",
        "credits",
        "alloy",
        "shards",
        "regulator",
        "coil",
        "wire",
        "lens",
        "prism",
        "archive",
        "relic",
    ];
    let items = names.map(|kind| {
        format!(r#"{{"id":"{kind}","kind":"{kind}","count":1,"width":1,"height":1,"tier":0,"yield":[0,0,0]}}"#)
    });
    let manifest =
        format!(r#"{{"packs":[{{"width":6,"height":6,"items":[]}}],"weapons":[],"supplies":[{}]}}"#, items.join(","));
    finds.load(&parse(&manifest).expect("manifest"), &[0])?;
    Some(finds)
}

#[test]
fn vault_opens_with_two_distinct_searches_from_one_or_more_seats() {
    let (mut run, _) = room();
    let sites = [(0, 1), (1, 0), (5, 5)];
    for split in [false, true] {
        let mut finds = caches(&sites, 17).expect("vault and keys");
        run.seat = 0;
        finds.take(&run, 2);
        assert_eq!(finds.source(&run, 0), None);
        finds.take(&run, 1);
        assert_eq!(finds.seals, Some(1));
        assert!(!finds.seats[0].get(1).expect("desk").grid.items.is_empty());
        finds.close(0);
        finds.take(&run, 1);
        finds.close(0);
        finds.take(&run, 2);
        assert_eq!(finds.source(&run, 0), None);
        run.seat = usize::from(split);
        finds.take(&run, 0);
        assert_eq!(finds.seals, Some(3));
        assert_eq!(view(&run, &finds).get("seals"), Some(&Value::Number(3.)));
        run.seat = 0;
        finds.take(&run, 2);
        assert_eq!(finds.source(&run, 0), Some(2));
        let treasure = finds.seats[0].get(2).expect("vault").grid.clone();
        assert_eq!(treasure.items.len(), 3);
        assert!(treasure.items.iter().all(|slot| slot.id.starts_with("field-0-2-")));
        assert!(finds.packs[0].items.is_empty());
        finds.close(0);
        finds.take(&run, 2);
        assert_eq!(finds.seats[0].get(2).expect("vault").grid, treasure);
        run.seat = 1;
        finds.take(&run, 2);
        let other = finds.seats[1].get(2).expect("squad vault");
        assert_ne!(other.grid.items[0].id, treasure.items[0].id);
    }
}

#[test]
fn false_bottom_is_hidden_until_its_own_panel_breaks() {
    let (mut run, _) = room();
    let mut finds = caches(&[(3, 6)], 1).expect("crate under cover");
    run.player.motion.height = 3.2;
    assert!(finds.within(run.land.as_ref().expect("land"), |_| false));
    assert!(rows(&view(&run, &finds), "finds").expect("empty").is_empty());
    finds.take(&run, 0);
    assert!(finds.seats[0].sources.is_empty());
    run.land.as_mut().expect("land").field.shoot([0., 4., 0.], [0., 0., -1.], 3., 20, 2.);
    assert_eq!(finds.near(&run), Some(0));
    let state = view(&run, &finds);
    let revealed = &rows(&state, "finds").expect("tray")[0];
    assert_eq!(revealed.get("cache").and_then(Value::text), Some("hold"));
    assert!(revealed.get("solid").is_none());
    finds.take(&run, 0);
    assert!(finds.seats[0].get(0).expect("tray stock").grid.items.len() >= 2);
}

#[test]
fn invalid_profiles_cannot_hide_a_safe_or_leave_it_permanently_sealed() {
    assert!(caches(&[(3, 7)], 0).is_none());
    assert!(caches(&[(5, 6)], 0).is_none());
    assert!(caches(&[(5, 5), (0, 1)], 0).is_none());
    assert!(caches(&[(0, 5), (1, 0)], 0).is_none());
}

#[test]
fn a_closed_case_or_satchel_remembers_the_search_even_when_its_contents_are_unchanged() {
    let (mut run, _) = room();
    let mut bytes = Bytes::default();
    for word in [2, 1, 10, 0, 0, 2, 1, 1000, 0] {
        bytes.whole(word);
    }
    let mut finds = Finds::read(&mut Reader(&bytes.0)).expect("Shards and a weapon");
    finds.hide(4, 1);
    let raw = r#"{
        "packs":[{"width":5,"height":4,"items":[]}],
        "weapons":[{"id":"field-w0","kind":"weapon","tier":2,"variant":0,"count":1,
                    "width":4,"height":2,"yield":[4,0,0]}],
        "supplies":[{"id":"field","kind":"shards","tier":0,"count":1,"width":1,"height":1,"yield":[1,0,0]}]
    }"#;
    finds.load(&parse(raw).expect("manifest"), &[0]).expect("stock");
    for (id, kind) in ["shards", "weapon"].into_iter().enumerate() {
        run.seat = 0;
        let before = view(&run, &finds);
        assert!(rows(&before, "finds").expect("sites")[id].get("searched").is_none());
        finds.take(&run, id);
        finds.close(0);
        let closed = view(&run, &finds);
        let site = &rows(&closed, "finds").expect("sites")[id];
        assert_eq!(site.get("searched"), Some(&Value::Bool(true)));
        assert!(site.get("ore").is_none() && site.get("container").is_none());
        let item = site.get("item").expect("original item");
        assert_eq!(item.get("kind").and_then(Value::text), Some(kind));
        finds.take(&run, id);
        let reopened = view(&run, &finds);
        assert_eq!(rows(&reopened, "finds").expect("sites")[id].get("item"), Some(item));
        finds.close(0);
        run.seat = 1;
        let other = view(&run, &finds);
        assert!(rows(&other, "finds").expect("sites")[id].get("searched").is_none());
    }
}

#[test]
fn broken_ore_keeps_its_leftover_bag_and_serial_across_restore() {
    let (mut run, _) = room();
    let mut bytes = Bytes::default();
    for word in [1, 0, 2, 0, 0] {
        bytes.whole(word);
    }
    let mut finds = Finds::read(&mut Reader(&bytes.0)).expect("alloy pile");
    finds.hide(1, 1);
    let raw = r#"{
        "packs":[{"width":5,"height":4,"items":[]}],
        "weapons":[],
        "supplies":[{"id":"field","kind":"alloy","tier":0,"count":1,"width":2,"height":1,"yield":[1,0,0]}],
        "lots":[{"alloy":[[
            {"id":"field-l0-alloy0-1","kind":"solar","tier":0,"count":1,"width":1,"height":1,"yield":[0,0,0]}
        ]],"shards":[],"weapon":[]}]
    }"#;
    finds.load(&parse(raw).expect("manifest"), &[0]).expect("stock");
    let take = |revision: u32, x: u32| (revision << 17) | (1 << 15) | 256 | x;
    finds.take(&run, 0);
    let opened = view(&run, &finds);
    let ore = &rows(&opened, "finds").expect("opened")[0];
    assert_eq!(ore.get("ore").and_then(Value::text), Some("broken"));
    assert_eq!(ore.get("searched"), Some(&Value::Bool(true)));
    assert_eq!(finds.haul(Kind::Alloy), 0);
    let first = take(finds.seats[0].revision, 0);
    finds.order(&mut run, 0, first);
    assert_eq!(finds.haul(Kind::Alloy), 2);
    finds.close(0);

    let mut restored = finds.clone();
    let snapshot = view(&run, &restored);
    let bag = &rows(&snapshot, "finds").expect("finds")[0];
    assert_eq!(bag.get("ore").and_then(Value::text), Some("broken"));
    assert_eq!(bag.get("container").and_then(Value::text), Some("satchel"));
    assert_eq!(bag.get("searched"), Some(&Value::Bool(true)));
    assert!(bag.get("item").is_none());
    run.seat = 1;
    let other = view(&run, &restored);
    let pile = &rows(&other, "finds").expect("untouched")[0];
    assert_eq!(pile.get("ore").and_then(Value::text), Some("intact"));
    assert!(pile.get("searched").is_none() && pile.get("container").is_none());

    run.seat = 0;
    restored.take(&run, 0);
    restored.order(&mut run, 0, first | 2);
    assert_eq!(restored.packs[0].items.len(), 1);
    let second = take(restored.seats[0].revision, 2);
    restored.order(&mut run, 0, second);
    restored.order(&mut run, 0, second);
    assert_eq!(restored.packs[0].items.len(), 2);
    assert_eq!(restored.packs[0].items[1].id, "field-l0-alloy0-1");
    assert_eq!(restored.packs[0].items[1].kind, "solar");
    assert_eq!(restored.near(&run), None);
    let emptied = view(&run, &restored);
    let rubble = &rows(&emptied, "finds").expect("empty site")[0];
    assert_eq!(rubble.get("ore").and_then(Value::text), Some("broken"));
    assert_eq!(rubble.get("taken").and_then(Value::number), Some(run.t));
    assert!(rubble.get("container").is_none() && rubble.get("searched").is_none());
}

#[test]
fn automatic_credits_and_container_credits_share_a_full_pack_or_leave_the_drop_intact() {
    let (_, mut finds) = room();
    let source = r#"{"packs":[{"width":1,"height":1,"items":[]}],"weapons":[],
      "supplies":[{"id":"field","kind":"credits","count":1,"tier":0,"limit":4294967295,"width":1,"height":1,"yield":[1,0,0]}]}"#;
    finds.load(&parse(source).expect("manifest"), &[0]).expect("stock");
    let mut desk = Grid::empty(1, 1);
    assert!(desk.stow(finds.stock.one("credits", "field-0-9-0".into(), 7, 0).expect("Credits")));
    assert!(cargo::apply((1 << 15) | 256, &mut finds.packs[0], Some(&mut desk), |_| None));
    assert!(finds.pocket(0, 0, 65535));
    assert!(finds.pocket(0, 0, u32::MAX - 65535 - 10));
    let pile = &finds.packs[0].items[0];
    assert_eq!(pile.id, "field-0-9-0");
    assert_eq!(pile.count, u32::MAX - 3);
    assert_eq!(pile.gain, [1, 0, 0]);
    let before = finds.clone();
    assert!(!finds.pocket(0, 0, 5));
    assert_eq!(finds, before);
    assert!(finds.pocket(0, 0, 3));
    assert_eq!(finds.packs[0].items[0].count, u32::MAX);
    finds.packs[0].items[0].locked = true;
    finds.packs[0].items[0].count = 1;
    assert!(!finds.pocket(0, 0, 1));
    finds.packs[0] = Grid::empty(2, 1);
    assert!(finds.pocket(0, 0, u32::MAX - 1));
    assert!(finds.pocket(0, 0, 5));
    let stacks = &finds.packs[0].items;
    assert_eq!((stacks[0].count, stacks[1].count), (u32::MAX, 4));
    assert!(stacks[0].collected && stacks[1].collected && stacks[0].id != stacks[1].id);
}

#[test]
fn large_resource_stacks_preserve_shared_unit_identity_and_exact_squad_totals() {
    let (_, mut finds) = room();
    let manifest = r#"{"packs":[{"width":2,"height":1,"items":[]},{"width":2,"height":1,"items":[]}],
       "weapons":[],"supplies":[{"id":"field","kind":"alloy","count":1,"tier":0,
       "limit":4294967295,"width":2,"height":1,"yield":[1,0,0]}]}"#;
    finds.load(&parse(manifest).expect("manifest"), &[0, 1]).expect("stock");
    let entry = Find { kind: Kind::Alloy, count: 2, container: None, fixed: None, ..finds.all[0] };
    for seat in 0..2 {
        let private = finds.stock.one("alloy", format!("field-{seat}-4-0"), u32::MAX - 2, 0).expect("Alloy");
        assert!(finds.packs[seat].stow(private));
        let mut pile = finds.stock.loose(&entry, 3, seat).expect("loose pile");
        assert!(cargo::apply((1 << 15) | 256, &mut finds.packs[seat], Some(&mut pile), |_| None));
        assert!(pile.items.is_empty());
        assert_eq!(finds.packs[seat].items[0].count, u32::MAX);
    }
    let mut text = Text::default();
    let mut out = Writer::new(&mut text);
    out.open("", "{");
    finds.result(&mut out, 2);
    out.close("}");
    let result = parse(&text.0).expect("result");
    assert_eq!(result.get("alloy").and_then(Value::number), Some(8_589_934_588.));
    assert!(!text.0.contains("shared"));
    let fingerprint = |finds: &Finds| {
        let mut print = crate::json::Fingerprint::default();
        finds.write_all(&mut Writer::new(&mut print));
        print.0
    };
    let before = fingerprint(&finds);
    finds.packs[1].items[0].shared[0] += 9;
    assert_ne!(fingerprint(&finds), before);
    assert_eq!(finds.haul(Kind::Alloy), 8_589_934_589);
}

#[test]
fn four_searches_share_one_pile_even_if_someone_breaks_it_down() {
    let (mut run, _) = room();
    for (kind, count) in [(Kind::Alloy, 2), (Kind::Shards, 5)] {
        let seed = (1..50000).find(|word| containers::shared(*word, 0, 1) == Some(kind)).expect("Normal");
        let mut finds = caches(&[(3, 3)], seed).expect("crate");
        let units: Vec<_> = (0..count).collect();
        for seat in 0..4 {
            run.seat = seat;
            finds.packs[seat] = Grid::empty(6, 6);
            finds.take(&run, 0);
            let source = &finds.seats[seat].get(0).expect("open").grid;
            let (pile, private) = source.items.split_last().expect("shared pile");
            assert_eq!(pile.shared, units);
            assert_eq!((pile.kind.as_str(), pile.count), (kind.name(), count));
            assert!((1..=3).contains(&private.len()));
            assert!(private.iter().all(|item| item.id.starts_with(&format!("field-{seat}-0-"))));
            assert!(finds.packs[seat].stow(pile.clone()));
            assert_eq!(finds.haul(kind), u64::from(count));
        }
        // What another soldier already carries survives a teammate's breakdown.
        for seat in 0..4 {
            assert_eq!(finds.haul(kind), u64::from(count));
            finds.packs[seat] = Grid::empty(6, 6);
            finds.spend(&units, run.t);
        }
        assert_eq!(finds.haul(kind), 0);
        for seat in 0..4 {
            let existing = &finds.seats[seat].get(0).unwrap().grid;
            assert!(existing.items.iter().all(|item| item.shared.is_empty()));
            let future = finds.container(&finds.all[0], 0, seat).expect("new view");
            assert!(future.items.iter().all(|item| item.shared.is_empty()));
        }
    }
}

#[test]
fn breaking_down_a_deposit_leaves_it_whole_for_the_other_commanders() {
    let (mut run, _) = room();
    let mut finds = caches(&[(3, 3)], 1).expect("crate");
    let deposit = Find { kind: Kind::Alloy, count: 2, container: None, fixed: None, shared: None, ..finds.all[0] };
    finds.all = Arc::new(vec![deposit]);
    finds.spend(&[0, 1], run.t);
    for seat in 0..4 {
        run.seat = seat;
        finds.take(&run, 0);
        let deposit = &finds.seats[seat].get(0).expect("mined").grid;
        assert_eq!(deposit.items[0].shared, [0, 1]);
    }
}

#[test]
fn visiting_pilot_searches_only_in_reach_with_personal_stock_and_the_same_loot_rules() {
    let (mut run, mut finds) = room();
    let mut soldiers = [crate::soldier::Soldier::default(); 2];
    let mut owners = [0, 0];
    let manifest = parse(r#"{"pilots":[null,{"patch":2,"case":true}]}"#).unwrap();
    assert_eq!(finds.pilots(&manifest, &soldiers, &mut owners, 1), None);
    soldiers[1].role = Some(crate::soldier::Role::Medic);
    finds.pilots(&manifest, &soldiers, &mut owners, 1).unwrap();
    assert_eq!(owners, [0, 1]);
    assert_eq!(finds.issue(0), None);
    assert_eq!(finds.issue(1).unwrap().patch, 2);
    assert!(finds.issue(1).unwrap().case);
    finds.packs[1] = Grid::empty(6, 6);
    let mut body = run.player;
    let step = |finds: &mut Finds, run: &mut Run, body: &Player| {
        run.t += TAKES / 2.;
        finds.gather(run, body, 1, true, TAKES / 2.);
    };
    step(&mut finds, &mut run, &body);
    body.x = 8.;
    step(&mut finds, &mut run, &body);
    body.x = 0.;
    step(&mut finds, &mut run, &body);
    assert!(finds.packs[1].items.is_empty());
    step(&mut finds, &mut run, &body);
    assert!(finds.packs[0].items.is_empty());
    assert!(finds.seats[0].sources.is_empty());
    assert!(finds.seats[1].get(0).unwrap().taken.is_some());
    assert!(finds.seats[1].get(1).is_none());
    let pack = finds.packs[1].clone();
    assert!(!pack.items.is_empty());
    step(&mut finds, &mut run, &body);
    step(&mut finds, &mut run, &body);
    assert_eq!(finds.packs[1], pack);
    assert_eq!(finds.near(&run), Some(0));
    finds.take(&run, 0);
    assert!(finds.seats[0].get(0).unwrap().taken.is_none());
}

#[test]
fn full_pilot_pack_only_merges_what_fits() {
    let mut pack = Grid::read(
        &parse(
            r#"{"width":1,"height":1,"items":[
        {"id":"aboard-0","kind":"medkit","count":2,"width":1,"height":1,"limit":3,"tier":0,"yield":[2,0,0]}]}"#,
        )
        .unwrap(),
    )
    .unwrap();
    let mut source = Grid::read(
        &parse(
            r#"{"width":1,"height":1,"items":[
        {"id":"imed","kind":"medkit","count":3,"width":1,"height":1,"limit":3,"tier":0,"yield":[3,0,0]}]}"#,
        )
        .unwrap(),
    )
    .unwrap();
    source.items[0].id = "field-m".into();
    pack.gather(&mut source);
    assert_eq!(pack.items[0].count, 3);
    assert_eq!(source.items[0].count, 2);
    assert_eq!(pack.consume_spare("medkit", None), Some(0));
    assert_eq!(pack.items[0].id, "aboard-0");
    assert_eq!(pack.items[0].count, 2);
}
