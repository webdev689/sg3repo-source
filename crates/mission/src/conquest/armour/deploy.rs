//! Choosing and rechecking clear ground for a field vehicle, including on maps without a continuous road.

use super::{AGAIN, CLEAR, Crew, Driver, Duty, END, FIRST, Fall, Frame, HALF, LANDS, Roam, Side, Vehicle, apart};
use crate::conquest::Conquest;
use crate::run::Run;
#[cfg(test)]
use crate::vehicle::arms::Arms;
use crate::vehicle::crash::Ground;
use core::f64::consts::TAU;

impl Fall {
    pub(super) fn car(self, run: &Run) -> Vehicle {
        let [x, z] = self.spot;
        let arms = self.arms;
        let mut car = Vehicle::new(0, arms.frame(), None, [x, run.floor(x, z), z], self.yaw);
        car.field_arms = Some(arms);
        car.roam = Some(Roam::new(arms, 0));
        car
    }

    /// Whether it can drive off the way it faces.
    pub(super) fn departure(self, run: &Run) -> bool {
        self.arms.frame().leaves(run, self.spot, self.yaw)
    }

    pub(super) fn clear(self, run: &Run) -> bool {
        let Some(land) = run.land.as_deref() else { return false };
        let [x, z] = self.spot;
        let half = self.arms.frame().size()[0];
        if !land.free(x, z, half) || !land.reaches(x, z) || land.ceiling(x, z, half, land.height(x, z)).is_finite() {
            return false;
        }
        let mut car = self.car(run);
        let ground = Ground::about(run, &car);
        car.rest(&ground);
        car.motion.pitch.abs() < 0.24 && car.motion.roll.abs() < 0.24 && ground.bump(&car, None).is_none()
    }
}

impl Conquest {
    /// The armies' vehicles on their way down, as they will stand.
    pub(crate) fn coming(&self, run: &Run) -> impl Iterator<Item = Vehicle> {
        self.armour.falls.iter().map(|fall| fall.car(run))
    }

    pub(super) fn send_vehicles(&mut self, run: &mut Run, dt: f64) {
        if self.won.is_some() || self.outcome.is_some() {
            return;
        }
        for side in Side::BOTH {
            let index = side as usize;
            let home = if side == Side::Ours { 0 } else { self.posts.len() - 1 };
            if self.armies[index].strength <= 0. {
                continue;
            }
            // The opening escort is a single drop, even if the motor pool has already opened.
            if (self.level >= 2 || self.theater.enabled)
                && !self.armour.escorts[index]
                && self.t >= 3. + 2. * index as f64
                && run.t >= self.armour.retry[index]
                && self.t < 18.
                && !self.has_panther(run, side)
            {
                let sent = self.dispatch(run, Frame::Panther, side, home, None);
                self.armour.escorts[index] = sent;
                self.armour.retry[index] = run.t + 1.;
            }
            // A blocked beacon cannot hold the rest of the reserve in the air. Older orders on low
            // difficulties wait until the first contact costs lives before sending the walker.
            let called = self.t >= 18. + 3. * index as f64
                && (self.level >= 2
                    || self.theater.enabled
                    || (self.armies[index].worn(0.93) && self.soldiers(run, side).next().is_some()));
            if called && !self.armour.walkers[index] && run.t >= self.armour.walker_retry[index] {
                self.armour.walkers[index] = self.dispatch(run, Frame::Mastiff, side, home, None);
                self.armour.walker_retry[index] = run.t + 1.;
            }
            let threshold = if self.level >= 3 { 0.72 } else { HALF };
            let reserve = self.level >= 2 && self.t >= 45. + 4. * index as f64;
            if !self.armour.tanks[index]
                && run.t >= self.armour.retry[index]
                && (reserve || self.armies[index].worn(threshold))
            {
                let along =
                    self.armour.lane.as_ref().map(|lane| if side == Side::Ours { END } else { lane.long() - END });
                self.armour.tanks[index] = self.dispatch(run, Frame::Meerkat, side, home, along);
                self.armour.retry[index] = run.t + 1.;
            }
            if self.theater.enabled {
                self.reinforce_column(run, side, home);
            }
        }
        if self.theater.enabled
            && self.theater.event == 4
            && self.combined.breakthrough != self.theater.serial
            && run.t >= self.armour.retry[1]
        {
            let side = Side::Theirs;
            let present = |frame| {
                run.vehicles.iter().any(|car| car.fielded && car.hostile && car.alive() && car.frame == frame)
                    || self.armour.falls.iter().any(|drop| drop.side == side && drop.arms.frame() == frame)
            };
            let frame = if self.level > 0 && !present(Frame::Meerkat) {
                Some(Frame::Meerkat)
            } else if !present(Frame::Panther) {
                Some(Frame::Panther)
            } else {
                None
            };
            if let Some(frame) = frame {
                if self.dispatch(run, frame, side, self.posts.len() - 1, None) {
                    self.armour.tanks[1] |= frame == Frame::Meerkat;
                    self.combined.breakthrough = self.theater.serial;
                }
                self.armour.retry[1] = run.t + 1.;
            }
        }
        let Some(mut pool) = self.armour.pool else { return };
        let holder = self.posts[pool.post].holder;
        if holder != pool.side {
            (pool.side, pool.wait) = (holder, FIRST);
        }
        if let Some(side) = pool.side.filter(|side| self.armies[*side as usize].strength > 0.)
            && (!self.theater.enabled || self.controls(side, 2))
        {
            let rate = if self.theater.enabled { 1.4 } else { 1. };
            pool.wait = if self.panther_room(run, side) { pool.wait - dt * rate } else { AGAIN };
            if pool.wait <= 0. {
                if !self.deploy_near(run, Frame::Panther, side, pool.post, pool.along, false) {
                    pool.wait = 1.;
                } else if self.theater.enabled {
                    pool.wait = AGAIN;
                }
            }
        }
        self.armour.pool = Some(pool);
    }

    pub(in crate::conquest) fn has_panther(&self, run: &Run, side: Side) -> bool {
        self.armour.crews.iter().any(|crew| {
            crew.side == side && run.vehicle(crew.id).is_some_and(|car| car.alive() && car.frame == Frame::Panther)
        }) || self.armour.falls.iter().any(|fall| fall.side == side && fall.arms.frame() == Frame::Panther)
    }

    /// Prefer an established garrison with a drive to the front. Tanks need a broad
    /// turn out of the depot. A motor pool always dispatches locally.
    pub(super) fn dispatch(
        &mut self,
        run: &mut Run,
        frame: Frame,
        side: Side,
        home: usize,
        along: Option<f64>,
    ) -> bool {
        let Some(land) = run.land.as_deref() else { return false };
        let mut pads = alloc::vec::Vec::new();
        // A shortened lane may end by another post. An occupied depot must not
        // authorize a landing outside its own secured approach.
        let depot = self
            .armour
            .lane
            .as_ref()
            .zip(along)
            .map(|(lane, distance)| (distance, lane.at(distance)))
            .filter(|(_, point)| apart(*point, self.posts[home].at) <= 28. + END);
        for (index, post) in self.posts.iter().enumerate() {
            if !self.clear_post(side, index) {
                continue;
            }
            let start = match frame {
                Frame::Mastiff => self.walker_apron(index).map_or(post.at, |(_, at)| at),
                Frame::Meerkat if index == home => depot.map_or(post.at, |(_, at)| at),
                _ => post.at,
            };
            let [x, z] = start;
            let mut cost = f64::INFINITY;
            for (i, target) in self.posts.iter().enumerate() {
                if self.clear_post(side, i) {
                    continue;
                }
                let [tx, tz] = target.at;
                // A footpath may cut straight down a shelf. Score each reserve from its
                // apron on the same hull-width field it will use after landing.
                let way = land.by_drive(self.drives[i].of(frame), start);
                let climb = (run.soil(x, z) - run.soil(tx, tz)).abs();
                cost = crate::maths::min(cost, way + climb * 2.);
            }
            if index == home && frame != Frame::Mastiff {
                cost -= 42.;
            }
            pads.push((cost, index));
        }
        crate::maths::nearest_first(&mut pads);
        // A flag can be clear for one tick while both armies are still arriving.
        // Keep distance order within each group. A fresh flag is a fallback if
        // the established garrisons have no route or their landing pads are blocked.
        for group in 0..3 {
            for &(cost, index) in &pads {
                let priority = if !cost.is_finite() || frame != Frame::Panther && !self.posts[index].established(self.t)
                {
                    2
                } else {
                    u8::from(frame == Frame::Meerkat && index != home)
                };
                if group != priority {
                    continue;
                }
                let apron = match frame {
                    Frame::Mastiff => self.walker_apron(index).map(|(along, _)| along),
                    Frame::Meerkat if index == home => depot.map(|(distance, _)| distance),
                    _ => None,
                };
                if self.deploy_near(run, frame, side, index, apron, true) {
                    return true;
                }
            }
        }
        false
    }

    fn walker_apron(&self, index: usize) -> Option<(f64, [f64; 2])> {
        let lane = self.armour.lane.as_ref()?;
        let [along, gap] = lane.near(self.posts[index].at);
        // The field planner searches fourteen two-metre samples around the flag.
        (gap <= 28.).then(|| (along, lane.at(along)))
    }

    pub(in crate::conquest) fn clear_post(&self, side: Side, post: usize) -> bool {
        let point = &self.posts[post];
        point.holder == Some(side) && !point.slips() && point.near[side.other() as usize] == 0.
    }

    /// A garrison on a high shelf can be boxed in on three sides. A reserve may use
    /// ground secured by the forward infantry beyond the ridge, staying behind the line.
    /// A lone garrison may redirect its escort only if half the approach is too steep to drive.
    fn forward_pad(&self, run: &Run, frame: Frame, side: Side, home: [f64; 2], end: [f64; 2]) -> Option<Fall> {
        let far = apart(home, end);
        if far < 165. || self.level < 2 {
            return None;
        }
        let soil = |point: [f64; 2]| run.soil(point[0], point[1]);
        let along = |n: f64| core::array::from_fn(|i| home[i] + (end[i] - home[i]) * n / 12.);
        let rugged = (1..=10)
            .filter(|n| {
                let k = f64::from(*n);
                (soil(along(k)) - soil(along(k - 1.))).abs() > far * 0.57 / 12.
            })
            .count();
        // The tank needs a wider turn at a ridge. Keep a wheeled pickup at home unless
        // there is no other secure apron and even the direct approach is severely cut.
        let threshold = match frame {
            Frame::Meerkat => 2,
            Frame::Mastiff => 3,
            Frame::Panther => {
                if self.posts.iter().enumerate().any(|(i, post)| post.at != home && self.clear_post(side, i)) {
                    return None;
                }
                6
            }
        };
        if rugged < threshold {
            return None;
        }
        let yaw = libm::atan2(end[0] - home[0], home[1] - end[1]);
        for n in 0..5 {
            // A turning tank needs more open ground behind the screen than a walker.
            let step = f64::from(n) * 10.;
            let distance = match frame {
                Frame::Panther => 95. + step,
                Frame::Mastiff => 70. + step,
                Frame::Meerkat => 110. - step,
            };
            for offset in [0., 0.18, -0.18, 0.36, -0.36, 0.54, -0.54, 0.72, -0.72] {
                let angle = yaw + offset;
                let spot = [end[0] - distance * libm::sin(angle), end[1] + distance * libm::cos(angle)];
                if apart(spot, home) > 165.
                    || self.posts.iter().any(|post| apart(post.at, spot) < 65.)
                    || self.around(run, side, spot, 84.) < 2.
                    || self.around(run, side.other(), spot, 60.) > 0.
                    || !self
                        .soldiers(run, side)
                        .any(|man| apart([man.x, man.z], end) < distance && apart([man.x, man.z], spot) < 84.)
                    || side == Side::Theirs && run.nearest(spot[0], spot[1]) < 65.
                    || (soil(spot) - soil(end)).abs() > distance * 0.36
                {
                    continue;
                }
                let fall = Fall { arms: frame.standard(), side, spot, yaw: angle, at: run.t };
                if fall.clear(run) && fall.departure(run) && self.available(run, fall) {
                    return Some(fall);
                }
            }
        }
        None
    }

    fn available(&self, run: &Run, fall: Fall) -> bool {
        let near = CLEAR[usize::from(fall.arms.frame() == Frame::Meerkat)];
        run.vacant(if fall.side == Side::Theirs { 27. } else { 5. }, |x, z| apart([x, z], fall.spot))
            && self.incoming_hull(fall.side, &fall.car(run)).is_none()
            && run.vehicles.iter().all(|car| apart([car.x, car.z], fall.spot) > near)
            && self.armour.falls.iter().all(|other| apart(other.spot, fall.spot) > near)
    }

    /// Try the surveyed apron first, then a fan of alternatives around the post, facing the opposing end.
    pub(in crate::conquest) fn deploy_near(
        &mut self,
        run: &mut Run,
        frame: Frame,
        side: Side,
        post: usize,
        along: Option<f64>,
        reserve: bool,
    ) -> bool {
        if !self.clear_post(side, post) {
            return false;
        }
        let fits = |fall: &Fall| self.available(run, *fall) && fall.clear(run) && fall.departure(run);
        let preferred = self.armour.lane.as_ref().zip(along).map(|(lane, along)| Fall {
            arms: frame.standard(),
            side,
            spot: lane.at(along),
            yaw: lane.heading(along, side.way()),
            at: run.t,
        });
        let [x, z] = self.posts[post].at;
        let end = self
            .posts
            .iter()
            .enumerate()
            .filter(|(i, _)| !self.clear_post(side, *i))
            .map(|(_, post)| post.at)
            .min_by(|a, b| apart([x, z], *a).total_cmp(&apart([x, z], *b)))
            .unwrap_or(self.posts[self.posts.len() / 2].at);
        let yaw = libm::atan2(end[0] - x, z - end[1]);
        let around = (0..64).map(|n| {
            let wing = if frame == Frame::Mastiff { 0.92 } else { 0. };
            let turn = yaw + wing + f64::from(n % 16) * TAU / 16.;
            let far = 11. + f64::from(n / 16) * 7.;
            let spot = [x + far * libm::sin(turn), z - far * libm::cos(turn)];
            Fall { arms: frame.standard(), side, spot, yaw, at: run.t }
        });
        // Let reserves leave on a clear surveyed lane behind the infantry before
        // considering an exposed drop on the far slope.
        let connected = |fall: &Fall| {
            run.land.as_ref().is_some_and(|land| {
                self.posts.iter().enumerate().any(|(i, _)| {
                    !self.clear_post(side, i) && land.by_drive(self.drives[i].of(frame), fall.spot).is_finite()
                })
            })
        };
        let apron = preferred.filter(|fall| reserve && connected(fall) && fits(fall));
        let forward = apron.or_else(|| if reserve { self.forward_pad(run, frame, side, [x, z], end) } else { None });
        // Check the actual pad too. The flag and its apron can lie on opposite sides of a barrier.
        let candidates = preferred.into_iter().chain(around);
        let Some(mut fall) = forward
            .or_else(|| candidates.clone().find(|fall| connected(fall) && fits(fall)))
            .or_else(|| candidates.into_iter().find(fits))
        else {
            return false;
        };
        fall.arms = self.next_arms(run, side, frame);
        run.sound_at("dropCall", fall.spot[0], fall.spot[1]);
        self.armour.falls.push(fall);
        true
    }

    pub(super) fn land_vehicles(&mut self, run: &mut Run) {
        let now = run.t;
        while let Some(at) = self.armour.falls.iter().position(|fall| now - fall.at >= LANDS) {
            let fall = self.armour.falls.remove(at);
            let Fall { arms, side, spot: [x, z], .. } = fall;
            let frame = arms.frame();
            // Another driver may have crossed the beacon during its descent, or a commander called one down onto it.
            // Give the army its call back.
            if !fall.clear(run)
                // Traffic may have entered the forward lane during descent. A Panther can
                // still back out if its pad, rear sweep and turning space are all clear.
                || !(fall.departure(run) || frame == Frame::Panther && frame.gets_away(run, fall.spot, fall.yaw))
                || self.incoming_hull(side, &fall.car(run)).is_some()
                || run.works.falls.iter().any(|other| other.hull().crowds(&fall.car(run)))
                || !run.vacant(4.5, |px, pz| apart([px, pz], [x, z]))
            {
                if self.resolve_column(fall, None, now) {
                    continue;
                }
                if frame == Frame::Mastiff {
                    self.armour.walkers[side as usize] = false;
                } else if frame == Frame::Meerkat {
                    self.armour.tanks[side as usize] = false;
                } else if let Some(pool) = &mut self.armour.pool
                    && pool.side == Some(side)
                {
                    pool.wait = 1.;
                }
                if frame == Frame::Panther && self.t < 18. {
                    self.armour.escorts[side as usize] = false;
                }
                continue;
            }
            let mut car = fall.car(run);
            car.rest(&Ground::about(run, &car));
            let Some(gear) = car.roam.as_mut() else { continue };
            gear.sits(-5.4);
            let gear = if frame == Frame::Mastiff { None } else { car.roam.take() };
            run.n += 1;
            car.id = run.n;
            car.fielded = true;
            car.side = Some(self.colours[side as usize]);
            (car.running, car.hostile) = (false, side == Side::Theirs);
            self.count_landing(side, frame);
            self.resolve_column(fall, Some(car.id), now);
            run.vehicles.push(car);
            run.sound_at("dropLand", x, z);
            run.burst([x, car.y + 0.3, z], "#d5a45f", 26, 8.);
            self.armour.crews.push(Crew {
                id: car.id,
                side,
                gear,
                hull: car.hp,
                bearing: 0.,
                driver: Driver::default(),
                duty: Duty::Hold,
                age: 0.,
                cool: 1.5,
                looks: 0.,
                rounds: 0,
                mark: None,
                aim: car.point([0., 2.4, -40.]),
                since: now,
                empty: None,
                out: false,
                abandoned: None,
                handoff: 0.,
            });
            self.clear_way(run, &car, side);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::conquest::tests::{begun, change, quiet};
    use crate::events::Held;
    use crate::ordnance::PANTHER;
    use crate::support::Flight;

    #[test]
    fn a_called_vehicle_comes_down_clear_of_one_an_army_has_in_the_air() {
        let mut run = begun();
        let hull =
            |run: &Run, [x, z]: [f64; 2], yaw| Vehicle::new(0, Frame::Panther, None, [x, run.floor(x, z), z], yaw);
        let spot = run.level_ground(Arms::Roof, 24.).expect("room for one");
        let yaw = run.player.yaw + 1.;
        let fall = Fall { arms: Frame::Panther.standard(), side: Side::Ours, spot, yaw, at: run.t };
        change(&mut run, |fight, _| fight.armour.falls.push(fall));
        let beside = run.level_ground(Arms::Roof, 24.).expect("room beside it");
        assert!(!hull(&run, beside, run.player.yaw).crowds(&hull(&run, spot, yaw)), "{beside:?} by {spot:?}");
    }

    #[test]
    fn an_army_gives_back_a_call_that_would_come_down_into_a_commanders() {
        let mut run = begun();
        let ([x, z], yaw) = (run.level_ground(Arms::Roof, 24.).expect("room for one"), run.player.yaw);
        let fall = Fall { arms: Frame::Panther.standard(), side: Side::Ours, spot: [x, z], yaw, at: run.t };
        assert!(fall.clear(&run) && fall.departure(&run));
        // A tick after the army's, so that it is still in the air as that one lands.
        change(&mut run, |fight, _| fight.armour.falls.push(fall));
        quiet(&mut run, 0.1, Held::default());
        run.drop_vehicle(Arms::Roof, &Flight { slot: PANTHER, age: 0., x, z, yaw });
        quiet(&mut run, LANDS + 0.2, Held::default());
        let landed: Vec<_> = run.vehicles.iter().map(|car| car.fielded).collect();
        assert_eq!(landed, [false], "the commander's alone comes down");
    }

    #[test]
    fn reserve_waits_for_a_secure_post_then_uses_the_other_garrison() {
        change(&mut begun(), |fight, run| {
            let side = Side::Theirs;
            let home = fight.posts.len() - 1;
            for post in &mut fight.posts {
                post.holder = Some(Side::Ours);
            }
            for frame in [Frame::Meerkat, Frame::Panther, Frame::Mastiff] {
                assert!(!fight.dispatch(run, frame, side, home, None));
            }
            fight.posts[home - 1].holder = Some(side);
            fight.posts[home - 1].near[0] = 1.;
            assert!(!fight.dispatch(run, Frame::Mastiff, side, home, None));
            fight.posts[home - 1].near[0] = 0.;
            assert!(fight.dispatch(run, Frame::Mastiff, side, home, None));
            let fall = fight.armour.falls[0];
            assert!(apart(fall.spot, fight.posts[home - 1].at) <= 32.1);
            assert!(fall.departure(run));
        });
    }
}
