//! Indoor decisions live on the creature that made them. Orders, wounds and
//! changes of target must not reroll a strain or give a routed scout a second retreat.
use super::{Entry, Point, Spoor, gap};
use crate::json::Writer;
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Strain {
    Cinder,
    Crystal,
    Hollow,
}

impl Strain {
    pub(crate) const fn name(self) -> &'static str {
        match self {
            Self::Cinder => "cinder",
            Self::Crystal => "crystal",
            Self::Hollow => "hollow",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Tether {
    pub(crate) from: [f64; 2],
    pub(crate) at: [f64; 2],
    pub(crate) body: Option<u32>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Maneuver {
    None,
    Withdraw(Point, f64),
    Spent,
    /// A Tyrant plants the standard again when a plate breaks.
    Claim([f64; 2], u32),
    /// Search cooldown and a committed, interruptible pull on a body.
    Feed(f64, Option<Tether>),
}

impl Spoor {
    pub(crate) fn claim(&mut self, at: [f64; 2], mask: u32) {
        self.maneuver = Maneuver::Claim(at, mask & 3);
    }

    pub(crate) fn territory(self) -> Option<([f64; 2], f64)> {
        let Maneuver::Claim(at, plates) = self.maneuver else { return None };
        Some((at, 8. + f64::from(plates.count_ones()) * 1.5))
    }

    pub(super) fn regroup(self, foe: &Enemy) -> Option<Point> {
        if let Maneuver::Withdraw(goal, until) = self.maneuver
            && foe.t < until
            && self.order <= foe.t
            && !foe.wind
            && foe.status != Status::Attack
        {
            Some(goal)
        } else {
            None
        }
    }

    pub(super) fn write_maneuver(self, out: &mut Writer<'_>, foe: &Enemy) {
        if let Some(strain) = self.strain {
            out.text("strain", strain.name());
        }
        if foe.hp > 0. {
            if let Some(([x, z], radius)) = self.territory() {
                out.open("territory", "{");
                out.number("x", x);
                out.number("z", z);
                out.number("radius", radius);
                out.close("}");
            }
            if let Maneuver::Feed(until, Some(Tether { from: [from_x, from_z], at: [x, z], body })) = self.maneuver {
                out.open("tether", "{");
                out.number("x", x);
                out.number("z", z);
                out.number("fromX", from_x);
                out.number("fromZ", from_z);
                out.flag("feeding", body.is_some());
                out.number("clock", until - foe.t);
                out.close("}");
            }
        }
        out.unseen(|out| {
            out.whole("training", u32::from(self.level));
            match self.maneuver {
                Maneuver::Withdraw(goal, until) => {
                    out.list("fallback", &goal);
                    out.number("retreat", until);
                }
                Maneuver::Spent => out.flag("spent", true),
                Maneuver::Claim([x, z], plates) => {
                    out.list("banner", &[x, z]);
                    out.whole("plates", plates);
                }
                Maneuver::Feed(until, body) => {
                    out.number("feed", until);
                    if let Some(Tether { body, at, from }) = body {
                        out.whole("remains", body.unwrap_or(u32::MAX));
                        out.list("stem", &from);
                        out.list("pull", &at);
                    }
                }
                Maneuver::None => {}
            }
        });
    }
}

impl Run {
    /// Once wounded, break contact toward the largest standing knot of allies
    /// with a clear run. A lone creature, a dormant ward or a body in another
    /// room never attracts it. An order or a soldier cutting it off wins.
    pub(super) fn seek_pack(&self, foe: &mut Enemy, trail: &mut Spoor) {
        let from = [foe.x, foe.lift, foe.z];
        if let Maneuver::Withdraw(goal, until) = trail.maneuver {
            if foe.t >= until || trail.order > foe.t || gap(goal, from) <= 1.4 || self.near(foe.x, foe.z) < 2. {
                trail.maneuver = Maneuver::Spent;
                foe.spoor = Some(*trail);
            }
            return;
        }
        if trail.maneuver != Maneuver::None
            || trail.level == 0
            || trail.order > foe.t
            || !matches!(trail.entry, Entry::Hunt)
            || foe.hp > foe.full * 0.43
            || foe.hurt <= 0.
            || foe.t < trail.opening
            || foe.t >= trail.until
        {
            return;
        }
        let Some(land) = &self.land else { return };
        trail.maneuver = Maneuver::Spent;
        let friend = |other: &Enemy| {
            other.id != foe.id
                && other.hp > 0.
                && other.t >= 0.
                && other.spoor.is_some_and(|trail| {
                    !trail.sleeping() && !matches!(trail.entry, Entry::Falling(_) | Entry::Drop(_))
                })
        };
        let point = |other: &Enemy| [other.x, other.lift, other.z];
        let enemy = [self.player.x, self.player.motion.height, self.player.z];
        let mut best = f64::NEG_INFINITY;
        if gap(from, enemy) >= 2. {
            for peer in self.host.iter().filter(|peer| friend(peer)) {
                let goal = point(peer);
                let span = gap(from, goal);
                if !(3.2..=13.).contains(&span)
                    || gap(goal, enemy) < gap(from, enemy) + 1.
                    || (goal[1] - from[1]).abs() > 1.2
                    || !land.straight([foe.x, foe.z], [peer.x, peer.z], 0.42)
                {
                    continue;
                }
                let count = self
                    .host
                    .iter()
                    .filter(|other| {
                        friend(other)
                            && gap(point(other), goal) < 4.
                            && land.straight([peer.x, peer.z], [other.x, other.z], 0.2)
                    })
                    .count();
                let weight = if peer.kind == Kind::Bulwark { 2. } else { 0. };
                let score = count as f64 + weight - 0.045 * span;
                if score > best {
                    best = score;
                    trail.maneuver = Maneuver::Withdraw(goal, foe.t + 1.9 + f64::from(trail.level) * 0.38);
                }
            }
        }
        foe.spoor = Some(*trail);
    }
}
