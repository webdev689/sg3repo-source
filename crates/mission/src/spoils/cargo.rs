//! A commander sends an action, never an item or a yield. The deployment manifest supplies
//! sizes and dismantling yields directly from shared/cargo.ts. Each pack belongs to a pad.
use crate::json::{Value, Writer};
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;

#[cfg(test)]
#[path = "cargo_tests.rs"]
mod tests;

/// What breaking something down leaves, in the order of the manifest's yields.
pub(super) const MATERIALS: [&str; 3] = ["material", "highGrade", "anomalous"];

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Slot {
    pub id: String,
    pub kind: String,
    pub count: u32,
    /// Zero is a non-mergeable item, including stock from earlier manifests.
    limit: u32,
    /// Loose Alloy and Shards exist once per commander. Keep their unit identities through partial merges.
    pub shared: Vec<u32>,
    /// A deployed serial and its scrap remain accountable separately from any top-ups in the field.
    found: u32,
    pub tier: u32,
    pub gain: [u32; 3],
    width: u32,
    height: u32,
    x: u32,
    y: u32,
    turned: bool,
    pub locked: bool,
    pub collected: bool,
    variant: Option<u32>,
    weapon: Option<Arc<Value>>,
}

fn count(value: &Value, max: u32) -> Option<u32> {
    let n = value.number()?;
    let int = n as u32;
    (int <= max && f64::from(int) == n).then_some(int)
}

fn number(value: &Value, key: &str, max: u32) -> Option<u32> {
    count(value.get(key)?, max)
}

pub(super) fn rows<'a>(value: &'a Value, key: &str) -> Option<&'a [Value]> {
    let Value::Array(rows) = value.get(key)? else { return None };
    Some(rows)
}

impl Slot {
    pub fn read(value: &Value) -> Option<Self> {
        let width = number(value, "width", 8)?;
        let height = number(value, "height", 8)?;
        let units = number(value, "count", 65535)?;
        if width == 0 || height == 0 || units == 0 {
            return None;
        }
        let flag = |key| match value.get(key) {
            None => Some(false),
            Some(Value::Bool(on)) => Some(*on),
            _ => None,
        };
        let position = |key| value.get(key).map_or(Some(0), |_| number(value, key, 7));
        let id = value.get("id")?.text()?;
        let kind = value.get("kind")?.text()?;
        let limit = if value.get("limit").is_some() {
            let cap = number(value, "limit", 10)?;
            if units > cap || !(kind == "alloy" || MATERIALS.contains(&kind)) {
                return None;
            }
            cap
        } else {
            0
        };
        let [one, two, three] = rows(value, "yield")? else { return None };
        let gain = [count(one, 65535)?, count(two, 65535)?, count(three, 65535)?];
        let variant = number(value, "variant", 9);
        if id.is_empty() || id.len() > 256 {
            return None;
        }
        match kind {
            "weapon" if variant.is_some() && units == 1 => {}
            "weapon" => return None,
            "credits" | "alloy" | "shards" | "medkit" | "frag" | "inferno" | "vortex" | "repairTool" => {}
            // The workshop's own goods, which only the page names. None of them breaks down.
            _ if gain == [0; 3] => {}
            _ => return None,
        }
        Some(Self {
            id: id.into(),
            kind: kind.into(),
            count: units,
            limit,
            shared: Vec::new(),
            found: 0,
            tier: number(value, "tier", 4)?,
            gain,
            width,
            height,
            x: position("x")?,
            y: position("y")?,
            turned: flag("turned")?,
            locked: flag("locked")?,
            collected: false,
            variant,
            weapon: value.get("weapon").cloned().map(Arc::new),
        })
    }

    fn reserved(&self) -> bool {
        !self.id.starts_with("field-") || self.id.starts_with("field-scrap")
    }

    fn over_limit(&self) -> bool {
        self.limit > 0 && self.count > self.limit
    }

    #[inline(never)]
    fn accepts(&self, other: &Self) -> bool {
        self.count < self.limit
            && self.id != other.id
            && self.kind == other.kind
            && self.tier == other.tier
            && self.limit == other.limit
            && self.locked == other.locked
            && !other.reserved()
    }

    fn fill(&mut self, other: &mut Self) {
        if !self.accepts(other) {
            return;
        }
        let take = other.count.min(self.limit - self.count);
        if self.reserved() {
            self.found += take;
        }
        self.count += take;
        other.count -= take;
        let first = other.shared.len().saturating_sub(take as usize);
        self.shared.extend_from_slice(&other.shared[first..]);
        other.shared.truncate(first);
    }

    fn size(&self) -> (u32, u32) {
        if self.turned { (self.height, self.width) } else { (self.width, self.height) }
    }

    fn overlaps(&self, other: &Self) -> bool {
        let (w, h) = self.size();
        let (ow, oh) = other.size();
        self.x < other.x + ow && other.x < self.x + w && self.y < other.y + oh && other.y < self.y + h
    }

    pub fn write(&self, out: &mut Writer<'_>, key: &str) {
        out.open(key, "{");
        out.text("id", &self.id);
        out.text("kind", &self.kind);
        out.whole("tier", self.tier);
        out.whole("count", self.count);
        if self.found > 0 {
            out.whole("found", self.found);
        }
        out.whole("x", self.x);
        out.whole("y", self.y);
        if self.turned {
            out.flag("turned", true);
        }
        if self.locked {
            out.flag("locked", true);
        }
        if let Some(variant) = self.variant {
            out.whole("variant", variant);
        }
        if let Some(record) = &self.weapon {
            out.value("weapon", record);
        }
        out.close("}");
    }
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Grid {
    width: u32,
    height: u32,
    pub items: Vec<Slot>,
}

impl Default for Grid {
    fn default() -> Self {
        Self::empty(6, 5)
    }
}

impl Grid {
    pub const fn empty(width: u32, height: u32) -> Self {
        Self { width, height, items: Vec::new() }
    }

    pub fn read(value: &Value) -> Option<Self> {
        let mut pack = Self::empty(number(value, "width", 8)?, number(value, "height", 8)?);
        if pack.width == 0 || pack.height == 0 {
            return None;
        }
        for item in rows(value, "items")? {
            let mut slot = Slot::read(item)?;
            slot.collected = true;
            if slot.id.starts_with("field-") || !pack.fits(&slot, None) {
                return None;
            }
            pack.items.push(slot);
        }
        Some(pack)
    }

    fn fits(&self, item: &Slot, except: Option<usize>) -> bool {
        let (w, h) = item.size();
        item.x + w <= self.width
            && item.y + h <= self.height
            && self
                .items
                .iter()
                .enumerate()
                .all(|(i, other)| Some(i) == except || other.id != item.id && !other.overlaps(item))
    }

    pub fn stow(&mut self, mut item: Slot) -> bool {
        if !self.place(&mut item) {
            return false;
        }
        self.items.push(item);
        true
    }

    fn place(&self, item: &mut Slot) -> bool {
        if item.over_limit() {
            return false;
        }
        for turn in [item.turned, !item.turned] {
            item.turned = turn;
            for y in 0..self.height {
                for x in 0..self.width {
                    (item.x, item.y) = (x, y);
                    if self.fits(item, None) {
                        return true;
                    }
                }
            }
        }
        false
    }

    fn target(&self, moved: &Slot) -> Option<usize> {
        self.items.iter().position(|slot| slot.x == moved.x && slot.y == moved.y && slot.accepts(moved))
    }

    /// Fill a named stack first, then any others in stable order. The same serial follows
    /// any remainder, into a free slot if possible or back to the source if the pack is full.
    fn collect(&mut self, source: &mut Self, index: usize, mut moved: Slot) -> bool {
        let target = self.target(&moved);
        if target.is_none() && !self.fits(&moved, None) {
            return false;
        }
        if let Some(at) = target {
            self.items[at].fill(&mut moved);
        }
        if moved.limit != 0 {
            for slot in &mut self.items {
                if moved.count == 0 {
                    break;
                }
                slot.fill(&mut moved);
            }
        }
        moved.collected = true;
        if moved.count > 0 {
            if target.is_none() || self.place(&mut moved) {
                self.items.push(moved);
            } else {
                let original = &mut source.items[index];
                original.count = moved.count;
                original.shared = moved.shared;
                return true;
            }
        }
        source.items.remove(index);
        true
    }

    fn combine(&mut self, index: usize, mut moved: Slot, target: usize) {
        self.items[target].fill(&mut moved);
        if moved.count == 0 {
            self.items.remove(index);
        } else {
            let original = &mut self.items[index];
            original.count = moved.count;
            original.shared = moved.shared;
        }
    }

    pub fn write_items(&self, out: &mut Writer<'_>, key: &str) {
        out.open(key, "[");
        for slot in &self.items {
            slot.write(out, "");
        }
        out.close("]");
    }

    pub fn write(&self, out: &mut Writer<'_>, key: &str) {
        out.open(key, "{");
        out.whole("width", self.width);
        out.whole("height", self.height);
        self.write_items(out, "items");
        out.close("}");
    }
}

/// See cargoCommand in shared/fieldCargo.ts. Validate before removing, including moves within a grid.
/// An item broken down in the field leaves a cell of each material where the item itself lay. A handgun covers two
/// cells and an Isotope one leaves three materials: what is over goes in the first free cell, and with none it stays
/// whole.
pub(super) fn apply(
    word: u32,
    pack: &mut Grid,
    mut source: Option<&mut Grid>,
    scrap: impl Fn(&str) -> Option<Slot>,
) -> bool {
    let origin = word & 256 != 0;
    let dest = word & 128 != 0;
    let index = ((word >> 9) & 63) as usize;
    let from = if origin { source.as_deref_mut() } else { Some(&mut *pack) };
    let Some(from) = from else { return false };
    let Some(item) = from.items.get_mut(index) else { return false };
    match (word >> 15) & 3 {
        2 => item.locked = !item.locked,
        3 if !item.locked && item.gain != [0; 3] => {
            let mut rest = from.clone();
            let item = rest.items.remove(index);
            let (wide, tall) = item.size();
            let left = MATERIALS.iter().enumerate().filter(|&(n, _)| item.gain[n] > 0);
            for (cell, (n, kind)) in left.enumerate() {
                let Some(mut slot) = scrap(kind) else { return false };
                let at = cell as u32;
                (slot.x, slot.y, slot.count) = (item.x + at % wide, item.y + at / wide, item.gain[n]);
                // A legacy supply stack can produce more than a field pile holds.
                // Keep the original intact for dismantling aboard.
                if slot.over_limit() {
                    return false;
                }
                if !item.id.starts_with("field-") {
                    slot.id = alloc::format!("field-scrap{n}-{}", item.id);
                }
                if at < wide * tall {
                    rest.items.insert(index + cell, slot);
                } else if !rest.stow(slot) {
                    return false;
                }
            }
            *from = rest;
        }
        1 => {
            let mut moved = item.clone();
            (moved.x, moved.y, moved.turned) = (word & 7, (word >> 3) & 7, word & 64 != 0);
            if origin == dest {
                if !origin && let Some(target) = from.target(&moved) {
                    from.combine(index, moved, target);
                    return true;
                }
                if !from.fits(&moved, Some(index)) {
                    return false;
                }
                from.items.remove(index);
                from.items.push(moved);
            } else {
                let Some(other) = source else { return false };
                if origin {
                    return pack.collect(other, index, moved);
                }
                if moved.locked || !other.fits(&moved, None) {
                    return false;
                }
                pack.items.remove(index);
                other.items.push(moved);
            }
        }
        _ => return false,
    }
    true
}
