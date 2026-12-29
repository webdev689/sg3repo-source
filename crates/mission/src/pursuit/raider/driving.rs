//! Raiders join on side roads, pass on the shoulder or follow the high tank cut. All share the
//! Panther and Meerkat controls of the driving model, including grip loss on soft ground.

use super::{Duty, KNOCK, KNOCKED, Pursuit, REST, RUNNING_GEAR, Raider};
use crate::maths::{clamp, ease, max, mix};
use crate::run::Run;
use crate::vehicle::drive::Controls;
use crate::vehicle::road::{Road, distance, lookahead, shoulder};
use crate::vehicle::{Contact, Frame, Vehicle};

impl Raider {
    fn top(&self) -> f64 {
        if self.frame == Frame::Panther { 24.15 } else { 11.2 }
    }

    /// The interceptors arrive at speed, already in top gear. From here the driveline does the work.
    pub(in crate::pursuit) fn joining(car: &mut Vehicle, lane: f64, spur: Option<f64>) -> Self {
        let mut raider = Self::new(car.id, car.frame, lane);
        raider.spur = spur;
        car.motion.speed = raider.top();
        car.motion.gear = 4;
        car.motion.throttle = 1.;
        car.motion.rpm = 1.;
        raider
    }

    /// A low hit to the outer tread removes grip on that side. Enough hits to one side lock
    /// the wheel, cut power and send the car across the track before it comes to rest.
    pub(in crate::pursuit) fn tyre_hit(&mut self, car: &mut Vehicle, contact: Contact, loss: f64) -> bool {
        if self.frame != Frame::Panther || contact.high >= RUNNING_GEAR || self.wheel != 0. {
            return false;
        }
        let side = car.hit_from[0];
        if !car.front_tyre() {
            return false;
        }
        let wear = &mut self.tyres[usize::from(side > 0.)];
        *wear += loss;
        if *wear < 48. {
            return false;
        }
        self.wheel = if side < 0. { -1. } else { 1. };
        self.turn(Duty::Hold);
        car.running = false;
        car.shove(-1.8, -self.wheel * 3.2);
        car.motion.yaw_rate = 1.8 * self.wheel;
        true
    }

    /// Lane offset, usable width and target gap. Follow the junction in world space even
    /// when a car slips, slows or enters a little late.
    fn line(&mut self, road: Road, car: &Vehicle, ride: &Vehicle, time: f64) -> [f64; 3] {
        let across = ride.x - road.x(ride.z);
        let gap = car.z - ride.z;
        let side = if self.lane < 0. { -1. } else { 1. };
        let edge = road.half - 1.2;
        if self.frame == Frame::Meerkat {
            let ridge = if self.lane != 0. { road.ridge(lookahead(car)) } else { 0. };
            return [ridge, max(edge, ridge.abs() + 1.), self.back];
        }
        if self.duty == Duty::Ram {
            let pull = if gap.abs() < 2.4 && self.age > 0.8 { 1.5 } else { 3.7 };
            return [across + side * pull, edge + 1., 0.4];
        }
        if let Some(center) = self.spur {
            let progress = distance(car.z) - center;
            // Hold the shoulder across the ford. Rejoining on the bank before passing
            // strands the inside car at the rear quarter and cuts off the lane.
            let pass = if center == 1762. { 212. } else { 175. };
            let fall = ease((progress - pass) / 65.);
            let lane = side * mix(shoulder(lookahead(car), center), 3.7, fall);
            if progress >= pass + 65. {
                self.lane = lane;
                self.spur = None;
            }
            return [lane, max(edge, lane.abs()), mix(-7., self.back, fall)];
        }
        // Tighten behind a target across the turn, then take the outside line to fire.
        let turn = clamp(ride.motion.yaw_rate * 2.2, -1., 1.);
        let weave = 1.05 * libm::sin(time * 0.62 + f64::from(self.id));
        let lane = self.lane + weave - 1.8 * turn + 0.25 * across;
        [lane, edge, self.back]
    }

    fn follow<'a>(
        &mut self,
        car: &mut Vehicle,
        ride: &Vehicle,
        road: Road,
        others: impl Iterator<Item = &'a Vehicle>,
        time: f64,
        dt: f64,
    ) {
        let gap = car.z - ride.z;
        let [wanted, edge, back] = self.line(road, car, ride, time);
        let [lane, eases] = way_round(others, road, car, wanted, edge);
        // Stay on the power until close enough to match the crew's speed. Never move the
        // chassis independently of its wheels, even on a long approach.
        let top = self.top();
        let gains = (gap - back) * if self.duty == Duty::Ram { 1.4 } else { 0.55 };
        let speed = clamp(ride.motion.speed + max(-7., gains) - eases, 2., top);
        let controls = road.follow(car, clamp(lane, -edge, edge), speed, top);
        car.pursue(controls, road, dt);
    }
}

/// The lane nearest the one wanted that passes whatever stands or drives in it. A wreck is seen from far enough off to
/// steer round at speed. The metres a second to ease off by come with it, for whoever is on another's bumper.
fn way_round<'a>(
    others: impl Iterator<Item = &'a Vehicle>,
    road: Road,
    me: &Vehicle,
    wanted: f64,
    edge: f64,
) -> [f64; 2] {
    let (x, z, wide) = (me.x, me.z, me.frame.size()[0]);
    let (mut lane, mut eases) = (wanted, 0.);
    for car in others {
        let apart = wide + car.frame.size()[0] + 0.4;
        let (ahead, theirs) = (z - car.z, car.x - road.x(car.z));
        if car.alive() && (0.5..7.5).contains(&ahead) && (x - road.x(z) - theirs).abs() < apart {
            eases = 5.;
        }
        let sight = if car.alive() { 8. } else { 36. };
        if !(-3.5..sight).contains(&ahead) || (theirs - lane).abs() >= apart {
            continue;
        }
        let side = if x - road.x(z) < theirs { -1. } else { 1. };
        lane = theirs + side * apart;
        if lane.abs() > edge {
            lane = theirs - side * apart;
        }
    }
    [lane, eases]
}

impl Run {
    pub(super) fn give_chase(&mut self, chase: &mut Pursuit, raider: &mut Raider, dt: f64) {
        let road = chase.road;
        let Some(ride) = self.vehicle(chase.ride).copied() else { return };
        let time = self.t;
        let Some(index) = self.vehicles.iter().position(|car| car.id == raider.id) else { return };
        let mut car = self.vehicles[index];
        if !car.alive() {
            Self::roll_out(&mut self.vehicles[index], road, dt);
            return;
        }
        let others = self.vehicles.iter().filter(|other| other.id != self.vehicles[index].id && other.id != chase.ride);
        let ramming = raider.duty == Duty::Ram;
        if raider.wheel != 0. {
            car.motion.yaw_rate = raider.wheel * 1.88;
            car.pursue(Controls { throttle: 0., steer: raider.wheel, brake: true }, road, dt);
        } else if car.running {
            raider.follow(&mut car, &ride, road, others.clone(), time, dt);
        } else {
            return;
        }
        // Hulls scrape past each other: none goes through one.
        let touches = car.way_out(&ride).is_some();
        for _ in 0..3 {
            let mut clear = true;
            for other in others.clone().chain([&ride]) {
                if let Some([x, z]) = car.way_out(other) {
                    (car.x, car.z) = (car.x + x, car.z + z);
                    clear = false;
                }
            }
            if clear {
                break;
            }
        }
        if ramming && touches {
            let push = if ride.local(car.x, car.z)[0] < 0. { -1. } else { 1. };
            car.shove(-1.5, push * 5.2);
            car.hp = max(1., car.hp - KNOCKED);
            car.struck = Some(time);
            let from = [car.x, car.z];
            if let Some(mine) = self.car(chase.ride) {
                mine.shove(-0.8, -push * 4.4);
            }
            self.enemy_sound("ram", from[0], from[1]);
            self.shake = max(self.shake, 0.4);
            self.burst([from[0], ride.y + 0.8, from[1]], "#ffb45a", 14, 5.);
            self.batter(chase, from, KNOCK);
            raider.turn(Duty::Hold);
            raider.cool = REST;
        }
        self.vehicles[index] = car;
    }
}
