//! Distant traffic follows a real route between two sites. A column holds only its
//! uncommitted members. A live detachment, including one that later sleeps, never returns
//! to that count. Multiple detachments must respect the ordinary actor and pressure limits.
use super::population::Population;
use super::*;

const ARRIVE: f64 = 145.;
const MARCH: f64 = 36.;
const MAX_COLUMNS: usize = 32;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Column {
    pub(super) origin: Point,
    pub(super) order: &'static str,
    pub(super) kind: Kind,
    pub(super) start: f64,
    distance: f64,
    path: Vec<(f64, Point)>,
}

impl Column {
    fn make(land: &Land, origin: Point, goal: Point, order: &'static str, start: f64) -> Option<Self> {
        let road = land.corridor(origin, goal)?;
        let mut path = Vec::with_capacity(road.len());
        let mut distance = 0.;
        let mut before = *road.first()?;
        for point in road {
            let length = apart(before, point);
            if length > 0. || path.is_empty() {
                distance += length;
                path.push((distance, point));
            }
            before = point;
        }
        let kind = if order == "ruins" { Kind::Husk } else { Kind::Skitter };
        (distance > 16.).then_some(Self { origin, order, kind, start, distance, path })
    }

    /// No frame-by-frame motion, accumulated error, object handles or path searches.
    /// Each direction includes a short time on station at the destination.
    pub(super) fn position(&self, now: f64) -> (Point, Point) {
        let speed = if self.kind == Kind::Husk { 0.84 } else { 1.8 };
        let half = self.distance + speed * 14.;
        let phase = (max(0., now - self.start) * speed) % (half * 2.);
        let forward = phase < half;
        let travel = clamp(if forward { phase } else { self.distance - (phase - half) }, 0., self.distance);
        let next = self.path.partition_point(|(metres, _)| *metres < travel).max(1);
        let (first, a) = self.path[next - 1];
        let (last, b) = self.path[next];
        let along = (travel - first) / (last - first);
        let at = [a[0] + along * (b[0] - a[0]), a[1] + along * (b[1] - a[1])];
        let goal = if forward { self.path[self.path.len() - 1].1 } else { self.path[0].1 };
        (at, goal)
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        out.list("origin", &self.origin);
        out.text("duty", self.order);
        out.number("start", self.start);
        for &(distance, point) in &self.path {
            out.list("step", &point);
            out.number("distance", distance);
        }
    }
}

impl Sortie {
    pub(super) fn columns(&self, land: &Land, world: &mut Population, posts: usize) -> Vec<Column> {
        let mut roads = Vec::new();
        let mut dice = Random { state: self.director.dice.state ^ 0xe7b9_6291 };
        let nests = self.camps.len();
        let caches = nests + self.caches.len();

        // One migration comes from the strongest eligible colony, where the operation
        // can afford one. Leave at least one full post assault or crossing in reserve.
        let large = self
            .camps
            .iter()
            .enumerate()
            .filter(|(_, camp)| camp.lives() && camp.nests.len() >= 2)
            .max_by_key(|(id, _)| world.regions[*id].reserve)
            .map(|(id, _)| id);
        for (id, camp) in self.camps.iter().enumerate().filter(|(_, camp)| camp.lives()) {
            let origin = [camp.x, camp.z];
            let target = |index: usize| apart(origin, world.regions[index].at) > 45.;
            let near = |a: &usize, b: &usize| {
                apart(origin, world.regions[*a].at).total_cmp(&apart(origin, world.regions[*b].at))
            };
            let ruin = (0..caches)
                .filter(|&index| target(index) && self.camps.get(index).is_none_or(|site| site.nests.is_empty()))
                .min_by(near);
            let post = (caches..posts).filter(|&index| target(index)).min_by(near);
            let other = (0..world.regions.len()).filter(|&index| target(index)).min_by(near);
            let migration = if Some(id) == large { post.or(other) } else { None };
            let route = if id % 2 == 0 { ruin.or(other) } else { post.or(other) };
            for (destination, mass) in [(migration, true), (route, false)] {
                let Some(destination) = destination else { continue };
                if roads.len() >= MAX_COLUMNS {
                    break;
                }
                let goal = world.regions[destination].at;
                let order = if mass {
                    "migration"
                } else if Some(destination) == ruin {
                    "ruins"
                } else {
                    "patrol"
                };
                let number = if mass { [10, 14, 20, 24, 30][self.level] } else { 3 + self.level as u32 / 2 };
                let site = &mut world.regions[id];
                if site.reserve < number + self.rules().crossing() {
                    continue;
                }
                let start = if mass { MARCH + dice.draw() * 42. } else { -dice.draw() * apart(origin, goal) * 0.45 };
                if let Some(road) = Column::make(land, origin, goal, order, start) {
                    site.reserve -= number;
                    world.remaining.push(number);
                    roads.push(road);
                }
            }
        }
        roads
    }

    /// Returns true when the one formation attempt for this survey has been used.
    /// Ordinary traffic and the landing patrol share the same relief windows.
    pub(super) fn meet_column(&mut self, run: &mut Run, party: &[Option<Point>; SEATS], spare: u32) -> bool {
        let world = &self.director.world;
        let Some(land) = run.land.as_deref() else { return false };
        if self.t < MARCH || self.t < world.next || self.director.routes.len() >= MAX_ROUTES || spare < 2 {
            return false;
        }
        // Eligibility belongs to the nearest commander. A quiet member on a different
        // road cannot override combat, recovery or the indoor veto at the actual encounter.
        let eligible = party.map(|at| at.is_some_and(|at| outside(land, at) && pressure(run, at) < 14));
        let quiet = run.front.as_deref().is_some_and(crate::front::Front::quiet);
        let mut picked = None;
        for offset in 0..world.roads.len() {
            let index = (world.turn + offset) % world.roads.len();
            let column = &world.roads[index];
            let left = world.remaining[index];
            if left == 0 || self.t < column.start {
                continue;
            }
            let (from, goal) = column.position(self.t);
            if apart(from, goal) < 10.
                || self.camps.iter().any(|camp| camp.cleared.is_some() && apart(from, [camp.x, camp.z]) < 60.)
            {
                continue;
            }
            let mass = column.order == "migration";
            let vanguard = if mass {
                self.bands.iter().position(|band| {
                    band.count > 0
                        && !band.wary(self.t)
                        && band.crossing.is_none()
                        && band.field.is_some_and(|id| {
                            let route = &self.director.routes[id];
                            route.origin == column.origin
                                && route.order == column.order
                                && self.t - route.since < 12.
                                && apart(route.from, from) < 32.
                        })
                })
            } else {
                None
            };
            let continuing = vanguard.is_some();
            let observer = party
                .iter()
                .enumerate()
                .filter_map(|(seat, &at)| at.map(|at| (seat, at)))
                .filter(|&(_, at)| apart(from, at) <= ARRIVE)
                .min_by(|&(_, a), &(_, b)| apart(from, a).total_cmp(&apart(from, b)));
            if let Some((_, at)) = observer {
                if quiet
                    || apart(from, at) < 60.
                    || party.iter().enumerate().any(|(seat, member)| {
                        member.is_some_and(|location| {
                            apart(location, at) <= PARTY
                                && if continuing {
                                    !outside(land, location) || local_pressure(run, location, vanguard) >= 14
                                } else {
                                    !eligible[seat] || self.director.delay[seat] > 0.
                                }
                        })
                    })
                {
                    continue;
                }
            } else if !mass
                || !run.front.as_deref().is_some_and(|line| {
                    line.posts().any(|(at, held)| {
                        held && apart(goal, at) < 22.
                            && apart(from, at) < 75.
                            && run.vacant(ARRIVE, |x, z| apart(at, [x, z]))
                    })
                })
            {
                continue;
            }
            let sector = observer.map_or(from, |(_, at)| at);
            if !continuing
                && self.bands.iter().any(|band| {
                    band.count > 0
                        && (band.field.is_some() || band.crossing.is_some())
                        && apart(band.bound, sector) < SECTOR
                })
            {
                continue;
            }
            let limit = if !mass {
                5
            } else if observer.is_none() {
                8
            } else {
                6 + 3 * run.local_strength(sector[0], sector[1]).min(3) as u32
            };
            let Some(to) = routes::leg(land, from, libm::atan2(goal[0] - from[0], goal[1] - from[1])) else { continue };
            picked = Some((index, from, to, goal, sector, spare.min(left).min(limit)));
            break;
        }
        let Some((index, from, to, onward, sector, count)) = picked else { return false };
        let world = &mut self.director.world;
        let column = &world.roads[index];
        world.turn = (index + 1) % world.roads.len();
        world.next = self.t + 3.;
        let spots = formation(run, from, to, count, column.kind);
        if spots.len() < 2 && world.remaining[index] != 1 {
            return true;
        }
        if spots.is_empty() {
            return true;
        }
        let mut route = Route {
            sector,
            origin: column.origin,
            kind: column.kind,
            order: column.order,
            from,
            to,
            onward,
            since: self.t,
            survivors: Vec::new(),
            tries: 0,
            called: false,
        };
        world.remaining[index] -= spots.len() as u32;
        let id = self.director.routes.len();
        route.initial(spots.len(), self.rules(), &mut self.director.dice);
        self.director.routes.push(route);
        self.materialize(run, id, spots);
        for (seat, at) in party.iter().enumerate() {
            if at.is_some_and(|point| apart(point, sector) <= PARTY) {
                self.director.delay[seat] = max(self.director.delay[seat], REST * 2.);
            }
        }
        true
    }
}
