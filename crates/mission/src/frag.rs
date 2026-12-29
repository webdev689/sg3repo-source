//! The frag: logic.js's `handOrigin`, `releaseFrag`, `fragStep`, `explodeFrag` and `updateFrag`. A frag fills the
//! throwing hand until it recovers, then flies on its own in fixed 5 ms steps, so its contacts, its spin and where it
//! bursts are the same at any frame rate. Only the drill never runs out.

use crate::maths::{clamp, hypot, max, min, round, unit};
use crate::ordnance::blast::vertical_gap;
use crate::parts::{Action, Frag, GrenadeKind, Hit, Stain};
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::{FRAG_END, FRAG_FUSE, FRAG_RECOVER, FRAG_RELEASE, FRAG_RELEASE_AT, Hand, Kind, STORES};
use alloc::vec::Vec;

/// One step of a frag's flight, seconds.
const STEP: f64 = 0.005;
/// A frag's radius, metres.
pub(crate) const RADIUS: f64 = 0.08;
/// What one takes of a vehicle's hull at the middle of its blast.
const HULL: f64 = 130.;
/// By grade: the fuel an Inferno leaves where it bursts, how many burning drops it throws out and how hard.
const INFERNO: [(f64, u32, f64); 3] = [(7., 64, 1.), (9., 80, 1.15), (11., 96, 1.32)];
/// How far a Frag or Vortex reaches in metres, from Common through Rare.
const REACH: [f64; 3] = [4.8, 5.6, 6.4];
/// A Common Frag hurts a soldier inside this distance. The same share of each larger blast is dangerous.
const DANGER: f64 = 3.75;

/// How hard one has to come down to be kicked back up, metres a second.
const KICKS: f64 = 0.95;
/// The part of its speed along a floor that is left to one that meets it at `inward` metres a second: a landing takes
/// half, and rolling a little each step.
pub(crate) const fn drag(inward: f64) -> f64 {
    if inward > KICKS { 0.46 } else { 0.951 }
}

/// `wall(pos, vel, lo, hi)`: held between `lo` and `hi`, bouncing back off either at half its speed, near enough.
pub(crate) fn wall(pos: &mut f64, vel: &mut f64, lo: f64, hi: f64, impulse: &mut f64) {
    if *pos >= lo && *pos <= hi {
        return;
    }
    let sign = if *pos < lo { 1.0 } else { -1.0 };
    *pos = clamp(*pos, lo, hi);
    if sign * *vel < 0.0 {
        *impulse = max(*impulse, vel.abs());
        *vel *= -0.52;
    }
}

impl Frag {
    /// Its place and speed handed to what it may bounce off, which answers how hard it did.
    pub(crate) fn met(&mut self, mut bounce: impl FnMut(&mut [f64; 3], &mut [f64; 3]) -> f64) -> f64 {
        let (mut at, mut speed) = ([self.x, self.y, self.z], [self.vx, self.vy, self.vz]);
        let impact = bounce(&mut at, &mut speed);
        [self.x, self.y, self.z] = at;
        [self.vx, self.vy, self.vz] = speed;
        impact
    }
}

/// A velocity over the ground turned so that its first part runs along `way`, a unit direction, and back again.
fn turned([x, z]: [f64; 2], [along, across]: [f64; 2]) -> [f64; 2] {
    [x * along + z * across, z * along - x * across]
}

impl Run {
    /// `handOrigin(hand, yaw, pitch)`: where in the world a point of the hand's overlay stands, through the view.
    #[must_use]
    pub fn hand_origin(&self, hand: Hand, yaw: f64, pitch: f64) -> [f64; 3] {
        let me = &self.player;
        let depth = hand.depth;
        let k = depth * libm::tan((1.04 - self.aim * 0.31) / 2.0) / 216.0;
        let side = (hand.x - 384.0) * k;
        let up = (216.0 - hand.y) * k;
        let forward = depth * libm::cos(pitch) - up * libm::sin(pitch);
        [
            me.x + forward * libm::sin(yaw) + side * libm::cos(yaw),
            me.y + depth * libm::sin(pitch) + up * libm::cos(pitch),
            me.z - forward * libm::cos(yaw) + side * libm::sin(yaw),
        ]
    }

    /// `releaseFrag()`: the frag leaves the hand along the look, shaken as the view is.
    fn release_frag(&mut self) {
        let Some(grenade) = self.take_grenade() else {
            // The player may have locked or moved the last spare since the draw.
            self.pose(Action::Idle);
            return;
        };
        let me = self.player;
        let t = self.t;
        let bump = if self.options.steady {
            0.0
        } else {
            self.shake * (libm::sin(t * 83.0) * 0.026 + libm::sin(t * 121.0) * 0.018)
        };
        let (yaw, pitch) = (me.yaw + bump, me.pitch + bump * 0.65);
        let origin = self.hand_clearance(self.hand_origin(FRAG_RELEASE, yaw, pitch), RADIUS);
        let [x, y, z] = origin;
        let tilt = clamp(pitch + 0.34, -1.32, 1.46);
        let speed = 8.05;
        let along = speed * libm::cos(tilt);
        let across = -((x - me.x) * libm::cos(yaw) + (z - me.z) * libm::sin(yaw));
        let vx = along * libm::sin(yaw) + across * libm::cos(yaw) + me.vx * 0.23;
        let vz = -along * libm::cos(yaw) + across * libm::sin(yaw) + me.vz * 0.23;
        // The tick that finds the hand open is a little past the moment it opened.
        let late = (self.act - FRAG_RELEASE_AT) / self.quickness();
        self.act = FRAG_RELEASE_AT + late;
        let born = t - late;
        self.frag = Some(Frag {
            grenade,
            x,
            y,
            z,
            vx,
            vy: speed * libm::sin(tilt),
            vz,
            origin,
            yaw,
            pitch,
            age: 0.0,
            born,
            hits: Vec::new(),
            ticks: 0,
            out: self.outside(),
            seed: round(born * 1000.0) + 41.0,
        });
        self.panned("fragRelease", 0.08);
    }

    /// `fragStep(f)`: 5 ms of flight, off the walls, the cells' caps and sides, and the floor.
    fn frag_step(&mut self, flying: &mut Frag) {
        let last_z = flying.z;
        flying.x += flying.vx * STEP;
        flying.z += flying.vz * STEP;
        flying.y += flying.vy * STEP - 4.905 * STEP * STEP;
        flying.vy -= 9.81 * STEP;
        let mut impulse = 0.0;
        self.frag_walls(flying, last_z, &mut impulse);
        if !flying.out {
            impulse = max(impulse, self.bounce_wall(flying));
        }
        impulse = max(impulse, self.bounce_panel(flying));
        let (ground, slope, longitudinal) = self.frag_ground(flying);
        // A hillside rises any way. Work along the way it does, then turn back.
        let hill = self.land.as_ref().map(|land| land.slope(flying.x, flying.z));
        let slope = hill.map_or(slope, |rise| hypot(&rise));
        let uphill = hill.filter(|_| slope > 1e-6).map(|[x, z]| [x / slope, z / slope]);
        let scale = roots::sqrt(1. + slope * slope);
        let mut floor = ground + RADIUS * scale;
        for store in STORES {
            let off = self.land.is_some() || store.out != flying.out || self.is_used(store.id);
            if !store.cell || off || flying.y > 1.39 + RADIUS {
                continue;
            }
            let (dx, dz) = (flying.x - store.x, flying.z - store.z);
            let dist = hypot(&[dx, dz]);
            let dist = if dist == 0.0 || dist.is_nan() { 1.0 } else { dist };
            if dist >= 0.343 + RADIUS {
                continue;
            }
            if flying.vy < 0.0 && flying.y - flying.vy * STEP >= 1.39 + RADIUS {
                floor = 1.39 + RADIUS;
                break;
            }
            let (nx, nz) = (dx / dist, dz / dist);
            let toward = flying.vx * nx + flying.vz * nz;
            flying.x = store.x + nx * (0.343 + RADIUS);
            flying.z = store.z + nz * (0.343 + RADIUS);
            if toward < 0.0 {
                impulse = max(impulse, -toward);
                flying.vx -= 1.52 * toward * nx;
                flying.vz -= 1.52 * toward * nz;
            }
        }
        if flying.y <= floor {
            flying.y = floor;
            // Resolve the impact in the plane's own frame. A dropped grenade rolls downhill,
            // while one thrown into the rising deck kicks back instead of passing through.
            if longitudinal {
                core::mem::swap(&mut flying.vx, &mut flying.vz);
            }
            if let Some(way) = uphill {
                [flying.vx, flying.vz] = turned([flying.vx, flying.vz], way);
            }
            let inward = (slope * flying.vx - flying.vy) / scale;
            if inward >= 0. {
                impulse = max(impulse, inward);
                let normal = if inward > KICKS { inward * 0.37 } else { 0. };
                let drag = drag(inward);
                let tangent = (flying.vx + slope * flying.vy) / scale * drag;
                flying.vx = (tangent - slope * normal) / scale;
                flying.vy = (slope * tangent + normal) / scale;
                flying.vz *= drag;
                if slope == 0. && hypot(&[flying.vx, flying.vz]) < 0.045 {
                    flying.vx = 0.0;
                    flying.vz = 0.0;
                }
            }
            if let Some([along, across]) = uphill {
                [flying.vx, flying.vz] = turned([flying.vx, flying.vz], [along, -across]);
            }
            if longitudinal {
                core::mem::swap(&mut flying.vx, &mut flying.vz);
            }
        }
        if impulse > 0.6 {
            let age = f64::from(flying.ticks) * STEP;
            flying.hits.push(Hit { x: flying.x, y: flying.y, z: flying.z, age, born: flying.born + age, impulse });
            if impulse > 1.1 {
                self.sound_at("fragHit", flying.x, flying.z);
            }
        }
    }

    /// `explodeFrag(f)`: the blast, hurting every small enemy in reach and the player if close, outside the drill.
    fn explode_frag(&mut self, flying: &mut Frag) {
        flying.vx = 0.0;
        flying.vy = 0.0;
        flying.vz = 0.0;
        let dist = self.near(flying.x, flying.z);
        let center = [flying.x, flying.y, flying.z];
        let reach = REACH[flying.grenade.grade as usize];
        // The fragment pattern widens. The charge against cover and soil stays the same.
        self.blast_cover(flying.x, flying.z, flying.y);
        self.sound_at("fragBurst", flying.x, flying.z);
        self.shake = max(self.shake, 0.52 * (1.0 - unit(dist / 24.0)));
        if flying.y - self.floor(flying.x, flying.z) < 1.5 {
            self.stain(flying.x, flying.z, Stain::Scorch, 1.29);
        }
        self.blast_hulls(center, reach, HULL);
        let before = self.kills;
        self.commit_caught(center, reach);
        // The weak points, and enemies not yet come, are beyond the splash.
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            if foe.phased() || foe.hp <= 0.0 && foe.kind != Kind::Soldier || foe.t < 0.0 || foe.kind == Kind::Bulwark {
                continue;
            }
            let (height, rise) = if self.land.is_some() {
                let foot = self.soles(foe) + foe.ordeal.up();
                let height = foot + foe.size() * 0.78;
                (height, vertical_gap(flying.y, foot, height))
            } else {
                let height = foe.lift + foe.size() * 0.78 - self.crater_depth(foe.x, foe.z);
                (height, max(0., flying.y - height))
            };
            let gap = hypot(&[flying.x - foe.x, flying.z - foe.z, rise]);
            // Stretch the full radial curve, including its peak and close casualty zones.
            let scaled = gap / (reach / REACH[0]);
            let damage = libm::ceil(8.0 * unit((REACH[0] - scaled) / 4.1));
            if gap >= reach || damage == 0.0 || damage.is_nan() {
                continue;
            }
            let line = [foe.x - flying.x, height - flying.y, foe.z - flying.z];
            if self.wall_hit(center, line, 1.).is_some() {
                continue;
            }
            if foe.kind == Kind::Soldier {
                if self.damage.nearest(center, line, 1.).is_none() {
                    if foe.hp > 0. {
                        self.hit = 1.;
                        self.hit_kind = crate::parts::HitKind::Hit;
                    }
                    self.splash_soldier(index, scaled, damage, crate::casualty::Blast::Local);
                }
                continue;
            }
            // What a frag is for: one that bursts at its foot ends a nest.
            let damage = if foe.kind == Kind::Nest { damage * 4. } else { damage };
            self.lattice_hit(index, damage, [foe.x, height, foe.z]);
            let down = self.host[index].hp <= 0.0;
            self.hit = 1.0;
            self.hit_kind = crate::parts::HitKind::Hit;
            if down {
                self.kill(index);
            }
        }
        if self.kills > before {
            self.hit_kind = crate::parts::HitKind::Kill;
        }
        let danger = DANGER * reach / REACH[0];
        self.caught(flying, danger);
        self.others_too(|run| {
            run.shake = max(run.shake, 0.52 * (1.0 - unit(run.near(flying.x, flying.z) / 24.0)));
            run.caught(flying, danger);
        });
        // The pressure plate absorbs this detonation. Only subsequent shots and blasts can pass through it.
        self.demolish(flying);
    }

    /// An Inferno bursts: a pool of the Flamethrower's fuel on the floor under it, and more of it thrown out all round.
    fn ignite(&mut self, flying: &mut Frag) {
        let (pool, thrown, force) = INFERNO[flying.grenade.grade as usize];
        (flying.vx, flying.vy, flying.vz) = (0., 0., 0.);
        let at = [flying.x, flying.y + 0.12, flying.z];
        let (floor, ..) = self.frag_ground(flying);
        // From a burst in the air it is thrown down as much harder, to land as soon and as far out as from the floor.
        let down = max(0., flying.y - RADIUS - floor) * 1.16;
        self.soak([flying.x, floor, flying.z], [0., 1., 0.], None, pool, 1., self.seat);
        for n in 0..thrown {
            let turn = f64::from(n) * 2.399_963;
            let out = force * (1.4 + 4.4 * roots::sqrt((f64::from(n) + 0.5) / f64::from(thrown)));
            let speed = [out * libm::cos(turn), 2.2 + 1.5 * self.draw_fire() - down, out * libm::sin(turn)];
            self.works.fire.emit(at, speed, 0.4, true, self.t, self.seat);
        }
        self.sound_at("fragBurst", flying.x, flying.z);
        self.shake = max(self.shake, 0.3 * (1. - unit(self.near(flying.x, flying.z) / 24.)));
    }

    /// A Vortex opens the gravity well that Red Planet's chain of kills does.
    fn implode(&mut self, flying: &mut Frag) {
        (flying.vx, flying.vy, flying.vz) = (0., 0., 0.);
        let at = [flying.x, flying.y - RADIUS, flying.z];
        self.open_vortex(at, REACH[flying.grenade.grade as usize]);
    }

    /// What a blast does to a player in its reach, whoever threw it.
    fn caught(&mut self, flying: &Frag, reach: f64) {
        let center = [flying.x, flying.y, flying.z];
        // Operations have separate decks. The opening's scripted breach uses a single blast plane,
        // including the step the recruit stands on when the panel breaks.
        let rise = if self.land.is_some() {
            vertical_gap(flying.y, self.feet(), self.player.y)
        } else {
            max(0., flying.y - self.player.y)
        };
        let danger = hypot(&[self.near(flying.x, flying.z), rise]);
        let me = &self.player;
        let line = [me.x - flying.x, me.y - flying.y, me.z - flying.z];
        if !self.profile.drill
            && danger < reach
            && !self.stage.spares_player
            && self.wall_hit(center, line, 1.).is_none()
        {
            self.harm(Cause::Blast, flying.x, flying.z, libm::ceil(55.0 * (1.0 - danger / reach)));
        }
    }

    /// `updateFrag()`: the hand lets go and recovers on its clock; the frag in flight catches up to the run's time.
    pub(crate) fn update_frag(&mut self) {
        if self.action == Action::Frag {
            if self.frag.is_none() && self.act + 1e-9 >= FRAG_RELEASE_AT {
                // A rounded boundary switches the hand and the thrown frag together.
                self.act = max(self.act, FRAG_RELEASE_AT);
                self.release_frag();
            }
            if self.act + 1e-9 >= FRAG_RECOVER {
                self.pose(Action::Idle);
            }
        }
        let Some(mut flying) = self.frag.take() else { return };
        let prev = flying.age;
        flying.age = max(0.0, self.t - flying.born);
        if flying.age >= FRAG_FUSE - 1e-9 {
            flying.age = max(flying.age, FRAG_FUSE);
        }
        let ticks = libm::floor(min(flying.age, FRAG_FUSE) * 200.0 + 1e-8);
        while f64::from(flying.ticks) < ticks {
            flying.ticks += 1;
            self.frag_step(&mut flying);
        }
        if prev < FRAG_FUSE && flying.age >= FRAG_FUSE {
            match flying.grenade.kind {
                GrenadeKind::Frag => self.explode_frag(&mut flying),
                GrenadeKind::Inferno => self.ignite(&mut flying),
                GrenadeKind::Vortex => self.implode(&mut flying),
            }
        }
        if flying.age < FRAG_END - 1e-9 {
            self.frag = Some(flying);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::destruction::field::Kind as Solid;
    use crate::land::vertical::tests::tower;
    use crate::stage::Stage;
    use crate::tables::Gun;
    use crate::{Options, Profile};

    fn upstairs(x: f64, y: f64) -> (Run, usize) {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
        let mut land = tower(0.);
        assert!(land.field.register([x, y + 0.75, 0.], [1.9, 1.5, 1.9], 0., Solid::Nest));
        run.stand_on(land);
        let nest = run.spawn(Kind::Nest, x, 0., 0.);
        run.host[nest].lift = y;
        (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (x, -1.1, y, y + 1.6);
        (run, nest)
    }

    fn burst(run: &mut Run, x: f64, y: f64) {
        run.frags = 1;
        run.release_frag();
        let mut frag = run.frag.take().expect("released");
        (frag.x, frag.y, frag.z) = (x, y, 1.2);
        run.explode_frag(&mut frag);
    }

    fn field() -> Run {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
        run.stand_on(tower(0.));
        run.frags = 1;
        run.release_frag();
        run
    }

    #[test]
    fn a_found_frag_stretches_every_damage_curve_without_raising_its_peak() {
        use crate::vehicle::{Frame, Vehicle};

        let base = field();
        for (grade, reach, danger) in [(0, 4.8, 3.75), (1, 5.6, 4.375), (2, 6.4, 5.)] {
            for (fraction, flesh, hull, soldier) in
                [(0., 8., 130., 55.), (0.5, 5., 84.5, 28.), (0.99, 1., 39.91, 1.), (1.01, 0., 0., 0.)]
            {
                let mut run = base.clone();
                let mut frag = run.frag.take().unwrap();
                (frag.x, frag.y, frag.z, frag.grenade.grade) = (0., 0.08, 11., grade);
                (run.player.x, run.player.y, run.player.z, run.player.hp) = (0., 1.61, 11. + danger * fraction, 100.);
                let x = reach * fraction;
                let foe = run.spawn(Kind::Husk, x, 11., 0.);
                (run.host[foe].hp, run.host[foe].full, run.host[foe].t) = (100., 100., 1.);
                run.explode_frag(&mut frag);
                assert_eq!(100. - run.host[foe].hp, flesh, "Husk grade {grade}, fraction {fraction}");
                assert_eq!(100. - run.player.hp, soldier, "thrower grade {grade}, fraction {fraction}");

                // A hull at the blast centre would shield the other targets.
                let mut run = base.clone();
                let frame = Frame::Panther;
                let mut car = Vehicle::new(77, frame, None, [-x - frame.size()[0], 0., 11.], 0.);
                car.hostile = true;
                run.vehicles.push(car);
                run.explode_frag(&mut frag);
                let loss = car.hp - run.vehicles[0].hp;
                assert!((loss - hull).abs() < 1e-8, "Panther grade {grade}, fraction {fraction}, lost {loss}");
            }
        }
    }

    #[test]
    fn a_better_frag_leaves_the_same_crater_and_hits_the_same_parts_of_a_tower() {
        let base = field();
        let damage = |grade| {
            let mut run = base.clone();
            let mut frag = run.frag.take().unwrap();
            (frag.x, frag.y, frag.z, frag.grenade.grade) = (2.6, 0.08, 0., grade);
            run.explode_frag(&mut frag);
            (run.damage, run.land.unwrap().field)
        };
        let common = damage(0);
        assert!(!common.0.craters().is_empty());
        assert_ne!(common.1, base.land.as_ref().unwrap().field);
        assert_eq!(common, damage(1));
        assert_eq!(common, damage(2));
    }

    #[test]
    fn the_grade_leaves_the_hand_with_the_frag_and_stays_in_the_flight_record() {
        use crate::land::field;
        use crate::operation::Operation;
        let mut land = field::land(&[]);
        let sortie = Operation::read(&field::orders(1), &mut land).unwrap();
        let mut run = Run::at_title(None, Options::default(), 7);
        run.deploy(land, sortie);
        let pack = crate::json::parse(
            r#"{"packs":[{"width":5,"height":4,"items":[
            {"id":"i1","kind":"frag","width":1,"height":1,"count":1,"tier":2,"yield":[1,0,0],"limit":3}
            ]}],"weapons":[],"supplies":[]}"#,
        )
        .unwrap();
        run.operation.as_mut().unwrap().finds_mut().load(&pack, &[0]).unwrap();
        run.frags = 0;
        assert!(run.state_json().contains(r#""grenade":{"kind":"frag","grade":2}"#));
        run.pose(Action::Frag);
        run.act = FRAG_RELEASE_AT;
        run.update_frag();
        assert_eq!(run.frag_count(), 0);
        let view = run.state_json();
        assert!(view.contains(r#""grenade":{"kind":"frag","grade":2}"#));
        assert!(view.contains(r#""frag":{"grade":2,"x""#));
        run.pose(Action::Idle);
        let view = run.state_json();
        assert!(!view.contains(r#""grenade""#));
        assert!(view.contains(r#""frag":{"grade":2,"x""#));
    }

    #[test]
    fn a_deck_shelters_the_nest_but_a_frag_on_its_own_floor_ends_it() {
        let (mut run, nest) = upstairs(3.25, 3.2);
        let before = (run.host[nest].hp, run.player.hp);
        burst(&mut run, 3.25, 0.1);
        assert_eq!((run.host[nest].hp, run.player.hp), before);
        burst(&mut run, 3.25, 3.3);
        assert_eq!(run.host[nest].hp, 0.);
        assert!(run.player.hp < before.1);
    }

    #[test]
    fn a_nests_collision_box_allows_a_direct_shot_but_the_deck_stops_one_from_below() {
        for floor in [0., 3.2] {
            let (mut run, nest) = upstairs(2.6, 3.2);
            let before = run.host[nest].hp;
            run.gun = Some(Gun::Jovian);
            run.load(Gun::Jovian, 2);
            run.player.motion.height = floor;
            run.player.y = floor + 1.6;
            run.player.z = 2.;
            run.player.pitch = libm::atan2(3.9 - run.player.y, run.player.z);
            assert!(run.target(&run.host[nest]).is_some());
            run.shoot();
            assert_eq!(run.host[nest].hp < before, floor > 0.);
        }
    }

    #[test]
    fn a_frag_stops_on_an_upper_floor_as_soon_as_on_the_ground() {
        let went = |floor: f64| {
            let (mut run, _) = upstairs(3.25, floor);
            run.frags = 1;
            run.release_frag();
            let mut frag = run.frag.take().expect("released");
            (frag.x, frag.y, frag.z, frag.vx, frag.vy, frag.vz) = (1.8, floor + 0.5, -4.5, 0., 0., 3.);
            for _ in 0..400 {
                run.frag_step(&mut frag);
            }
            assert!((frag.y - floor - RADIUS).abs() < 0.01, "it lies on the floor at {floor}: {}", frag.y);
            frag.z + 4.5
        };
        let (ground, upstairs) = (went(0.), went(3.2));
        assert!((upstairs - ground).abs() < 0.5, "{ground} m on the ground, {upstairs} m upstairs");
    }

    #[test]
    fn even_over_an_open_drop_the_full_height_counts_against_blast_range() {
        let (mut run, nest) = upstairs(6., 6.4);
        let before = (run.host[nest].hp, run.player.hp);
        burst(&mut run, 6., 0.1);
        assert_eq!((run.host[nest].hp, run.player.hp), before);
    }
}
