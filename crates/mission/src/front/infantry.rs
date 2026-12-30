//! The garrison walks the surveyed ground. Mates report a position, never a target through a wall.
//! Distant sections think and move in longer steps but keep the same bodies, health and magazines.
use super::duties::{Duty, Watch};
use super::{Aid, Front, Point, Run, State, Strike, Task, gap, here, live, max, min, threat};
use crate::conquest::Conquest;
use crate::faction::{Impact, MUZZLE, Rifle};
use crate::maths::hypot;
use crate::ordnance::lobber::Burst;
use crate::parts::{Enemy, Status};
use crate::rank::{Class, Rank};

/// Seconds from an observer's call to the strike it brings. The page counts them down (`lineHud.ts`).
const CALLED: f64 = 4.5;
/// How far in front of their survivor the rest of a patrol walks at the most, metres.
const ABREAST: f64 = 3.;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Detail {
    pub(super) id: u32,
    pub(super) home: usize,
    pub(super) route: usize,
    pub(super) wing: bool,
    pub(super) until: f64,
    pub(super) look: f64,
    pub(super) assigned: usize,
    pub(super) watch: Watch,
    wait: f64,
    pub(super) aim: Option<u32>,
    pub(super) report: Option<(Point, f64)>,
    goal: Point,
    stuck: f64,
    turn: f64,
    pub(super) side: f64,
}
fn aim(run: &Run, soldier: &Enemy) -> [f64; 3] {
    [soldier.x, run.soles(soldier) + soldier.size() * 0.55, soldier.z]
}
fn eye(run: &Run, soldier: &Enemy) -> [f64; 3] {
    [soldier.x, run.soles(soldier) + MUZZLE, soldier.z]
}
fn exposed(run: &Run, from: [f64; 3], to: [f64; 3]) -> bool {
    Conquest::sight_past(run, from, to, None)
}
impl Front {
    pub(super) fn muster(&mut self, run: &mut Run) {
        let Some(land) = run.land.clone() else { return };
        for home in 0..self.base_count() {
            let post = self.sites[home].at;
            let rescue = self.sites[home].task == Task::Rescue;
            let count = if rescue {
                // A wounded section cannot become a second full-strength garrison.
                1 + u32::from(self.region == 0 && self.roster.posts > 0)
            } else if self.defense {
                1 + u32::from(self.region <= 1)
            } else {
                [4, 3, 2, 1, 2][self.region]
            };
            for slot in 0..count {
                let clear = |at: Point| {
                    land.reaches(at[0], at[1])
                        && land.free(at[0], at[1], 0.46)
                        && run.vacant(2., |x, z| gap(at, [x, z]))
                        && self.friends.iter().all(|soldier| gap(at, here(soldier)) > 1.1)
                };
                let Some([x, z]) = (0..8)
                    .filter_map(|_| land.beside(&mut self.random, post, 1., 6.))
                    .chain([post])
                    .find(|&at| clear(at))
                else {
                    continue;
                };
                let class = match slot {
                    1 => Class::Heavy,
                    2 => Class::Scout,
                    _ => Class::Light,
                };
                let index = run.enlist(class, Rank::Minor, x, z, 0.04 + 0.14 * f64::from(slot));
                let mut soldier = run.host.remove(index);
                soldier.status = Status::Idle;
                if let Some(rifle) = &mut soldier.rifle {
                    rifle.faction = self.ours;
                }
                if rescue && self.sites[home].actor.is_none() {
                    self.sites[home].actor = Some(soldier.id);
                    self.sites[home].at = [x, z];
                    soldier.hp = soldier.full * 0.25;
                }
                self.details.push(Detail {
                    id: soldier.id,
                    home,
                    route: home,
                    wing: slot > 0 && slot <= 2,
                    until: 0.,
                    watch: Watch::new([x, z]),
                    assigned: home,
                    look: self.random.draw() * 0.25,
                    wait: 0.,
                    aim: None,
                    report: None,
                    goal: post,
                    stuck: 0.,
                    turn: if soldier.id.is_multiple_of(2) { 1. } else { -1. },
                    side: f64::from(slot) - 1.,
                });
                self.friends.push(soldier);
            }
        }
        // A blocked spawn creates neither a phantom objective nor a false campaign loss.
        for index in (0..self.base_count()).rev() {
            if !self.details.iter().any(|detail| detail.home == index) {
                self.sites.remove(index);
                self.routes.remove(index);
                for detail in &mut self.details {
                    if detail.home > index {
                        detail.home -= 1;
                        detail.route = detail.home;
                    }
                }
            }
        }
    }
    /// Once extraction is called an escorted section only shoots for the cover its rescue earned.
    fn fires(&self, detail: &Detail) -> bool {
        let site = &self.sites[detail.home];
        detail.watch.duty.armed()
            && (site.task != Task::Escort || (!self.evac && site.state != State::Held) || self.covering(detail.home))
    }
    fn choose(&mut self, run: &Run, soldier: &Enemy, gun: Rifle, detail: &mut Detail) {
        let Some(land) = run.land.as_ref() else { return };
        let from = eye(run, soldier);
        let watch = detail.watch;
        let mark = run
            .host
            .iter()
            .filter(|target| threat(target) && target.kind != super::Kind::Bulwark)
            .filter_map(|target| {
                let span = gap(here(soldier), here(target));
                if span > gun.class.issue().sight || (span > 16. && self.quiet_near(run, here(soldier))) {
                    return None;
                }
                // Prefer our own approach. Immediate danger and the need for a clear sightline
                // take precedence over the sector boundary.
                let bearing = libm::atan2(target.x - soldier.x, soldier.z - target.z);
                let own = libm::cos(bearing - watch.sector) >= libm::cos(watch.arc);
                let value = span
                    * if !own && span > 9. { 1.35 } else { 1. }
                    * if target.flicker.is_some() { 0.74 } else { 1. }
                    * if Some(target.id) == detail.aim { 0.8 } else { 1. };
                exposed(run, from, aim(run, target)).then_some((value, target))
            })
            .min_by(|a, b| a.0.total_cmp(&b.0))
            .map(|(_, target)| target);
        detail.aim = mark.map(|target| target.id);
        if let Some(target) = mark {
            let new = detail.report.is_none_or(|(_, when)| self.t - when >= 6.);
            detail.report = Some((here(target), self.t));
            if new && !self.evac {
                match watch.duty {
                    Duty::Sentry => self.report("Sentry. Contact on our approach", here(soldier)),
                    Duty::Spot => self.report("Spotter. Contact at the pad", here(soldier)),
                    Duty::Rally => self.report("Contact by the survivor", here(soldier)),
                    _ => {}
                }
            }
        }
        let trace = detail.report.filter(|(_, at)| self.t - at < 2.).or_else(|| {
            self.details.iter().zip(&self.friends).find_map(|(mate, member)| {
                (mate.home == detail.home && live(member))
                    .then_some(mate.report)
                    .flatten()
                    .filter(|(_, at)| self.t - at < 2.5)
            })
        });
        let site = &self.sites[detail.home];
        let escort = site.state == State::Moving && site.actor == Some(detail.id);
        let road = &self.routes[detail.route];
        // A separated survivor waits at cover. Do not send an unescorted survivor across the map.
        let wait = escort && !site.escorted;
        // The rest of the patrol keeps to the survivor's pace, and stops short of one who waits.
        let ahead = site.state == State::Moving
            && !escort
            && land.by_road(&road.road, site.at) - land.by_road(&road.road, here(soldier))
                > if site.escorted { ABREAST } else { -ABREAST };
        let next = land.along_road(&road.road, here(soldier)).unwrap_or(road.at);
        let emergency =
            self.strike.filter(|strike| gap(strike.at, here(soldier)) < 9.).map(|strike| strike.at).or_else(|| {
                run.vehicles
                    .iter()
                    .find(|car| car.fielded && car.alive() && car.gap(soldier.x, soldier.z) < 1.2)
                    .map(|car| [car.x, car.z])
            });
        if let Some(at) = emergency {
            let span = max(0.1, gap(here(soldier), at));
            detail.goal = [soldier.x + 9. * (soldier.x - at[0]) / span, soldier.z + 9. * (soldier.z - at[1]) / span];
        } else if wait || watch.duty == Duty::Rally {
            detail.goal = here(soldier);
        } else if let Some((enemy, _)) = trace.filter(|_| {
            // One who holds fire keeps walking. Stopping to fight without a shot leaves them behind.
            self.fires(detail) && (site.state == State::Moving || gap(here(soldier), road.at) <= watch.duty.radius())
        }) {
            let range = max(0.01, gap(here(soldier), enemy));
            let (dx, dz) = ((enemy[0] - soldier.x) / range, (enemy[1] - soldier.z) / range);
            let advances = libm::floor(self.t / 3.) as u32 % 2 == detail.id % 2;
            let pinned = gun.reloading || gun.suppressed > 0. || range < 6.;
            let push = if pinned {
                -4.
            } else if range > 24. && advances {
                5.
            } else {
                0.
            };
            let angle = if detail.wing { detail.turn * 4. } else { 0. };
            let mut best = (f64::NEG_INFINITY, here(soldier));
            let target = [enemy[0], run.grade(enemy[0], enemy[1]) + 1., enemy[1]];
            // Only take a bound to actual standing room. A low wall should hide the body but leave a shot.
            for (ahead, side) in
                [(0., 0.), (push, angle), (push, angle + 2.), (push, angle - 2.), (-2., detail.turn * 3.)]
            {
                let spot = [soldier.x + dx * ahead - dz * side, soldier.z + dz * ahead + dx * side];
                let [x, z] = spot;
                if !land.free(x, z, 0.45)
                    || !land.straight(here(soldier), spot, 0.39)
                    || gap(spot, if site.state == State::Moving { site.at } else { road.at }) > watch.duty.radius()
                    || !Conquest::off_hulls(run, spot)
                {
                    continue;
                }
                let floor = run.grade(x, z);
                let hides = !land.sees(&run.damage, target, [x, floor + 0.62, z]);
                let sees = land.sees(&run.damage, target, [x, floor + MUZZLE, z]);
                let crowd = self
                    .friends
                    .iter()
                    .any(|other| other.id != soldier.id && live(other) && gap(spot, here(other)) < 1.6);
                let score = if hides { if pinned { 8. } else { 2. } } else { 0. }
                    + if sees && !pinned { 4. } else { 0. }
                    - if crowd { 4. } else { 0. }
                    - (push - ahead).abs() * 0.42
                    - (angle - side).abs() * 0.18;
                if score > best.0 {
                    best = (score, spot);
                }
            }
            detail.goal = best.1;
        } else if ahead {
            detail.goal = here(soldier);
        } else if gap(here(soldier), road.at) < 10.
            && !matches!(watch.duty, Duty::Guide | Duty::Escort | Duty::Regroup)
            && Conquest::off_hulls(run, watch.station)
            && land.straight(here(soldier), watch.station, 0.42)
        {
            detail.goal = watch.station;
        } else if gap(here(soldier), road.at) < 4.5 {
            detail.goal = here(soldier);
        } else {
            let span = max(0.1, gap(next, here(soldier)));
            let spread = [
                next[0] - (next[1] - soldier.z) * detail.side / span,
                next[1] + (next[0] - soldier.x) * detail.side / span,
            ];
            detail.goal = if land.straight(here(soldier), spread, 0.42) { spread } else { next };
        }
    }

    fn step(run: &Run, soldier: &mut Enemy, gun: &mut Rifle, detail: &mut Detail, dt: f64) {
        let Some(land) = run.land.as_ref() else { return };
        let distance = gap(here(soldier), detail.goal);
        let pace = if soldier.fallout.limping() { 1.7 } else { 4.5 * gun.class.issue().pace };
        let step = min(distance, pace * dt);
        let mut walking = false;
        if distance > 0.38 {
            let yaw = libm::atan2(detail.goal[0] - soldier.x, detail.goal[1] - soldier.z);
            for turn in [0., 0.42, -0.42, 0.9, -0.9, 1.48, -1.48] {
                let angle = yaw + turn * detail.turn;
                let to = [soldier.x + step * libm::sin(angle), soldier.z + step * libm::cos(angle)];
                if !land.free(to[0], to[1], 0.42)
                    || !Conquest::off_hulls(run, to)
                    || !land.straight(here(soldier), to, 0.38)
                {
                    continue;
                }
                if min(distance, 0.55) < gap(to, detail.goal) && turn == 0. && distance < 0.55 {
                    break;
                }
                [soldier.x, soldier.z] = to;
                soldier.lift = run.grade(soldier.x, soldier.z);
                gun.heading = libm::atan2(libm::sin(angle), -libm::cos(angle));
                gun.facing = gun.heading;
                gun.step += step;
                walking = true;
                break;
            }
            if !walking {
                detail.stuck += dt;
                if detail.stuck > 0.85 {
                    detail.stuck = 0.;
                    detail.turn *= -1.;
                    detail.look = 0.;
                }
            } else {
                detail.stuck = 0.;
            }
        }
        let state = if walking { Status::Walk } else { Status::Idle };
        if soldier.status != state {
            soldier.status = state;
            soldier.age = 0.;
        }
    }
    fn shoot(&mut self, run: &mut Run, soldier: &mut Enemy, gun: &mut Rifle, detail: Detail) {
        let Some((i, other)) =
            run.host.iter().enumerate().find(|(_, other)| Some(other.id) == detail.aim && threat(other))
        else {
            return;
        };
        let from = eye(run, soldier);
        let to = aim(run, other);
        let ray: [f64; 3] = core::array::from_fn(|n| to[n] - from[n]);
        let range = hypot(&ray);
        gun.facing = libm::atan2(ray[0], -ray[2]);
        if soldier.cool > 0.
            || gun.reloading
            || gun.suppressed > 0.
            || range > gun.class.issue().range
            || !exposed(run, from, to)
        {
            return;
        }
        // The class issue lists damage to a player with 100 HP. Army rounds hit
        // combatants with 2–7 HP and use the same scale on both fronts.
        let damage = crate::conquest::round(gun.class) * soldier.rank.might();
        let hits = self.random.draw() < 0.78 - 0.36 * range / gun.class.issue().range;
        gun.launch = from;
        gun.tracer = to;
        gun.impact = if hits {
            Some(Impact::Body)
        } else {
            let mut wide = ray;
            wide[0] -= ray[2] * detail.turn / max(1., range);
            wide[2] += ray[0] * detail.turn / max(1., range);
            let (stop, hull) = Conquest::first_hit(run, None, from, wide);
            if stop < 1. && hull.is_none() {
                run.shoot_land(from, wide, stop, 1);
            }
            gun.tracer = core::array::from_fn(|n| from[n] + wide[n] * stop);
            (stop < 1.).then_some(Impact::Surface)
        };
        gun.fired = Some(run.t);
        gun.spend(soldier, self.random.draw());
        run.sound_at(gun.report(), soldier.x, soldier.z);
        if !self.defense {
            run.works.noises.push(([soldier.x, soldier.lift, soldier.z], crate::sortie::bands::SHOT));
        }
        if hits {
            run.faction_hit(i, damage);
        }
    }
    pub(super) fn walkers(&mut self, run: &mut Run, dt: f64) {
        for index in 0..self.friends.len() {
            let mut detail = self.details[index];
            let mut soldier = self.friends[index].clone();
            let dist = run.nearest(soldier.x, soldier.z);
            detail.wait += dt;
            let mature = soldier.t > 0.5 && soldier.hp > 0.;
            if dist > 110. && mature && detail.wait < if dist > 200. { 0.125 } else { 0.06 } {
                self.details[index] = detail;
                continue;
            }
            let elapsed = detail.wait;
            detail.wait = 0.;
            if let Some(mut gun) = Conquest::ready_friend(run, &mut soldier, elapsed) {
                let site = &self.sites[detail.home];
                let casualty = site.actor == Some(soldier.id) && site.state == State::Open && site.task == Task::Rescue;
                if !casualty && detail.watch.duty != Duty::Wounded {
                    detail.look -= elapsed;
                    if detail.look <= 0. {
                        self.choose(run, &soldier, gun, &mut detail);
                        detail.look = if dist > 110. { 0.66 } else { 0.24 } + self.random.draw() * 0.12;
                    }
                    Self::step(run, &mut soldier, &mut gun, &mut detail, elapsed);
                    if detail.aim.is_none() && soldier.status == Status::Idle {
                        let facing = detail.watch.sweep(self.t, soldier.id);
                        let difference = facing - gun.facing;
                        gun.facing += libm::atan2(libm::sin(difference), libm::cos(difference))
                            .clamp(-2.2 * elapsed, 2.2 * elapsed);
                        gun.heading = gun.facing;
                    }
                    if self.fires(&detail) {
                        self.shoot(run, &mut soldier, &mut gun, detail);
                    } else if let Some((at, _)) = detail.report.filter(|(_, seen)| self.t - seen < 1.) {
                        gun.facing = libm::atan2(at[0] - soldier.x, soldier.z - at[1]);
                    }
                }
                soldier.rifle = Some(gun);
            }
            self.friends[index] = soldier;
            self.details[index] = detail;
        }
        // The garrison is finite. Retain dead actors for intel, without removing another actor's detail.
        for i in (0..self.friends.len()).rev() {
            let soldier = &self.friends[i];
            if soldier.hp <= 0. && soldier.age >= 45. {
                self.friends.remove(i);
                self.details.remove(i);
            }
        }
    }
    pub(super) fn fire_support(&mut self, run: &mut Run, dt: f64) {
        let clear = |at: Point| {
            run.vacant(8., |x, z| gap([x, z], at))
                && self.friends.iter().filter(|soldier| live(soldier)).all(|soldier| gap(at, here(soldier)) > 7.)
                && run.vehicles.iter().all(|car| !car.fielded || car.gap(at[0], at[1]) > 6.)
        };
        if let Some(strike) = &mut self.strike {
            strike.left -= dt;
            if strike.left <= 0. {
                let [x, z] = strike.at;
                if clear(strike.at) && self.friends.iter().any(|soldier| soldier.id == strike.caller && live(soldier)) {
                    run.relief_burst(Burst {
                        at: [x, run.grade(x, z), z],
                        way: [0., 1., 0.],
                        line: [0., -1., 0.],
                        met: None,
                    });
                }
                self.strike = None;
            }
        } else if self.t > self.next_strike && !self.quiet() {
            self.next_strike = self.t + 1.4;
            for detail in &self.details {
                let Some((at, time)) = detail.report.filter(|(_, t)| self.t - t < 0.85) else { continue };
                let Some(soldier) = self.friends.iter().find(|soldier| soldier.id == detail.id && live(soldier)) else {
                    continue;
                };
                if run.nearest(at[0], at[1]) > 135.
                    || !clear(at)
                    || self.t < time
                    || gap(here(soldier), at) < 10.
                    || run.host.iter().filter(|target| threat(target) && gap(at, here(target)) < 7.).count() < 3
                {
                    continue;
                }
                if !exposed(run, eye(run, soldier), [at[0], run.grade(at[0], at[1]) + 1., at[1]]) {
                    continue;
                }
                self.strike = Some(Strike { caller: soldier.id, at, left: CALLED });
                self.next_strike = f64::INFINITY;
                self.aid = Aid::Spent;
                break;
            }
        }
    }
}
