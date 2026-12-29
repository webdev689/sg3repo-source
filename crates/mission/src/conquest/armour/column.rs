//! The forward reserve adds a second pair of light hulls. Both the motor pool and logistics count
//! landings against capacity. Reserve losses cannot be replaced indefinitely.
use super::*;
use crate::vehicle::seats::Chair;

#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct Column {
    /// Extra light vehicles landed, by army then frame. The first escort and the pool have their own clocks.
    pub(super) issued: [[u8; 2]; 2],
    pub(super) seed: u32,
    pub(super) landed: [[u32; 3]; 2],
    next: [f64; 2],
    reserves: [Option<Fall>; 2],
    /// One pending freight drop per army, identified by its actual surveyed beacon.
    beacons: [Option<[f64; 2]>; 2],
}

impl Conquest {
    pub(in crate::conquest) fn panther_room(&self, run: &Run, side: Side) -> bool {
        if !self.theater.enabled {
            return !self.has_panther(run, side);
        }
        let extra = self.theater.variant == 5 || self.controls(side, 2);
        self.in_column(run, side, Frame::Panther) < if extra { 3 } else { 2 }
    }

    fn in_column(&self, run: &Run, side: Side, frame: Frame) -> usize {
        let field = run.vehicles.iter().filter(|car| {
            car.frame == frame && car.fielded && car.hostile == (side == Side::Theirs) && car.alive() && car.hp > 0.
        });
        field.count() + self.armour.falls.iter().filter(|fall| fall.side == side && fall.arms.frame() == frame).count()
    }

    /// Do not compete for the same landing slot with the opening escort, a reserve or a delivery.
    pub(super) fn reinforce_column(&mut self, run: &mut Run, side: Side, home: usize) {
        let index = side as usize;
        let wave = &self.armour.column;
        let late = self.t - 3. * index as f64;
        if late < 25. || run.t < wave.next[index] || self.armour.falls.iter().any(|fall| fall.side == side) {
            return;
        }
        let walker = self.level > 0 || side == Side::Ours;
        let limit = if self.theater.variant == 5 { 3 } else { 2 };
        let [escorts, walkers] = wave.issued[index];
        let frame = if walker && late >= 46. && walkers < limit && self.in_column(run, side, Frame::Mastiff) < 2 {
            Frame::Mastiff
        } else if escorts < limit && self.panther_room(run, side) {
            Frame::Panther
        } else {
            self.armour.column.next[index] = run.t + 2.;
            return;
        };
        let sent = self.dispatch(run, frame, side, home, None);
        if sent {
            self.armour.column.reserves[index] = self.armour.falls.last().copied();
        }
        self.armour.column.next[index] = run.t + if sent { if self.controls(side, 2) { 14. } else { 21. } } else { 2. };
    }

    pub(in crate::conquest) fn freight_drop(&mut self, run: &mut Run, side: Side, home: usize, supplies: bool) -> bool {
        if !self.panther_room(run, side) || !self.deploy_near(run, Frame::Panther, side, home, None, false) {
            return false;
        }
        let Some(fall) = self.armour.falls.last_mut() else { return false };
        fall.arms = if supplies { crate::vehicle::arms::Arms::Rack } else { Frame::Panther.standard() };
        self.armour.column.beacons[side as usize] = Some(fall.spot);
        true
    }

    /// Resolve only the order that requested this drop. A blocked reserve costs no hull and
    /// cannot reopen the first walker or reset an unrelated motor pool.
    pub(super) fn resolve_column(&mut self, fall: Fall, id: Option<u32>, now: f64) -> bool {
        let index = fall.side as usize;
        let wave = &mut self.armour.column;
        if wave.reserves[index] == Some(fall) {
            wave.reserves[index] = None;
            if id.is_some() {
                wave.issued[index][usize::from(fall.arms.frame() == Frame::Mastiff)] += 1;
            } else {
                wave.next[index] = now + 2.;
            }
            return true;
        }
        let pending = &mut wave.beacons[index];
        if fall.arms.frame() == Frame::Panther && *pending == Some(fall.spot) {
            *pending = None;
            self.assign_freight(fall.side, id);
            return true;
        }
        false
    }

    /// A critical hit can drive an autonomous Panther crew out. No extra crew can bail out
    /// after a takeover and a vehicle with a live driver, passengers or cargo is never surrendered.
    pub(super) fn relinquish(&mut self, run: &mut Run, crew: &mut Crew, car: &Vehicle, manned: bool) {
        if !self.theater.enabled || self.won.is_some() {
            return;
        }
        if manned {
            crew.handoff = run.t + 4.;
        } else if car.frame == Frame::Panther
            && !crew.out
            && car.hp < 0.22 * car.full
            && crew.hull >= 0.22 * car.full
            && (car.racked() || car.rounds()[0] > 0)
            && self.delivery_to(car.id).is_none()
            && !run.riders().any(|(_, id, _)| id == car.id)
            && !run.gunners().iter().any(|(_, seat)| seat.car == car.id)
        {
            crew.abandoned = Some(run.t);
            crew.mark = None;
            crew.turn(Duty::Hold);
            crew.driver = Driver::default();
        }
        if let Some(since) = crew.abandoned {
            if !crew.out && run.t - since >= GETS_OUT && car.motion.speed.abs() < 2. {
                crew.out = true;
                self.bail_out(run, crew.side, [car.x, car.z], 2);
            }
            if run.t - since > 28.
                && let Some(held) = run.car(car.id)
            {
                held.hp = 0.;
            }
        }
    }

    pub(in crate::conquest) fn deserted(&self, id: u32) -> bool {
        self.theater.enabled && self.armour.crews.iter().any(|crew| crew.id == id && crew.abandoned.is_some())
    }

    pub(super) fn available_to_command(&self, run: &Run, car: &Vehicle) -> bool {
        if !self.theater.enabled {
            return run.could_man(car) && self.can_board(car);
        }
        let mut candidate = *car;
        if candidate.hostile {
            if !self.deserted(car.id) || self.around(run, Side::Theirs, [car.x, car.z], 12.) > 0. {
                return false;
            }
            candidate.hostile = false;
        }
        run.could_man(&candidate)
            && self.can_board(car)
            && car.hp > 0.
            && (car.racked() || car.rounds()[0] > 0)
            && (!car.racked() || self.delivery_to(car.id).is_none())
            && run.exit_from(car, if car.racked() { Chair::Wheel } else { Chair::Gun }, Some(self)).is_some()
            && self.field_clear(run, [car.x, car.z], [run.player.x, run.player.z], run.player.motion.height)
            && self.armour.crews.iter().any(|crew| crew.id == car.id && (crew.abandoned.is_none() || crew.out))
    }

    pub(in crate::conquest) fn commandeer(&mut self, run: &mut Run, id: u32) {
        if !self.theater.enabled && !run.vehicle(id).is_some_and(Vehicle::racked) {
            return run.take_gun(id);
        }
        let Some(car) = run.vehicle(id).copied().filter(|car| self.available_to_command(run, car)) else { return };
        let Some(crew) = self.armour.crews.iter_mut().find(|crew| crew.id == id) else { return };
        if car.hostile {
            let army = &mut self.armies[Side::Theirs as usize];
            army.strength = max(0., army.strength - costs(car.frame));
            if let Some(hull) = run.car(id) {
                hull.hostile = false;
                hull.side = Some(self.colours[Side::Ours as usize]);
            }
            crew.side = Side::Ours;
            run.sound_at("board", car.x, car.z);
        }
        crew.abandoned = None;
        crew.handoff = run.t + 4.;
        crew.mark = None;
        crew.driver = Driver::default();
        if car.racked() {
            // The carrier has a wheel and passenger seats, with no gun station.
            if let Some(hull) = run.car(id) {
                hull.roam = crew.gear.take();
            }
            run.climb_in(id, Chair::Wheel);
        } else {
            run.take_gun(id);
        }
    }

    pub(crate) fn safe_hatch(&self, run: &Run, car: &Vehicle, [x, y, z]: [f64; 3]) -> bool {
        if !self.theater.enabled {
            return true;
        }
        let here = [car.x, car.z];
        self.field_clear(run, here, [x, z], y)
            && self.field_clear(run, here, [(car.x + x) * 0.5, (car.z + z) * 0.5], y)
            && self
                .friends
                .iter()
                .chain(&run.host)
                .all(|foe| foe.hp <= 0. || (foe.lift - y).abs() > 1.5 || apart([foe.x, foe.z], [x, z]) >= 0.7)
    }

    /// Capacity after taking command, including an abandoned Panther on either side.
    fn has_rear_seats(&self, car: &Vehicle) -> bool {
        self.theater.enabled && car.fielded && car.frame == Frame::Panther && self.delivery_to(car.id).is_none()
    }

    pub(crate) fn rear_seats(&self, car: &Vehicle) -> bool {
        self.has_rear_seats(car) && !car.hostile && !self.deserted(car.id)
    }

    pub(crate) fn passenger_stop(&self, car: &Vehicle) -> bool {
        self.rear_seats(car)
            && self
                .armour
                .crews
                .iter()
                .any(|crew| crew.id == car.id && crew.gear.is_some_and(|gear| gear.settled(car, 2.) || gear.tipped()))
    }

    pub(in crate::conquest) fn write_board(&self, run: &Run, out: &mut Writer<'_>) {
        let Some(id) = run.gunner.map(|gunner| gunner.car).or_else(|| self.mount(run)) else { return };
        let Some(car) = run.vehicle(id).filter(|car| car.fielded) else { return };
        let seats = if self.has_rear_seats(car) { 2 } else { 0 };
        let aboard = run.riders().filter(|(_, other, _)| *other == id).count() as u32;
        out.open("board", "{");
        out.whole("id", id);
        out.text("model", car.frame.name());
        out.flag("capture", car.hostile);
        out.whole("seats", seats);
        out.whole("aboard", aboard);
        out.close("}");
    }
}
