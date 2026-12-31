//! Only the simulation spends ammunition, breaks cover, binds a victim or applies a hit.
//! Always settle a strike after restoring the owner of the squad. A field target can never turn into a player.
use super::geometry::{blend, high};
use super::{
    Cast, Enemy,
    Move::{self, *},
    Operation, Point, Run, Status, distance, feet, max, min, sole,
};
use crate::faction::Rifle;
use crate::squad::Cause;
use crate::tables::Kind;
use crate::traversal::Travel;

impl Move {
    fn ammo(self) -> bool {
        matches!(self, Advance | Flank | Suppress | Brace | Predict | Photon | Torrent | Lance | Salvo | Breach)
    }
    fn cause(self) -> Cause {
        match self {
            Sweep | Pulse | FlankShot | Discharge | Lance | Photon | Torrent => Cause::Beam,
            Grenade | Trap | Salvo | Breach | Detonate | Rupture => Cause::Blast,
            Advance | Flank | Suppress | Brace | Predict => Cause::Gunfire,
            Stomp | Barrage | Execution | Slam | Debris | Eruption | Corruption => Cause::Shockwave,
            Bash => Cause::Blade,
            _ => Cause::Claws,
        }
    }
}
impl Rifle {
    pub(super) fn can_commit(&self, action: Move) -> bool {
        !self.blade
            && !self.reloading
            && self.suppressed <= 0.
            && (!action.ammo() || self.special_rounds() >= u32::from(action.spec().hits))
    }
}
impl Cast {
    /// A squadmate can react to the same fixed warning a player sees, until that beat lands.
    pub(crate) fn threatens(&self, run: &Run, pad: u32, body: Point) -> bool {
        !self.field
            && !self.natural()
            && !self.held
            && !self.spent
            && self.action.spec().damage > 0.
            && (!self.control() || self.victim == pad)
            && self.beat < self.hits()
            && self.touches(body, self.beat)
            && !self.blocked(run, body)
    }

    pub(crate) fn danger_ends(&self) -> f64 {
        let spec = self.action.spec();
        self.born + spec.wind + spec.active
    }

    fn blocked(&self, run: &Run, body: Point) -> bool {
        let from = self.start(self.beat);
        let to = self.end_at(self.beat);
        if matches!(self.action, Detonate | Corruption | Trap) {
            return !run.sees_attack(to, body);
        }
        !run.sees_attack(from, body)
    }
    fn interrupted(&self, foe: &Enemy, now: f64) -> bool {
        if foe.status != Status::Attack || foe.ordeal.aloft() || foe.stagger.is_some_and(|t| now - t < 0.48) {
            return true;
        }
        if self.wounds != foe.intent.disabled && matches!(self.action, Grab | Charge | Flurry) {
            return true;
        }
        if self.health <= foe.hp {
            return false;
        }
        if self.held {
            return true;
        }
        if foe.age >= self.action.spec().wind {
            return false;
        }
        match foe.kind {
            Kind::Soldier => self.action != Brace || self.health - foe.hp >= 2.,
            Kind::Bulwark => foe.shattered.is_some_and(|t| t >= self.born),
            Kind::Nest => false,
            Kind::Skitter => true,
            Kind::Husk if foe.flicker.is_some() => self.health - foe.hp >= 2.4,
            Kind::Husk => self.health - foe.hp >= 1.8 || self.control(),
        }
    }
}

impl Run {
    pub(super) fn breach_mark(&self, origin: Point, target: Point) -> Option<Point> {
        let (a, b) = (high(origin, 1.), high(target, 0.8));
        let ray = core::array::from_fn(|i| b[i] - a[i]);
        let wall = self.wall_hit(a, ray, 1.).unwrap_or(1.);
        let mut best = self.damage.nearest(a, ray, wall).map(|(_, gap)| gap);
        if let Some((_, gap)) = self.barrier_hit(a, ray, best.unwrap_or(wall)) {
            best = Some(gap);
        }
        if let Some((_, gap)) = self.land.as_ref().and_then(|land| land.field.nearest(a, ray, best.unwrap_or(wall))) {
            best = Some(gap);
        }
        let point = blend(origin, target, best?);
        (distance(point, origin) > 0.9).then_some(point)
    }

    fn break_screen(&mut self, cast: &Cast) {
        let (a, b) = (high(cast.origin, 1.), high(cast.target, 0.8));
        let ray = core::array::from_fn(|i| b[i] - a[i]);
        self.strike_cover(a, ray, 1.05, 4);
    }

    pub(crate) fn restrained(&self) -> bool {
        self.held_slot(self.prey_pad())
    }
    pub(crate) fn held_slot(&self, slot: u32) -> bool {
        self.host
            .iter()
            .any(|actor| actor.hp > 0. && actor.intent.cast.as_ref().is_some_and(|a| a.held && a.victim == slot))
    }

    /// Jump works even when exhausted. A shot from the victim or a rescuer also breaks the grip.
    pub(crate) fn break_grip(&mut self) -> bool {
        let slot = self.prey_pad();
        let mut freed = false;
        for actor in &mut self.host {
            if let Some(cast) = &mut actor.intent.cast
                && cast.held
                && cast.victim == slot
            {
                cast.held = false;
                cast.spent = true;
                freed = true;
            }
        }
        freed
    }

    fn shove(&mut self, source: Point, strength: f64) {
        let pos = sole(&self.player);
        if !self.player.motion.shovable() {
            return;
        }
        let gap = max(0.08, distance(pos, source));
        let dx = (pos[0] - source[0]) / gap;
        let dz = (pos[2] - source[2]) / gap;
        let mut at = pos;
        for _ in 0..10 {
            let next = [at[0] + dx * strength * 0.1, at[1], at[2] + dz * strength * 0.1];
            let Some(point) = self.route_end(at, next, 0.36) else { break };
            // A shove can stop against a crowd. Never push the victim into a second body.
            if self.host.iter().any(|other| {
                other.hp > 0.
                    && other.t >= 0.
                    && (other.lift - point[1]).abs() < 1.2
                    && distance(feet(other), point) < min(0.76, distance(feet(other), at))
            }) {
                break;
            }
            at = point;
        }
        if self.double().is_some() {
            self.player.x = at[0];
            self.player.z = at[2];
            self.player.y += at[1] - pos[1];
            self.player.motion.height = at[1];
        } else {
            // Somebody looks through these eyes. They are moved there, not put there.
            self.player.motion.shove([at[0] - pos[0], at[2] - pos[2]]);
        }
        self.player.vx = dx * 2.;
        self.player.vz = dz * 2.;
    }

    fn hold_or_throw(&mut self, foe: &mut Enemy, cast: &mut Cast) {
        if !cast.held {
            return;
        }
        let spec = cast.action.spec();
        let release = foe.age + 1e-8 >= spec.wind + spec.active;
        let victim = self.assault_victim(cast.victim);
        if release
            || victim.is_none_or(|point| {
                !self.sees_attack(feet(foe), sole(&point)) || distance(sole(&point), cast.target) > 1.6
            })
            || self.carrier_of(cast.victim).is_some()
        {
            if release && cast.action == Throw && victim.is_some() && self.carrier_of(cast.victim).is_none() {
                self.stand_in(cast.victim);
                self.shove(cast.origin, 3.3);
                self.stand_back();
            }
            cast.held = false;
            cast.spent = true;
        }
    }

    /// Signals use the same sight and allegiance tests as a new decision. Never rewrite an existing lock.
    fn coordinate(&mut self, foe: &Enemy, cast: &Cast) {
        let aim = cast.target;
        let mut count = 0;
        if foe.independent() {
            return;
        }
        let allies = foe.kind == Kind::Soldier;
        let limit = if cast.action == Guard { 4 } else { 2 };
        for i in 0..self.host.len() {
            let peer = &self.host[i];
            if peer.id == foe.id
                || peer.independent()
                || (peer.kind == Kind::Soldier) != allies
                || peer.hp <= 0.
                || peer.t < 0.
                || !matches!(peer.kind, Kind::Soldier | Kind::Skitter | Kind::Husk)
                || distance(cast.origin, feet(peer)) > if cast.action == Guard { 6. } else { 16. }
                || !self.sees_attack(cast.origin, feet(peer))
            {
                continue;
            }
            if cast.action == Guard {
                self.host[i].intent.protected = self.t + cast.action.spec().active;
            } else {
                if peer.status == Status::Attack
                    || peer.flicker.as_ref().is_some_and(crate::flicker::Flicker::busy)
                    || peer.rifle.is_some_and(|rifle| rifle.reloading)
                    || !self.sees_attack(feet(peer), aim)
                {
                    continue;
                }
                let peer = &mut self.host[i];
                peer.prey = cast.victim;
                peer.intent.rallied = self.t + 2.6;
                peer.cool = min(peer.cool, 0.22 + f64::from(count) * 0.45);
                peer.intent.next = self.t + 0.28 + f64::from(count) * 0.46;
            }
            count += 1;
            if count >= limit {
                break;
            }
        }
    }

    fn field_strike(&mut self, foe: &Enemy, cast: &Cast, amount: f64) -> bool {
        let touches = |point| cast.touches(point, cast.beat) && !cast.blocked(self, point);
        if foe.scavenger == Some(cast.victim) {
            let Some(target) =
                self.host.iter().find(|other| other.id == cast.victim && other.independent() && other.hp > 0.)
            else {
                return false;
            };
            let at = feet(target);
            if !touches(at) {
                return false;
            }
            self.struck_by_army(cast.victim, amount, &["chest", "back"], [at[0], at[1] + 0.9, at[2]]);
            return true;
        }
        if let Some(Operation::Conquest(job)) = self.operation.as_deref() {
            let Some((side, id, Some(([x, z], y)))) = job.quarry_at(self, foe.id) else { return false };
            if id != cast.victim || !touches([x, y, z]) {
                return false;
            }
            self.with_operation(|op, run| {
                if let Operation::Conquest(job) = op {
                    job.cut_down(run, side, id, amount, [x, y + 0.9, z]);
                }
            });
            return true;
        }
        let found = self
            .front
            .as_ref()
            .and_then(|front| front.line().find(|actor| actor.id == cast.victim))
            .is_some_and(|actor| touches(feet(actor)));
        if found && let Some(mut front) = self.front.take() {
            front.strike_line(self, cast.victim, amount);
            self.front = Some(front);
        }
        found
    }

    fn impact(&mut self, foe: &mut Enemy, cast: &mut Cast) -> bool {
        let action = cast.action;
        let spec = action.spec();
        if matches!(action, Guard | Order | Mark) {
            self.coordinate(foe, cast);
            if action == Guard {
                foe.intent.protected = self.t + spec.active;
            }
            if action == Order && foe.spoor.is_some() {
                self.direct_escorts(foe, [cast.target[0], cast.target[2]]);
            }
            return true;
        }
        if action.ammo()
            && let Some(rifle) = &mut foe.rifle
        {
            rifle.spend_special();
        }
        if spec.damage == 0. {
            return true;
        }
        let scale = if self.land.is_some() && foe.flicker.is_none() && matches!(foe.kind, Kind::Husk | Kind::Skitter) {
            0.60
        } else {
            1.
        };
        let damage = spec.damage * foe.rank.might() * scale;
        if cast.field {
            let struck = self.field_strike(foe, cast, damage * 0.15);
            self.break_cover(cast);
            return struck;
        }
        let source = cast.start(cast.beat);
        let mut connected = false;
        for (slot, _) in self.afoot() {
            if cast.control() && cast.victim != slot {
                continue;
            }
            let Some(body) = self.assault_victim(slot) else { continue };
            if cast.control() && !matches!(body.motion.kind, Travel::Ground | Travel::Slide) {
                continue;
            }
            let point = sole(&body);
            if !cast.touches(point, cast.beat) || cast.blocked(self, point) {
                continue;
            }
            if action.ammo() && !matches!(action, Salvo | Breach) {
                let muzzle = high(source, crate::faction::MUZZLE);
                let chest = high(point, 1.);
                let ray = core::array::from_fn(|i| chest[i] - muzzle[i]);
                if self.ally_in_lane(foe.id, muzzle, ray, 1.) {
                    continue;
                }
            }
            if cast.control() && !cast.held && self.grip_grace.iter().any(|&(pad, until)| pad == slot && until > self.t)
            {
                continue;
            }
            self.stand_in(slot);
            self.harm(action.cause(), source[0], source[2], damage);
            if self.player.hp > 0. {
                if cast.control() {
                    if !cast.held {
                        self.grip_grace.push((slot, self.t + spec.active + 3.2));
                    }
                    cast.held = true;
                    cast.health = foe.hp;
                    self.player.vx = 0.;
                    self.player.vz = 0.;
                }
                let push = match action {
                    Charge | Discharge => 1.6,
                    Bash | Slam | Execution => 0.96,
                    Torrent => 0.42,
                    _ => 0.,
                };
                if push > 0. {
                    self.shove(source, push);
                }
            }
            self.stand_back();
            connected = true;
        }
        self.break_cover(cast);
        connected
    }

    /// Resolve shelter first, whether the target was a player or a soldier in either army.
    fn break_cover(&mut self, cast: &Cast) {
        if cast.action == Breach {
            self.break_screen(cast);
        } else if matches!(cast.action, Salvo | Grenade | Debris) {
            let end = cast.end_at(cast.beat);
            if self.sees_attack(cast.start(cast.beat), end) {
                let [x, y, z] = high(end, 0.38);
                self.shatter(x, z, y, cast.action.spec().radius);
            }
        }
    }

    fn recover_special(&self, foe: &mut Enemy, cast: &Cast) {
        foe.status = Status::Idle;
        foe.age = 0.;
        foe.lift = cast.floor;
        foe.dealt = false;
        foe.wind = false;
        if self.t - cast.born + 1e-8 < cast.end() {
            foe.intent.follow = false;
        }
        foe.cool = if foe.kind == Kind::Bulwark { 1.95 } else { 0.45 };
        if let Some(gun) = &mut foe.rifle {
            gun.end_special(&mut foe.cool);
        }
        if let Some(flicker) = &mut foe.flicker {
            flicker.stroll(None);
        }
    }

    pub(crate) fn resolve_assault(&mut self, foe: &mut Enemy) {
        let Some(mut cast) = foe.intent.cast.take() else { return };
        if foe.hp <= 0. || foe.status == Status::Death {
            return;
        }
        if cast.natural() {
            if foe.status == Status::Attack {
                if foe.dealt {
                    cast.beat = 1;
                }
                foe.intent.cast = Some(cast);
            }
            return;
        }
        foe.age = self.t - cast.born;
        if self.stage.stand_down || self.stage.strafe || cast.interrupted(foe, self.t) || !cast.travel(self, foe) {
            self.recover_special(foe, &cast);
            return;
        }
        self.hold_or_throw(foe, &mut cast);
        let spec = cast.action.spec();
        if cast.action == Trap && foe.age + 1e-8 >= spec.wind + spec.active {
            cast.spent = true
        }
        while !cast.spent && cast.beat < cast.hits() && foe.age + 1e-8 >= cast.time(cast.beat) {
            // Burning or moving the marked corpse breaks the sequence. Never substitute another body.
            if cast.action == Detonate {
                let id = cast.remains[usize::from(cast.beat)];
                let at = cast.end_at(cast.beat);
                let Some(i) = self
                    .host
                    .iter()
                    .position(|body| body.id == id && self.remains(body) && distance(feet(body), at) < 0.2)
                else {
                    self.recover_special(foe, &cast);
                    return;
                };
                self.leave(i, false);
            }
            cast.hit = self.impact(foe, &mut cast);
            if !cast.hit && cast.action == Trap {
                break;
            }
            if cast.action == Trap {
                cast.triggered = Some(foe.age);
            }
            if !cast.hit && cast.control() {
                cast.spent = true;
            }
            cast.beat += 1;
            foe.dealt = true;
        }
        if foe.age + 1e-8 >= cast.end() || cast.triggered.is_some_and(|at| foe.age + 1e-8 >= at + spec.recovery) {
            self.recover_special(foe, &cast)
        } else {
            foe.intent.cast = Some(cast);
        }
    }
}
