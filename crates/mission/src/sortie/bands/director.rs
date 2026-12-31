//! Open operations share a single scheduler, stepped after the guaranteed waves and travel crossings.
//! The schedule can select a part of the map. It cannot give a band a target or reveal a soldier.
use super::placement::{formation, hidden_from_team, outside};
use super::{Band, Exit, Kind, Land, RADIUS, Rank, Roam, Run, Sortie, State, Status, apart};
use crate::json::Writer;
use crate::maths::{Random, clamp, max};
use crate::squad::SEATS;
use alloc::vec::Vec;
use core::f64::consts::TAU;

#[cfg(any(test, feature = "director"))]
mod map;
mod population;
mod routes;
mod traffic;
use population::Population;
use routes::Route;

/// Time between surveys, not frames. Only one formation is tested on a survey.
const SAMPLE: f64 = 1.;
const FIRST: f64 = 6.;
const MAX_ROUTES: usize = 24;
const MAX_LIVE: usize = 2;
const PARTY: f64 = 75.;
const SECTOR: f64 = 92.;
const REST: f64 = 20.;
type Point = [f64; 2];

#[derive(Clone, Debug, PartialEq)]
pub(in crate::sortie) struct FieldDirector {
    dice: Random,
    sample: f64,
    /// Seconds still to spend in quiet terrain, by commander. A party spends these together.
    delay: [f64; SEATS],
    turn: usize,
    next_route: [usize; SEATS],
    routes: Vec<Route>,
    world: Population,
}

impl FieldDirector {
    pub(in crate::sortie) fn new(seed: u32) -> Self {
        Self {
            dice: Random { state: seed ^ 0x2d2b_9155 },
            sample: FIRST,
            delay: [0.; SEATS],
            turn: 0,
            next_route: [0; SEATS],
            routes: Vec::new(),
            world: Population::default(),
        }
    }
}

impl Run {
    /// Live ambient patrols. Used to distinguish them from crossings, guards and raids in room surveys.
    #[must_use]
    pub fn field_patrols(&self) -> usize {
        let Some(crate::operation::Operation::Sortie(field)) = self.operation.as_deref() else { return 0 };
        field.bands.iter().filter(|b| b.field.is_some() && b.count > 0).count()
    }
}

fn pressure(run: &Run, at: Point) -> u32 {
    local_pressure(run, at, None)
}

// A column may finish deploying its rear file while the vanguard is still far
// away and unengaged. Inside 65 m every creature counts, regardless of its order.
fn local_pressure(run: &Run, at: Point, vanguard: Option<usize>) -> u32 {
    let mut value = 0;
    for foe in &run.host {
        if foe.hp <= 0. || foe.kind == Kind::Nest {
            continue;
        }
        let (dx, dz) = (foe.x - at[0], foe.z - at[1]);
        let gap = dx * dx + dz * dz;
        if gap >= 65. * 65. && foe.roam.is_some_and(|roam| Some(roam.band) == vanguard) {
            continue;
        }
        if gap < 115. * 115. {
            let weight = if gap < 35. * 35. {
                6
            } else if gap < 65. * 65. {
                3
            } else {
                1
            };
            value += weight * if foe.rank >= Rank::Major { 2 } else { 1 };
        }
    }
    value
}

impl Sortie {
    /// Keep the original draw when there is only one party. When apart, send a raid toward the
    /// soldiers actually working the objective. Defenders at the transmitter take priority over explorers.
    pub(super) fn raid_eye(&mut self, run: &Run) -> [f64; 3] {
        if run.seats() == 1 {
            return run.any_commander(|| self.random.draw());
        }
        let mut soldiers = run.standing();
        soldiers.retain(|(seat, _)| !run.squad.as_ref().is_some_and(|party| party.is_away(*seat)));
        soldiers.sort_unstable_by_key(|(seat, _)| *seat);
        if soldiers.is_empty() {
            return [run.player.x, run.player.y, run.player.z];
        }
        let split = soldiers.iter().enumerate().any(|(i, (_, first))| {
            soldiers[..i].iter().any(|(_, body)| apart([first.x, first.z], [body.x, body.z]) > PARTY)
        });
        let roll = if soldiers.len() > 1 { self.random.draw() } else { 0. };
        let start = (roll * soldiers.len() as f64) as usize;
        soldiers.rotate_left(start);
        if split {
            let priority = |seat: usize, at: Point| {
                if matches!(self.exit.phase, Exit::Arriving | Exit::Closing) {
                    apart(at, [self.exit.x, self.exit.z]) <= 65.
                } else {
                    self.carrying[seat].is_some()
                        || self.jobs.iter().any(|job| job.state == State::Running && apart(at, [job.x, job.z]) < 40.)
                }
            };
            let picked = soldiers.iter().min_by_key(|(seat, body)| {
                let at = [body.x, body.z];
                (!priority(*seat, at), pressure(run, at))
            });
            if let Some((_, body)) = picked {
                return [body.x, body.y, body.z];
            }
        }
        let body = &soldiers[0].1;
        [body.x, body.y, body.z]
    }

    /// Only the strongest nearby location matters. Reducing an outpost removes its influence.
    fn pace(&self, run: &Run, at: Point) -> f64 {
        let mut area = 1.;
        for camp in &self.camps {
            if camp.cleared.is_none() && (camp.lives() || camp.holds.is_some()) {
                area = max(area, 1. + 0.45 * clamp((150. - apart(at, [camp.x, camp.z])) / 100., 0., 1.));
            }
        }
        if self.exit.phase == Exit::Ready {
            area = max(area, 1. + clamp((215. - apart(at, [self.exit.x, self.exit.z])) / 140., 0., 1.));
        }
        let done = self.jobs.iter().filter(|job| job.state == State::Done).count();
        let progress = 1. + 0.2 * done as f64 / self.jobs.len().max(1) as f64;
        let front = run.front.as_ref().map_or(1., |line| clamp(line.patrol_scale(), 0.65, 1.35));
        area * progress * front * self.tempo(at)
    }

    /// Choose quiet, occupied ground in seat order, rotating ties. A disconnected soldier cannot
    /// request a group. Every body, including that soldier, still vetoes visible placements.
    fn sector(&mut self, run: &Run, party: &[Option<Point>; SEATS], spare: u32) -> Option<(usize, Point, usize)> {
        let land = run.land.as_deref()?;
        // Charge every seat first. A rejoining seat with no wait must not bypass
        // its nearby squad's recovery, whichever seat the survey examines first.
        let mut eligible = [None; SEATS];
        for (seat, &at) in party.iter().enumerate() {
            let Some(at) = at else { continue };
            if !outside(land, at) {
                continue;
            }
            let local = pressure(run, at);
            if local >= 14
                || self.bands.iter().any(|band| {
                    band.count > 0
                        && (band.field.is_some() || band.crossing.is_some())
                        && (apart(at, band.bound) < SECTOR
                            || band.field.is_some_and(|id| apart(at, self.director.routes[id].sector) < SECTOR))
                })
            {
                self.director.delay[seat] = max(self.director.delay[seat], REST);
                continue;
            }
            let pace = self.pace(run, at);
            self.director.delay[seat] = max(0., self.director.delay[seat] - SAMPLE * pace);
            eligible[seat] = Some((at, local));
        }
        let mut pick = None;
        let mut lowest = u32::MAX;
        for offset in 0..SEATS {
            let seat = (self.director.turn + offset) % SEATS;
            let Some((at, local)) = eligible[seat] else { continue };
            if local >= lowest
                || party.iter().enumerate().any(|(other, point)| {
                    self.director.delay[other] > 0. && point.is_some_and(|point| apart(point, at) <= PARTY)
                })
            {
                continue;
            }
            // The slot after the last recorded route represents an unvisited sector.
            // Move on after a rejected formation even if its other side stays visible.
            let routes = &self.director.routes;
            let start = self.director.next_route[seat];
            let candidate = (0..=routes.len()).map(|i| (start + i) % (routes.len() + 1)).find(|&id| {
                if let Some(route) = routes.get(id) {
                    return route.survivors.len() <= spare as usize && route.nearby(self.t, at);
                }
                spare >= 2 && id < MAX_ROUTES && routes.iter().all(|route| apart(route.sector, at) >= SECTOR)
            });
            if let Some(id) = candidate {
                pick = Some((seat, at, id));
                lowest = local;
            }
        }
        pick
    }

    pub(super) fn field_tick(&mut self, run: &mut Run) {
        if self.t < self.director.sample || self.outcome.is_some() {
            return;
        }
        self.director.sample = self.t + SAMPLE;
        self.put_away(run);
        self.survey_land(run);
        if matches!(self.exit.phase, Exit::Arriving | Exit::Closing) {
            self.draw_to_pad(run);
            return;
        }
        if self.t < self.travel.rest
            || self.engaged()
            || !self.raids.is_empty()
            || !self.flanks.is_empty()
            || self.exit.phase == Exit::Gone
            || self.bands.iter().filter(|b| b.field.is_some() && b.count > 0).count() >= MAX_LIVE
        {
            return;
        }
        let spare = self.room(run).saturating_sub(self.rules().pack);
        if spare == 0 {
            return;
        }
        let party = run.field_party();
        // Charge elapsed quiet time once before either kind of patrol can claim the
        // survey. A failed local placement must not continually preempt a passing column.
        let waiting = self.sector(run, &party, spare);
        if self.meet_column(run, &party, spare) {
            return;
        }
        let Some((seat, at, id)) = waiting else { return };
        self.director.turn = (seat + 1) % SEATS;
        self.director.next_route[seat] = id + 1;
        // Exposed ground on one side must not monopolise the formation check.
        let nearby = |other: usize| other == seat || party[other].is_some_and(|point| apart(point, at) <= PARTY);
        for other in (0..SEATS).filter(|&other| nearby(other)) {
            self.director.delay[other] = max(self.director.delay[other], 4.);
        }
        let spots = if let Some(route) = self.director.routes.get(id) {
            let count = route.survivors.len() as u32;
            let (anchor, goal) = route.leg(self.t);
            let spots = formation(run, anchor, goal, count, route.kind);
            if spots.len() != count as usize {
                return;
            }
            spots
        } else {
            let Some((mut route, spots)) = self.dispatch(run, at, spare) else { return };
            self.spend(route.origin, spots.len() as u32);
            route.initial(spots.len(), self.rules(), &mut self.director.dice);
            self.director.routes.push(route);
            spots
        };
        self.materialize(run, id, spots);
        let rest = [94., 80., 70., 61., 54.][self.level] * (0.85 + self.director.dice.draw() * 0.3);
        for other in (0..SEATS).filter(|&other| nearby(other)) {
            self.director.delay[other] = rest;
        }
    }

    /// Reroute a nearby, uncommitted patrol toward the signal. No free sight or extra wave.
    fn draw_to_pad(&mut self, run: &Run) {
        let pad = [self.exit.x, self.exit.z];
        for (id, band) in self.bands.iter_mut().enumerate() {
            if band.count == 0 || band.wary(self.t) || band.crossing.is_some() {
                continue;
            }
            let Some(slot) = band.field else { continue };
            let route = &mut self.director.routes[slot];
            if route.called {
                continue;
            }
            let local = run.host.iter().any(|foe| {
                foe.hp > 0. && foe.roam.is_some_and(|route| route.band == id) && apart([foe.x, foe.z], pad) < 145.
            });
            if local {
                route.called = true;
                band.next.clear();
                band.bound = pad;
                band.planned = -99.;
            }
        }
    }

    pub(in crate::sortie) fn write_director(&self, out: &mut Writer<'_>) {
        let plan = &self.director;
        plan.world.write(out);
        out.whole("directorSeed", plan.dice.state);
        out.number("surveyAt", plan.sample);
        out.list("sectorDelay", &plan.delay);
        out.whole("nextSeat", plan.turn as u32);
        for next in plan.next_route {
            out.whole("nextRoute", next as u32);
        }
        for route in &plan.routes {
            route.write(out);
        }
        for (id, band) in self.bands.iter().enumerate() {
            if band.assault {
                out.whole("assault", id as u32);
            }
            if let Some(slot) = band.field {
                out.whole("fieldBand", id as u32);
                out.whole("route", slot as u32);
            }
        }
    }
}

#[cfg(test)]
#[path = "director_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "director/population_tests.rs"]
mod population_tests;
