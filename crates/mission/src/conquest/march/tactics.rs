//! Fire and movement within one section. A sighting can guide a bound by someone who cannot see the target,
//! but he has to see it for himself to shoot. The same roads, walls and holes serve both armies.

use super::{CHEST, CROUCH, Conquest, KEEPS, Land, MUZZLE, March, PACE, RADIUS, Rifle, SPACING, Side, apart};
use crate::conquest::post::CIRCLE;
use crate::maths::{clamp, max};
use crate::operation::Operation;
use crate::parts::{Enemy, Status};
use crate::rank::Class;
use crate::run::Run;
use crate::vehicle::Frame;

/// How far he goes from one place to the next in a fight, and the seconds he stays at each, metres and seconds.
const BOUND: [f64; 2] = [3.5, 9.];
const STAYS: [f64; 2] = [1.6, 3.2];
/// Seconds he stands at a place of a post nobody is fighting for.
const GUARDS: [f64; 2] = [3., 7.];
/// How many places he looks at for the next.
const PLACES: usize = 6;
/// How deep a crater is before he fights from it, and how far he runs to one, metres.
const DEEP: f64 = 0.8;
const DASH: f64 = 15.;
const CLIMBS: f64 = 0.3;
/// How close the section has to be to work as a pair, metres.
const TOGETHER: f64 = 28.;

impl Conquest {
    /// Behind the near edge of each of the two nearest craters deep enough to fight from, in reach of a dash, and
    /// inside the circle he holds if he is there.
    fn holes(run: &Run, at: [f64; 2], against: [f64; 2], held: Option<[f64; 2]>) -> [Option<[f64; 2]>; 2] {
        let mut best = [(DASH, None); 2];
        for pit in run.damage.craters().iter().filter(|pit| pit.depth > DEEP && pit.to.is_none()) {
            let far = max(0.1, apart([pit.x, pit.z], against));
            let edge = pit.radius * 0.62 / far;
            let spot = [pit.x + (against[0] - pit.x) * edge, pit.z + (against[1] - pit.z) * edge];
            let gap = apart(at, spot);
            if gap < 1. || held.is_some_and(|post| apart(post, spot) > CIRCLE * 0.85) {
                continue;
            }
            if let Some(nth) = best.iter().position(|&(near, _)| gap < near) {
                best[nth..].rotate_right(1);
                best[nth] = (gap, Some(spot));
            }
        }
        best.map(|(_, spot)| spot)
    }
}

type Point = [f64; 2];
type Danger = (Point, f64);

/// One Light closes on the post, the others fold round opposite sides of a target. A Heavy holds for a
/// long burst, and a Scout takes the longest useful sight line. Whoever is left alone goes for the flag.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Task {
    Assault,
    Flank(f64),
    Support,
    Watch,
}

#[derive(Clone, Copy)]
struct Orders {
    task: Task,
    against: Point,
    post: Point,
    road: usize,
    holding: bool,
    pinned: bool,
    base: Option<Point>,
}

#[derive(Default)]
struct Pair {
    /// One stationary rifle supports the other soldiers on the move or under fire.
    cover: bool,
    /// The firing position from which a flanking soldier measures a second line of fire.
    base: Option<Point>,
}

impl Run {
    pub(crate) fn in_danger(&self, foe: &Enemy) -> bool {
        let Some(Operation::Conquest(fight)) = self.operation.as_deref() else { return false };
        foe.march.is_some_and(|march| fight.danger(self, foe, march).is_some())
    }
}

impl Conquest {
    /// A column a moment from running him down takes precedence over a warned strike.
    pub(super) fn danger(&self, run: &Run, foe: &Enemy, march: March) -> Option<Danger> {
        if march.patient.is_some() {
            return None;
        }
        let at = [foe.x, foe.z];
        let mut burst = None;
        for car in &run.vehicles {
            if !car.alive() {
                continue;
            }
            // Dodge the actual burst, not a crew's hidden target. A shot stopped by a wall cannot
            // dislodge anyone on the far side. Shell impacts have their own clock.
            let [x, y, z] = car.turret.mark;
            if car.hostile == (march.side == Side::Ours)
                && car.frame != Frame::Meerkat
                && car.turret.fired.is_some_and(|time| run.t - time < 0.45)
                && (x - foe.x).abs() < 2.
                && (z - foe.z).abs() < 2.
                && apart(at, [x, z]) < 1.9
                && (y - run.soles(foe) - CHEST).abs() < 1.5
                && run
                    .land
                    .as_ref()
                    .is_some_and(|land| land.sees(&run.damage, car.muzzle(), [foe.x, run.soles(foe) + CHEST, foe.z]))
            {
                burst = Some(([x, z], 2.4));
            }
            let (speed, slip) = (car.motion.speed, car.motion.slip);
            let pace = speed * speed + slip * slip;
            if pace < 16. || (foe.lift - car.y).abs() > 2. || apart(at, [car.x, car.z]) > 20. {
                continue;
            }
            let [wide, _, long] = car.frame.size();
            let [across, ahead] = car.local(foe.x, foe.z);
            // Project the hull onto its line of travel, including a slide across the driver's view.
            let inverse = 1. / roots::sqrt(pace);
            let along = (ahead * speed + across * slip) * inverse;
            let off = (across * speed - ahead * slip) * inverse;
            let width = (wide * speed.abs() + long * slip.abs()) * inverse;
            let nose = (long * speed.abs() + wide * slip.abs()) * inverse;
            if off.abs() < width + 0.7 && (0.0..nose + 0.72 / inverse).contains(&along) {
                let side = if foe.id.is_multiple_of(2) { -0.1 } else { 0.1 };
                let bias = if off.abs() < 0.05 { side } else { 0. };
                let [x, _, z] =
                    car.point([(along * slip + bias * speed) * inverse, 0., (bias * slip - along * speed) * inverse]);
                return Some(([x, z], width + 1.8));
            }
        }
        self.incoming(march.side, at).or(burst).or_else(|| {
            // A Mastiff burst can cross an open lane without striking anything near the soldier.
            run.works.rounds.iter().filter_map(|round| round.machine()).find_map(|(point @ [x, y, z], side)| {
                if side == march.side || (x - foe.x).abs() > 2. || (z - foe.z).abs() > 2. {
                    return None;
                }
                let chest = run.soles(foe) + CHEST;
                ((y - chest).abs() < 1.5
                    && apart(at, [x, z]) < 1.9
                    && run.land.as_ref()?.sees(&run.damage, point, [foe.x, chest, foe.z]))
                .then_some(([x, z], 2.4))
            })
        })
    }

    /// Prefer the quickest exit. A narrow alley can force a shorter move along a wall before breaking clear.
    fn flee(run: &Run, land: &Land, foe: &Enemy, (centre, radius): Danger) -> Option<Point> {
        let at = [foe.x, foe.z];
        let far = apart(at, centre);
        let away = if far > 0.05 {
            libm::atan2(at[0] - centre[0], at[1] - centre[1])
        } else {
            f64::from(foe.id % 12) * core::f64::consts::TAU / 12.
        };
        let reach = clamp(radius + 1.8 - far, 2., 12.);
        let mut best = (far, None);
        for turn in [0., 0.5, -0.5, 1., -1., 1.5, -1.5] {
            let (dx, dz) = (libm::sin(away + turn), libm::cos(away + turn));
            for length in [reach, reach * 0.5, 1.] {
                let to = [at[0] + dx * length, at[1] + dz * length];
                let out = apart(to, centre);
                if out <= best.0 || !land.reaches(to[0], to[1]) || !Self::off_hulls(run, to) {
                    continue;
                }
                if land.straight(at, to, RADIUS) {
                    if out > radius + 0.7 {
                        return Some(to);
                    }
                    best = (out, Some(to));
                    break;
                }
            }
        }
        best.1
    }

    /// Consider soldiers contesting the assigned flag and those firing first, inside actual sight range.
    pub(super) fn look(&self, run: &Run, foe: &Enemy, class: Class, march: &mut March) {
        let at = [foe.x, foe.z];
        let (_, post, _) = self.bound(march.side, march.section);
        let range = |other: &Enemy| {
            run.land
                .as_ref()
                .map_or_else(|| apart(at, [other.x, other.z]), |land| super::fighting_distance(land, foe, other))
        };
        let score = |other: &Enemy| {
            let gap = range(other);
            if gap >= class.issue().sight {
                return f64::INFINITY;
            }
            let taking = apart(post, [other.x, other.z]) < CIRCLE;
            let firing = other.status == Status::Attack
                || other.rifle.and_then(|gun| gun.fired).is_some_and(|time| run.t - time < 0.55);
            gap * if firing { 0.82 } else { 1. }
                * if taking { 0.78 } else { 1. }
                * if march.mark == Some(other.id) { KEEPS } else { 1. }
        };
        let mut near = [(f64::INFINITY, None); 5];
        for other in self.soldiers(run, march.side.other()) {
            let value = score(other);
            if let Some(i) = near.iter().position(|&(far, _)| value < far) {
                near[i..].rotate_right(1);
                near[i] = (value, Some(other));
            }
        }
        let eye = [foe.x, run.soles(foe) + MUZZLE, foe.z];
        let visible = |other: &Enemy| Self::infantry_sight(run, eye, [other.x, run.soles(other) + CHEST, other.z]);
        let mut seen = near.into_iter().filter_map(|(_, other)| other).find(|other| visible(other));
        // A squad behind a wall must not hide an exposed flanker from the search.
        // Keep the common case cheap by looking past the shortlist only if all five are obscured.
        if seen.is_none() && near[4].1.is_some() {
            let mut best = f64::INFINITY;
            for other in self.soldiers(run, march.side.other()) {
                let value = score(other);
                if value < best
                    && !near.iter().any(|(_, known)| known.is_some_and(|soldier| soldier.id == other.id))
                    && visible(other)
                {
                    best = value;
                    seen = Some(other);
                }
            }
        }
        march.mark = seen.map(|other| other.id);
        march.gap = seen.map_or(f64::INFINITY, range);
        if let Some(other) = seen {
            march.report = Some(([other.x, other.z], run.t));
        }
    }

    /// Only first-hand observations propagate. A hidden target's position expires even with the whole section
    /// together. Fire teams exchange places as the previous covering pair reloads or comes under fire.
    fn section(&self, run: &Run, foe: &Enemy, gun: &Rifle, march: &March) -> (Task, Option<Point>, Pair) {
        let at = [foe.x, foe.z];
        let (mut lights, mut others, mut exposed) = (0, 0, false);
        let mut latest = march.report;
        let ready = |soldier: &Enemy, weapon: &Rifle, member: &March| {
            soldier.cool < 0.6
                && soldier.status != Status::Attack
                && member.mark.is_some()
                && member.report.is_some_and(|(_, when)| run.t - when < 0.55)
                && member.gap < weapon.class.issue().range
                && !weapon.reloading
                && weapon.suppressed <= 0.
                && !member.escaping
        };
        let priority = |class: Class, id: u32| (class == Class::Light, class == Class::Scout, id);
        let mut base = ready(foe, gun, march).then(|| (priority(gun.class, foe.id), at));
        for friend in self.soldiers(run, march.side) {
            let Some(member) = friend.march else { continue };
            if friend.id == foe.id
                || member.section != march.section
                || member.patient.is_some()
                || apart(at, [friend.x, friend.z]) > TOGETHER
            {
                continue;
            }
            others += 1;
            if friend.id < foe.id && friend.rifle.is_some_and(|weapon| weapon.class == Class::Light) {
                lights += 1;
            }
            if let Some((point, when)) = member.report
                && latest.is_none_or(|(_, last)| when > last)
            {
                latest = Some((point, when));
            }
            if let Some(weapon) = &friend.rifle {
                let rank = priority(weapon.class, friend.id);
                exposed |= friend.status == Status::Walk || weapon.suppressed > 0. || weapon.reloading;
                if ready(friend, weapon, &member)
                    && (march.mark.is_none() || march.mark == member.mark)
                    && base.is_none_or(|(old, _)| rank < old)
                {
                    base = Some((rank, [friend.x, friend.z]));
                }
            }
        }
        let task = match gun.class {
            _ if others == 0 => Task::Assault,
            Class::Heavy => Task::Support,
            Class::Scout => Task::Watch,
            Class::Light if lights == 0 => Task::Assault,
            Class::Light => Task::Flank(if (lights + march.section).is_multiple_of(2) { -1. } else { 1. }),
        };
        let memory = 2.5 / self.tempo(march.side);
        let report = latest.filter(|&(to, when)| run.t - when < memory && apart(at, to) < 60.);
        let pair = match base {
            Some(((_, _, id), point)) if id != foe.id => Pair { cover: false, base: Some(point) },
            Some(_) => Pair { cover: exposed, base: None },
            None => Pair::default(),
        };
        (task, report.map(|(to, _)| to), pair)
    }

    pub(super) fn place(
        &mut self,
        run: &Run,
        land: &Land,
        foe: &Enemy,
        gun: &Rifle,
        march: &mut March,
        danger: Option<Danger>,
    ) {
        let at = [foe.x, foe.z];
        let (road, post, near) = self.bound(march.side, march.section);
        let holding = apart(at, post) < near;
        if march.stuck > 0.7 {
            (march.stuck, march.spot, march.turn) = (0., None, -march.turn);
        }
        if march.patient.is_some() {
            march.spot = None;
            return;
        }
        if let Some(warning) = danger {
            march.spot = Self::flee(run, land, foe, warning).or(Some(at));
            return;
        }
        let pinned = gun.suppressed > 0. || gun.reloading;
        if march.escaping || march.goal != road || pinned != march.pinned {
            march.spot = None;
            march.goal = road;
        }
        let (task, report, pair) = self.section(run, foe, gun, march);
        let squad =
            march.squad.filter(|&(to, when)| run.t - when < 0.5 && march.prefers(apart(at, to))).map(|(to, _)| to);
        let own = march.report.filter(|_| march.mark.is_some()).map(|(to, _)| to);
        let against = squad.or(own).or(report);
        if march.engaged != against.is_some() {
            march.engaged = against.is_some();
            march.spot = None;
        }
        if against.is_none() && !holding {
            march.spot = None;
            return;
        }
        // With a covering rifle, the lead soldier can keep advancing along the road in short
        // bounds. Stop to fire at close range. The two sections alternate so both never rush at once.
        if task == Task::Assault
            && !holding
            && !pinned
            && !pair.cover
            && pair.base.is_some()
            && against.is_some_and(|enemy| apart(at, enemy) > 14.)
            && self.pressing(march.side, march.section, road)
        {
            march.spot = None;
            return;
        }
        let moving = march.spot.is_some_and(|to| apart(at, to) >= 0.5);
        let covering = pair.cover && !pinned;
        if march.spot.is_some() && self.t < march.rests && !(moving && covering) {
            return;
        }
        if let Some(against) = against {
            // The flag needs a body inside its circle. An interception between posts can fan out.
            let holding = holding && road <= self.posts.len();
            let orders = Orders { task, against, post, road, holding, pinned, base: pair.base };
            let spot = if covering { at } else { self.bounds(run, land, foe, march, orders).unwrap_or(at) };
            let duration = match task {
                Task::Support => 1.28,
                Task::Watch => 1.15,
                Task::Flank(_) => 0.8,
                Task::Assault => 0.94,
            };
            // A second bound follows promptly if the first only closed the range.
            let rest = if !holding && !pinned && apart(spot, against) > gun.class.issue().range {
                0.24
            } else {
                (STAYS[0] + (STAYS[1] - STAYS[0]) * self.random.draw()) * duration
            };
            march.spot = Some(spot);
            march.rests = self.t + apart(at, spot) / (PACE * gun.class.issue().pace) + rest * self.tempo(march.side);
        } else {
            // Spread the guard across the ring, so one grenade cannot silence a whole section.
            let spot = (0..4).find_map(|_| {
                let to = land.beside(&mut self.random, post, near * 0.45, near * 0.95)?;
                (land.straight(at, to, RADIUS) && !self.reserved(run, march.side, foe.id, to)).then_some(to)
            });
            march.spot = Some(spot.unwrap_or(at));
            march.rests = self.t
                + spot.map_or(0., |to| apart(at, to)) / PACE
                + GUARDS[0]
                + (GUARDS[1] - GUARDS[0]) * self.random.draw();
        }
    }

    fn reserved(&self, run: &Run, side: Side, id: u32, spot: Point) -> bool {
        self.soldiers(run, side).any(|other| {
            let going = other.march.and_then(|march| march.spot).unwrap_or([other.x, other.z]);
            id != other.id && apart(going, spot) < SPACING * 1.6
        })
    }

    /// Stand behind the solid's face away from the incoming fire. Try both ends of the nearest two faces
    /// as firing positions. A fallen building automatically supplies its ruins on the next decision.
    fn walls(land: &Land, at: Point, against: Point) -> [Option<Point>; 6] {
        let mut best = [(DASH, None); 2];
        for part in land.field.around(at[0], at[1], DASH) {
            if part.gate() || !part.spans(land.height(at[0], at[1]) + 0.4, 1.2) {
                continue;
            }
            let (bounds, [x, z], [cos, sin]) = part.face();
            let local = |[tx, tz]: Point| [(tx - x) * cos - (tz - z) * sin, (tx - x) * sin + (tz - z) * cos];
            let [dx, dz] = local(against);
            let [mx, mz] = local(at);
            let point = |east: f64, south: f64| [x + east * cos + south * sin, z + south * cos - east * sin];
            let slots = |width: f64, here: f64| [clamp(here, -width, width), -width - 0.72, width + 0.72];
            let places = if dx.abs() * bounds.wz > dz.abs() * bounds.wx {
                let east = -libm::copysign(bounds.wx + 0.78, dx);
                slots(bounds.wz, mz).map(|south| point(east, south))
            } else {
                let south = -libm::copysign(bounds.wz + 0.78, dz);
                slots(bounds.wx, mx).map(|east| point(east, south))
            };
            let gap = apart(at, places[0]);
            if best.iter().any(|&(_, previous)| previous == Some(places)) {
                continue;
            }
            if let Some(i) = best.iter().position(|&(near, _)| gap < near) {
                best[i..].rotate_right(1);
                best[i] = (gap, Some(places));
            }
        }
        core::array::from_fn(|i| best[i / 3].1.map(|places| places[i % 3]))
    }

    /// Compare a short arc of approaches with the actual surviving cover. Test both the firing line at
    /// shoulder height and the protection of the body, with independent checks on the path to get there.
    fn bounds(&mut self, run: &Run, land: &Land, foe: &Enemy, march: &March, orders: Orders) -> Option<Point> {
        let Orders { task, against, post, road, holding, pinned, base } = orders;
        let at = [foe.x, foe.z];
        let ahead = if holding { None } else { land.along_road(&self.roads[road], at) }.unwrap_or(post);
        let forward = libm::atan2(ahead[0] - at[0], ahead[1] - at[1]);
        let ground = |[x, z]: Point| land.height(x, z) - run.crater_depth(x, z);
        let muzzle = [against[0], ground(against) + MUZZLE, against[1]];
        let toward = libm::atan2(against[0] - at[0], against[1] - at[1]);
        let holes = Self::holes(run, at, against, holding.then_some(post));
        let walls = Self::walls(land, at, against);
        let mut best = (f64::NEG_INFINITY, None);
        let near = apart(at, against);
        let flank = if let Task::Flank(sign) = task { sign } else { 0. };
        // A second angle across the same target, measured from the covering rifle's line.
        // Once the separation reaches ten metres, start closing rather than circling forever.
        let [east, south] = base.unwrap_or(against);
        let scale = 1. / max(1., apart([east, south], against));
        let offset = |[x, z]: Point| ((x - east) * (against[1] - south) - (z - south) * (against[0] - east)) * scale;
        let opening = clamp(1. - flank * offset(at) / 10., 0., 1.);
        let reach = foe.rifle.map_or(0., |rifle| rifle.class.issue().range);
        let mut arc = [None; PLACES];
        for (i, place) in arc.iter_mut().enumerate() {
            let out = BOUND[0] + (BOUND[1] - BOUND[0]) * self.random.draw();
            let turn = (i as f64 + self.random.draw()) / PLACES as f64 - 0.5;
            let (origin, bearing, span) = if holding {
                (post, turn * core::f64::consts::TAU, out * 1.1)
            } else if pinned {
                (at, toward + core::f64::consts::PI + turn * 3.4, out * 0.7)
            } else if flank != 0. && i < 3 && near > 7. {
                (at, toward + flank * (1.4 * opening + turn), out)
            } else {
                (at, forward + turn * 2.4, out)
            };
            *place = Some([origin[0] + span * libm::sin(bearing), origin[1] + span * libm::cos(bearing)]);
        }
        for spot in arc.into_iter().chain(holes).chain(walls).flatten() {
            let far = apart(at, spot);
            if far > DASH
                || holding && apart(post, spot) > CIRCLE * 0.9
                || !land.free(spot[0], spot[1], 0.4)
                || !land.reaches(spot[0], spot[1])
                || !Self::off_hulls(run, spot)
                || self.incoming(march.side, spot).is_some()
            {
                continue;
            }
            let straight = land.straight(at, spot, RADIUS);
            if !straight && !run.over(at, foe.lift, spot) {
                continue;
            }
            let here = ground(spot);
            let covered = !land.sees(&run.damage, muzzle, [spot[0], here + CROUCH, spot[1]]);
            let sees = Self::infantry_sight(run, [spot[0], here + MUZZLE, spot[1]], muzzle);
            let taken = self.reserved(run, march.side, foe.id, spot);
            let angle = libm::atan2(spot[0] - at[0], spot[1] - at[1]);
            let progress = if holding || pinned { 0. } else { libm::cos(angle - forward) };
            let range = apart(spot, against);
            let role = if pinned {
                if covered && !sees { 1.25 } else { 0. }
            } else {
                match task {
                    Task::Assault => progress * 0.44,
                    Task::Flank(_) => {
                        let side = flank * libm::sin(angle - toward);
                        let closing = libm::cos(angle - toward);
                        let spread = clamp(flank * offset(spot) / 10., -1., 1.);
                        0.65 * (opening * side + (1. - opening) * closing) + 0.76 * spread
                    }
                    Task::Support => {
                        if sees && range < Class::Heavy.issue().range {
                            0.4
                        } else {
                            0.
                        }
                    }
                    Task::Watch => {
                        clamp((here - ground(at)) * 0.32, -0.3, 0.5)
                            - (range - Class::Scout.issue().range * 0.75).abs() * 0.035
                    }
                }
            };
            let exposure = if pinned { 1.6 } else { 0.87 };
            let closing = if !pinned && !holding && near > reach { clamp((near - range) / 6., -1., 1.) } else { 0. };
            let worth = self.random.draw() * 0.19
                + 0.55 * progress
                + closing
                + role
                + if covered { exposure } else { 0. }
                + if sees && !pinned { 0.74 } else { 0. }
                - if straight { 0. } else { CLIMBS }
                - if range < 6. { 0.9 } else { 0. }
                - if taken { 1.2 } else { 0. };
            if worth > best.0 {
                best = (worth, Some(spot));
            }
        }
        best.1
    }
}

#[cfg(test)]
#[path = "tactics_tests.rs"]
mod tests;
