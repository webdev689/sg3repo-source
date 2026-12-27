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
    let scrap = MATERIALS.map(|kind| Some(slot(kind, kind, (0, 0), r#""width":1,"height":1,"yield":[0,0,0]"#)));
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
