//! The enemy can commit to a soldier or a chassis it can actually see. A locked attack belongs
//! to that target until it resolves. Never transfer a half-spent warning to the player.
use super::{Enemy, Front, Kind, Run, gap, here, live, max, min};
use crate::conquest::Conquest;
use crate::parts::Status;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Target {
    Infantry(u32),
    Armour(u32),
}
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Contact {
    foe: u32,
    enemy: Target,
}

impl Front {
    /// A strike committed to field troops is independent of the squad prey a creature tracks.
    pub(crate) fn engaging(&self, foe: u32) -> bool {
        self.contacts.iter().any(|contact| contact.foe == foe)
    }

    /// Distant combat stays live in either direction. A detached wing may fire before
    /// its quarry has closed far enough to acquire a soldier of its own.
    pub(crate) fn in_contact(&self, foe: &Enemy) -> bool {
        self.engaging(foe.id)
            || self.details.iter().zip(&self.friends).any(|(detail, man)| detail.aim == Some(foe.id) && live(man))
    }

    /// The ordinary approach radius protects the defenders while an assault closes.
    /// Check squared distances here because every distant non-field actor asks each tick.
    pub(crate) fn defended(&self, foe: &Enemy) -> bool {
        self.sites.iter().any(|site| {
            let (dx, dz) = (site.at[0] - foe.x, site.at[1] - foe.z);
            site.near > 0 && site.state != super::State::Lost && dx * dx + dz * dz < 78. * 78.
        }) || self.in_contact(foe)
    }

    /// Deployment reserves a rifleman's space before the delay that makes him visible
    /// and targetable. Dead soldiers no longer claim room for placement.
    pub(crate) fn occupied(&self, x: f64, z: f64, radius: f64) -> bool {
        self.friends.iter().any(|man| {
            let (dx, dz) = (man.x - x, man.z - z);
            man.hp > 0. && dx * dx + dz * dz <= radius * radius
        })
    }

    pub(crate) fn line(&self) -> impl Iterator<Item = &Enemy> {
        self.friends.iter().filter(|soldier| live(soldier))
    }
    pub(crate) fn strike_line(&mut self, run: &mut Run, id: u32, amount: f64) {
        let Some(soldier) = self.line().find(|soldier| soldier.id == id) else { return };
        let at = [soldier.x, soldier.lift + 0.9, soldier.z];
        core::mem::swap(&mut self.friends, &mut run.host);
        run.struck_by_army(id, amount, &["cross", "back", "chest", "gut", "clutch"], at);
        core::mem::swap(&mut self.friends, &mut run.host);
        let fell = self.friends.iter().any(|soldier| soldier.id == id && soldier.hp <= 0.);
        if fell && run.nearest(at[0], at[2]) < 65. {
            self.casualty();
        }
    }
    pub(super) fn acquire(&mut self, run: &Run) {
        let mut next = alloc::vec::Vec::with_capacity(self.contacts.len() + 4);
        for foe in &run.host {
            if !live(foe)
                || !matches!(foe.kind, Kind::Skitter | Kind::Husk)
                || foe.wind
                || foe.climb.is_some()
                || foe.ordeal.gone.is_some()
            {
                continue;
            }
            let prior = self.contacts.iter().find(|contact| contact.foe == foe.id);
            if foe.status == Status::Attack || foe.flicker.as_ref().is_some_and(|flicker| flicker.busy()) {
                if let Some(lock) = prior {
                    next.push(*lock);
                }
                continue;
            }
            // In a siege the breakthrough group keeps its gate or core order. A separate
            // element engages the garrison. A parked tank cannot distract the entire wave.
            if self.defense && !foe.id.is_multiple_of(3) {
                continue;
            }
            let from = [foe.x, foe.lift + 0.75, foe.z];
            // A nearby but concealed player must not make a visible patrol untargetable.
            let mut best = f64::INFINITY;
            let mut selected = None;
            let mut consider = |enemy: Target, to: [f64; 3], limit: f64, hull: Option<u32>| {
                let dist = gap(here(foe), [to[0], to[2]]);
                let weight = if prior.is_some_and(|contact| contact.enemy == enemy) { 0.74 } else { 1. };
                if dist > limit || dist * weight >= best || (to[1] - from[1]).abs() > 5.5 {
                    return;
                }
                if Conquest::sight_past(run, from, to, hull) {
                    selected = Some(enemy);
                    best = dist * weight;
                }
            };
            for soldier in self.line() {
                let firing = soldier.rifle.is_some_and(|gun| gun.fired.is_some_and(|at| run.t - at < 2.5));
                consider(
                    Target::Infantry(soldier.id),
                    [soldier.x, soldier.lift + 1., soldier.z],
                    if firing { 42. } else { 29. },
                    None,
                );
            }
            if foe.flicker.is_none() {
                for car in run.vehicles.iter().filter(|contact| contact.fielded && contact.intact()) {
                    consider(Target::Armour(car.id), [car.x, car.y + 1., car.z], 29., Some(car.id));
                }
            }
            if let Some(enemy) = selected {
                let body = run.soldier_by(here(foe));
                let nearby = gap(here(foe), [body.x, body.z]);
                if nearby * 0.89 >= best || !Conquest::sight_past(run, from, [body.x, body.y, body.z], None) {
                    next.push(Contact { foe: foe.id, enemy });
                }
            }
        }
        self.contacts = next;
    }

    fn pursue(&mut self, run: &mut Run, foe: &mut Enemy, enemy: Target, dt: f64) -> bool {
        let source = here(foe);
        let location = match enemy {
            Target::Infantry(id) => self
                .line()
                .find(|soldier| soldier.id == id)
                .map(|soldier| (here(soldier), soldier.lift, gap(source, here(soldier)))),
            Target::Armour(id) => run
                .vehicle(id)
                .filter(|vehicle| vehicle.fielded && vehicle.intact())
                .map(|vehicle| ([vehicle.x, vehicle.z], vehicle.y, vehicle.gap(foe.x, foe.z))),
        };
        engage(run, foe, enemy, dt, location, &mut |run, id, harm| self.strike_line(run, id, harm))
    }
}

// Front and Conquest use one attack clock, reach test and path follower. Only the target roster
// and the side to which casualties belong differ.
fn engage(
    run: &mut Run,
    foe: &mut Enemy,
    enemy: Target,
    dt: f64,
    location: Option<([f64; 2], f64, f64)>,
    strike: &mut dyn FnMut(&mut Run, u32, f64),
) -> bool {
    let source = here(foe);
    let bug = foe.kind == Kind::Skitter;
    let Some((pos, feet, dist)) = location else {
        foe.status = Status::Idle;
        foe.dealt = false;
        if let Some(flicker) = &mut foe.flicker {
            flicker.stroll(None);
        }
        foe.cool = max(foe.cool, 0.55);
        return false;
    };
    if foe.stagger.is_some_and(|t| run.t - t < 0.48) {
        return true;
    }
    let to = [pos[0], feet + 1., pos[1]];
    foe.cool -= dt;
    if let Target::Infantry(id) = enemy
        && foe.cool <= 0.
    {
        let mut body = run.player;
        body.hp = 100.;
        [body.x, body.motion.height, body.z] = [pos[0], feet, pos[1]];
        body.y = feet + 1.60;
        body.vx = 0.;
        body.vz = 0.;
        body.motion.kind = crate::traversal::Travel::Ground;
        if run.consider(foe, body, id, true) {
            return true;
        }
    }
    let side = if foe.id.is_multiple_of(2) { 1. } else { -1. };
    let mut aim = pos;
    let far = max(0.01, gap(source, pos));
    let axis = [(pos[0] - source[0]) / far, (pos[1] - source[1]) / far];
    let across = |out: f64, flank: f64| {
        [source[0] + axis[0] * out - axis[1] * flank * side, source[1] + axis[1] * out + axis[0] * flank * side]
    };
    if let Some(mut flicker) = foe.flicker.take() {
        if flicker.busy() || (foe.cool <= 0. && dist < 16.5) {
            let hit = flicker.support_shot(run, foe, to);
            if !flicker.busy() {
                foe.cool = 1.3;
            }
            foe.flicker = Some(flicker);
            if hit
                && let Target::Infantry(id) = enemy
                && Conquest::sight_past(run, [foe.x, foe.lift + 0.93, foe.z], to, None)
            {
                strike(run, id, 1.55 * foe.rank.might());
            }
            foe.status = Status::Idle;
            return true;
        }
        if dist < 16.5 {
            aim = across(if dist < 10. { -4. } else { 0. }, 4.);
        }
        flicker.stroll(Some(axis));
        foe.flicker = Some(flicker);
    } else if let Target::Infantry(id) = enemy {
        let reach = if bug { 1.65 } else { 2.05 };
        let close = dist < reach && (feet - foe.lift).abs() < if bug { 0.75 } else { 1.48 };
        if foe.status == Status::Attack {
            if !foe.dealt && foe.age >= 0.36 {
                foe.dealt = true;
                if close && Conquest::sight_past(run, [foe.x, foe.lift + 0.8, foe.z], to, None) {
                    strike(run, id, if bug { 0.72 } else { 1.25 } * foe.rank.might());
                }
            }
            if foe.age >= 0.64 {
                foe.status = Status::Idle;
                foe.age = 0.;
                foe.cool = if bug { 0.76 } else { 1.1 };
            }
            return true;
        }
        if close {
            foe.status = if foe.cool <= 0. { Status::Attack } else { Status::Idle };
            foe.age = 0.;
            foe.dealt = false;
            return true;
        }
        if bug && dist > 5. && !foe.id.is_multiple_of(3) {
            aim = across(dist * 0.65, min(5., dist * 0.45));
        }
    } else if let Target::Armour(id) = enemy
        && run.bite_vehicle(foe, id)
    {
        return true;
    }
    if let Some(land) = run.land.as_deref() {
        let dest = if aim != pos && land.free(aim[0], aim[1], 0.4) {
            [aim[0], run.grade(aim[0], aim[1]), aim[1]]
        } else {
            [pos[0], feet, pos[1]]
        };
        let step = run.pace(foe, bug) * dt;
        if let Some(next) = foe.course.guide.patrol(land, [foe.x, foe.lift, foe.z], dest, 0.38, step, run.t)
            && Conquest::off_hulls(run, [next[0], next[2]])
        {
            [foe.x, foe.lift, foe.z] = next;
            foe.status = Status::Walk;
        }
    }
    true
}

impl Run {
    pub(crate) fn battle_contact(&mut self, foe: &mut Enemy, dt: f64) -> bool {
        use crate::operation::Operation;
        let Some(Operation::Conquest(fight)) = self.operation.as_deref() else { return false };
        let Some((side, soldier, position)) = fight.quarry_at(self, foe.id) else { return false };
        let location = position.map(|(pos, y)| (pos, y, gap(here(foe), pos)));
        let mut harm = 0.;
        let acted = engage(self, foe, Target::Infantry(soldier), dt, location, &mut |_, _, damage| harm = damage);
        if harm > 0.
            && let Some(([x, z], y)) = position
        {
            self.with_operation(|op, run| {
                if let Operation::Conquest(fight) = op {
                    fight.cut_down(run, side, soldier, harm, [x, y + 0.9, z]);
                }
            });
        }
        acted
    }
}
impl Run {
    pub(crate) fn front_contact(&mut self, foe: &mut Enemy, dt: f64) -> bool {
        let Some(&Contact { enemy, .. }) =
            self.front.as_ref().and_then(|front| front.contacts.iter().find(|contact| contact.foe == foe.id))
        else {
            return false;
        };
        let Some(mut front) = self.front.take() else { return false };
        let acted = front.pursue(self, foe, enemy, dt);
        if !acted {
            front.contacts.retain(|contact| contact.foe != foe.id);
        }
        self.front = Some(front);
        acted
    }
}

// A nearby creature can turn on a scavenger. Claim only idle targets, and keep the
// existing lock through a swing. One active hunter is enough to prevent a free escort.
impl Run {
    pub(crate) fn mark_scavenger(&mut self) {
        let Some(target) = self.host.iter().find(|foe| foe.independent() && live(foe)) else { return };
        let at = here(target);
        if self.nearest(at[0], at[1]) > 55. || self.host.iter().any(|foe| foe.scavenger.is_some() && live(foe)) {
            return;
        }
        let id = target.id;
        let to = [at[0], target.lift + 1., at[1]];
        let pick = self.host.iter().position(|foe| {
            live(foe)
                && matches!(foe.kind, Kind::Skitter | Kind::Husk)
                && foe.flicker.is_none()
                && !foe.committed()
                && !foe.wind
                && foe.status != Status::Attack
                && foe.climb.is_none()
                && !self.front.as_ref().is_some_and(|front| front.engaging(foe.id))
                && gap(here(foe), at) < min(9., self.nearest(foe.x, foe.z))
                && self.rifle_sight([foe.x, foe.lift + 0.75, foe.z], to)
        });
        if let Some(index) = pick {
            self.host[index].scavenger = Some(id);
        }
    }

    pub(crate) fn scavenger_contact(&mut self, foe: &mut Enemy, dt: f64) -> bool {
        let Some(id) = foe.scavenger else { return false };
        let location = self
            .host
            .iter()
            .find(|other| other.id == id && live(other) && other.independent())
            .map(|other| (here(other), other.lift, gap(here(foe), here(other))));
        if foe.status != Status::Attack
            && location.is_none_or(|(at, feet, dist)| {
                dist > min(12., self.nearest(foe.x, foe.z))
                    || !self.rifle_sight([foe.x, foe.lift + 0.75, foe.z], [at[0], feet + 1., at[1]])
            })
        {
            foe.scavenger = None;
            return false;
        }
        let result = engage(self, foe, Target::Infantry(id), dt, location, &mut |run, actor, harm| {
            if let Some(([x, z], y, _)) = location {
                run.struck_by_army(actor, harm, &["chest", "back"], [x, y + 0.9, z]);
            }
        });
        if !result {
            foe.scavenger = None;
        }
        result
    }
}
