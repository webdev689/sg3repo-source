//! A Panther can take one reserve section or a load of supplies. A destroyed carrier loses its actual
//! passengers, and a blocked dismount retries instead of placing anyone under a moving hull.
use super::*;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Cargo {
    id: u32,
    post: usize,
    riders: Option<(usize, u32)>,
    until: f64,
    unload: Option<f64>,
}

fn carrier(car: &Vehicle, side: Side) -> bool {
    car.fielded
        && car.hostile == (side == Side::Theirs)
        && car.alive()
        && car.hp > 0.
        && car.frame == Frame::Panther
        && (car.racked() || car.rounds()[0] > 0)
}

impl Conquest {
    pub(in crate::conquest) fn delivery_to(&self, id: u32) -> Option<usize> {
        self.combined.cargo.iter().flatten().find(|item| item.id == id).map(|item| item.post)
    }

    pub(in crate::conquest) fn embarked(&self, side: Side) -> u32 {
        self.combined.cargo[side as usize].and_then(|item| item.riders).map_or(0, |(_, count)| count)
    }

    /// Fill seats only at a secure pick-up point and only when an advance is actually needed.
    pub(in crate::conquest) fn embark(&mut self, run: &mut Run, side: Side, section: usize, count: u32) -> u32 {
        let index = side as usize;
        if !self.theater.enabled
            || self.won.is_some()
            || self.combined.cargo[index].is_some()
            || count == 0
            || self.t < self.combined.transport_after[index]
        {
            return 0;
        }
        let truck = run
            .vehicles
            .iter()
            .find(|car| {
                carrier(car, side)
                    && !self.deserted(car.id)
                    && !run.riders().any(|(_, id, _)| id == car.id)
                    && !run.gunners().into_iter().any(|(_, gunner)| gunner.car == car.id)
                    && self
                        .posts
                        .iter()
                        .enumerate()
                        .any(|(i, post)| self.clear_post(side, i) && apart(post.at, [car.x, car.z]) < 38.)
            })
            .copied();
        let (id, post) = if let Some(car) = truck {
            let Some(post) = self.front_post(side, [car.x, car.z], false) else { return 0 };
            (car.id, post)
        } else {
            // The first relief section can request a lift from its garrison. This never duplicates
            // a live or incoming escort, or bypasses an established motor pool's replacement clock.
            if count < 2
                || self.t < 18.
                || self.combined.transport_after[index] > 0.
                || !self.panther_room(run, side)
                || self.controls(side, 2)
            {
                return 0;
            }
            let Some(home) = (0..self.posts.len()).find(|&i| self.clear_post(side, i)) else { return 0 };
            let Some(post) = self.front_post(side, self.posts[home].at, false) else { return 0 };
            if !self.freight_drop(run, side, home, false) {
                return 0;
            }
            (0, post)
        };
        self.combined.cargo[index] =
            Some(Cargo { id, post, riders: Some((section, count)), until: self.t + 26., unload: None });
        self.combined.transport_after[index] = self.t + 28.;
        count
    }

    /// Supplies go to friendly front-line positions in preference to neutral ones. No load can be
    /// scored by dropping it at its own dispatch post.
    fn front_post(&self, side: Side, here: Point, supplies: bool) -> Option<usize> {
        self.posts
            .iter()
            .enumerate()
            .filter_map(|(index, post)| {
                let far = apart(here, post.at);
                if far < 39. || !supplies && self.clear_post(side, index) {
                    return None;
                }
                let risk = match post.holder {
                    Some(owner) if owner == side => -70.,
                    None => 0.,
                    _ if supplies => 80.,
                    _ => 0.,
                };
                Some((index, far + risk))
            })
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map(|(index, _)| index)
    }

    pub(in crate::conquest) fn freight(&mut self, run: &mut Run) {
        let last = self.theater.event == 7 && self.combined.convoy_serial != self.theater.serial;
        if last {
            self.combined.convoy_serial = self.theater.serial;
            self.combined.convoy_after[0] = self.t;
        }
        for side in Side::BOTH {
            let index = side as usize;
            if let Some(mut load) = self.combined.cargo[index] {
                let keep = self.carry(run, side, &mut load);
                self.combined.cargo[index] = keep.then_some(load);
                continue;
            }
            let depot = self.controls(side, 6);
            let first = (if depot { 22. } else { 30. }) + 10. * index as f64;
            if !(last && side == Side::Ours) && self.t < max(first, self.combined.convoy_after[index]) {
                continue;
            }
            self.combined.convoy_after[index] = self.t + 4.;
            let source = self.posts.iter().enumerate().find(|(i, _)| self.clear_post(side, *i));
            let Some((home, point)) = source else { continue };
            let truck = run
                .vehicles
                .iter()
                .filter(|car| {
                    carrier(car, side)
                        && car.rounds()[0] > 0
                        && !self.deserted(car.id)
                        && !run.riders().any(|(_, id, _)| id == car.id)
                        && !run.gunners().into_iter().any(|(_, gunner)| gunner.car == car.id)
                        && self
                            .posts
                            .iter()
                            .enumerate()
                            .any(|(i, post)| self.clear_post(side, i) && apart(post.at, [car.x, car.z]) < 36.)
                })
                .min_by_key(|car| !car.racked())
                .copied();
            let from = truck.map_or(point.at, |car| [car.x, car.z]);
            let Some(post) = self.front_post(side, from, true) else { continue };
            let id = match truck {
                Some(car) => car.id,
                None if self.freight_drop(run, side, home, true) => 0,
                _ => continue,
            };
            self.combined.cargo[index] = Some(Cargo { id, post, riders: None, until: self.t + 68., unload: None });
            self.combined.convoy_after[index] = self.t + if depot { 71. } else { 105. };
        }
    }

    pub(in crate::conquest) fn assign_freight(&mut self, side: Side, id: Option<u32>) {
        let index = side as usize;
        if let Some(load) = &mut self.combined.cargo[index]
            && load.id == 0
        {
            if let Some(id) = id {
                load.id = id;
            } else {
                self.combined.cargo[index] = None;
                self.combined.convoy_after[index] = self.t + 4.;
            }
        }
    }

    fn carry(&mut self, run: &mut Run, side: Side, load: &mut Cargo) -> bool {
        let index = side as usize;
        // Another Panther already at the front cannot acquire a load while the drop is airborne.
        if load.id == 0 {
            return self.t < load.until;
        }
        let Some(car) = run.vehicle(load.id).copied().filter(|car| car.alive() && car.hp > 0.) else {
            let lost = self.embarked(side);
            let army = &mut self.armies[index];
            army.strength = max(0., army.strength - f64::from(lost));
            return false;
        };
        let here = [car.x, car.z];
        let post = &self.posts[load.post];
        let far = apart(here, post.at);
        let dry = car.rounds()[0] == 0 && (!car.racked() || load.riders.is_none());
        if let Some((section, count)) = load.riders {
            let danger = self.around(run, side.other(), here, 20.) > 0.;
            if far <= 20. || danger || dry || self.t >= load.until || car.hp < 0.55 * car.full {
                if load.unload.is_some_and(|time| self.t < time) {
                    return true;
                }
                let left = count - self.muster(run, side, section, here, count, false);
                if left == 0 {
                    return false;
                }
                load.riders = Some((section, left));
                load.unload = Some(self.t + 0.4);
            }
            return true;
        }
        if dry || self.t >= load.until {
            return false;
        }
        if far > 20.
            || car.motion.speed.abs() > 1.5
            || !self.clear_post(side, load.post)
            || car.struck.is_some_and(|when| run.t - when < 1.)
        {
            load.unload = None;
            return true;
        }
        let finishes = *load.unload.get_or_insert(self.t + 2.5);
        if self.t < finishes {
            return true;
        }
        // A successful unload consumes one crate. A delay, interruption or passenger trip costs nothing.
        if car.racked()
            && let Some(truck) = run.car(car.id)
        {
            truck.turret.spent += 1;
        }
        self.supply(side, 5.);
        self.combined.deliveries[index] += 1;
        run.sound_at("supply", car.x, car.z);
        run.burst([car.x, car.y + 1., car.z], "#c9e2ab", 12, 3.);
        if side == Side::Ours {
            let restock = |run: &mut Run| {
                if !run.fallen() && run.near(car.x, car.z) < 30. {
                    run.stock_up();
                }
            };
            restock(run);
            run.others_too(restock);
        }
        false
    }

    pub(super) fn write_freight(&self, out: &mut Writer<'_>, run: &Run) {
        for side in Side::BOTH {
            let Some(load) = self.combined.cargo[side as usize] else { continue };
            let Some(car) = run.vehicle(load.id) else { continue };
            Asset {
                kind: if load.riders.is_some() { "transport" } else { "convoy" },
                side,
                id: car.id,
                at: [car.x, car.y, car.z],
                target: floor(run, self.posts[load.post].at),
                yaw: car.yaw,
                hp: car.hp / car.full,
                action: if load.unload.is_some() { 4 } else { 0 },
                eta: load.unload.unwrap_or(load.until) - self.t,
            }
            .write(out);
        }
    }
}
