//! An item broken down where it lies, in packs with little room to spare.
use super::*;
use crate::json::parse;
use alloc::format;
use alloc::vec;

fn slot(id: &str, kind: &str, (x, y): (u32, u32), rest: &str) -> Slot {
    let text = format!(r#"{{"id":"{id}","kind":"{kind}","count":1,"tier":0,"x":{x},"y":{y},{rest}}}"#);
    Slot::read(&parse(&text).expect("JSON")).expect("a slot")
}

/// An Isotope handgun covers two cells and leaves three materials.
fn handgun(at: (u32, u32), turned: bool) -> Slot {
    let rest = format!(r#""variant":8,"width":2,"height":1,"turned":{turned},"yield":[10,3,1]"#);
    slot("g1", "weapon", at, &rest)
}

fn frag(id: &str, at: (u32, u32)) -> Slot {
    slot(id, "frag", at, r#""width":1,"height":1,"yield":[1,0,0]"#)
}

fn break_first(pack: &mut Grid) -> bool {
    let scrap = |kind: &str| Some(slot(kind, kind, (0, 0), r#""width":1,"height":1,"yield":[0,0,0]"#));
    apply(3 << 15, pack, None, scrap)
}

fn sound(pack: &Grid) -> bool {
    pack.items.iter().enumerate().all(|(i, item)| pack.fits(item, Some(i)))
}

#[test]
fn an_isotope_handgun_leaves_its_materials_in_cells_of_the_pack_that_nothing_else_has() {
    for (at, turned) in [((0, 0), false), ((5, 5), false), ((6, 4), true), ((3, 2), true)] {
        let mut pack = Grid::empty(7, 6);
        let gun = handgun(at, turned);
        let below = at.1 + gun.size().1;
        pack.items = vec![gun];
        if below < pack.height {
            pack.items.push(frag("f1", (at.0, below)));
        }
        assert!(sound(&pack) && break_first(&mut pack));
        assert!(sound(&pack), "{pack:?}");
        assert_eq!((pack.items[0].x, pack.items[0].y), at, "the first of them lies where the gun lay");
        let mut counts = MATERIALS.map(|kind| pack.items.iter().find(|item| item.kind == kind).map(|item| item.count));
        counts.sort_unstable();
        assert_eq!(counts, [Some(1), Some(3), Some(10)]);
    }
}

#[test]
fn with_no_cell_for_its_third_material_a_handgun_stays_whole() {
    let mut pack = Grid::empty(2, 2);
    pack.items = vec![handgun((0, 0), false), frag("f1", (0, 1)), frag("f2", (1, 1))];
    let full = pack.clone();
    assert!(!break_first(&mut pack));
    assert_eq!(pack, full);
    pack.items.pop();
    assert!(break_first(&mut pack) && sound(&pack));
}

fn pile(id: &str, x: u32, units: u32) -> Slot {
    let mut material = slot(id, "material", (x, 0), r#""width":1,"height":1,"limit":10,"yield":[0,0,0]"#);
    material.count = units;
    material
}

#[test]
fn a_full_pack_can_accept_part_of_a_stack_without_losing_the_rest() {
    let mut pack = Grid::empty(2, 1);
    pack.items = vec![pile("i1", 0, 8), pile("field-0-5", 1, 9)];
    let mut source = Grid::empty(3, 1);
    source.items.push(pile("field-0-6", 2, 5));
    let take = (1 << 15) | 256 | 1;
    assert!(apply(take, &mut pack, Some(&mut source), |_| None));
    assert_eq!(pack.items[0].count, 10);
    assert_eq!(pack.items[0].found, 2);
    assert_eq!(pack.items[1].count, 10);
    assert_eq!(pack.items[1].found, 0);
    assert_eq!(source.items, vec![pile("field-0-6", 2, 2)]);
    assert!(!apply(take, &mut pack, Some(&mut source), |_| None));
    pack.items.remove(1);
    assert!(apply(take, &mut pack, Some(&mut source), |_| None));
    assert!(source.items.is_empty());
    assert_eq!(pack.items[1].count, 2);
    assert!(pack.items[1].collected && sound(&pack));
}

#[test]
fn fresh_units_fill_compatible_piles_and_use_a_free_cell_only_for_overflow() {
    let mut pack = Grid::empty(5, 1);
    let mut source = Grid::empty(1, 1);
    pack.items = vec![pile("i1", 0, 2), pile("field-scrap0-g2", 1, 8), pile("field-0-4", 2, 6)];
    pack.items[0].locked = true;
    pack.items[2].tier = 1;
    source.items.push(pile("field-0-6", 0, 5));
    let take = (1 << 15) | 256;
    assert!(!apply(take, &mut pack, Some(&mut source), |_| None));
    assert!(apply(take | 3, &mut pack, Some(&mut source), |_| None));
    assert_eq!(pack.items.iter().map(|item| item.count).collect::<Vec<_>>(), [2, 10, 6, 3]);
    assert_eq!(pack.items[1].found, 2);
    assert_eq!(pack.items[3].x, 3);
    source.items.push(pile("field-0-7", 0, 4));
    assert!(apply(take | 4, &mut pack, Some(&mut source), |_| None));
    assert_eq!(pack.items.len(), 4);
    assert_eq!(pack.items[3].count, 7);
    assert!(sound(&pack));
}

#[test]
fn a_manual_merge_can_fill_a_rotated_stack_without_dropping_shared_units() {
    let mut pack = Grid::empty(4, 2);
    let mut first = pile("field-0-0", 0, 9);
    first.kind = "alloy".into();
    first.width = 2;
    first.turned = true;
    let mut second = Slot { x: 1, id: "field-0-1".into(), count: 2, shared: vec![4, 5], ..first.clone() };
    second.turned = false;
    pack.items = vec![first, second];
    assert!(apply((1 << 15) | (1 << 9), &mut pack, None, |_| None));
    assert_eq!(pack.items[0].shared, [5]);
    assert_eq!(pack.items[1].shared, [4]);
    assert_eq!((pack.items[0].count, pack.items[1].count), (10, 1));
    assert!(pack.items[0].turned && !pack.items[1].turned && sound(&pack));
}

#[test]
fn a_bulk_supply_never_turns_into_an_illegal_pile_in_a_vacated_cell() {
    let mut pack = Grid::empty(2, 2);
    let mut stack = frag("i1", (0, 0));
    stack.count = 11;
    stack.gain[0] = 11;
    pack.items.push(stack);
    let before = pack.clone();
    let scrap = |_: &str| Some(pile("field-p0-1-material", 0, 1));
    assert!(!apply(3 << 15, &mut pack, None, scrap));
    assert_eq!(pack, before);
    pack.items[0].count = 10;
    pack.items[0].gain[0] = 10;
    assert!(apply(3 << 15, &mut pack, None, scrap));
    assert_eq!((pack.items[0].kind.as_str(), pack.items[0].count), ("material", 10));
}
