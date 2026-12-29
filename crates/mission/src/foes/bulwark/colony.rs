//! The living colony can reach one room beyond its host by feeding a new root
//! from an existing one. A bullet in a socket cuts the pull before anything
//! is consumed. Burning the body or dropping a shutter also breaks the link.
use crate::foes::spoor::{Maneuver, Spoor, Tactic, Tether};
use crate::maths::hypot;
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;

type Point = [f64; 2];

fn span([x, z]: Point, [other_x, other_z]: Point) -> f64 {
    hypot(&[x - other_x, z - other_z])
}

impl Spoor {
    /// Only a strike may replace the point promised to the next rake.
    /// Growth and remains occupy a spare bed, newest first, inside the same cap.
    fn sprout(&mut self, at: Point, mask: u32) {
        let mut old = core::iter::once(at).chain(self.roots().filter(|&root| Some(root) != self.graft));
        let beds = 1 + (mask & 3).count_ones() as usize;
        self.tactic = Tactic::Bed(core::array::from_fn(|index| if index < beds { old.next() } else { None }));
    }
}

impl Run {
    fn thread_clear(&self, from: Point, at: Point) -> bool {
        let Some(land) = self.land.as_ref() else { return false };
        let y = |[x, z]: Point| self.floor(x, z);
        (y(from) - y(at)).abs() <= 1.2
            && land.free(at[0], at[1], 0.4)
            && land.straight(from, at, 0.15)
            && land.sees(&self.damage, [from[0], y(from) + 0.45, from[1]], [at[0], y(at) + 0.45, at[1]])
    }

    pub(crate) fn remains(&self, body: &Enemy) -> bool {
        body.status == Status::Death
            && body.hp <= 0.
            && matches!(body.kind, Kind::Husk | Kind::Skitter)
            && body.age >= 0.85
            && body.age < 35.
            && body.ordeal.char < 0.5
            && body.ordeal.gone.is_none()
            && body.ordeal.toss.is_none()
            && (body.lift - self.floor(body.x, body.z)).abs() < 0.4
    }

    fn seek_graft(&self, foe: &Enemy, trail: Spoor) -> Option<Tether> {
        let mut best = None;
        let mut reach = 11. + f64::from(trail.level);
        let host = [foe.x, foe.z];
        for body in self.host.iter().filter(|peer| self.remains(peer)) {
            let at = [body.x, body.z];
            if trail.roots().any(|root| span(root, at) < 1.75) {
                continue;
            }
            for from in core::iter::once(host).chain(trail.roots()) {
                let gap = span(from, at);
                if gap < reach && self.thread_clear(from, at) {
                    best = Some(Tether { from, at, body: Some(body.id) });
                    reach = gap;
                }
            }
        }
        if best.is_some() {
            return best;
        }
        // A departing squad leaves its last report. Grow one stride toward
        // that point. The current position of an unseen player is never read.
        let [x, _, z] = trail.goal;
        let from = trail.roots().min_by(|&a, &b| span(a, [x, z]).total_cmp(&span(b, [x, z])))?;
        let gap = span(from, [x, z]);
        if foe.t >= trail.until || gap < 6. {
            return None;
        }
        let at = [from[0] + 4.5 * (x - from[0]) / gap, from[1] + 4.5 * (z - from[1]) / gap];
        (trail.roots().all(|root| span(root, at) > 1.75) && self.thread_clear(from, at)).then_some(Tether {
            from,
            at,
            body: None,
        })
    }

    pub(super) fn cultivate(&mut self, foe: &mut Enemy) -> bool {
        let Some(mut trail) = foe.spoor else { return false };
        if foe.t < 2. {
            return false;
        }
        let (until, pull) = match trail.maneuver {
            Maneuver::Feed(until, pull) => (until, pull),
            _ => (0., None),
        };
        let mut pulling = false;
        if let Some(Tether { from, at, body }) = pull {
            let corpse = body.and_then(|id| {
                self.host.iter().position(|foe| foe.id == id && self.remains(foe) && span([foe.x, foe.z], at) < 0.2)
            });
            if foe.hurt > 0. || body.is_some() && corpse.is_none() || !self.thread_clear(from, at) {
                self.sound_at("wireSnap", at[0], at[1]);
                trail.maneuver = Maneuver::Feed(foe.t + 4., None);
            } else if foe.t >= until {
                if let Some(index) = corpse {
                    // Same disposal and elapsed-time rules as a body torn apart
                    // by ordnance. The kill and its loot have already been paid.
                    self.leave(index, false);
                }
                trail.sprout(at, foe.mask);
                self.burst([at[0], self.floor(at[0], at[1]) + 0.25, at[1]], "#b24e56", 13, 2.3);
                trail.maneuver = Maneuver::Feed(foe.t + 7.5 - 0.65 * f64::from(trail.level), None);
            } else {
                pulling = true;
            }
        } else if foe.t >= until && foe.hurt <= 0. {
            if let Some(link) = self.seek_graft(foe, trail) {
                self.sound_at("nestRustle", link.at[0], link.at[1]);
                trail.maneuver = Maneuver::Feed(foe.t + 1.65, Some(link));
                pulling = true;
            } else {
                trail.maneuver = Maneuver::Feed(foe.t + 1.25, None);
            }
        }
        foe.spoor = Some(trail);
        if pulling && foe.status != Status::Idle {
            (foe.status, foe.age) = (Status::Idle, 0.);
        }
        pulling
    }
}
