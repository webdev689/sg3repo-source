//! Aligned sources, modelled exactly as the page sends them into an operation.
use super::*;
use crate::Options;
use crate::json::{Text, parse};
use crate::land::ground::{self, Bytes, Ground};
use crate::profile::Profile;

fn room() -> (Run, Finds) {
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
    finds.hide(1);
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
    finds.hide(1);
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
    finds.hide(1);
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
    let mut text = Text::default();
    let mut out = Writer::new(&mut text);
    out.open("", "{");
    run.loot.write(&mut out);
    out.close("}");
    let feed = parse(&text.0).unwrap();
    let receipts = rows(feed.get("loot").unwrap(), "receipts").unwrap();
    assert_eq!(receipts[0].get("count").unwrap().number(), Some(1.));
    for id in 0..3 {
        let mut pile = finds.stock.search(&entry, id, 1, 0).unwrap();
        assert!(cargo::apply((1 << 15) | 256, &mut finds.packs[1], Some(&mut pile), |_| None));
    }
    assert_eq!(finds.packs[1].items[0].count, 6);
    assert_eq!(finds.haul(Kind::Alloy), 15);
    let back = (finds.seats[0].revision << 17) | (1 << 15) | 128 | 8;
    finds.order(&mut run, 0, back);
    assert_eq!(finds.haul(Kind::Alloy), 6);
}
