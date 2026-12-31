//! One attack on the line and one detached patrol at a time. The actors keep their
//! normal orders, ammunition, combat and death. Only their dispatch needs tracking.
use super::{Enemy, Front, Point, Run, State, Task, Writer, gap, here, live};
use crate::conquest::Conquest;
use crate::operation::Operation;
use crate::parts::Player;
use crate::vehicle::turret::way;

/// Recruitment is synchronous. Actor IDs survive band splits, slot reuse, casualties and
/// Company changes, so a later patrol cannot inherit the earlier one's alarm.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Assault {
    post: usize,
    first: u32,
    last: u32,
    until: f64,
    warning: Option<(Point, f64)>,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Events {
    assault: Option<Assault>,
    pub(super) patrol: Option<(u32, [Point; 2])>,
    next: f64,
    turn: usize,
}

impl Events {
    pub(super) fn new(seed: u32) -> Self {
        Self { assault: None, patrol: None, next: 23. + f64::from(seed % 11), turn: 0 }
    }
}

impl Front {
    /// Switch ends on a slow clock. A blocked leg cannot pin the guardian indefinitely.
    /// Combat always takes priority, and no soldier's position is used to choose a leg.
    pub(crate) fn guard_route(&self, foe: &Enemy) -> Option<Point> {
        self.guard_lane(foe).map(|ends| ends[(self.t / 23.) as usize % 2])
    }

    pub(crate) fn guard_lane(&self, foe: &Enemy) -> Option<[Point; 2]> {
        let (id, ends) = self.events.patrol?;
        (foe.id == id).then_some(ends)
    }

    pub(super) fn attacking(&self) -> bool {
        self.events.assault.is_some()
    }

    pub(super) fn register(&mut self, post: usize, foes: &[Enemy]) {
        let (Some(first), Some(last)) = (foes.first(), foes.last()) else { return };
        self.events.assault =
            Some(Assault { post, first: first.id, last: last.id, until: self.t + 42., warning: None });
    }

    /// One radio call when an attending commander looks at the approaching attackers.
    /// A snapshot of a sighting turns the sentry and recalls the wings. Nobody is granted
    /// a target lock, and an unseen force does not announce itself to the squad.
    pub(super) fn warn(&mut self, run: &Run, op: &Operation, standing: &[(usize, Player)]) -> Option<usize> {
        let attack = self.events.assault.as_mut()?;
        let post = &self.sites[attack.post];
        let Operation::Sortie(sortie) = op else { return None };
        let raiders = run.host.iter().filter(|foe| {
            (attack.first..=attack.last).contains(&foe.id) && foe.hp > 0. && sortie.assaulting(foe, post.at)
        });
        if self.evac || self.t >= attack.until || post.state == State::Lost || raiders.clone().next().is_none() {
            self.events.assault = None;
            return None;
        }
        if let Some((_, until)) = attack.warning {
            return (self.t < until).then_some(attack.post);
        }
        if post.alarm || post.near == 0 {
            return None;
        }
        for foe in raiders {
            if !live(foe) || foe.appearance < 0.95 || !(25.0..=65.).contains(&gap(here(foe), post.at)) {
                continue;
            }
            let to = [foe.x, foe.lift + foe.size() * 0.55, foe.z];
            if standing.iter().any(|(_, body)| {
                let eye = [body.x, body.y, body.z];
                let ray: [f64; 3] = core::array::from_fn(|i| to[i] - eye[i]);
                let far = super::hypot(&ray);
                if far > 95. {
                    return false;
                }
                let look = way(body.yaw, body.pitch);
                let along = ray[0] * look[0] + ray[1] * look[1] + ray[2] * look[2];
                along >= far * 0.99 && Conquest::sight_past(run, eye, to, None)
            }) {
                let id = attack.post;
                attack.warning = Some((here(foe), self.t + 12.));
                // A local report can be inaudible to the reporting commander. Acknowledge
                // the squad on the shared net, preserving any operation-wide order.
                if self.radio.is_none_or(|(_, _, source)| source.is_some()) {
                    self.announce("Post warned. Covering the approach");
                }
                return Some(id);
            }
        }
        None
    }

    pub(super) fn reported(&self, post: usize) -> Option<Point> {
        let attack = self.events.assault.filter(|attack| attack.post == post)?;
        attack.warning.filter(|&(_, until)| self.t < until).map(|(at, _)| at)
    }

    /// Send a pair along the surveyed road. A lone post can check the road to the pad.
    /// Never detach a replacement guard, a casualty or a wing already out on a call.
    pub(super) fn sweep(&mut self, guards: &[Option<u32>; 4]) {
        if self.defense || self.evac || self.t < self.events.next {
            return;
        }
        self.events.next = self.t + 8.;
        let count = self.base_count();
        if self.sites[..count].iter().any(|site| site.alarm)
            || self.details.iter().zip(&self.friends).any(|(detail, man)| {
                // A casualty may withdraw permanently to a different post. Only a wing
                // still on an active search or response occupies the patrol slot.
                live(man) && matches!(detail.watch.duty, super::duties::Duty::Search | super::duties::Duty::Respond)
            })
        {
            return;
        }
        for offset in 0..count {
            let home = (offset + self.events.turn) % count;
            let post = &self.sites[home];
            if post.task != Task::Post || post.state == State::Lost || post.near < 2 || guards[home].is_none() {
                continue;
            }
            let target = self.sites[..count]
                .iter()
                .enumerate()
                .filter(|(id, site)| {
                    *id != home && (site.state == State::Open || site.task == Task::Post && site.state == State::Held)
                })
                .min_by(|(_, a), (_, b)| gap(post.at, a.at).total_cmp(&gap(post.at, b.at)))
                .map_or(count, |(id, _)| id);
            let mut sent = false;
            for (detail, man) in self.details.iter_mut().zip(&self.friends) {
                if detail.home == home
                    && detail.wing
                    && Some(detail.id) != guards[home]
                    && live(man)
                    && man.hp >= man.full * 0.4
                    && gap(here(man), post.at) < 12.
                    && detail.report.is_none_or(|(_, time)| self.t - time > 6.)
                {
                    detail.route = target;
                    detail.until = self.t + 24.;
                    sent = true;
                }
            }
            if sent {
                self.events.next = self.t + 78.;
                self.events.turn = home + 1;
                break;
            }
        }
    }

    pub(super) fn write_events(&self, out: &mut Writer<'_>) {
        out.unseen(|out| {
            out.number("nextAssault", self.next_raid);
            out.whole("nextPost", self.raid as u32);
            out.number("nextSweep", self.events.next);
            out.whole("nextWing", self.events.turn as u32);
            if let Some((id, ends)) = self.events.patrol {
                out.whole("wanderer", id);
                out.list("outward", &ends[0]);
                out.list("return", &ends[1]);
            }
            if let Some(attack) = self.events.assault {
                out.whole("assaultPost", attack.post as u32);
                out.whole("firstAttacker", attack.first);
                out.whole("lastAttacker", attack.last);
                out.number("assaultUntil", attack.until);
                if let Some((at, until)) = attack.warning {
                    out.list("sighting", &at);
                    out.number("alertUntil", until);
                }
            }
        });
    }
}

#[cfg(test)]
#[path = "events_tests.rs"]
mod tests;
