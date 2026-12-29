//! Kovac picks a line before the corner. Transfer steering load to the outside tyres under
//! braking, cut in across the apex and take the power back up as soon as the way opens.
use super::{Pursuit, Run, clamp, max, min, mix};
use crate::maths::{angle, ease};
use crate::vehicle::road::{distance, rough, water};

impl Run {
    pub(super) fn drive_on(&mut self, chase: &mut Pursuit, dt: f64) {
        let Some(index) = self.vehicles.iter().position(|car| car.id == chase.ride) else {
            return;
        };
        let ride = &self.vehicles[index];
        let (road, z) = (chase.road, ride.z);
        let metres = distance(z);
        let now = self.t;
        let turn = angle(road.yaw(z - 27.) - road.yaw(z - 4.));
        let apex = angle(road.yaw(z - 9.) - road.yaw(z + 12.));
        let threat = chase
            .raiders
            .iter()
            .filter(|a| a.duty == super::Duty::Warn || a.duty == super::Duty::Ram)
            .filter_map(|a| self.vehicle(a.id))
            .min_by(|a, b| (a.z - z).abs().total_cmp(&(b.z - z).abs()));
        let evasion = threat.map_or(0., |car| {
            let sign = if car.x > road.x(car.z) { -1. } else { 1. };
            sign * if car.z - z < 9. { 2.65 } else { 1.55 }
        });
        let loose = rough(z);
        let dodge = if now - chase.hurt_at < 2.5 { 1.3 } else { 0.5 };
        let wish = clamp(
            3. * apex - 3.8 * turn + evasion + dodge * libm::sin(now * 1.2) + loose * 1.35 * libm::sin(metres / 18.),
            -3.8,
            3.8,
        );
        chase.lane = mix(chase.lane, wish, 1. - libm::exp(-dt * 2.85));
        let corner = clamp(max(turn.abs(), apex.abs()) * 1.65, 0., 1.);
        let pace = if let Some(elapsed) = self.failing_engine_age() {
            let engine = ease((metres - 2320.) / 235.);
            let burst = libm::sin(elapsed * 0.87);
            // The tank has a shorter line on the shelf. As it closes, the patch holds only in bursts.
            mix(15.2, 10.15, engine) + 2.45 * burst - 2.1 * corner
        } else {
            let throttle = ease((metres - 160.) / 95.);
            mix(crate::finale::FAST, 22.8 - 7.8 * corner - 1.6 * loose - 2.7 * water(z), throttle)
        };
        chase.pace = pace;
        let mut controls = road.follow(ride, chase.lane, pace, 24.15);
        controls.brake |= ride.motion.speed > pace + 1.65 && corner > 0.52;
        let land = self.vehicles[index].pursue(controls, road, dt);
        if land > 1.75 {
            chase.landing = Some(now);
            self.shake = max(self.shake, min(0.45, land * 0.07));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tables::{Gun, Step};
    use crate::{Options, Profile};

    #[test]
    fn the_driver_brakes_and_recovers_through_both_crests_and_the_water() {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        run.profile.starter = Some(Gun::Crimson);
        run.start(Step::Chase);
        let mut chase = run.pursuit.take().unwrap();
        let mut slow = 30.;
        let mut fast = 0.;
        let mut wet = false;
        let mut landings = [false; 2];
        for _ in 0..60 * 190 {
            run.t += crate::tick::DT;
            run.drive_on(&mut chase, crate::tick::DT);
            let car = run.vehicle(chase.ride).unwrap();
            let metres = distance(car.z);
            let dx = car.x - chase.road.x(car.z);
            assert!(dx.abs() < 10., "left the track at {metres}, offset {dx}");
            fast = max(fast, car.motion.speed);
            slow = min(slow, car.motion.speed);
            wet |= water(car.z) > 0.9;
            if chase.landing == Some(run.t) {
                for (i, crest) in [890., 1630.].into_iter().enumerate() {
                    landings[i] |= (crest..crest + 45.).contains(&metres);
                }
            }
            if metres > 2300. {
                break;
            }
        }
        assert!(distance(run.vehicle(chase.ride).unwrap().z) > 2300.);
        assert!(wet && fast - slow > 6., "range {slow} to {fast}");
        assert_eq!(landings, [true; 2]);
    }
}
