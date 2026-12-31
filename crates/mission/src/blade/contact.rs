//! Convert the range trial's engaged target into a visible mission contact.
//! Resolve the strike at the hit frame, never against a stale pose from the windup.
use super::{IMPACT, Move};
use crate::maths::{ease, min};
use crate::outgoing::mission_damage;
use crate::parts::HitKind;
use crate::run::Run;
use crate::tables::Kind;
use crate::tick::DT;

#[derive(Clone, Copy)]
struct Contact {
    index: usize,
    across: f64,
    distance: f64,
    at: [f64; 3],
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Arc {
    Approach,
    Primary,
    Sweep,
}

impl Run {
    fn blade_contact(&self, index: usize, cut: Move, arc: Arc) -> Option<Contact> {
        let foe = &self.host[index];
        if foe.phased() || foe.hp <= 0. || foe.t < 0. || foe.brood_id.is_some() && foe.appearance < 0.42 {
            return None;
        }
        let (across, depth, _, distance) = self.sight(foe.x, foe.z)?;
        let reach = self.soldier.melee.stroke(cut).reach;
        // The lunge and plunge ranges acquire a target for the approach. At contact the
        // edge must actually reach it, even if it came into view late or a ledge stopped us.
        let horizontal = if arc != Arc::Approach && matches!(cut, Move::Lunge | Move::Plunge) {
            self.soldier.melee.stroke(Move::Heavy).reach
        } else {
            reach
        };
        if distance > horizontal || across.abs() > 0.55 + depth * if arc == Arc::Sweep { 1. } else { 0.4 } {
            return None;
        }
        let me = self.player;
        let foot = if foe.kind == Kind::Soldier {
            self.rifle_origin(foe)
        } else {
            foe.lift - self.ground_dig(foe.x, foe.z, foe.lift)
        };
        let y = foot + foe.size() * 0.55;
        if (me.y - y).abs() > reach {
            return None;
        }
        let eye = [me.x, me.y, me.z];
        let direction = [foe.x - me.x, y - me.y, foe.z - me.z];
        if self.field_hit(eye, direction, 1.).is_some() {
            return None;
        }
        Some(Contact { index, across, distance, at: [foe.x, y, foe.z] })
    }

    fn engaged(&self, cut: Move, arc: Arc) -> Option<Contact> {
        (0..self.host.len())
            .filter_map(|index| self.blade_contact(index, cut, arc))
            .min_by(|a, b| a.across.abs().total_cmp(&b.across.abs()).then_with(|| a.distance.total_cmp(&b.distance)))
    }

    /// Sweep a short step at a time before normal traversal resolves the candidate position.
    /// Keep the target's world pose intact for everyone else in the room.
    pub(crate) fn blade_approach(&self, x: f64, z: f64) -> (f64, f64) {
        let Some(swing) = self.blade.swing else { return (x, z) };
        if !matches!(swing.cut, Move::Lunge | Move::Plunge) || swing.struck {
            return (x, z);
        }
        let close = |at| ease((swing.phase(self.soldier.melee, at) - 0.16) / (IMPACT - 0.16));
        let (before, now) = (close(self.t - DT), close(self.t));
        if now <= before {
            return (x, z);
        }
        let Some(target) = self.engaged(swing.cut, Arc::Approach) else { return (x, z) };
        // A lunge or plunge leaves room for the next light cut, even with the short fighting knife.
        let stop = min(2.3, self.soldier.melee.stroke(Move::Cross).reach - 0.2);
        if target.distance <= stop {
            return (x, z);
        }
        let me = self.player;
        let dx = (target.at[0] - me.x) / target.distance;
        let dz = (target.at[2] - me.z) / target.distance;
        // Turning onto another target must not spend skipped or obstructed travel in one tick.
        let span = self.soldier.melee.stroke(swing.cut).reach - stop;
        let step = min(span, (target.distance - stop) / (1. - before)) * (now - before);
        let mut moved = 0.;
        while moved < step {
            let next = min(step, moved + 0.08);
            if self.support(x + next * dx, z + next * dz) > me.motion.height + 0.08 {
                break;
            }
            moved = next;
        }
        (x + moved * dx, z + moved * dz)
    }

    /// At contact the edge is below the sight. A lunge's approach never extends the blade itself.
    fn cut_cover(&mut self, cut: Move) -> bool {
        if self.guessed() || matches!(cut, Move::Draw | Move::Sheathe) {
            return false;
        }
        let me = self.player;
        let from = [me.x, me.y - 0.32, me.z];
        let force = if matches!(cut, Move::Heavy | Move::Plunge | Move::Rising) { 2 } else { 1 };
        let reach =
            self.soldier.melee.stroke(if matches!(cut, Move::Lunge | Move::Plunge) { Move::Heavy } else { cut }).reach;
        if !self.strike_cover(from, self.looking(), min(reach, 3.), force) {
            return false;
        }
        self.sound("bladeImpact");
        true
    }

    pub(super) fn hit_blade(&mut self, cut: Move) -> bool {
        let Some(primary) = self.engaged(cut, Arc::Primary) else {
            let reach = self.soldier.melee.stroke(cut).reach;
            return self.cut_membrane(reach) || self.cut_cover(cut);
        };
        self.hit = 1.;
        self.hit_kind = HitKind::Hit;
        self.sound("bladeImpact");
        let damage = self.soldier.melee.damage(cut, self.soldier.melee_tier, self.soldier.melee_plus);
        self.strike(primary, damage, cut);
        if matches!(cut, Move::Heavy | Move::Rising | Move::Plunge) {
            for index in 0..self.host.len() {
                if index != primary.index
                    && let Some(other) = self.blade_contact(index, cut, Arc::Sweep)
                    && (other.across - primary.across).abs() > 0.4
                {
                    self.strike(other, damage * 0.55, cut);
                }
            }
        }
        true
    }

    fn strike(&mut self, target: Contact, power: f64, cut: Move) {
        // Follow the R5 edge through impact. Dorset's overhead reaction releases several pieces.
        let (direction, falls): (_, &[&'static str]) = match cut {
            Move::Quick | Move::Lunge => ("left", &["arm", "elbow"]),
            Move::Cross => ("left", &["neck", "arm"]),
            Move::Return => ("right", &["elbow", "arm"]),
            Move::Rising => ("rise", &["leg", "knee"]),
            Move::Heavy | Move::Plunge => ("plunge", &["cross", "neck"]),
            Move::Draw | Move::Sheathe => return,
        };
        let Contact { index, at, .. } = target;
        let foe = &self.host[index];
        let damage = mission_damage(foe, power);
        match foe.kind {
            Kind::Soldier => return self.soldier_damage(index, damage, 1, falls, at, true),
            Kind::Bulwark => {
                // All swings respect the core lock, intact armour and organ break order.
                let Some(hit) = self.target(foe).filter(|hit| !hit.shield) else {
                    self.hit_kind = HitKind::Guard;
                    self.enemy_sound("crack", at[0], at[2]);
                    return;
                };
                if let (Some(part), Some(point)) = (hit.part, hit.point) {
                    self.wound(index, part, damage, point);
                }
            }
            Kind::Husk | Kind::Skitter | Kind::Nest => {
                self.lattice_hit(index, damage, at);
                // A Flicker keeps its own shatter. Record the lethal cut once, before the player can turn.
                let foe = &mut self.host[index];
                if foe.hp <= 0. && foe.flicker.is_none() && foe.kind != Kind::Nest {
                    foe.blade_cut = Some(direction);
                    foe.down_yaw = Some(self.player.yaw);
                }
                self.burst(at, "#e7472b", 8, 3.);
            }
        }
        if self.host[index].hp <= 0. {
            self.kill(index);
            self.hit_kind = HitKind::Kill;
        }
    }
}
