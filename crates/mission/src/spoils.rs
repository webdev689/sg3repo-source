//! Recovery during a deployment. Each commander searches a source once. Items stay where they are
//! placed, including when a player changes soldiers. Only the pack of a soldier who gets out pays.
mod cargo;
mod search;
#[cfg(test)]
mod tests;

use self::cargo::{Grid, rows};
use self::search::{CACHES, CONTAINERS, Stock};
use crate::json::{Value, Writer};
use crate::land::Land;
use crate::loot::Kind;
use crate::operation::write_moment;
use crate::run::Run;
use crate::squad::SEATS;
use crate::whole::Reader;
use alloc::format;
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;

const SHARDS_ONE_IN: u32 = 4;
const REACH: f64 = 2.2;
const VIEW: f64 = 96.;
const FLOOR_BAND: f64 = 4.5;
pub(crate) const TAKES: f64 = 0.4;

#[derive(Clone, Copy, Debug, PartialEq)]
struct Fitting {
    y: f64,
    storey: u16,
    solid: usize,
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Find {
    kind: Kind,
    count: u32,
    ordinal: usize,
    x: f64,
    z: f64,
    container: Option<usize>,
    yaw: f64,
    fixed: Option<Fitting>,
    cache: Option<&'static str>,
}

impl Find {
    /// A false bottom appears after the marked screen is destroyed. Other fittings require an intact host.
    fn exposed(&self, land: &Land, part: Fitting) -> bool {
        part.solid < land.field.count() && land.standing(part.solid) != (self.cache == Some("hold"))
    }

    fn reachable(&self, run: &Run) -> bool {
        if run.near(self.x, self.z) >= REACH {
            return false;
        }
        let y = if let Some(fixed) = self.fixed {
            let Some(land) = &run.land else { return false };
            if !self.exposed(land, fixed)
                || !land.clear_at(self.x, self.z, fixed.y, 0.38)
                || (land.floor_at(self.x, self.z, fixed.y, 0.38) - fixed.y).abs() > 0.5
            {
                return false;
            }
            fixed.y
        } else {
            run.soil(self.x, self.z)
        };
        run.can_reach_item([self.x, y, self.z])
    }
}

#[derive(Clone, Debug, PartialEq)]
struct Opened {
    id: usize,
    grid: Grid,
    taken: Option<f64>,
}

#[derive(Clone, Debug, Default, PartialEq)]
struct Search {
    // Only opened sources have state. Cloning a run never copies an entire city's worth of empty slots.
    sources: Vec<Opened>,
    open: Option<(usize, usize)>,
    opened: u32,
    serial: u32,
    revision: u32,
}

impl Search {
    fn index(&self, id: usize) -> Result<usize, usize> {
        self.sources.binary_search_by_key(&id, |entry| entry.id)
    }

    fn get(&self, id: usize) -> Option<&Opened> {
        self.index(id).ok().map(|index| &self.sources[index])
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Finds {
    all: Arc<Vec<Find>>,
    /// The recorder opens the case for all commanders. The contents belong to each separately.
    pub(crate) case_locked: bool,
    // Shared bits in the room snapshot. The vault's contents are still personal.
    seals: Option<u32>,
    nearby: Arc<[usize]>,
    packs: [Grid; SEATS],
    deployed: [Vec<String>; SEATS],
    seats: [Search; SEATS],
    stock: Stock,
    seed: u32,
}

impl Finds {
    /// Loose piles 0..2, then furnished sources, each with a point to stand and the object's bearing.
    pub(crate) fn read(from: &mut Reader<'_>) -> Option<Self> {
        let mut all = Vec::new();
        let mut met = [0; 3];
        for _ in 0..from.count(0, u16::MAX)? {
            let code = usize::from(from.count(0, 2 + 4 * CONTAINERS.len() as u16)?);
            let themed = code >= 3 + 2 * CONTAINERS.len();
            let code = if themed { code - 2 * CONTAINERS.len() } else { code };
            let kind = [Kind::Alloy, Kind::Shards, Kind::Weapon].get(code).copied().unwrap_or(Kind::Alloy);
            let count = from.count(1, 100)?.into();
            let (x, z) = (from.metres()?, from.metres()?);
            let container = code.checked_sub(3).map(|index| index % CONTAINERS.len());
            let yaw = if container.is_some() { from.turn()? } else { 0. };
            let fixed = if code >= 3 + CONTAINERS.len() {
                Some(Fitting {
                    y: from.metres()?,
                    storey: from.count(0, u16::MAX)?,
                    solid: usize::try_from(from.whole()?).ok()?,
                })
            } else {
                None
            };
            let cache = if themed {
                let name = CACHES[usize::from(from.count(0, CACHES.len() as u16 - 1)?)];
                let body = CONTAINERS[container?];
                if (name == "hold" && (body != "crate" || fixed.is_none()))
                    || (name == "vault" && (body != "safe" || fixed.is_none()))
                {
                    return None;
                }
                Some(name)
            } else {
                None
            };
            // Which of its kind it is, for what the manifest left at it.
            let ordinal = met.get_mut(code).map_or(0, |met| {
                *met += 1;
                *met - 1
            });
            all.push(Find { kind, count, ordinal, x, z, container, yaw, fixed, cache });
        }
        let seals = all.iter().any(|find| find.cache == Some("vault")).then_some(0);
        if seals.is_some()
            && !["desk", "locker"].iter().all(|key| {
                all.iter().any(|find| find.cache.is_some() && find.container.is_some_and(|i| CONTAINERS[i] == *key))
            })
        {
            return None;
        }
        Some(Self { all: Arc::new(all), seals, ..Self::default() })
    }

    pub(crate) fn one_case(&self) -> bool {
        let mut cases = self.all.iter().filter(|find| find.kind == Kind::Weapon);
        cases.next().is_some_and(|find| find.count == 1) && cases.next().is_none()
    }

    fn available(&self, id: usize) -> bool {
        !self.case_locked || self.all[id].kind != Kind::Weapon
    }

    /// Immutable furnished approaches in world space. Loose drops and the Shard roll cannot move these.
    pub(crate) fn rooms(&self) -> impl Iterator<Item = ([f64; 3], f64, usize, u16)> + '_ {
        self.all.iter().filter_map(|find| {
            let part = find.fixed?;
            Some(([find.x, part.y, find.z], find.yaw, part.solid, part.storey))
        })
    }

    /// The same mission leaves the Shards in just one place, one time in four.
    pub(crate) fn hide(&mut self, word: u32) {
        self.seed = word;
        let places = self.all.iter().filter(|find| find.kind == Kind::Shards).count() as u32;
        let kept = (word.is_multiple_of(SHARDS_ONE_IN) && places > 0).then(|| word / SHARDS_ONE_IN % places);
        let mut place = 0;
        let all = Arc::make_mut(&mut self.all);
        all.retain(|find| {
            let here = place;
            place += u32::from(find.kind == Kind::Shards);
            find.kind != Kind::Shards || kept == Some(here)
        });
        // Index after the Shard roll. Inventory and rolls retain the resulting mission IDs forever.
        let mut ids: Vec<usize> = (0..all.len()).collect();
        ids.sort_unstable_by(|&a, &b| match (all[a].fixed, all[b].fixed) {
            (Some(_), Some(_)) => all[a].x.total_cmp(&all[b].x),
            _ => all[a].fixed.is_some().cmp(&all[b].fixed.is_some()).then(a.cmp(&b)),
        });
        self.nearby = ids.into();
    }

    /// Loose piles stay in original order. Only examine furniture inside the local strip of the city.
    fn in_range(&self, run: &Run, radius: f64) -> impl Iterator<Item = usize> + '_ {
        let x = run.player.x;
        let z = run.player.z;
        let feet = run.player.motion.height;
        let start = self.nearby.partition_point(|&id| self.all[id].fixed.is_none());
        let (ground, fixed) = self.nearby.split_at(start);
        let low = fixed.partition_point(|&id| self.all[id].x < x - radius);
        let high = fixed.partition_point(|&id| self.all[id].x <= x + radius);
        ground.iter().copied().chain(fixed[low..high].iter().copied().filter(move |&id| {
            let find = &self.all[id];
            (find.z - z).abs() <= radius
                && (find.x - x) * (find.x - x) + (find.z - z) * (find.z - z) <= radius * radius
                && find.fixed.is_some_and(|part| (part.y - feet).abs() <= FLOOR_BAND)
        }))
    }

    /// Install only a complete manifest. A serial belongs to one soldier of its commander, though
    /// another commander can have the same serial in their own roster.
    pub(crate) fn load(&mut self, raw: &Value, owners: &[usize]) -> Option<()> {
        let packs = rows(raw, "packs")?;
        if packs.len() != owners.len() || packs.len() > SEATS {
            return None;
        }
        let mut loaded: [Grid; SEATS] = Default::default();
        for (pad, raw) in packs.iter().enumerate() {
            let grid = Grid::read(raw)?;
            for (other, before) in loaded[..pad].iter().enumerate() {
                if owners[other] == owners[pad] && before.items.iter().any(|a| grid.items.iter().any(|b| a.id == b.id))
                {
                    return None;
                }
            }
            loaded[pad] = grid;
        }
        let mut stock = Stock::default();
        stock.load(raw)?;
        self.stock = stock;
        self.deployed = loaded.each_ref().map(|grid| grid.items.iter().map(|item| item.id.clone()).collect());
        self.packs = loaded;
        Some(())
    }

    pub(crate) fn within(&self, land: &Land, reached: impl Fn([f64; 2]) -> bool) -> bool {
        self.all.iter().all(|find| match find.fixed {
            // A floor may sit directly above blocked terrain on the ground navigation grid.
            Some(part) => land.open(find.x, find.z) && land.past(find.x, find.z).is_none() && land.standing(part.solid),
            None => reached([find.x, find.z]),
        })
    }

    pub(crate) fn near(&self, run: &Run) -> Option<usize> {
        run.pack_pad()?;
        let distance = |id: usize| run.near(self.all[id].x, self.all[id].z);
        self.in_range(run, REACH)
            .filter(|&id| self.available(id))
            .filter(|&id| {
                self.seats[run.seat].get(id).is_none_or(|entry| entry.taken.is_none()) && self.all[id].reachable(run)
            })
            .min_by(|&a, &b| distance(a).total_cmp(&distance(b)).then(a.cmp(&b)))
    }

    /// Completing E only opens the source. Nothing is granted for opening or reopening it.
    pub(crate) fn take(&mut self, run: &Run, id: usize) {
        let Some(pad) = run.pack_pad() else { return };
        let search = &mut self.seats[run.seat];
        let Some(find) = self.all.get(id).filter(|find| find.reachable(run)) else { return };
        if self.case_locked && find.kind == Kind::Weapon || find.cache == Some("vault") && self.seals != Some(3) {
            return;
        }
        match search.index(id) {
            Ok(index) if search.sources[index].taken.is_some() => return,
            Ok(_) => {}
            Err(index) => {
                let Some(grid) = self.stock.search(find, id, run.seat, self.seed) else { return };
                search.sources.insert(index, Opened { id, grid, taken: None });
            }
        }
        // Only a completed local search can collect a seal. Reopening, packet replay and
        // changing soldiers can never turn a bit off or collect the same seal twice.
        if let (Some(seals), Some(body), Some(_)) = (&mut self.seals, find.container, find.cache) {
            *seals |= match CONTAINERS[body] {
                "desk" => 1,
                "locker" => 2,
                _ => 0,
            };
        }
        search.open = Some((pad, id));
        search.opened += 1;
        search.revision += 1;
    }

    /// Dropped Credits join the same piles as Credits in containers.
    pub(crate) fn pocket(&mut self, seat: usize, pad: usize, count: u32) -> bool {
        let id = format!("field-c{seat}-{}", self.seats[seat].serial);
        let Some(item) = self.stock.one("credits", id, count, 0) else { return false };
        if !self.packs[pad].pickup(item) {
            return false;
        }
        self.seats[seat].serial += 1;
        self.seats[seat].revision += 1;
        true
    }

    /// Compare the grades carried, regardless of which slot was rearranged most recently.
    pub(crate) fn spares(&self, pad: usize, kind: &str) -> [u32; 3] {
        let mut available = [0; 3];
        for item in &self.packs[pad].items {
            if !item.locked && item.kind == kind {
                available[item.tier.min(2) as usize] += item.count;
            }
        }
        available
    }

    /// Recheck the grade shown in the hand before spending a spare.
    pub(crate) fn consume(&mut self, seat: usize, pad: usize, kind: &str, grade: Option<u32>) -> Option<u32> {
        let tier = self.packs[pad].consume_spare(kind, grade)?;
        self.seats[seat].revision += 1;
        Some(tier)
    }

    fn source(&self, run: &Run, pad: usize) -> Option<usize> {
        let (who, id) = self.seats[run.seat].open?;
        (who == pad && !run.occupied() && self.all[id].reachable(run)).then_some(id)
    }

    pub(crate) fn close(&mut self, seat: usize) {
        let search = &mut self.seats[seat];
        if search.open.take().is_some() {
            search.revision += 1;
        }
    }

    /// Losing contact ends the search. Walking back cannot reactivate an old drag.
    pub(crate) fn check_contact(&mut self, run: &Run) {
        if let Some((pad, _)) = self.seats[run.seat].open
            && (run.pack_pad() != Some(pad) || self.source(run, pad).is_none())
        {
            self.close(run.seat);
        }
    }

    fn order(&mut self, run: &mut Run, pad: usize, word: u32) {
        let seat = run.seat;
        let source = self.source(run, pad);
        let search = &mut self.seats[seat];
        if word >> 30 != pad as u32 || ((word >> 17) & 8191) != (search.revision & 8191) {
            return;
        }
        let scrap = |kind: &str| self.stock.one(kind, format!("field-p{seat}-{}-{kind}", search.serial), 1, 0);
        let pack = &mut self.packs[pad];
        let opened = source.and_then(|id| search.index(id).ok());
        let grid = opened.map(|index| &mut search.sources[index].grid);
        // A stack can grow even when every cell is occupied. Track the quantity taken at the source.
        let taking = (word >> 15) & 3 == 1 && word & (256 | 128) == 256;
        let at = ((word >> 9) & 63) as usize;
        let pickup = grid.as_ref().filter(|_| taking).and_then(|origin| {
            let item = origin.items.get(at)?;
            if item.collected {
                return None;
            }
            let kind = match item.kind.as_str() {
                "weapon" => Kind::Weapon,
                "credits" => Kind::Credits,
                "alloy" => Kind::Alloy,
                "shards" => Kind::Shards,
                "medkit" => Kind::Medkit,
                _ => return None,
            };
            Some((kind, item.tier, item.count, origin.items.len()))
        });
        if !cargo::apply(word, pack, grid, scrap) {
            return;
        }
        search.serial += 1;
        search.revision += 1;
        if let Some(index) = opened {
            let entry = &mut search.sources[index];
            if entry.grid.items.is_empty() {
                entry.taken.get_or_insert(run.t);
            } else {
                entry.taken = None;
            }
            // Moving an old weapon or retrieving the same pile again is not another find.
            if let Some((kind, tier, count, before)) = pickup {
                // Collect either removes the selected row or leaves the remainder there.
                let left = if entry.grid.items.len() == before { entry.grid.items[at].count } else { 0 };
                run.loot.found(u32::MAX - search.serial, kind, tier, count - left, run.t);
            }
        }
    }

    /// What the squad's packs hold of the Alloy or the Shards, which everyone who went is paid once anyone gets out. A
    /// loose pile lies there for each commander, and counts once.
    fn haul(&self, kind: Kind) -> u64 {
        let mut loose = Vec::new();
        let mut total = 0;
        for item in self.packs.iter().flat_map(|pack| &pack.items).filter(|item| item.kind == kind.name()) {
            // Furniture rolls are personal. The same ground units count only once, even in mixed stacks.
            total += u64::from(item.count) - item.shared.len() as u64;
            for &unit in &item.shared {
                if !loose.contains(&unit) {
                    loose.push(unit);
                }
            }
        }
        total + loose.len() as u64
    }

    fn write_haul(&self, out: &mut Writer<'_>) {
        // Four packs of at most 64 piles, each at most u32::MAX, are exact in JSON.
        out.number("alloy", self.haul(Kind::Alloy) as f64);
        out.number("shards", self.haul(Kind::Shards) as f64);
    }

    pub(crate) fn result(&self, out: &mut Writer<'_>, pads: usize) {
        self.write_haul(out);
        out.open("cargo", "[");
        for pad in 0..pads {
            out.open("", "{");
            self.packs[pad].write_items(out, "items");
            out.open("deployed", "[");
            for id in &self.deployed[pad] {
                out.text("", id);
            }
            out.close("]");
            out.close("}");
        }
        out.close("]");
    }

    /// Every pack and every commander's searches, most of which no one page is shown.
    fn write_all(&self, out: &mut Writer<'_>) {
        for pack in &self.packs {
            pack.write_items(out, "pack");
        }
        for search in &self.seats {
            out.whole("opened", search.opened);
            out.whole("serial", search.serial);
            out.whole("revision", search.revision);
            for entry in &search.sources {
                out.whole("source", entry.id as u32);
                entry.grid.write_items(out, "items");
                write_moment(out, "taken", entry.taken);
            }
        }
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>, run: &Run, target: Option<usize>) {
        let seat = run.seat;
        let search = &self.seats[seat];
        let source = run.pack_pad().and_then(|pad| self.source(run, pad));
        let mut displayed = None;
        let mut visible: Vec<_> = self
            .in_range(run, VIEW)
            .filter(|&id| self.available(id))
            .filter(|&id| {
                self.all[id]
                    .fixed
                    .is_none_or(|part| run.land.as_ref().is_some_and(|land| self.all[id].exposed(land, part)))
            })
            .collect();
        visible.sort_unstable();
        if let Some(seals) = self.seals {
            out.whole("seals", seals);
        }
        out.open("finds", "[");
        for (index, id) in visible.into_iter().enumerate() {
            let find = &self.all[id];
            let entry = search.get(id);
            let taken = entry.and_then(|opened| opened.taken);
            if source == Some(id) {
                displayed = Some((index, id));
            }
            out.open("", "{");
            out.text("kind", find.kind.name());
            out.whole("count", find.count);
            out.number("x", find.x);
            out.number("z", find.z);
            if target == Some(id) {
                out.flag("target", true);
            }
            // The first completed search breaks this commander's ore. The site stays broken
            // whether its grid still holds Alloy, a leftover satchel or nothing at all.
            if find.container.is_none() && find.kind == Kind::Alloy {
                out.text("ore", if entry.is_some() { "broken" } else { "intact" });
            }
            if let Some(index) = find.container {
                // Per commander. A partly stocked container is still useful but has already been searched.
                if entry.is_some() && taken.is_none() {
                    out.flag("searched", true);
                }
                out.text("container", CONTAINERS[index]);
                if let Some(name) = find.cache {
                    out.text("cache", name);
                    if name == "vault" {
                        out.whole("seals", self.seals.unwrap_or(0));
                    }
                }
                out.number("yaw", find.yaw);
                if let Some(fixed) = find.fixed {
                    out.number("y", fixed.y);
                    out.whole("storey", u32::from(fixed.storey));
                    // The cover is gone. The revealed tray no longer points at a standing fitting.
                    if find.cache != Some("hold") {
                        out.whole("solid", fixed.solid as u32);
                    }
                }
            } else if taken.is_none() {
                // A loose find can be replaced, dismantled or joined by other items. Show what is there now, and its
                // own lot only as the bag that is left of it.
                if let Some(Opened { grid, .. }) = entry {
                    let mut pile = grid.items.iter().filter(|item| !item.id.starts_with(search::LOT));
                    match (pile.next(), pile.next()) {
                        (Some(item), None) => item.write(out, "item"),
                        _ => {
                            // The main prize has moved, but the remaining parcels belong
                            // to this same opened grid. Other seats still see their own roll.
                            out.text("container", "satchel");
                            out.flag("searched", true);
                        }
                    }
                } else if find.kind == Kind::Weapon
                    && let Some(gun) = self.stock.weapon(seat, find.ordinal)
                {
                    gun.write(out, "item");
                }
            }
            write_moment(out, "taken", taken);
            out.close("}");
        }
        out.close("]");
        if run.ended().is_some() {
            self.write_haul(out);
            out.open("returned", "[");
            for (pad, pack) in self.packs.iter().enumerate() {
                if run.own_pack(pad) {
                    pack.write_items(out, "");
                } else {
                    out.open("", "[");
                    out.close("]");
                }
            }
            out.close("]");
        }
        out.unseen(|out| self.write_all(out));
        let Some(pad) = run.pack_pad() else { return };
        out.open("cargo", "{");
        out.whole("pad", pad as u32);
        out.whole("opened", search.opened);
        out.whole("revision", search.revision);
        self.packs[pad].write(out, "pack");
        // The client's index addresses this view, not the mission ID used by stock and search state.
        if let Some((index, id)) = displayed
            && let Some(entry) = search.get(id)
        {
            out.whole("index", index as u32);
            entry.grid.write(out, "source");
        }
        out.close("}");
    }
}

impl Run {
    /// The only actions allowed are moving, toggling a lock, scrapping for materials and closing.
    pub(crate) fn cargo(&mut self, word: u32) {
        if word == 1 {
            if let Some(operation) = &mut self.operation {
                operation.finds_mut().close(self.seat);
            }
            return;
        }
        if self.ended().is_some()
            || self.fallen()
            || self.riding()
            || self.player.motion.climbing()
            || self.player.hp <= 0.
        {
            return;
        }
        let Some(pad) = self.pack_pad() else { return };
        self.with_operation(|operation, run| operation.finds_mut().order(run, pad, word));
    }
}
