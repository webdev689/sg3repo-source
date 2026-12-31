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
    let rest = format!(r#""variant":8,"width":2,"height":1,"turned":{turned},"yield":[5,2,1]"#);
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
        assert_eq!(counts, [Some(1), Some(2), Some(5)]);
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

#[test]
fn a_pack_accepts_the_new_limits_without_granting_them_to_weapons_or_ordinary_stock() {
    let read = |kind: &str, units: u64, cap: u64| {
        let text = format!(
            r#"{{"id":"field-a","kind":"{kind}","count":{units},"tier":0,"width":1,"height":1,"variant":0,"limit":{cap},"yield":[0,0,0]}}"#,
        );
        Slot::read(&parse(&text).expect("JSON"))
    };
    for kind in ["credits", "shards", "alloy"] {
        let max = u64::from(u32::MAX);
        assert_eq!(read(kind, max, max).expect("currency").count, u32::MAX);
        assert!(read(kind, 1, max + 1).is_none());
        assert!(read(kind, max + 1, max).is_none());
    }
    for (kind, cap) in [("medkit", 3), ("material", 10), ("wire", 65535), ("frag", 65535)] {
        assert!(read(kind, cap, cap).is_some());
        assert!(read(kind, cap + 1, cap).is_none());
        assert!(read(kind, 1, cap + 1).is_none());
    }
    assert!(read("weapon", 1, 1).is_none());
}

fn patch(id: &str, units: u32) -> Slot {
    let mut item = slot(id, "medkit", (0, 0), r#""width":2,"height":1,"limit":3,"yield":[1,0,0]"#);
    item.resize(units);
    item
}

#[test]
fn a_mixed_stack_spends_finds_first_and_keeps_their_share_of_dismantled_materials() {
    let mut pack = Grid::empty(2, 1);
    let mut source = Grid::empty(2, 1);
    assert!(pack.stow(patch("i1", 1)));
    assert!(source.stow(patch("field-a", 3)));
    assert!(apply((1 << 15) | 256, &mut pack, Some(&mut source), |_| None));
    assert_eq!(source.items, [patch("field-a", 1)]);
    let held = &mut pack.items[0];
    assert_eq!((held.count, held.found, held.gain), (3, 2, [3, 0, 0]));
    held.consume();
    assert_eq!((held.count, held.found, held.gain), (2, 1, [2, 0, 0]));
    let mut more = held.clone();
    more.consume();
    assert_eq!((more.count, more.found, more.gain), (1, 0, [1, 0, 0]));
    assert!(apply(3 << 15, &mut pack, None, |_| Some(pile("field-scrap", 0, 1))));
    let left = &pack.items[0];
    assert_eq!(left.id, "field-scrap0-i1");
    assert_eq!((left.count, left.found), (2, 1));
}

#[test]
fn an_internal_merge_updates_both_yields_and_never_loses_a_deployed_identity() {
    let mut pack = Grid::empty(4, 1);
    assert!(pack.stow(patch("i1", 2)));
    assert!(pack.stow(patch("field-a", 3)));
    assert!(apply((1 << 15) | (1 << 9), &mut pack, None, |_| None));
    let first = &pack.items[0];
    assert_eq!((first.count, first.found, first.gain), (3, 1, [3, 0, 0]));
    let second = &pack.items[1];
    assert_eq!((second.count, second.found, second.gain), (2, 0, [2, 0, 0]));
    let before = pack.clone();
    assert!(!apply((1 << 15) | 2, &mut pack, None, |_| None));
    assert_eq!(pack, before);
}

#[test]
fn an_internal_merge_fills_the_selected_stack_then_other_compatible_piles() {
    let mut pack = Grid::empty(5, 1);
    pack.items =
        vec![pile("i1", 0, 1), pile("field-1", 1, 1), pile("field-a", 2, 4), pile("i2", 3, 5), pile("field-b", 4, 9)];
    pack.items[0].locked = true;
    pack.items[1].tier = 1;
    assert!(apply((1 << 15) | (2 << 9) | 4, &mut pack, None, |_| None));
    assert_eq!(pack.items.iter().map(|item| item.count).collect::<Vec<_>>(), [1, 1, 8, 10]);
    assert_eq!(pack.items[2].id, "i2");
    assert_eq!(pack.items[2].found, 3);
    assert!(sound(&pack));
}

#[test]
fn parts_goods_and_supplies_join_only_equal_unlocked_or_equally_locked_stacks() {
    for kind in ["grip", "wire", "solar", "frag", "vortex", "inferno", "repairTool"] {
        let gain = u32::from(supply(kind));
        let fields = format!(r#""width":1,"height":1,"limit":65535,"yield":[{gain},0,0]"#);
        let mut pack = Grid::empty(1, 1);
        let mut source = Grid::empty(1, 1);
        assert!(pack.stow(slot("i1", kind, (0, 0), &fields)));
        assert!(source.stow(slot("field-a", kind, (0, 0), &fields)));
        pack.items[0].locked = true;
        let take = (1 << 15) | 256;
        assert!(!apply(take, &mut pack, Some(&mut source), |_| None));
        source.items[0].locked = true;
        source.items[0].tier = 1;
        assert!(!apply(take, &mut pack, Some(&mut source), |_| None));
        source.items[0].tier = 0;
        assert!(apply(take, &mut pack, Some(&mut source), |_| None));
        let held = &pack.items[0];
        assert!(source.items.is_empty() && held.locked);
        assert_eq!((held.count, held.found, held.gain), (2, 1, [gain * 2, 0, 0]));
    }
}

#[test]
fn spare_use_preserves_deployed_units_even_when_new_units_arrive_in_later_slots() {
    let mut pack = Grid::empty(6, 2);
    assert!(pack.stow(patch("i1", 3)));
    assert!(pack.stow(patch("i2", 2)));
    assert!(pack.stow(patch("field-a", 2)));
    assert!(apply((1 << 15) | (2 << 9) | 2, &mut pack, None, |_| None));
    assert_eq!(pack.items[1].found, 1);
    assert_eq!(pack.consume_spare("medkit", Some(0)), Some(0));
    assert_eq!((pack.items[1].found, pack.items[1].count), (0, 2));
    assert_eq!(pack.consume_spare("medkit", Some(0)), Some(0));
    assert_eq!(pack.items.len(), 2);
    assert_eq!((pack.items[0].count, pack.items[1].count), (3, 2));
    let mut locked = patch("field-locked", 1);
    locked.locked = true;
    assert!(pack.stow(locked));
    let mut rare = patch("field-rare", 1);
    rare.tier = 2;
    assert!(pack.stow(rare));
    let before = pack.clone();
    assert_eq!(pack.consume_spare("medkit", Some(1)), None);
    assert_eq!(pack, before);
    assert_eq!(pack.consume_spare("medkit", Some(0)), Some(0));
    assert_eq!((pack.items[0].count, pack.items[1].count), (2, 2));
    assert_eq!(pack.items.len(), 4);
    assert!(sound(&pack));
}

#[test]
fn quick_loot_takes_shared_piles_then_large_items_and_keeps_roll_order_on_ties() {
    let mut grid = Grid::empty(5, 4);
    assert!(grid.quick_order().is_empty());
    let currency = |kind| slot(kind, kind, (0, 0), r#""width":1,"height":1,"yield":[0,0,0]"#);
    for item in [
        pile("item", 0, 1),
        handgun((0, 0), false),
        currency("alloy"),
        Slot { id: "g2".into(), ..handgun((0, 0), true) },
        currency("shards"),
    ] {
        assert!(grid.stow(item));
    }
    let before = grid.clone();
    assert_eq!(grid.quick_order().into_iter().rev().collect::<Vec<_>>(), [2, 4, 1, 3, 0]);
    assert_eq!(grid, before);
}

#[test]
fn all_legal_shapes_fit_a_five_by_four_grid_in_roll_order() {
    let shape =
        |id: &str, (w, h)| slot(id, "material", (0, 0), &format!(r#""width":{w},"height":{h},"yield":[0,0,0]"#));
    let goods = [(1, 1), (2, 1), (3, 1), (2, 2)];
    for first in goods {
        for second in goods {
            for third in goods.into_iter().chain([(5, 2), (4, 2), (3, 2)]) {
                for shared in [(2, 1), (1, 1)] {
                    let items = vec![
                        shape("first", first),
                        shape("second", second),
                        shape("third", third),
                        shape("shared", shared),
                    ];
                    let grid = Grid::container(items).expect("all four rolled items");
                    assert!(sound(&grid));
                    assert_eq!((grid.width, grid.height), (5, 4));
                    assert_eq!(
                        grid.items.iter().map(|item| item.id.as_str()).collect::<Vec<_>>(),
                        ["first", "second", "third", "shared"]
                    );
                }
            }
        }
    }
}

#[test]
fn deployed_scrap_filled_from_furniture_keeps_the_yield_of_each_unit() {
    for (kind, amount, cap) in [("bentPlate", 1, 5), ("seizedMotor", 2, 3)] {
        let make = |id: &str| {
            slot(id, kind, (0, 0), &format!(r#""width":{amount},"height":1,"limit":{cap},"yield":[{amount},0,0]"#))
        };
        let mut pack = Grid::empty(5, 4);
        assert!(pack.stow(make("i2")));
        let mut fresh = make("field-10");
        fresh.resize(cap - 1);
        assert!(pack.pickup(fresh));
        assert_eq!(pack.items[0].count, cap);
        assert!(break_first(&mut pack));
        let result = &pack.items[0];
        assert_eq!(result.id, "field-scrap0-i2");
        assert_eq!(result.count, cap * amount);
        assert_eq!(result.found, (cap - 1) * amount);
    }
}
