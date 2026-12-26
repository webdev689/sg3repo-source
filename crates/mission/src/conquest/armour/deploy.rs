//! Choosing and rechecking clear ground for a field vehicle, including on maps without a continuous road.

use super::{AGAIN, CLEAR, Crew, Driver, Duty, END, FIRST, Fall, Frame, HALF, LANDS, POOL, Roam, Side, Vehicle, apart};
use crate::conquest::Conquest;
use crate::run::Run;
use crate::vehicle::arms::Arms;
use crate::vehicle::crash::Ground;
use core::f64::consts::TAU;

impl Fall {
    fn car(self, run: &Run) -> Vehicle {
        let [x, z] = self.spot;
        let arms = match self.frame {
            Frame::Panther => Arms::Roof,
            Frame::Meerkat => Arms::Cannon,
            Frame::Mastiff => Arms::Machine,
        };
        let mut car = Vehicle::new(0, self.frame, None, [x, run.floor(x, z), z], self.yaw);
        car.roam = Some(Roam::new(arms, 0));
        car
    }

    /// A parked hull can fit nose-first in a bay too short to turn in. Require departure room
    /// along its actual initial heading before dispatch. Steering takes over after touchdown.
    pub(super) fn departure(self, run: &Run) -> bool {
        let Some(land) = run.land.as_deref() else {
            return false;
        };
        let [x, z] = self.spot;
        let [half, _, long] = self.frame.size();
        let distance = 10. + long;
        let exit = [x + distance * libm::sin(self.yaw), z - distance * libm::cos(self.yaw)];
        land.straight(self.spot, exit, half + 0.6)
            && (1..=5).all(|i| {
                let along = f64::from(i) / 5.;
                let at = [x + (exit[0] - x) * along, z + (exit[1] - z) * along];
                super::pilot::driveable(run, land, at, half + 0.85)
            })
    }

    pub(super) fn clear(self, run: &Run) -> bool {
        let Some(land) = run.land.as_deref() else { return false };
        let [x, z] = self.spot;
        let half = self.frame.size()[0];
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
            // A side gets only one Panther even if the motor pool opens while its home drop is blocked.
            if self.level >= 2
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
            // Send the walker to protect the exposed approach. On lower difficulties wait until the
            // first contact costs lives. A blocked beacon cannot hold the rest of the reserve in the air.
            let called = self.t >= 18. + 3. * index as f64
                && (self.level >= 2 || (self.armies[index].worn(0.93) && self.soldiers(run, side).next().is_some()));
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
                // A partial corridor may start at a neutral or enemy flag. Only use its apron if it serves home.
                let along = self.armour.lane.as_ref().and_then(|lane| {
                    let end = if side == Side::Ours { 0. } else { lane.long() };
                    (apart(lane.at(end), self.posts[home].at) <= POOL).then_some(end + END * side.way())
                });
                self.armour.tanks[index] = self.dispatch(run, Frame::Meerkat, side, home, along);
                self.armour.retry[index] = run.t + 1.;
            }
        }
        let Some(mut pool) = self.armour.pool else { return };
        let holder = self.posts[pool.post].holder;
        if holder != pool.side {
            (pool.side, pool.wait) = (holder, FIRST);
        }
        if let Some(side) = pool.side.filter(|side| self.armies[*side as usize].strength > 0.) {
            pool.wait = if self.has_panther(run, side) { AGAIN } else { pool.wait - dt };
            if pool.wait <= 0. && !self.deploy_near(run, Frame::Panther, side, pool.post, pool.along, false) {
                pool.wait = 1.;
            }
        }
        self.armour.pool = Some(pool);
    }

    fn has_panther(&self, run: &Run, side: Side) -> bool {
        self.armour.crews.iter().any(|crew| {
            crew.side == side && run.vehicle(crew.id).is_some_and(|car| car.alive() && car.frame == Frame::Panther)
        }) || self.armour.falls.iter().any(|fall| fall.side == side && fall.frame == Frame::Panther)
    }

    /// Prefer a garrison with a short, level approach to the front. The home apron wins close
    /// calls for wheeled and tracked reserves. A motor pool always dispatches locally.
    fn dispatch(&mut self, run: &mut Run, frame: Frame, side: Side, home: usize, along: Option<f64>) -> bool {
        let Some(land) = run.land.as_deref() else { return false };
        let mut pads = alloc::vec::Vec::new();
        for (index, post) in self.posts.iter().enumerate() {
            if !self.secure(side, index) {
                continue;
            }
            let [x, z] = post.at;
            let mut cost = f64::INFINITY;
            for (i, target) in self.posts.iter().enumerate() {
                if self.secure(side, i) {
                    continue;
                }
                let [tx, tz] = target.at;
                let distance = apart(post.at, target.at);
                let way = crate::maths::min(land.by_road(&self.roads[i], post.at), distance * 1.65);
                let climb = (run.soil(x, z) - run.soil(tx, tz)).abs();
                cost = crate::maths::min(cost, way + climb * 2.);
            }
            if index == home && frame != Frame::Mastiff {
                cost -= 42.;
            }
            pads.push((cost, index));
        }
        pads.sort_unstable_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
        pads.into_iter()
            .any(|(_, index)| self.deploy_near(run, frame, side, index, if index == home { along } else { None }, true))
    }

    fn secure(&self, side: Side, post: usize) -> bool {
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
                if self.posts.iter().enumerate().any(|(i, post)| post.at != home && self.secure(side, i)) {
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
            let distance = (if frame == Frame::Panther { 95. } else { 70. }) + f64::from(n) * 10.;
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
                let fall = Fall { frame, side, spot, yaw: angle, at: run.t };
                if fall.clear(run) && fall.departure(run) && self.available(run, fall) {
                    return Some(fall);
                }
            }
        }
        None
    }

    fn available(&self, run: &Run, fall: Fall) -> bool {
        let near = CLEAR[usize::from(fall.frame == Frame::Meerkat)];
        run.vacant(if fall.side == Side::Theirs { 27. } else { 5. }, |x, z| apart([x, z], fall.spot))
            && self.incoming_hull(fall.side, &fall.car(run)).is_none()
            && run.vehicles.iter().all(|car| apart([car.x, car.z], fall.spot) > near)
            && self.armour.falls.iter().all(|other| apart(other.spot, fall.spot) > near)
    }

    /// Try the surveyed apron first, then a fan of alternatives around the post, facing the opposing end.
    fn deploy_near(
        &mut self,
        run: &mut Run,
        frame: Frame,
        side: Side,
        post: usize,
        along: Option<f64>,
        reserve: bool,
    ) -> bool {
        if !self.secure(side, post) {
            return false;
        }
        let fits = |fall: &Fall| self.available(run, *fall) && fall.clear(run) && fall.departure(run);
        let preferred = self.armour.lane.as_ref().zip(along).map(|(lane, along)| Fall {
            frame,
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
            .filter(|(i, _)| !self.secure(side, *i))
            .map(|(_, post)| post.at)
            .min_by(|a, b| apart([x, z], *a).total_cmp(&apart([x, z], *b)))
            .unwrap_or(self.posts[self.posts.len() / 2].at);
        let yaw = libm::atan2(end[0] - x, z - end[1]);
        let around = (0..64).map(|n| {
            let wing = if frame == Frame::Mastiff { 0.92 } else { 0. };
            let turn = yaw + wing + f64::from(n % 16) * TAU / 16.;
            let far = 11. + f64::from(n / 16) * 7.;
            let spot = [x + far * libm::sin(turn), z - far * libm::cos(turn)];
            Fall { frame, side, spot, yaw, at: run.t }
        });
        let forward = if reserve { self.forward_pad(run, frame, side, [x, z], end) } else { None };
        let Some(fall) = forward.or_else(|| preferred.into_iter().chain(around).find(fits)) else {
            return false;
        };
        run.sound_at("dropCall", fall.spot[0], fall.spot[1]);
        self.armour.falls.push(fall);
        true
    }

    pub(super) fn land_vehicles(&mut self, run: &mut Run) {
        let now = run.t;
        while let Some(at) = self.armour.falls.iter().position(|fall| now - fall.at >= LANDS) {
            let fall = self.armour.falls.remove(at);
            let Fall { frame, side, spot: [x, z], .. } = fall;
            // Another driver may have crossed the beacon during its descent. Give the army its call back.
            if !fall.clear(run)
                || !fall.departure(run)
                || self.incoming_hull(side, &fall.car(run)).is_some()
                || !run.vacant(4.5, |px, pz| apart([px, pz], [x, z]))
            {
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
            });
            self.clear_way(run, &car, side);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::conquest::lane::Lane;
    use crate::conquest::tests::{begun, change};

    #[test]
    fn a_partial_vehicle_lane_cannot_drop_reserves_at_a_distant_flag() {
        change(&mut begun(), |fight, run| {
            let side = Side::Ours;
            let home = fight.posts[0].at;
            let frame = Frame::Meerkat;
            let lane = Lane::new(&[[0., -300.], [0., -200.]]).expect("a partial lane");
            let pad = Fall { frame, side, spot: lane.at(END), yaw: lane.heading(END, 1.), at: run.t };
            assert!(pad.clear(run) && pad.departure(run) && fight.available(run, pad));
            assert!(apart(pad.spot, home) > 400.);
            fight.armour.lane = Some(lane);
            fight.armies[side as usize].strength *= 0.49;
            fight.armour.walkers = [true; 2];
            fight.send_vehicles(run, 1. / 60.);
            let drop = fight.armour.falls.iter().find(|fall| fall.frame == frame).expect("a reserve tank");
            assert!(apart(drop.spot, home) <= 32.1);
        });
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
