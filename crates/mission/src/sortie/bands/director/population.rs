//! An operation's strategic roster belongs to its sites. The deployment graph is shared by
//! predictions and rollback copies. Only counts, local reports and admission clocks change.
use super::traffic::Column;
use super::*;
use crate::json::Fingerprint;
use crate::sortie::Camp;
use alloc::sync::Arc;

const INFLUENCE: f64 = 135.;
const ALERT: f64 = 38.;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Control {
    Quiet,
    Occupied,
    Infested,
    Alerted,
    Cleared,
}

impl Control {
    pub(super) const fn name(self) -> &'static str {
        match self {
            Self::Quiet => "Quiet",
            Self::Occupied => "Occupied",
            Self::Infested => "Infested",
            Self::Alerted => "Alerted",
            Self::Cleared => "Cleared",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Region {
    pub(super) at: Point,
    pub(super) reserve: u32,
    pub(super) strength: u32,
    pub(super) control: Control,
    alert: f64,
    surviving: u32,
    lost: bool,
}

impl Region {
    fn new(at: Point) -> Self {
        Self { at, reserve: 0, strength: 0, control: Control::Quiet, alert: 0., surviving: 0, lost: false }
    }

    fn count(&mut self, camp: &Camp) {
        let left = camp.remaining();
        if camp.cleared.is_some() {
            self.reserve = 0;
        } else if left < self.surviving {
            self.reserve = self.reserve * left / self.surviving;
        }
        self.surviving = left;
        self.strength = camp.guards;
    }

    fn update(&mut self, camp: Option<&Camp>, now: f64) {
        self.control = if camp.is_some_and(|camp| camp.cleared.is_some()) {
            Control::Cleared
        } else if self.alert > now {
            Control::Alerted
        } else if self.strength >= 12 || self.surviving >= 2 {
            Control::Infested
        } else if self.strength > 0 || self.surviving > 0 || self.lost {
            Control::Occupied
        } else {
            Control::Quiet
        };
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Population {
    pub(super) regions: Vec<Region>,
    pub(super) roads: Arc<[Column]>,
    pub(super) remaining: Vec<u32>,
    pub(super) turn: usize,
    pub(super) next: f64,
    digest: u64,
}

impl Population {
    fn local(&self, at: Point) -> Option<usize> {
        let mut nearest = None;
        let mut best = INFLUENCE * INFLUENCE;
        for (id, site) in self.regions.iter().enumerate() {
            let (dx, dz) = (site.at[0] - at[0], site.at[1] - at[1]);
            let gap = dx * dx + dz * dz;
            if gap < best {
                best = gap;
                nearest = Some(id);
            }
        }
        nearest
    }

    fn add(&mut self, at: Point, count: u32) {
        if count != 0
            && let Some(id) = self.local(at)
        {
            self.regions[id].strength += count;
        }
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        out.whole("roadsLow", self.digest as u32);
        out.whole("roadsHigh", (self.digest >> 32) as u32);
        out.whole("turn", self.turn as u32);
        out.number("march", self.next);
        for region in &self.regions {
            out.list("region", &region.at);
            out.whole("reserve", region.reserve);
            out.whole("strength", region.strength);
            out.number("alert", region.alert);
            out.whole("nests", region.surviving);
            out.flag("lost", region.lost);
            out.text("control", region.control.name());
        }
        for &count in &self.remaining {
            out.whole("remaining", count);
        }
    }
}

impl Sortie {
    pub(in crate::sortie) fn populate(&mut self, land: &Land) {
        let mut world = Population::default();
        let outside = !self.camps.iter().any(Camp::lives);
        for camp in &self.camps {
            let mut site = Region::new([camp.x, camp.z]);
            site.count(camp);
            if camp.lives() {
                site.reserve = 14 + 4 * self.level as u32 + 10 * site.surviving;
            } else if outside && camp.cleared.is_none() {
                // Orders with no nests have a finite off-duty guard detail for road crossings.
                site.reserve = self.rules().crossing() * 3;
            }
            world.regions.push(site);
        }
        world.regions.extend(self.caches.iter().map(|cache| Region::new([cache.x, cache.z])));
        if let Some(survey) = &self.survey {
            world.regions.extend(survey.planned_posts(land, self).into_iter().map(Region::new));
        }
        let posts = world.regions.len();
        // A waypoint is a distinct site only if it isn't already inside an existing one.
        for job in &self.jobs {
            let at = [job.x, job.z];
            if world.regions.iter().all(|region| apart(at, region.at) > 45.) {
                world.regions.push(Region::new(at));
            }
        }
        let roads = self.columns(land, &mut world, posts);
        let mut digest = Fingerprint::default();
        let mut out = Writer::new(&mut digest);
        for road in &roads {
            road.write(&mut out);
        }
        world.digest = digest.0;
        world.roads = roads.into();
        self.director.world = world;
        self.recount(None);
    }

    /// Debits always name an exact source. No second nest can silently fund a failed first one.
    pub(in crate::sortie) fn available(&self, at: Point) -> u32 {
        let Some(id) = self.camps.iter().position(|camp| [camp.x, camp.z] == at) else { return 0 };
        if self.camps[id].cleared.is_some() {
            return 0;
        }
        self.director.world.regions.get(id).map_or(0, |region| region.reserve)
    }

    pub(in crate::sortie) fn spend(&mut self, at: Point, count: u32) {
        if let Some(site) = self.director.world.regions.iter_mut().find(|site| site.at == at) {
            debug_assert!(count <= site.reserve);
            site.reserve = site.reserve.saturating_sub(count);
        }
    }

    pub(super) fn tempo(&self, at: Point) -> f64 {
        let world = &self.director.world;
        let Some(id) = world.local(at) else { return 1. };
        match world.regions[id].control {
            Control::Quiet => 0.85,
            Control::Occupied => 1.,
            Control::Infested => 1.18,
            Control::Alerted => 1.32,
            Control::Cleared => 0.45,
        }
    }

    /// Cancel troops that had yet to leave the colony. Patrols away on a route
    /// keep going. No remote despawn or replacement of the ones already in contact.
    pub(in crate::sortie) fn reduce_nest(&mut self, id: usize) {
        let Some(camp) = self.camps.get(id) else { return };
        let world = &mut self.director.world;
        let Some(site) = world.regions.get_mut(id) else { return };
        let before = site.surviving;
        site.count(camp);
        site.update(Some(camp), self.t);
        if before > site.surviving {
            for (index, road) in world.roads.iter().enumerate() {
                if road.origin == site.at && self.t < road.start {
                    world.remaining[index] = world.remaining[index] * site.surviving / before;
                }
            }
        }
    }

    pub(super) fn survey_land(&mut self, run: &Run) {
        self.recount(Some(run));
    }

    /// A fired shot is known here only when a real band has a report of it. An
    /// alert may change readiness, never the location of a soldier or a pursuit target.
    fn recount(&mut self, run: Option<&Run>) {
        let world = &mut self.director.world;
        for (id, site) in world.regions.iter_mut().enumerate() {
            site.strength = 0;
            if let Some(camp) = self.camps.get(id) {
                site.count(camp);
            }
        }
        if let Some(run) = run {
            if let Some(line) = run.front.as_deref() {
                for (point, present) in line.posts() {
                    if let Some(id) = world.local(point)
                        && id >= self.camps.len()
                    {
                        world.regions[id].lost = !present;
                    }
                }
            }
            for band in &self.bands {
                if band.count > 0
                    && band.wary(self.t)
                    && !band.sent
                    && let Some(id) = world.local(band.seen)
                {
                    world.regions[id].alert = self.t + ALERT;
                }
            }
            for foe in &run.host {
                if foe.hp > 0. && foe.kind != Kind::Nest && foe.roam.is_none_or(|roam| roam.band >= self.camps.len()) {
                    world.add([foe.x, foe.z], 1);
                }
            }
        }
        for route in &self.director.routes {
            if !route.survivors.is_empty() {
                world.add(route.leg(self.t).0, route.survivors.len() as u32);
            }
        }
        for id in 0..world.roads.len() {
            let left = world.remaining[id];
            if left > 0 {
                let at = world.roads[id].position(self.t).0;
                world.add(at, left);
            }
        }
        for (id, site) in world.regions.iter_mut().enumerate() {
            site.update(self.camps.get(id), self.t);
        }
    }
}
