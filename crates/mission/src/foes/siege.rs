//! What a husk or a skitterling does in a mission with something of its own to break: it makes for that by the
//! mission's way, breaks the shut gate it meets, and turns on a soldier it sees or is shot by.

use super::{Enemy, Status, throng};
use crate::hold::Hold;
use crate::maths::{hypot, max, min};
use crate::operation::Operation;
use crate::run::Run;
use crate::tables::Kind;

/// How far one sees a soldier, metres, and how long it goes on after one it no longer sees, seconds. Stand-ins.
const SEES: f64 = 20.;
const RECALLS: f64 = 3.;
/// Nearer than this it needs no clear look.
const FEELS: f64 = 6.;

/// Once there is nothing left to break they come for a soldier from this far.
const HUNTS: f64 = 60.;

/// What a creature goes for.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Quarry {
    #[default]
    Player,
    /// A shut gate in its way, by its place in the hold's list.
    Gate(usize),
    /// What the mission holds.
    Core,
    /// Nothing of its own: it goes where its band does.
    Band,
}

impl Run {
    /// What it goes for from here. It never changes its mind in the middle of a strike.
    pub(super) fn quarry(&self, foe: &mut Enemy, dt: f64) -> Quarry {
        let Some(Operation::Hold(hold)) = self.operation.as_deref() else { return Quarry::Player };
        if foe.status == Status::Attack {
            return foe.after;
        }
        let far = self.near(foe.x, foe.z);
        let me = &self.player;
        let look = || {
            let eye = [foe.x, foe.lift + foe.kind.size() * 0.75, foe.z];
            self.wall_hit(eye, [me.x - eye[0], me.y - eye[1], me.z - eye[2]], 1.).is_none()
        };
        let seen = far < SEES && (far < FEELS || look());
        foe.lost = if seen || (foe.hurt > 0. && foe.field_hit.is_none_or(|at| self.t - at > 0.2)) {
            0.
        } else {
            min(99., foe.lost + dt)
        };
        let hunts = foe.lost < RECALLS || hold.finished() && far < HUNTS;
        match hold.barring(foe.x, foe.z) {
            Some(gate) if !(hunts && far < 1.4) => Quarry::Gate(gate),
            _ if hunts => Quarry::Player,
            _ => Quarry::Core,
        }
    }

    /// A tick of going for what is not a soldier: `quarry` has said which.
    pub(super) fn besiege(&mut self, hold: &mut Hold, index: usize, foe: &mut Enemy, dt: f64) {
        let bug = foe.kind == Kind::Skitter;
        let gap = hold.gap(foe.after, foe.x, foe.z);
        if foe.status == Status::Attack {
            if !foe.dealt && foe.age >= super::CONTACT_CLOSE {
                foe.dealt = true;
                if gap < super::reach(bug) {
                    hold.struck(self, foe.after, self.force(foe, bug));
                }
            }
            if foe.age > super::RECOVER_CLOSE {
                (foe.status, foe.age, foe.cool) = (Status::Walk, 0., super::rest(bug));
            }
            return;
        }
        let near = if bug { 1.06 } else { 1.45 };
        if gap < near && foe.cool <= 0. && hold.opening(self, foe.after) {
            (foe.status, foe.age, foe.dealt) = (Status::Attack, 0., false);
            self.enemy_sound(if bug { "skitter" } else { "husk" }, foe.x, foe.z);
        } else if gap > near * 0.74 {
            let pace = self.pace(foe, bug) * throng::rush(gap);
            // The mission's way is over the ground, and whoever is upstairs comes down to it first.
            let [x, z] = hold.core();
            let ground = self.land.as_deref().map_or(0., |land| land.height(x, z));
            if self.takes_stairs(index, foe, [x, ground, z], pace * dt, dt) {
                return;
            }
            let after = foe.after;
            let on = |[x, z]: [f64; 2]| hold.toward(self, after, x, z);
            let [x, z] = self.heads(foe, on([foe.x, foe.z]), &|at| Some(on(at)));
            let span = max(0.001, hypot(&[x - foe.x, z - foe.z]));
            let step = min(span, pace * dt) / span;
            (foe.x, foe.z) = (foe.x + (x - foe.x) * step, foe.z + (z - foe.z) * step);
            self.apart(index, foe, dt);
            self.keep_clear(index, foe);
        }
    }
}
