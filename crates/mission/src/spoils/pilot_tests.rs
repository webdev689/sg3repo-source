//! Independent inventory and shared pickup rules for a visiting commander.
use super::*;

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
    let pack = Grid::read(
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
    let (run, mut finds) = room();
    finds.take(&run, 0);
    finds.seats[0].sources[0].grid = source;
    finds.packs[0] = pack;
    finds.take_fitting(0, 0, 0, run.t, None);
    let pack = &mut finds.packs[0];
    let source = &finds.seats[0].sources[0].grid;
    assert_eq!(pack.items[0].count, 3);
    assert_eq!(source.items[0].count, 2);
    assert_eq!(pack.consume_spare("medkit", None), Some(0));
    assert_eq!(pack.items[0].id, "aboard-0");
    assert_eq!(pack.items[0].count, 2);
}

#[test]
fn pilot_and_player_reserve_the_last_cell_for_the_same_shared_pile() {
    let (mut run, mut finds) = room();
    finds.take(&run, 0);
    let med = finds.stock.one("medkit", "field-m".into(), 1, 0).unwrap();
    let alloy = cargo::Slot::read(
        &parse(r#"{"id":"field-a","kind":"alloy","count":1,"width":1,"height":1,"tier":0,"yield":[0,0,0]}"#).unwrap(),
    )
    .unwrap();
    finds.seats[0].sources[0].grid = Grid::container(alloc::vec![med, alloy]).unwrap();
    finds.packs[0] = Grid::empty(1, 1);
    let mut pilot = finds.clone();
    pilot.take_fitting(0, 0, 0, run.t, None);
    finds.order(&mut run, 0, (finds.seats[0].revision << 17) | 2);
    assert_eq!(pilot, finds);
    assert_eq!(pilot.packs[0].items[0].kind, "alloy");
    assert_eq!(pilot.seats[0].sources[0].grid.items[0].kind, "medkit");
}
