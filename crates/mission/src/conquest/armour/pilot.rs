//! A crew chooses its own post and a firing position, then steers the real vehicle there. The shared foot roads
//! give a cost to the far side of the map. Only local steering needs to know a hull's width or where a wreck lies.

use super::{Conquest, Crew, Duty, Frame, Mark, Run, Side, Vehicle, apart};
use crate::land::{Land, Road};
use crate::maths::{angle, clamp, max, min};
use crate::vehicle::drive::Controls;
use crate::vehicle::leaves::{TRACKS, driveable};
use alloc::collections::BinaryHeap;
use alloc::vec;
use core::cmp::Reverse;
use core::f64::consts::PI;

pub(super) const PARK: Controls = Controls { throttle: 0., steer: 0., brake: true };
/// A steering decision twice a second at most, over a patch 60 metres wide.
const EVERY: f64 = 0.5;
const SPACING: f64 = 2.5;
const ROW: usize = 25;
const START: usize = ROW * ROW / 2;
const BUDGET: usize = 130;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Driver {
    pub(super) post: Option<usize>,
    aim: [f64; 2],
    support: Option<[f64; 2]>,
    check: f64,
    escape: Controls,
    until: f64,
    /// A firing position that has taken a direct hit is compromised. Allow the driver to
    /// cross to a fresh position before committing to another long duel.
    last_hit: Option<f64>,
    /// A pickup is temporary. A lost approach stays out of the orders until there has been time to move away.
    origin: [f64; 2],
    pressing: f64,
    /// A blocked approach stays costly even if another post lies beyond the same obstruction.
    blocked: Option<([f64; 2], f64)>,
    closed: [f64; crate::conquest::MAX_POSTS as usize],
    boarding: f64,
    bypass: f64,
    /// Back out with the opposite lock, then try again. A second failed attempt takes the other side.
    stalled: f64,
    backing: f64,
    turn: f64,
}

impl Driver {
    /// Tell allies where the driver will stop, without putting a live target on their map.
    pub(super) fn destination(&self, car: &Vehicle) -> Option<[f64; 2]> {
        let end = self.support?;
        let here = [car.x, car.z];
        let share = min(1., standoff(car.frame) / max(0.1, apart(here, end)));
        Some(core::array::from_fn(|i| end[i] + share * (here[i] - end[i])))
    }

    pub(super) fn evading(&self, now: f64) -> bool {
        self.until > now
    }
}

impl Driver {
    fn displace(&mut self, run: &Run, land: &Land, car: &Vehicle) -> Option<Controls> {
        let hit = car.struck?;
        if car.frame != Frame::Meerkat || run.t - hit > 0.5 || self.last_hit.is_some_and(|when| hit - when < 7.) {
            return None;
        }
        self.last_hit = Some(hit);
        let [across, ahead] = car.hit_from;
        let half = car.frame.size()[0] + 0.55;
        let first = if across.abs() >= ahead.abs() || ahead < 0. { 1. } else { -1. };
        let here = [car.x, car.z];
        for throttle in [first, -first] {
            if !(1..=5).all(|n| {
                let [x, _, z] = car.point([0., 0., -throttle * 2. * f64::from(n)]);
                driveable(run, land, [x, z], half)
                    && land.straight(here, [x, z], half)
                    && run.vacant(half + 0.8, |a, b| apart([a, b], [x, z]))
                    && run.vehicles.iter().all(|other| other.id == car.id || other.gap(x, z) > half)
            }) {
                continue;
            }
            self.until = run.t + 2.1;
            self.check = 0.;
            self.escape = Controls { throttle, steer: 0., brake: false };
            return Some(self.escape);
        }
        None
    }
}

const fn standoff(frame: Frame) -> f64 {
    match frame {
        Frame::Panther => 14.,
        Frame::Meerkat => 23.,
        Frame::Mastiff => 18.,
    }
}

impl Conquest {
    /// A radio report changes where to drive, never what the gun can see. The commander who called for
    /// support may have moved or gone down by the time it arrives. Avoid pulling two crews to one fight.
    fn support(&self, run: &Run, crew: &Crew, car: &Vehicle) -> Option<[f64; 2]> {
        let at = [car.x, car.z];
        let range = match car.frame {
            Frame::Panther => 145.,
            Frame::Mastiff => 175.,
            Frame::Meerkat => 115.,
        };
        self.soldiers(run, crew.side)
            .filter_map(|soldier| {
                let (there, seen) = soldier.march?.report?;
                let age = run.t - seen;
                let far = apart(at, there);
                if age > 6. || far > range || self.posts.iter().any(|post| apart(post.at, there) < 28.) {
                    return None;
                }
                let sent = self.armour.crews.iter().any(|other| {
                    other.id != crew.id
                        && other.side == crew.side
                        && other.driver.support.is_some_and(|goal| apart(goal, there) < 40.)
                        && run.vehicle(other.id).is_some_and(|car| car.alive())
                });
                let same = crew.driver.support.is_some_and(|goal| apart(goal, there) < 25.);
                let pinned = soldier.rifle.is_some_and(|gun| gun.suppressed > 0.);
                let cost = far + age * 9. + if sent { 85. } else { 0. }
                    - if same { 34. } else { 0. }
                    - if pinned { 32. } else { 0. };
                (cost < range).then_some((there, cost))
            })
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map(|(there, _)| there)
    }

    /// Nearest threatened or unheld post, favouring relief and avoiding sending both vehicles the same way.
    fn objective(&self, land: &Land, crew: &Crew, at: [f64; 2]) -> Option<usize> {
        self.posts
            .iter()
            .enumerate()
            .filter_map(|(index, post)| {
                let relief = post.holder == Some(crew.side);
                if relief && !post.slips() && post.near[crew.side.other() as usize] == 0. {
                    return None;
                }
                let other = self
                    .armour
                    .crews
                    .iter()
                    .any(|ally| ally.side == crew.side && ally.id != crew.id && ally.driver.post == Some(index));
                let nearby = apart(at, post.at);
                let road = land.by_road(&self.roads[index], at);
                let cost = nearby * 0.35 + min(road, nearby * 1.65) * 0.65;
                let score =
                    cost - if relief { 34. } else { 0. } - if crew.driver.post == Some(index) { 15. } else { 0. }
                        + if other { 44. } else { 0. };
                // If all approaches failed, retry the earliest one instead of idling until a timer expires.
                Some((index, score + 10. * max(0., crew.driver.closed[index] - self.t)))
            })
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map(|(index, _)| index)
    }

    pub(super) fn driving_orders(&self, run: &Run, crew: &mut Crew, car: &Vehicle, dt: f64) -> Controls {
        let Some(land) = run.land.as_deref() else { return PARK };
        let here = [car.x, car.z];
        let tank = car.frame == Frame::Meerkat;
        let walker = car.frame == Frame::Mastiff;
        // A tank must set its tracks for the warning and the exposed breech. Holding for the
        // entire lifetime of a mark also parks it through every reload, even after a hit.
        // Use that interval to work around cover and continue the advance.
        let duels = car.frame == Frame::Panther
            && match crew.mark {
                Some(Mark::Hull(id)) => {
                    run.vehicle(id).is_some_and(|other| other.alive() && apart([other.x, other.z], here) < 32.)
                }
                _ => false,
            };
        if crew.picks_up(run, car, dt) {
            return PARK;
        }
        // Get the entire chassis clear of a visible strike, even when the gun was holding for a duel.
        if crew.driver.until > run.t {
            return crew.driver.escape;
        }
        if let Some(([x, z], _)) = self.incoming_hull(crew.side, car) {
            let [across, ahead] = car.local(x, z);
            let reverse = if car.motion.speed.abs() > 3. { car.motion.speed < 0. } else { ahead > 0. };
            let clear = |direction: f64| {
                let [x, _, z] = car.point([0., 0., -direction * 8.]);
                land.straight(here, [x, z], car.frame.size()[0] + 0.3) && land.past(x, z).is_none()
            };
            let wish = if reverse { -1. } else { 1. };
            let throttle = if !clear(wish) && clear(-wish) { -wish } else { wish };
            let steer = clamp(-across * 0.14, -0.55, 0.55) * if tank { throttle } else { 1. };
            crew.driver.until = run.t + 1.55;
            crew.driver.check = 0.;
            crew.driver.escape = if walker && across.abs() > ahead.abs() {
                let side = -across.signum();
                let [x, _, z] = car.point([side * 14., 0., 0.]);
                if land.straight(here, [x, z], car.frame.size()[0] + 0.5) && land.past(x, z).is_none() {
                    Controls { throttle: 0., steer: side, brake: false }
                } else {
                    Controls { throttle, steer: 0., brake: false }
                }
            } else {
                Controls { throttle, steer, brake: false }
            };
            return crew.driver.escape;
        }
        if let Some(orders) = crew.driver.displace(run, land, car) {
            return orders;
        }
        if self.crew_busy(car.id) {
            crew.driver.check = 0.;
            return PARK;
        }
        let assault = self.theater.enabled && self.theater.event == 4 && crew.side == Side::Theirs;
        let delivery = self.delivery_to(car.id).or_else(|| assault.then_some(self.theater.target));
        if duels && delivery.is_none()
            || (tank && matches!(crew.duty, Duty::Warn | Duty::Open))
            || (walker && matches!(crew.duty, Duty::Warn | Duty::Fire))
        {
            crew.driver.check = 0.;
            return PARK;
        }
        if crew.driver.check <= run.t {
            let relief = self
                .posts
                .iter()
                .any(|post| post.holder == Some(crew.side) && post.slips() && apart(post.at, here) < 60.);
            let support = if relief || delivery.is_some() { None } else { self.support(run, crew, car) };
            let post = delivery.or_else(|| self.objective(land, crew, here)).or_else(|| {
                let point = support?;
                self.posts
                    .iter()
                    .enumerate()
                    .filter(|(i, _)| crew.driver.closed[*i] <= self.t)
                    .min_by(|(_, a), (_, b)| apart(a.at, point).total_cmp(&apart(b.at, point)))
                    .map(|(i, _)| i)
            });
            let support = support.or_else(|| {
                if !self.theater.enabled || self.delivery_to(crew.id).is_some() {
                    return None;
                }
                let index = post?;
                let rank = self
                    .armour
                    .crews
                    .iter()
                    .filter(|other| {
                        other.id < crew.id
                            && other.side == crew.side
                            && other.driver.post == post
                            && other.abandoned.is_none()
                            && run.vehicle(other.id).is_some_and(|hull| hull.alive())
                    })
                    .count();
                if rank == 0 {
                    return None;
                }
                let point = self.posts[index].at;
                let origin = self.posts[if crew.side == Side::Ours { 0 } else { self.posts.len() - 1 }].at;
                let turn = libm::atan2(point[0] - origin[0], origin[1] - point[1]);
                let offset = (if rank.is_multiple_of(2) { -1. } else { 1. }) * if rank > 2 { 21. } else { 12. };
                let wing = [point[0] + offset * libm::cos(turn), point[1] + offset * libm::sin(turn)];
                (driveable(run, land, wing, car.frame.size()[0] + TRACKS)
                    && land.reaches(wing[0], wing[1])
                    && self.incoming(crew.side, wing).is_none())
                .then_some(wing)
            });
            crew.driver.support = support;
            if crew.driver.post != post {
                crew.driver.origin = here;
                crew.driver.pressing = 0.;
                crew.driver.backing = 0.;
                crew.driver.stalled = 0.;
            }
            crew.driver.post = post;
            // Stagger the map searches when a column reaches the same congested turn.
            crew.driver.check = run.t + EVERY + if self.theater.enabled { f64::from(car.id % 5) * 0.02 } else { 0. };
            if let Some(index) = post {
                let end = support.unwrap_or(self.posts[index].at);
                // Use the shared crossing flow field when the sighting is away from the intended post.
                let road = support
                    .and_then(|point| {
                        self.crossings
                            .iter()
                            .enumerate()
                            .filter(|(_, bend)| apart(bend.at, point) < apart(self.posts[index].at, point))
                            .min_by(|(_, a), (_, b)| apart(a.at, point).total_cmp(&apart(b.at, point)))
                            .and_then(|(i, _)| self.roads.get(self.posts.len() + 1 + i))
                    })
                    .unwrap_or(&self.roads[index]);
                let blocked = self
                    .lane_hazard(here, end)
                    .or_else(|| crew.driver.blocked.filter(|&(_, until)| until > run.t).map(|(at, _)| at));
                crew.driver.aim =
                    Route { run, land, road: Some(road), car, end, blocked, bypass: run.t < crew.driver.bypass }
                        .ahead();
            }
        }
        let Some(index) = crew.driver.post else { return PARK };
        crew.advance(run, car, dt, crew.driver.support.unwrap_or(self.posts[index].at))
    }
}

impl Crew {
    fn picks_up(&mut self, run: &Run, car: &Vehicle, dt: f64) -> bool {
        // The breech window stays a fair opening. A Panther may strafe with its gun, but stops to pick up a commander.
        let pickup = self.side == Side::Ours
            && run.afoot().iter().any(|&(slot, [x, eye, z])| {
                let [across, ahead] = car.local(x, z);
                let [half, high, long] = car.frame.size();
                let stopping = 2. + car.motion.speed * car.motion.speed / 20.;
                let body = run.body(slot).unwrap_or(&run.player);
                // Brake for someone in our path. Someone beside us on another floor or behind
                // a wall cannot board and should not stop the column.
                let in_path = across.abs() <= half + 0.85
                    && ahead.abs() < long + stopping
                    && body.motion.height < car.y + high
                    && eye > car.y;
                in_path || (car.gap(x, z) < 2.5 && car.boarding_path(run, body))
            });
        // Give the squad time to board. An idle commander must not hold the entire column indefinitely.
        // After the stop include their footprint in the detour, even if they are standing still.
        if pickup && run.t >= self.driver.bypass {
            self.driver.boarding += dt;
            if self.driver.boarding < 8. {
                return true;
            }
            self.driver.bypass = run.t + 12.;
            self.driver.check = 0.;
        }
        self.driver.boarding = 0.;
        false
    }

    /// Operations issue a moving escort or support location, never a flag index. Use the same
    /// footprint, reversing, tracks and leg controls as the crews that contest a command post.
    pub(super) fn relief_orders(
        &mut self,
        run: &Run,
        car: &Vehicle,
        dt: f64,
        goal: [f64; 2],
        road: Option<&Road>,
    ) -> Controls {
        let Some(land) = run.land.as_deref() else { return PARK };
        if self.picks_up(run, car, dt) {
            return PARK;
        }
        if self.driver.until > run.t {
            return self.driver.escape;
        }
        if let Some(orders) = self.driver.displace(run, land, car) {
            return orders;
        }
        if car.frame != Frame::Panther && matches!(self.duty, Duty::Warn | Duty::Fire) {
            return PARK;
        }
        let driver = &mut self.driver;
        if driver.check <= run.t {
            if driver.support.is_none_or(|last| apart(last, goal) > 24.) {
                driver.origin = [car.x, car.z];
                driver.pressing = 0.;
                driver.stalled = 0.;
                driver.backing = 0.;
            }
            driver.support = Some(goal);
            driver.check = run.t + EVERY;
            let blocked = driver.blocked.filter(|&(_, until)| until > run.t).map(|(at, _)| at);
            driver.aim = Route { run, land, road, car, end: goal, blocked, bypass: run.t < driver.bypass }.ahead();
        }
        self.advance(run, car, dt, goal)
    }

    fn advance(&mut self, run: &Run, car: &Vehicle, dt: f64, to: [f64; 2]) -> Controls {
        let Some(land) = run.land.as_deref() else { return PARK };
        let here = [car.x, car.z];
        let walker = car.frame == Frame::Mastiff;
        let tank = car.frame == Frame::Meerkat;
        let driver = &mut self.driver;
        // Stand clear of the ring so foot soldiers can take it. Tanks cover from farther back.
        let left = apart(here, to) - standoff(car.frame);
        if left < 0.6 {
            driver.stalled = 0.;
            driver.pressing = 0.;
            driver.origin = here;
            return PARK;
        }
        // A driver can clock up distance in a tight loop on broken ground while going nowhere. Count only
        // time spent trying to advance. A gun duel or a pickup must never make the crew abandon its objective.
        if apart(here, driver.origin) > 10. {
            driver.origin = here;
            driver.pressing = 0.;
        }
        driver.pressing += dt;
        // Remember where forward travel failed, even on a walker that can strafe but cannot steer
        // out with a reversed wheel lock. Let the route search leave the pocket in any direction.
        if driver.pressing >= 4. && driver.pressing - dt < 4. {
            let step = 4. / max(4., apart(here, driver.aim));
            let obstruction = core::array::from_fn(|i| here[i] + (driver.aim[i] - here[i]) * step);
            driver.blocked = Some((obstruction, run.t + 24.));
            driver.check = 0.;
        }
        if driver.pressing > 11. {
            if let Some(index) = driver.post.take() {
                driver.closed[index] = run.t + 65.;
            } else {
                driver.pressing = 0.;
                driver.backing = 1.35;
                driver.turn = if driver.turn > 0. { -1. } else { 1. };
            }
            driver.check = 0.;
            return PARK;
        }
        let [across, ahead] = car.local(driver.aim[0], driver.aim[1]);
        // A Mastiff's hips follow its independently stabilised gun. A and D are sideways steps,
        // not steering lock. During cooldown walk across the target's aim before bracing again.
        if walker {
            if self.mark.is_some() && self.cool > 0.25 {
                let side = if (self.id + car.turret.spent / 10).is_multiple_of(2) { 1. } else { -1. };
                let [x, _, z] = car.point([side * 6., 0., 0.]);
                if land.straight(here, [x, z], car.frame.size()[0] + 0.5) && land.past(x, z).is_none() {
                    return Controls { throttle: 0., steer: side, brake: false };
                }
            }
            let distance = max(0.1, crate::maths::hypot(&[across, ahead]));
            let scale = min(1., left / 4.) / distance;
            return Controls { throttle: ahead * scale, steer: across * scale, brake: false };
        }
        let turn = libm::atan2(across, ahead);
        let reverse = !tank && turn.abs() > 2.35;
        let error = if reverse { -angle(turn + PI) } else { turn };
        // Wheeled vehicles need a rolling turn. Tracks can counter-rotate first.
        let steer = clamp(error * if tank { 1.35 } else { 1.95 } - car.motion.yaw_rate * 0.18, -1., 1.);
        let pivot = tank && turn.abs() > 0.85;
        let slow = if tank { 6.6 } else { 11.8 };
        let cruise = slow / (1. + 1.25 * error.abs());
        let speed = min(cruise, roots::sqrt(7. * left));
        let pace = car.motion.speed.abs();
        let turning = pivot && car.motion.yaw_rate.abs() > 0.08;
        driver.stalled = if !turning && pace < 0.45 { driver.stalled + dt } else { 0. };
        if driver.stalled >= 1.6 {
            driver.turn = if driver.turn == 0. { if turn < 0. { -1. } else { 1. } } else { -driver.turn };
            driver.backing = 1.35;
            driver.stalled = 0.;
        }
        if driver.backing > 0. {
            driver.backing -= dt;
            if driver.backing <= 0. {
                driver.check = 0.;
            }
            return Controls { throttle: if reverse { 0.7 } else { -0.9 }, steer: -driver.turn, brake: false };
        }
        if pivot {
            return Controls { steer, ..PARK };
        }
        let gas = clamp(0.39 + (speed - pace) * 0.4 + 0.019 * speed, 0., 1.);
        Controls { throttle: if reverse { -gas } else { gas }, steer, brake: pace > speed + 0.5 }
    }
}

struct Route<'a> {
    run: &'a Run,
    land: &'a Land,
    road: Option<&'a Road>,
    car: &'a Vehicle,
    end: [f64; 2],
    blocked: Option<[f64; 2]>,
    bypass: bool,
}

impl Route<'_> {
    fn clear(&self, [x, z]: [f64; 2]) -> bool {
        let half = self.car.frame.size()[0] + TRACKS;
        driveable(self.run, self.land, [x, z], half)
            && (!self.bypass || self.run.vacant(half + 0.8, |a, b| apart([a, b], [x, z])))
            && self.run.vehicles.iter().all(|car| {
                car.id == self.car.id || apart([x, z], [car.x, car.z]) > half + 4. || car.gap(x, z) > half + 0.4
            })
    }

    /// A world-space look-ahead. Prefer a straight run if the first stretch is clear.
    fn ahead(&self) -> [f64; 2] {
        let here = [self.car.x, self.car.z];
        let far = max(0.1, apart(here, self.end));
        let forward = |n| {
            let share = min(1., f64::from(n) * SPACING / far);
            core::array::from_fn(|i| here[i] + (self.end[i] - here[i]) * share)
        };
        if (1..=9).all(|n| {
            let at = forward(n);
            self.blocked.is_none_or(|spot| apart(at, spot) > 13.) && self.clear(at)
        }) {
            return self.end;
        }
        self.detour(here)
    }

    /// Bounded A* to an approach, re-evaluated as obstacles move. Integer costs and cell indices break ties
    /// identically in the room and on the client. Unreachable goals use the best approach considered so far.
    fn detour(&self, here: [f64; 2]) -> [f64; 2] {
        let point = |at: usize| {
            [
                here[0] + ((at % ROW) as f64 - (ROW / 2) as f64) * SPACING,
                here[1] + ((at / ROW) as f64 - (ROW / 2) as f64) * SPACING,
            ]
        };
        let follows = self.road.is_some_and(|road| self.land.by_road(road, self.end) < 15.);
        let estimate = |at| {
            let direct = apart(at, self.end);
            // A long detour down from a plateau is real. Capping its cost to the straight-line
            // distance flattens the gradient and leaves the crew driving into the cliff.
            let road = self.road.map_or(direct, |way| self.land.by_road(way, at));
            let via = if follows && road.is_finite() { road } else { min(road, direct + 22.) };
            let penalty = self.blocked.map_or(0., |spot| 3. * max(0., 13. - apart(at, spot)));
            ((via * 0.65 + direct * 0.35 + penalty) * 12. / SPACING) as u32
        };
        let mut open = BinaryHeap::new();
        let mut cost = vec![u32::MAX; ROW * ROW];
        let mut through = vec![START; ROW * ROW];
        let mut clear = vec![None; ROW * ROW];
        let mut best = (START, estimate(here));
        cost[START] = 0;
        open.push(Reverse((best.1, 0, START)));
        for _ in 0..BUDGET {
            let Some(Reverse((_, spent, at))) = open.pop() else { break };
            if cost[at] < spent {
                continue;
            }
            let left = estimate(point(at));
            if left < best.1 {
                best = (at, left);
            }
            if left < 10 || !(ROW..ROW * (ROW - 1)).contains(&at) || at.is_multiple_of(ROW) || at % ROW == ROW - 1 {
                break;
            }
            for row in [at - ROW, at, at + ROW] {
                for next in [row - 1, row, row + 1] {
                    let diagonal = row != at && next != row;
                    let returns = self.blocked.is_some_and(|spot| {
                        apart(point(next), spot) < 7. && apart(point(next), spot) < apart(point(at), spot)
                    });
                    let price = spent + if diagonal { 14 } else { 10 } + if returns { 60 } else { 0 };
                    if price >= cost[next] || !*clear[next].get_or_insert_with(|| self.clear(point(next))) {
                        continue;
                    }
                    if diagonal {
                        let side = at + next - row;
                        if !*clear[side].get_or_insert_with(|| self.clear(point(side)))
                            || !*clear[row].get_or_insert_with(|| self.clear(point(row)))
                        {
                            continue;
                        }
                    }
                    cost[next] = price;
                    through[next] = at;
                    open.push(Reverse((price + estimate(point(next)), price, next)));
                }
            }
        }
        let mut next = best.0;
        if next == START {
            return self.end;
        }
        // Aim through a short, unobstructed stretch instead of sawing the wheel at every sample.
        while through[next] != START {
            let at = point(next);
            if apart(here, at) < 12.
                && self.blocked.is_none_or(|spot| apart(at, spot) > 8.)
                && self.land.straight(here, at, self.car.frame.size()[0] + 0.75)
                && (1..=4)
                    .all(|n| self.clear(core::array::from_fn(|i| here[i] + (at[i] - here[i]) * f64::from(n) / 4.)))
            {
                break;
            }
            next = through[next];
        }
        point(next)
    }
}
