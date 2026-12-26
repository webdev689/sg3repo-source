//! Injuries and the single lethal transition for the relay detachment.
//! The room chooses the reaction. It also settles droplets on the ground so movement,
//! pause and camera turns cannot move or duplicate the deposits.
mod falls;
mod targets;
use crate::json::Writer;
use crate::maths::{clamp, max};
use crate::parts::{Drop, Enemy, HitKind, Stain, Status, Wound};
use crate::rank::Rank;
use crate::run::Run;
use crate::tables::Gun;
use falls::Fall;
pub(crate) use falls::Falls;
use targets::Site;

/// A player's strike and the scripted Fletcher pass share the same rig but only a player earns loot.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Blast {
    Local,
    Strike,
    Fletcher,
}

#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Aftermath {
    fall: Option<Fall>,
    finish: Option<(f64, Site)>,
    limp: bool,
}

impl Aftermath {
    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.flag("limp", self.limp);
        if let Some(fall) = self.fall {
            out.text("fall", fall.name);
            out.whole("take", fall.take);
            out.flag("mirror", fall.mirror);
        }
        if let Some((age, site)) = self.finish {
            out.number("finishAt", age);
            out.text("finishZone", site.zone);
            out.number("finishSide", f64::from(site.side));
        }
    }

    pub(crate) fn limping(self) -> bool {
        self.limp
    }
}

fn moving(foe: &Enemy) -> Option<usize> {
    if foe.fallout.finish.is_some() {
        return None;
    }
    targets::track(foe.fallout.fall?.name, foe.age)
}

/// The walking and sprint rigs face the direction of travel. Shots,
/// reloads and aiming hold the feet still and face the weapon bearing.
fn facing(foe: &Enemy) -> f64 {
    let Some(gun) = &foe.rifle else { return 0. };
    if foe.status == Status::Walk { gun.heading } else { gun.facing }
}

/// The wound's zone and the falls that suit it: anatomy before power, then whichever was not just seen.
fn reaction(foe: &Enemy, gun: Gun, bearing: f64, across: f64, height: f64) -> (usize, &'static [&'static str]) {
    let side = across.abs();
    if height >= 1.53 && side < 0.19 {
        return (0, &["head", "neck"]);
    }
    if height >= 1.43 && side < 0.125 {
        return (1, &["neck", "head"]);
    }
    if height < 0.87 {
        return (4, &["leg", "knee"]);
    }
    if side > 0.225 {
        return (3, &["arm", "elbow"]);
    }
    if gun == Gun::Gatling && foe.wounds.iter().any(|w| w.j == 3 || w.j == 4) {
        return (1, &["cross", "chest", "sky"]);
    }
    if libm::cos(bearing) > 0.62 {
        return (1, &["back", "crawl", "clutch"]);
    }
    // Most of a horde is shot here, so a wound to the body has the most ways down.
    if height < 1.11 {
        (2, &["gut", "chest", "crawl", "clutch"])
    } else {
        (1, &["chest", "gut", "reach", "clutch", "sky"])
    }
}

impl Run {
    /// The same footprint as the induction deck in scene/effects.ts. The raised cap
    /// covers the soil. A shot through a moving joint uses that joint's deck.
    pub(crate) fn rifle_floor(&self, x: f64, z: f64) -> f64 {
        let dz = z + 101.;
        if self.land.is_none() && x * x + dz * dz < 1.83 * 1.83 { 0.121 } else { -self.crater_depth(x, z) }
    }

    pub(crate) fn rifle_origin(&self, foe: &Enemy) -> f64 {
        let feet = if self.land.is_some() { self.soles(foe) } else { foe.lift + self.rifle_floor(foe.x, foe.z) };
        feet + 0.018
    }

    /// Only a run with no nearer obstruction may interrupt an ongoing fall.
    /// All prior kill and chain awards stand.
    pub(crate) fn finish_site(&self, foe: &Enemy, across: f64, y: f64) -> Option<(&'static str, i8)> {
        let track = moving(foe)?;
        let height = y - self.rifle_origin(foe);
        // A fall turned left for right is hit where its picture shows it: the same joints, seen in a glass.
        let yaw = self.player.yaw;
        let turned = foe.fallout.fall.is_some_and(|fall| fall.mirror);
        let (seen, faced, across) = if turned { (-yaw, -facing(foe), -across) } else { (yaw, facing(foe), across) };
        let site = targets::strike(track, foe.age, seen, faced, across, height)?;
        Some((site.zone, site.side))
    }

    pub(crate) fn finish_fall(&mut self, index: usize, zone: &'static str, side: i8, at: [f64; 3]) {
        let foe = &mut self.host[index];
        if moving(foe).is_some() {
            foe.fallout.finish = Some((foe.age, Site { zone, side }));
            self.burst(at, "#922d31", 8, 2.8);
        }
    }

    pub(crate) fn rifle_hit(&mut self, index: usize, gun: Gun, power: f64, at: [f64; 3]) {
        let foe = &self.host[index];
        let yaw = self.player.yaw;
        let across = (at[0] - foe.x) * libm::cos(yaw) + (at[2] - foe.z) * libm::sin(yaw);
        let height = at[1] - self.rifle_origin(foe);
        let (zone, falls) = reaction(foe, gun, yaw - facing(foe), across, height);
        // A precision shot must actually intersect the head. The assisted edge of the
        // silhouette cannot turn a high miss into a headshot. A Major's helmet takes the first.
        let damage = if zone == 0 && height <= foe.kind.size() {
            if foe.rank < Rank::Major { foe.hp } else { power * 3. }
        } else if zone == 3 || zone == 4 {
            power * 0.8
        } else {
            power
        };
        self.soldier_damage(index, damage, zone, falls, at, true);
    }

    /// A round from a soldier on the squad's side of the field, or at one of them: a hit, and a fall, that is nobody's
    /// on the squad, so it never reads as the player's streak or mark.
    pub(crate) fn struck_by_army(&mut self, id: u32, damage: f64, falls: &[&'static str], at: [f64; 3]) {
        let Some(index) = self.host.iter().position(|foe| foe.id == id && foe.hp > 0.) else { return };
        let (chain, last, kills, kind) = (self.chain, self.last_kill, self.kills, self.hit_kind);
        self.soldier_damage(index, damage, 2, falls, at, false);
        (self.chain, self.last_kill, self.kills, self.hit_kind) = (chain, last, kills, kind);
    }

    pub(crate) fn soldier_damage(
        &mut self,
        index: usize,
        damage: f64,
        zone: usize,
        falls: &[&'static str],
        at: [f64; 3],
        player_hit: bool,
    ) {
        let before = self.host[index].hp;
        self.host[index].hp -= damage;
        if player_hit {
            self.report_damage(index, before, at, None);
        }
        let foe = &mut self.host[index];
        foe.hurt = 0.16;
        if foe.hp <= 0. {
            let bearing = facing(foe);
            if let Some(gun) = &mut foe.rifle {
                gun.facing = bearing;
            }
            foe.fallout.fall = Some(self.falls.next(falls, foe.id));
            if player_hit {
                self.kill(index);
            } else {
                self.fell(index);
            }
            self.hit_kind = HitKind::Kill;
            return;
        }
        let [x, y, z] = at;
        let t = self.t;
        let yaw = self.player.yaw;
        foe.fallout.limp |= zone == 4;
        // A repeat hit reopens the same site. The old drops already in flight still land.
        foe.wounds.retain(|wound| wound.j != zone);
        foe.wounds.push(Wound { j: zone, x, y, z, yaw, born: t, next: t, n: 0 });
        self.enemy_sound("flesh", x, z);
        self.burst(at, "#922d31", 7, 1.95);
    }

    /// A strike or the Fletcher pass kills outright. Frags and pressure cells retain
    /// their falloff, but use the same close detonation and follow-up rules.
    pub(crate) fn blast_soldier(&mut self, index: usize, distance: f64, source: Blast) {
        let damage = self.host[index].hp;
        self.splash_soldier(index, distance, damage, source);
    }

    pub(crate) fn splash_soldier(&mut self, index: usize, distance: f64, damage: f64, source: Blast) {
        let foe = &self.host[index];
        let floor = self.rifle_origin(foe);
        let at = [foe.x, floor + 0.72, foe.z];
        if foe.hp <= 0. {
            self.finish_fall(index, Site::BLAST.zone, Site::BLAST.side, at);
            return;
        }
        let direct = distance < if source == Blast::Local { 1.36 } else { 1.95 };
        let falls: &[_] = if direct { &["gib"] } else { &["blast", "cross"] };
        self.soldier_damage(index, damage, 2, falls, at, source != Blast::Fletcher);
    }

    pub(crate) fn advance_injury(&mut self, foe: &mut Enemy) {
        if foe.hp <= 0. {
            // Gun, explosive and air pass kills land at different points in the tick.
            // The absolute clock gives all three the same frame of contact.
            foe.age = self.t - foe.down_at.unwrap_or(self.t);
        } else {
            let floor = self.rifle_origin(foe);
            for wound in &mut foe.wounds {
                if wound.next > self.t || wound.n >= 8 {
                    continue;
                }
                let phase = f64::from(foe.id) + f64::from(wound.n) * 2.4;
                let (dx, dz) = (libm::cos(wound.yaw), libm::sin(wound.yaw));
                let side = 0.075 * libm::sin(phase);
                let height = match wound.j {
                    0 => 1.56,
                    1 => 1.27,
                    2 => 0.96,
                    3 => 1.12,
                    _ => 0.43,
                };
                let speed = if wound.n == 0 { 1.32 } else { 0.12 };
                let vy = if wound.n < 2 { 0.4 } else { 0. };
                // The entry spray begins at the actual impact, then leakage
                // follows the injured soldier as it leaves this position.
                let (x, y, z) = if wound.n == 0 {
                    (wound.x, max(floor + 0.04, wound.y), wound.z)
                } else {
                    (foe.x + side * dx, floor + height, foe.z + side * dz)
                };
                let vx = (0.11 * libm::cos(phase)) * dx + speed * dz;
                let vz = (0.11 * libm::cos(phase)) * dz - speed * dx;
                let mut flight = 0.;
                for _ in 0..2 {
                    let surface = self.rifle_floor(x + vx * flight, z + vz * flight);
                    let gap = y - surface - if surface > 0. { 0.004 } else { 0.023 };
                    flight = (vy + roots::sqrt(vy * vy + 26.4 * max(0., gap))) / 13.2;
                }
                foe.drops.push(Drop { x, y, z, vx, vy, vz, born: self.t, amber: false, flight });
                wound.n += 1;
                wound.next = self.t + 0.095 + 0.062 * f64::from(wound.n);
            }
        }
        for i in (0..foe.drops.len()).rev() {
            let drop = foe.drops[i];
            if self.t - drop.born < drop.flight {
                continue;
            }
            let x = drop.x + drop.vx * drop.flight;
            let z = drop.z + drop.vz * drop.flight;
            let stain = self
                .marks
                .iter_mut()
                .find(|mark| mark.kind == Stain::Seep && (mark.x - x).abs() < 0.15 && (mark.z - z).abs() < 0.15);
            if let Some(stain) = stain {
                stain.radius = clamp(stain.radius + 0.023, 0.10, 0.32);
                stain.born = self.t;
            } else {
                self.stain(x, z, Stain::Seep, 0.105);
            }
            foe.drops.remove(i);
        }
    }
}
