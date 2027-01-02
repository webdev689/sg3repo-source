//! A commander sends an action, never an item or a yield. The deployment manifest supplies
//! sizes and dismantling yields directly from shared/cargo.ts. Each pack belongs to a pad.
use super::containers::{BLADES, PARTS, PROTECTION, SCRAP};
use crate::json::{Value, Writer};
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;

#[cfg(test)]
#[path = "cargo_tests.rs"]
mod tests;

/// What breaking something down leaves, in the order of the manifest's yields.
pub(super) const MATERIALS: [&str; 3] = ["material", "highGrade", "anomalous"];

#[cfg_attr(target_arch = "wasm32", inline(never))]
fn supply(kind: &str) -> bool {
    matches!(kind, "medkit" | "frag" | "inferno" | "vortex" | "repairTool")
}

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
    reinforcement: u32,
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

// Share the bounded integer checks across all manifest fields in both WebAssembly modules.
#[cfg_attr(target_arch = "wasm32", inline(never))]
fn count(value: &Value, max: u32) -> Option<u32> {
    let n = value.number()?;
    let int = n as u32;
    (int <= max && f64::from(int) == n).then_some(int)
}

#[cfg_attr(target_arch = "wasm32", inline(never))]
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
        let kind = value.get("kind")?.text()?;
        let reinforcement = value.get("plus").map_or(Some(0), |n| count(n, 10))?;
        let currency = matches!(kind, "credits" | "alloy" | "shards");
        let units = number(value, "count", if currency { u32::MAX } else { 65535 })?;
        if width == 0 || height == 0 || units == 0 {
            return None;
        }
        let flag = |key| match value.get(key) {
            None => Some(false),
            Some(Value::Bool(on)) => Some(*on),
            _ => None,
        };
        let position = |key| value.get(key).map_or(Some(0), |position| count(position, 7));
        let id = value.get("id")?.text()?;
        let limit = if let Some(limit) = value.get("limit") {
            // The manifest owns the actual limits. Keep the wire bounds separate so that a
            // material cannot use currency's range or a weapon be merged into another roll.
            let max = match kind {
                "weapon" => return None,
                "medkit" => 3,
                _ if MATERIALS.contains(&kind) => 10,
                _ if currency => u32::MAX,
                _ => 65535,
            };
            let cap = count(limit, max)?;
            if units > cap {
                return None;
            }
            cap
        } else {
            0
        };
        if BLADES.contains(&kind) && (value.get("weapon").is_some() || value.get("variant").is_some()) {
            return None;
        }
        if PROTECTION.contains(&kind) || BLADES.contains(&kind) {
            if units != 1 || limit > 1 || width != 2 || height != if kind.ends_with("Vest") { 2 } else { 1 } {
                return None;
            }
        } else if reinforcement > 0 {
            return None;
        }
        let [one, two, three] = rows(value, "yield")? else { return None };
        let gain = [count(one, 65535)?, count(two, 65535)?, count(three, 65535)?];
        let variant = number(value, "variant", 9);
        if id.is_empty() || id.len() > 256 {
            return None;
        }
        match kind {
            "weapon" if variant.is_some() && units == 1 => {}
            "weapon" => return None,
            _ if currency || supply(kind) => {}
            _ if PARTS.contains(&kind) && units == 1 && gain[1..] == [0, 0] => {}
            _ if SCRAP.contains(&kind) && gain[1..] == [0, 0] && units <= 5 => {}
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
            reinforcement,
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

    /// A spare yields one Material per unit. A currency pile always yields just one in total.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(super) fn resize(&mut self, count: u32) {
        if (supply(&self.kind) || SCRAP.contains(&self.kind.as_str())) && self.count > 0 {
            self.gain[0] = self.gain[0] / self.count * count;
        }
        self.count = count;
    }

    fn consume(&mut self) {
        // Spend new finds first so that a surviving deployed serial still accounts for its own stock.
        self.found = self.found.saturating_sub(1);
        self.resize(self.count - 1);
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
        self.resize(self.count + take);
        other.resize(other.count - take);
        let first = other.shared.len().saturating_sub(take as usize);
        self.shared.extend_from_slice(&other.shared[first..]);
        other.shared.truncate(first);
    }

    /// Keep the original placement and pickup state of the portion that did not fit.
    fn retain_remainder(&mut self, moved: Self) {
        self.resize(moved.count);
        self.shared = moved.shared;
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
        if self.reinforcement > 0 {
            out.whole("plus", self.reinforcement);
        }
        out.whole("count", self.count);
        if self.found > 0 {
            out.whole("found", self.found);
        }
        // The same size pile can be worth a different amount to the squad after a merge.
        if !self.shared.is_empty() {
            out.unseen(|out| {
                out.open("shared", "[");
                for &unit in &self.shared {
                    out.whole("", unit);
                }
                out.close("]");
            });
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

/// These lists hold only a crate's rolls or the cells of one loot grid. Insertion
/// sort keeps equal rolls in order without shipping two general sorts in both modules.
fn order_small<T, K: Ord>(items: &mut [T], key: impl Fn(&T) -> K) {
    for i in 1..items.len() {
        let mut j = i;
        while j > 0 && key(&items[j]) < key(&items[j - 1]) {
            items.swap(j - 1, j);
            j -= 1;
        }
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

    /// Whether not one cell of it is free.
    pub(super) fn full(&self) -> bool {
        let taken = |item: &Slot| item.size().0 * item.size().1;
        self.items.iter().map(taken).sum::<u32>() >= self.width * self.height
    }

    pub(super) fn expand(&mut self) {
        self.height = 4;
    }

    /// At most three personal picks and one shared pile. Put the biggest shapes down first,
    /// then restore roll order so the hidden crate's first prize stays first.
    pub(super) fn container(items: Vec<Slot>) -> Option<Self> {
        let mut order: Vec<_> = items.into_iter().enumerate().collect();
        order_small(&mut order, |(_, slot)| core::cmp::Reverse(slot.width * slot.height));
        let mut grid = Self::empty(5, 4);
        let mut indices = [0; 4];
        for (i, (n, item)) in order.into_iter().enumerate() {
            indices[i] = n;
            if !grid.stow(item) {
                return None;
            }
        }
        for i in 0..grid.items.len() {
            while indices[i] != i {
                let j = indices[i];
                grid.items.swap(i, j);
                indices.swap(i, j);
            }
        }
        Some(grid)
    }

    pub(super) fn remove_shared(&mut self, units: &[u32]) -> bool {
        let mut changed = false;
        self.items.retain_mut(|item| {
            let count = item.shared.len();
            item.shared.retain(|id| !units.contains(id));
            let n = (count - item.shared.len()) as u32;
            changed |= n > 0;
            item.count -= n;
            item.count > 0
        });
        changed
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

    /// A drop on the ground pays once or remains whole. Check room for any overflow before
    /// touching the pack. A full pack can still receive the entire drop in existing stacks.
    pub fn pickup(&mut self, mut item: Slot) -> bool {
        if item.count == 0 || self.items.iter().any(|slot| slot.id == item.id) {
            return false;
        }
        let mut left = item.count;
        for slot in &self.items {
            if slot.accepts(&item) {
                left = left.saturating_sub(slot.limit - slot.count);
            }
        }
        if left > 0 && !self.place(&mut item) {
            return false;
        }
        item.collected = true;
        self.fill_stacks(&mut item);
        if item.count > 0 {
            self.items.push(item);
        }
        true
    }

    fn fill_stacks(&mut self, moved: &mut Slot) {
        if moved.limit != 0 {
            for slot in &mut self.items {
                if moved.count == 0 {
                    break;
                }
                slot.fill(moved);
            }
        }
    }

    /// Spend new units across the whole pack before any deployed serial. A full deployed
    /// stack may precede one topped up in the field, and rearranging slots changes their order.
    pub fn consume_spare(&mut self, kind: &str, grade: Option<u32>) -> Option<u32> {
        let (index, item) = self
            .items
            .iter_mut()
            .enumerate()
            .filter(|(_, item)| !item.locked && item.kind == kind && grade.is_none_or(|tier| tier == item.tier.min(2)))
            .min_by_key(|(_, item)| item.reserved() && item.found == 0)?;
        let tier = item.tier;
        item.consume();
        if item.count == 0 {
            self.items.remove(index);
        }
        Some(tier)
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

    /// Pop the shared resources first, then bulky pieces before loose parts can
    /// obstruct them. Break ties by the original roll. Never rearrange the pack.
    pub(super) fn quick_order(&self) -> Vec<usize> {
        // Pop from the end, so start with the last roll to preserve ties.
        let mut order: Vec<_> = (0..self.items.len()).rev().collect();
        order_small(&mut order, |&i| {
            let item = &self.items[i];
            let shared = matches!(item.kind.as_str(), "alloy" | "shards");
            (shared, item.width * item.height)
        });
        order
    }

    /// The same source-to-pack move as a drag. A matching stack can accept a
    /// partial transfer even when there is no room for a new stack.
    pub(super) fn quick_move(&self, origin: &Self, index: usize) -> Option<u32> {
        let item = &origin.items[index];
        let (x, y, turned) = if let Some(stack) = self.items.iter().find(|stack| stack.accepts(item)) {
            (stack.x, stack.y, stack.turned)
        } else {
            let mut next = item.clone();
            if !self.place(&mut next) {
                return None;
            }
            (next.x, next.y, next.turned)
        };
        Some((1 << 15) | ((index as u32) << 9) | 256 | (u32::from(turned) << 6) | (y << 3) | x)
    }

    /// Fill a named stack first, then any others in stable order. The same serial follows
    /// any remainder, into a free slot if possible or back to the source if the pack is full.
    fn collect(&mut self, source: &mut Self, index: usize, mut moved: Slot) -> bool {
        let target = self.target(&moved);
        if self.items.iter().any(|slot| slot.id == moved.id) || (target.is_none() && !self.fits(&moved, None)) {
            return false;
        }
        if let Some(at) = target {
            self.items[at].fill(&mut moved);
        }
        self.fill_stacks(&mut moved);
        moved.collected = true;
        if moved.count > 0 {
            if target.is_none() || self.place(&mut moved) {
                self.items.push(moved);
            } else {
                source.items[index].retain_remainder(moved);
                return true;
            }
        }
        source.items.remove(index);
        true
    }

    fn combine(&mut self, index: usize, mut moved: Slot, target: usize) {
        self.items[target].fill(&mut moved);
        self.fill_stacks(&mut moved);
        if moved.count == 0 {
            self.items.remove(index);
        } else {
            self.items[index].retain_remainder(moved);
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
                    // A mixed supply pile returns its newly found units separately from
                    // whatever remains of the original serial at the vessel.
                    if n == 0 && (supply(&item.kind) || SCRAP.contains(&item.kind.as_str())) {
                        // A seized motor is worth two. The settlement field measures
                        // new Materials, not the number of new objects dismantled.
                        slot.found = item.found * (item.gain[0] / item.count);
                    }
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
