//! The stabiliser and both kinds of crew need the same solution for a moving, tilted mount.
use super::{Arms, Gun, Vehicle};
use crate::maths::{angle, clamp, hypot, max, mix};
use crate::ordnance::sight::{along, dot};
use crate::vehicle::turret::way;
use core::f64::consts::FRAC_PI_4;

/// Low-angle solution from the muzzle. A negative discriminant means even a full lob falls short.
fn arc(from: [f64; 3], to: [f64; 3], Gun { speed, drop, .. }: Gun) -> Option<f64> {
    let (far, high) = (max(0.5, hypot(&[to[0] - from[0], to[2] - from[2]])), to[1] - from[1]);
    let square = speed * speed;
    let under = square * square - drop * (drop * far * far + 2. * high * square);
    (under >= 0.).then(|| libm::atan((square - roots::sqrt(under)) / (drop * far)))
}

impl Vehicle {
    /// Estimate the muzzle after traverse, including how high the tilted hull and the barrel
    /// can lift it. Direct guns outrange crew sight, but the launchers may fall short.
    pub(crate) fn ranges(&self, at: [f64; 3]) -> bool {
        let arms = self.fitted();
        if !matches!(arms, Arms::Launcher | Arms::Salvo) {
            return arms != Arms::Rack;
        }
        let gun = arms.gun();
        let mut sight = *self;
        sight.point_at(at);
        let joint = sight.gun().0;
        let yaw = libm::atan2(at[0] - joint[0], joint[2] - at[2]);
        let mut muzzle = along(joint, way(yaw, FRAC_PI_4), gun.barrel);
        let mount = self.frame.mount();
        let vertical = sight.body()[1];
        for _ in 0..2 {
            let Some(pitch) = arc(muzzle, at, gun) else { return false };
            let look = way(yaw, pitch);
            let up = dot(look, vertical);
            if up > libm::sin(mount.high) || up < libm::sin(mount.low) {
                return false;
            }
            muzzle = along(joint, look, gun.barrel);
        }
        true
    }

    /// Aim from the physical shoulder, including the walker's offset arm. Half the hull velocity
    /// goes into the round at launch. Estimate the flight time a second time for slower grenades.
    fn solution(&self, at: [f64; 3], gun: Gun) -> [f64; 3] {
        let (joint, muzzle) = (self.trunnion().0, self.muzzle());
        let offset: [f64; 3] = core::array::from_fn(|i| at[i] - muzzle[i]);
        let mut flight = hypot(&offset) / gun.speed;
        let velocity = self.carries();
        let mut target = along(at, velocity, -0.5 * flight);
        if gun.speed < 60. {
            let tilt = arc(muzzle, target, gun).unwrap_or(FRAC_PI_4);
            flight = hypot(&[target[0] - muzzle[0], target[2] - muzzle[2]]) / (gun.speed * libm::cos(tilt));
            target = along(at, velocity, -0.5 * flight);
        }
        let yaw = libm::atan2(target[0] - joint[0], joint[2] - target[2]);
        way(yaw, arc(muzzle, target, gun).unwrap_or(FRAC_PI_4))
    }

    /// Compare the barrel with the launch angle. A lob can be well above a direct sightline.
    pub(crate) fn aligned(&self, at: [f64; 3]) -> bool {
        let Some(gun) = self.arms().map(Arms::gun).filter(|gun| gun.speed > 0.) else { return false };
        dot(self.gun().1, self.solution(at, gun)) > 0.998
    }

    /// A field Meerkat's suspension stays with its driver. Its gun still traverses at the mount's rate.
    pub(crate) fn lay(&mut self, at: [f64; 3], dt: f64) {
        let Some(gun) = self.arms().map(Arms::gun).filter(|gun| gun.speed > 0.) else { return };
        let mount = self.frame.mount();
        let [yaw, pitch] = self.on_hull(self.solution(at, gun));
        let aside = angle(self.turret.yaw - self.yaw);
        let mut rate = clamp(angle(yaw - aside) * 13., -mount.traverse, mount.traverse);
        if let Some(roam) = &mut self.roam {
            roam.traverse = mix(roam.traverse, rate, 1. - libm::exp(-dt * 18.));
            rate = roam.traverse;
        }
        self.turret.yaw = angle(self.turret.yaw + rate * dt);
        let rise = pitch - self.turret.pitch;
        self.turret.pitch += clamp(rise * 14., -mount.tilt, mount.tilt) * dt;
    }
}
