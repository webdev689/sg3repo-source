//! The vehicles any mission can field: what each frame is built like, where its hull and turret are, what a round
//! does to it, and how it stands in the way of whoever is on foot. `drive.rs` moves them, for a player or a driver.
//! Metres, with a vehicle at yaw 0 facing -z, its centre on the ground between its wheels.

pub(crate) mod arms;
mod boom;
mod boost;
pub(crate) mod condition;
pub(crate) mod crash;
pub(crate) mod drive;
pub(crate) mod driver;
pub(crate) mod gunner;
pub(crate) mod leaves;
pub(crate) mod road;
pub(crate) mod roam;
pub(crate) mod round;
pub(crate) mod seats;
mod springs;
mod tail;
mod tumble;
pub(crate) mod turret;

use crate::json::Writer;
use crate::maths::{angle, clamp, hypot, max, min};
use crate::navigation::Bounds;
use crate::ordnance::sight::dot;
use crate::run::Run;
use crate::tables::Gun;

/// The frames, each with the numbers of its own approved trial.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Frame {
    /// The scout car: four wheels, 87 km/h and a rotary gun on its roof.
    Panther,
    /// The one-seat tank: two belts, 40 km/h and a cannon.
    Meerkat,
    /// A single pilot walks and aims the braced heavy machine gun.
    Mastiff,
}

/// The gun a frame's turret carries.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Mount {
    /// Where the turret turns and the gun tilts, from the vehicle's centre: across, up and back.
    pub ring: [f64; 3],
    pub joint: [f64; 3],
    /// From the joint to the muzzle.
    pub barrel: f64,
    /// Half the turret's width, how far it stands over the joint, and half its length.
    pub house: [f64; 3],
    /// Radians a second the turret turns and the gun tilts, and how far down and up it tilts.
    pub traverse: f64,
    pub tilt: f64,
    pub low: f64,
    pub high: f64,
    /// Seconds between rounds, the heat each adds, how much a second cools, and where a hot gun works again.
    pub gap: f64,
    pub heat: f64,
    pub cool: f64,
    pub ready: f64,
}

/// How many times its model's size the Meerkat is. The page draws it as large (`meerkatGauge.ts`).
pub(crate) const MEERKAT_SCALE: f64 = 1.8;

impl Frame {
    /// Standard fitting for the chase and fixed rosters.
    pub(crate) const fn standard(self) -> arms::Arms {
        match self {
            Self::Panther => arms::Arms::Roof,
            Self::Meerkat => arms::Arms::Cannon,
            Self::Mastiff => arms::Arms::Machine,
        }
    }

    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Panther => "panther",
            Self::Meerkat => "meerkat",
            Self::Mastiff => "mastiff",
        }
    }

    /// What it takes before it is a wreck.
    #[must_use]
    pub const fn hull(self) -> f64 {
        match self {
            Self::Panther => 165.,
            Self::Meerkat => 680.,
            Self::Mastiff => 460.,
        }
    }

    /// Half its width, its height without the turret, and half its length.
    #[must_use]
    pub const fn size(self) -> [f64; 3] {
        match self {
            Self::Panther => [1.3, 2.18, 2.52],
            Self::Mastiff => [1.35, 2.5, 1.15],
            Self::Meerkat => [1.1 * MEERKAT_SCALE, 1.35 * MEERKAT_SCALE, 1.75 * MEERKAT_SCALE],
        }
    }

    pub(crate) const fn mount(self) -> Mount {
        match self {
            Self::Panther => Mount {
                ring: [0., 2.22, 0.303],
                joint: [0., 2.519, -0.293],
                barrel: 1.62,
                house: [0.62, 0.42, 0.8],
                traverse: 5.2,
                tilt: 4.2,
                low: -0.32,
                high: 1.04,
                gap: 0.135,
                heat: 0.105,
                cool: 0.44,
                ready: 0.45,
            },
            Self::Mastiff => {
                let gun = arms::Arms::Machine.gun();
                Mount {
                    ring: [0., 2.5, 0.],
                    joint: [0.42, 3.4, -1.],
                    barrel: gun.barrel,
                    house: [1.62, 1.6, 1.12],
                    traverse: 3.8,
                    tilt: 2.8,
                    low: -0.75,
                    high: 0.8,
                    gap: gun.gap,
                    heat: gun.heat,
                    cool: gun.cool,
                    ready: gun.clears,
                }
            }
            Self::Meerkat => Mount {
                ring: [0., 1.3 * MEERKAT_SCALE, 0.22 * MEERKAT_SCALE],
                joint: [0., 1.5 * MEERKAT_SCALE, -0.36 * MEERKAT_SCALE],
                barrel: 1.7 * MEERKAT_SCALE,
                house: [0.62 * MEERKAT_SCALE, 0.42 * MEERKAT_SCALE, 0.8 * MEERKAT_SCALE],
                traverse: 2.35,
                tilt: 1.5,
                low: -0.16,
                high: 0.55,
                gap: 2.1,
                heat: 0.,
                cool: 1.,
                ready: 0.,
            },
        }
    }
}

/// A turret: where it points in the world, and its gun.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Turret {
    pub yaw: f64,
    pub pitch: f64,
    /// 0 cold to 1, where the gun locks until it has cooled.
    pub heat: f64,
    pub locked: bool,
    /// Seconds until it can fire again.
    pub wait: f64,
    pub fired: Option<f64>,
    /// Where its last round went.
    pub mark: [f64; 3],
    /// The rounds commanders have put through it, of those it carries.
    pub spent: u32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Vehicle {
    pub id: u32,
    pub frame: Frame,
    /// Whose colours it wears.
    pub side: Option<Gun>,
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub yaw: f64,
    pub hp: f64,
    /// What its hull takes before it is a wreck.
    pub full: f64,
    /// The engine turns over: its lights are on and it can drive.
    pub running: bool,
    pub turret: Turret,
    pub motion: drive::Motion,
    /// What it carries where a player drives it freely, and not along a road or a lane.
    pub(crate) roam: Option<roam::Roam>,
    /// Whether it is the enemy's, for the squad's own fire to harm, and the share of a round its armour lets in.
    pub(crate) hostile: bool,
    pub(crate) plate: f64,
    /// When a round last hit it, and when it was destroyed.
    pub struck: Option<f64>,
    /// Where the last round hit in hull space, so a field crew can apply it to its own running gear.
    pub(crate) hit_from: [f64; 2],
    /// An army vehicle on open ground has a sprung hull and a field crew instead of a caller.
    pub(crate) fielded: bool,
    /// Army fittings stay on the hull when running gear transfers between crews.
    pub(crate) field_arms: Option<arms::Arms>,
    pub wrecked: Option<f64>,
}

/// What a round met on a vehicle, and how far along its flight, in the ray's own lengths.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Contact {
    pub at: f64,
    /// Along the hull, from -1 at the tail to 1 at the nose, and how high.
    pub along: f64,
    pub high: f64,
}

impl Vehicle {
    #[must_use]
    pub fn new(id: u32, frame: Frame, side: Option<Gun>, [x, y, z]: [f64; 3], yaw: f64) -> Self {
        Self {
            id,
            frame,
            side,
            x,
            y,
            z,
            yaw,
            hp: frame.hull(),
            full: frame.hull(),
            running: true,
            turret: Turret { yaw, ..Turret::default() },
            motion: drive::Motion::default(),
            roam: None,
            hostile: false,
            plate: 1.,
            struck: None,
            hit_from: [0.; 2],
            fielded: false,
            field_arms: None,
            wrecked: None,
        }
    }

    #[must_use]
    pub fn alive(&self) -> bool {
        self.wrecked.is_none()
    }

    /// Zero health can precede the wreck and ejection pass by a tick. No vehicle
    /// actions are available in that interval, but the hull still blocks a ray.
    pub(crate) fn intact(&self) -> bool {
        self.alive() && self.hp > 0.
    }

    /// A point given across, up and back from its centre, in the world.
    pub(crate) fn point(&self, [across, up, back]: [f64; 3]) -> [f64; 3] {
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        [self.x + across * cos - back * sin, self.y + up, self.z + across * sin + back * cos]
    }

    /// A point of the world, across and ahead of its centre.
    pub(crate) fn local(&self, x: f64, z: f64) -> [f64; 2] {
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        let (dx, dz) = (x - self.x, z - self.z);
        [dx * cos + dz * sin, dx * sin - dz * cos]
    }

    /// Where the gun tilts, and the way it points.
    pub(crate) fn gun(&self) -> ([f64; 3], [f64; 3]) {
        if self.roam.is_some() || self.fielded || self.frame == Frame::Mastiff {
            let (joint, [_, _, back]) = self.trunnion();
            return (joint, back.map(|part| -part));
        }
        let mount = self.frame.mount();
        let ring = self.point(mount.ring);
        let (sin, cos) = (libm::sin(self.turret.yaw), libm::cos(self.turret.yaw));
        let (up, out) = (libm::sin(self.turret.pitch), libm::cos(self.turret.pitch));
        let ahead = mount.ring[2] - mount.joint[2];
        let joint = [ring[0] + ahead * sin, ring[1] + mount.joint[1] - mount.ring[1], ring[2] - ahead * cos];
        (joint, [sin * out, up, -cos * out])
    }

    /// Actual distance from the trunnion to the muzzle, also used to test for cover inside the barrel.
    fn barrel(&self) -> f64 {
        self.arms().map_or_else(
            || if self.fielded { self.frame.standard().gun().barrel } else { self.frame.mount().barrel },
            |arms| arms.gun().barrel,
        )
    }

    pub(crate) fn muzzle(&self) -> [f64; 3] {
        let (joint, way) = self.gun();
        let barrel = self.barrel();
        core::array::from_fn(|i| joint[i] + way[i] * barrel)
    }

    /// Turns the turret and tilts the gun toward a point of the world for a moment. Returns how far off it still is.
    pub(crate) fn aim(&mut self, at: [f64; 3], dt: f64) -> f64 {
        let mount = self.frame.mount();
        let (yaw, pitch) = if self.fielded || self.roam.is_some_and(|gear| gear.pursuit) {
            // Both sides use the same tilted joint and gun as a called vehicle. Preserve the field traverse rates.
            let mut sight = *self;
            sight.point_at(at);
            (sight.turret.yaw, sight.turret.pitch)
        } else {
            let (joint, _) = self.gun();
            let ring = self.point(mount.ring);
            let (dx, dz) = (at[0] - ring[0], at[2] - ring[2]);
            let far = max(0.5, hypot(&[at[0] - joint[0], at[2] - joint[2]]));
            (libm::atan2(dx, -dz), clamp(libm::atan2(at[1] - joint[1], far), mount.low, mount.high))
        };
        let off = angle(yaw - self.turret.yaw);
        self.turret.yaw = angle(self.turret.yaw + clamp(off, -mount.traverse * dt, mount.traverse * dt));
        let rise = pitch - self.turret.pitch;
        self.turret.pitch += clamp(rise, -mount.tilt * dt, mount.tilt * dt);
        hypot(&[angle(yaw - self.turret.yaw), pitch - self.turret.pitch])
    }

    /// The gun cools and readies its next round.
    pub(crate) fn cycle(&mut self, dt: f64) {
        if let Some(arms) = self.arms() {
            return self.turret.cools(arms.gun(), dt);
        }
        let mount = self.frame.mount();
        self.turret.wait = max(0., self.turret.wait - dt);
        self.turret.heat = max(0., self.turret.heat - mount.cool * dt);
        if self.turret.heat <= mount.ready {
            self.turret.locked = false;
        }
    }

    /// Fires a round if the gun is ready: true when one left the barrel.
    pub(crate) fn fire(&mut self, now: f64) -> bool {
        if self.racked() || !self.intact() {
            return false;
        }
        if let Some(arms) = self.arms() {
            return self.turret.fires(arms.gun(), now);
        }
        let mount = self.frame.mount();
        let gun = &mut self.turret;
        if gun.locked || gun.wait > 0. {
            return false;
        }
        gun.wait = mount.gap;
        gun.fired = Some(now);
        gun.heat = min(1., gun.heat + mount.heat);
        gun.locked = mount.heat > 0. && gun.heat > 0.97;
        true
    }

    /// Where a ray first meets the hull or the turret on it, within `end` of its own lengths.
    pub(crate) fn intercept(&self, from: [f64; 3], ray: [f64; 3], end: f64) -> Option<Contact> {
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        let origin = self.local(from[0], from[2]);
        let way = [ray[0] * cos + ray[2] * sin, ray[0] * sin - ray[2] * cos];
        let start = [origin[0], from[1] - self.y, origin[1]];
        let step = [way[0], ray[1], way[1]];
        self.contact_in_hull(start, step, end)
    }

    /// The chase uses the sprung hull's axes for the two boxes, just as for the muzzle.
    /// A turn of the basis preserves the ray's lengths and the distance to the first hit.
    pub(crate) fn pursuit_contact(&self, from: [f64; 3], ray: [f64; 3], end: f64) -> Option<Contact> {
        let [right, up, back] = self.body();
        let local = |vector| [dot(right, vector), dot(up, vector), -dot(back, vector)];
        let start = local([from[0] - self.x, from[1] - self.y, from[2] - self.z]);
        self.contact_in_hull(start, local(ray), end)
    }

    /// Metres across and ahead of the sprung hull's origin.
    pub(crate) fn pursuit_mark(&self, [x, y, z]: [f64; 3]) -> [f64; 2] {
        let [right, _, back] = self.body();
        let offset = [x - self.x, y - self.y, z - self.z];
        [dot(right, offset), -dot(back, offset)]
    }

    /// The Panther's front hubs stand 1.7 m ahead, with 0.635 m tyres. A frontal
    /// shot meets the bounding box at the bumper just ahead of the tread.
    pub(crate) fn front_tyre(&self) -> bool {
        let [across, ahead] = self.hit_from;
        (across.abs() - drive::TRACK).abs() <= 0.28 && (1.7 - 0.635..=self.frame.size()[2] + 1e-6).contains(&ahead)
    }

    fn contact_in_hull(&self, start: [f64; 3], step: [f64; 3], end: f64) -> Option<Contact> {
        let [half, high, long] = self.frame.size();
        let mount = self.frame.mount();
        let house = if self.racked() { arms::RACK } else { mount.house };
        let hull = [[-half, half], [0.12, high], [-long, long]];
        let ([wide, over, deep], ring) = (house, -mount.ring[2]);
        let top = [[-wide, wide], [high, mount.joint[1] + over], [ring - deep, ring + deep]];
        let mut best = None;
        for shape in [hull, top] {
            let (mut near, mut far) = (0.0_f64, best.unwrap_or(end));
            let mut open = true;
            for axis in 0..3 {
                let [low, high] = shape[axis];
                if step[axis].abs() < 1e-9 {
                    open &= (low..=high).contains(&start[axis]);
                    continue;
                }
                let (a, b) = ((low - start[axis]) / step[axis], (high - start[axis]) / step[axis]);
                near = max(near, min(a, b));
                far = min(far, max(a, b));
            }
            if open && near <= far {
                best = Some(near);
            }
        }
        best.map(|at| Contact { at, along: (start[2] + step[2] * at) / long, high: start[1] + step[1] * at })
    }

    /// The shortest way out of another hull it has run into, metres along x and z.
    pub(crate) fn way_out(&self, other: &Vehicle) -> Option<[f64; 2]> {
        self.plan().way_out(&other.plan()).map(|(way, deep)| way.map(|part| part * deep))
    }

    /// Whether it passes right over somebody with their `feet` that high at a place, in a jump or on the bridge above
    /// them, and neither pushes them aside nor gives them a roof to stand on.
    pub(crate) fn overhead(&self, at: [f64; 2], feet: f64) -> bool {
        self.sill(at) >= feet + crate::land::BODY
    }

    /// Whether it is in the way of somebody with their `feet` that high at a place under it: neither over their head
    /// nor under what they stand on, its own roof or the deck of a bridge.
    pub(crate) fn meets(&self, at: [f64; 2], feet: f64) -> bool {
        !self.overhead(at, feet) && feet < self.sill(at) + self.frame.size()[1] - 0.5
    }

    /// Whether a body of `radius` at a place on the ground is inside the hull's footprint.
    pub(crate) fn covers(&self, x: f64, z: f64, radius: f64) -> bool {
        let [half, _, long] = self.frame.size();
        let [across, ahead] = self.local(x, z);
        crate::maths::disc_meets(across.abs() - half, ahead.abs() - long, radius)
    }

    /// The part of the map it stands on, whichever way it faces.
    pub(crate) fn ground(&self) -> Bounds {
        let [half, _, long] = self.frame.size();
        let (sin, cos) = (libm::sin(self.yaw).abs(), libm::cos(self.yaw).abs());
        let (wide, deep) = (half * cos + long * sin, half * sin + long * cos);
        Bounds { min_x: self.x - wide, min_y: self.z - deep, max_x: self.x + wide, max_y: self.z + deep }
    }

    /// Metres from a place on the ground to the nearest side of the hull.
    #[must_use]
    pub fn gap(&self, x: f64, z: f64) -> f64 {
        let [half, _, long] = self.frame.size();
        let [across, ahead] = self.local(x, z);
        hypot(&[max(0., across.abs() - half), max(0., ahead.abs() - long)])
    }

    /// Distance to the hull from a burst, including clearance beneath an airborne vehicle.
    pub(crate) fn blast_gap(&self, [x, y, z]: [f64; 3]) -> f64 {
        let up = y - self.y;
        hypot(&[self.gap(x, z), max(0., max(-up, up - self.frame.size()[1]))])
    }

    /// `crew` is a bit for each of its seats that somebody has, where it was called down.
    pub(crate) fn write(&self, crew: u32, out: &mut Writer<'_>) {
        out.open("", "{");
        out.whole("id", self.id);
        out.text("frame", self.frame.name());
        if let Some(arms) = self.field_arms {
            out.text("arms", arms.name());
            if self.racked() {
                out.list("supplies", &self.rounds().map(f64::from));
            }
        }
        match self.side {
            Some(side) => out.text("side", side.name()),
            None => out.null("side"),
        }
        if self.hostile {
            out.flag("hostile", true);
        }
        for (key, value) in [("x", self.x), ("y", self.y), ("z", self.z), ("yaw", self.yaw), ("hp", self.hp)] {
            out.number(key, value);
        }
        out.number("full", self.full);
        out.flag("running", self.running);
        self.motion.write(out);
        out.open("turret", "{");
        for (key, value) in [("yaw", self.turret.yaw), ("pitch", self.turret.pitch), ("heat", self.turret.heat)] {
            out.number(key, value);
        }
        out.flag("locked", self.turret.locked);
        out.number("wait", self.turret.wait);
        maybe(out, "fired", self.turret.fired);
        out.close("}");
        if let Some(roam) = &self.roam {
            roam.write("roam", self, crew, self.racked().then(|| self.rounds()), out);
        }
        maybe(out, "struck", self.struck);
        maybe(out, "wrecked", self.wrecked);
        out.close("}");
    }
}

fn maybe(out: &mut Writer<'_>, key: &str, value: Option<f64>) {
    match value {
        Some(value) => out.number(key, value),
        None => out.null(key),
    }
}

impl Run {
    /// The height a vehicle's hull adds where a body of `radius` stands, for whoever is on foot beside it.
    pub(crate) fn hull_at(&self, x: f64, z: f64, radius: f64, feet: f64) -> f64 {
        let over = |car: &&Vehicle| {
            // One under the bridge they are on adds nothing to its deck.
            let below = || car.sill([x, z]) + car.frame.size()[1] < self.floor_from(x, z, feet);
            car.covers(x, z, radius) && !car.overhead([x, z], feet) && !below()
        };
        self.vehicles.iter().filter(over).fold(0., |high, car| max(high, car.frame.size()[1]))
    }

    /// Where a round first meets a vehicle, in its own lengths. The one the player is in does not hide them.
    pub(crate) fn hull_hit(&self, from: [f64; 3], ray: [f64; 3], end: f64) -> Option<f64> {
        self.first_hull(self.rides_in(), from, ray, end).map(|(at, _)| at)
    }

    /// The nearest obstruction, including friendly vehicles and wrecks, independent of deployment order.
    pub(crate) fn first_hull(
        &self,
        source: Option<u32>,
        from: [f64; 3],
        ray: [f64; 3],
        end: f64,
    ) -> Option<(f64, u32)> {
        self.vehicles
            .iter()
            .filter(|car| Some(car.id) != source)
            .filter_map(|car| car.intercept(from, ray, end).map(|contact| (contact.at, car.id)))
            .min_by(|a, b| a.0.total_cmp(&b.0))
    }

    #[must_use]
    pub fn vehicle(&self, id: u32) -> Option<&Vehicle> {
        self.vehicles.iter().find(|car| car.id == id)
    }

    pub(crate) fn write_vehicles(&self, out: &mut Writer<'_>) {
        if self.vehicles.is_empty() {
            return;
        }
        out.open("vehicles", "[");
        let gunners = self.gunners();
        for car in &self.vehicles {
            let seats = gunners.iter().map(|(_, gunner)| (gunner.car, gunner.chair));
            let seats = seats.chain(self.riders().map(|(_, id, chair)| (id, chair))).filter(|(id, _)| *id == car.id);
            let mut mask = seats.fold(0, |crew, (_, chair)| crew | 1 << chair as u32);
            if mask == 0 && car.fielded && car.frame == Frame::Panther && car.roam.is_some() {
                mask = self.front.as_ref().map_or(0, |front| front.motors.seats(self, car));
            }
            car.write(mask, out);
        }
        out.close("]");
    }
}

#[cfg(test)]
#[path = "vehicle_tests.rs"]
mod tests;
