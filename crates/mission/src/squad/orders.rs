//! A normal order goes to a soldier or the whole squad. Aim at a parked call and Regroup to assign a driver.
use super::{HEARS, Mate, Order, POINTED, apart};
use crate::Command;
use crate::conquest::Escort;
use crate::run::Run;
use crate::vehicle::turret::way;
use alloc::boxed::Box;

impl Run {
    /// The one squadmate the player looks straight at, whom an order is then for alone.
    pub(super) fn pointed(&self) -> Option<u32> {
        let me = &self.player;
        let off = |mate: &Mate| {
            let bearing = libm::atan2(mate.body.x - me.x, me.z - mate.body.z);
            crate::maths::angle(bearing - me.yaw).abs()
        };
        let squad = self.squad.as_ref()?;
        let near = |mate: &&Mate| {
            let there = mate.up() && mate.seat.is_none() && squad.obeys(self.seat, mate);
            there && apart(mate.at(), [me.x, me.z]) < HEARS && off(mate) < POINTED
        };
        squad.mates.iter().filter(near).min_by(|a, b| off(a).total_cmp(&off(b))).map(|mate| mate.slot)
    }

    /// One of the four orders, to whoever the player looks at or else to all of them. True where it was one.
    pub(crate) fn squad_command(&mut self, command: Command) -> bool {
        let orders = [Command::Follow, Command::HoldPosition, Command::Regroup, Command::Revive];
        if !orders.contains(&command) {
            return false;
        }
        if command == Command::Regroup && self.assign_driver() {
            return true;
        }
        let pointed = self.pointed();
        self.with_squad(|squad, run| {
            if squad.down.is_some() {
                return;
            }
            if command == Command::Revive {
                return squad.send_help(run, pointed);
            }
            let t = run.t;
            let mut first = None;
            for at in 0..squad.mates.len() {
                if !squad.mates[at].up() || !squad.obeys(run.seat, &squad.mates[at]) {
                    continue;
                }
                let mate = &mut squad.mates[at];
                if pointed.is_some_and(|slot| slot != mate.slot) {
                    continue;
                }
                mate.order = match command {
                    Command::HoldPosition => Order::Hold([mate.body.x, mate.body.motion.height, mate.body.z]),
                    Command::Regroup => Order::Regroup,
                    _ => Order::Follow,
                };
                // Another order calls them off whoever they were going to.
                mate.errand = None;
                mate.escort = None;
                mate.mind.forget();
                first.get_or_insert((mate.slot, mate.order.name()));
            }
            if let Some((slot, what)) = first {
                squad.say(t, slot, what);
                run.sound("comm");
            }
        });
        true
    }

    /// Use the actual sightline, including intervening walls and other vehicles. Never requisition a
    /// field crew's hull, another commander's call, an occupied vehicle or a moving vehicle.
    fn assign_driver(&mut self) -> bool {
        if self.aim < 0.5 || self.gunner.is_some() {
            return false;
        }
        let me = &self.player;
        let (eye, ray) = ([me.x, me.y, me.z], way(me.yaw, me.pitch));
        let Some((far, id)) = self.first_hull(None, eye, ray, 8.) else { return false };
        let Some(car) = self.vehicle(id).copied() else { return false };
        if !car.intact()
            || car.fielded
            || car.hostile
            || !car.running
            || self.left_behind(&car)
            || !car.roam.is_some_and(|gear| gear.by == self.seat && gear.settled(&car, 0.5))
            || !car.boarding_path(self, me)
            || self.met(eye, ray, far).is_some()
            || self.gunners().iter().any(|(_, seat)| seat.car == id)
            || self.riders().any(|(_, car, _)| car == id)
        {
            return false;
        }
        let Some(squad) = &mut self.squad else { return false };
        if squad.mates.iter().any(|mate| mate.escort.as_ref().is_some_and(|order| order.id() == id)) {
            self.advise("Driver already on the way");
            return true;
        }
        let available = |mate: &Mate| {
            squad.obeys(self.seat, mate)
                && mate.free_to_ride()
                && mate.seat.is_none()
                && mate.escort.is_none()
                && !squad.busy(mate.slot)
                && !squad.carries(mate.slot)
                && apart(mate.at(), [me.x, me.z]) <= HEARS
        };
        let near = |mate: &Mate| car.gap(mate.body.x, mate.body.z);
        let nearest = squad
            .mates
            .iter()
            .enumerate()
            .filter(|(_, mate)| available(mate))
            .min_by(|(_, a), (_, b)| near(a).total_cmp(&near(b)));
        let Some((at, _)) = nearest else {
            self.advise("No free squadmate nearby");
            return true;
        };
        let mate = &mut squad.mates[at];
        mate.escort = Some(Box::new(Escort::new(&car, self.t)));
        mate.order = Order::Follow;
        mate.mind.forget();
        self.sound("comm");
        self.advise("Driver assigned. Order Follow to dismount.");
        true
    }
}
