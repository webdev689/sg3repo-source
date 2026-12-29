//! One army can give one of its existing sections a special assignment. Flags, reports and the
//! section's normal roads are its only inputs. No second clock for combat or source of replacements.

use super::{CIRCLE, Conquest, Run, Side, Writer, min};
use crate::rank::Class;
use crate::tables::Gun;

/// Twelve enlistments, three four-man sections. The cycle survives partial reinforcement waves
/// and bailouts. It draws no combat randomness. Each pair of frames shares the kit baked for its class.
pub(super) fn roster(faction: Gun, sent: u32) -> (Class, u8) {
    let frames = match faction {
        // Closely spaced automatic assault pairs.
        Gun::Crimson => [0, 0, 3, 1, 0, 1, 2, 5, 0, 1, 3, 4],
        // Burst rifles and a marksman covering the long way round.
        Gun::Jovian => [1, 0, 5, 3, 1, 0, 2, 1, 0, 1, 4, 5],
        // Heavy relief columns.
        Gun::Saturnian => [1, 0, 2, 3, 0, 1, 3, 5, 1, 0, 2, 4],
        // Dorset scouts operate from a burst rifle screen.
        _ => [1, 0, 4, 2, 1, 0, 3, 5, 1, 1, 4, 0],
    };
    let variant = frames[sent as usize % frames.len()];
    let class = [Class::Light, Class::Heavy, Class::Scout][usize::from(variant / 2)];
    (class, variant)
}

/// Minimum interval between starts, even if a section is lost immediately. Post orders last through
/// a few reassessments. A crossing keeps its own travel, arrival, recall and return rules instead.
const INTERVAL: f64 = 20.;
const COMMIT: f64 = 12.;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Directive {
    // At most eleven sections, seven posts and five crossings. Keep this inline in each army.
    pub(super) section: u8,
    post: u8,
    route: Option<u8>,
    until: f64,
}

impl Conquest {
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    fn alarm(&self, run: &Run, side: Side, goal: usize) -> bool {
        let Some(point) = self.posts.get(goal) else { return false };
        point.holder == Some(side)
            && (point.slips()
                || point.near[side.other() as usize] > 0.
                || side == Side::Theirs && run.standing_within(point.at[0], point.at[1], CIRCLE) > 0)
    }

    /// The garrison can ask for relief while a fight is still on the approach. The witness, time,
    /// distance and exclusion of other flag fights are exactly those used by a patrol.
    fn relief_call(&self, run: &Run, side: Side, goal: usize) -> bool {
        let post = &self.posts[goal];
        post.holder == Some(side) && (self.alarm(run, side, goal) || self.reports(run, side, post.at) >= 2.)
    }

    /// Patrols are away from the line. A straggler alone cannot lead a column.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(super) fn column(&self, side: Side, id: usize, goal: usize) -> usize {
        self.army(side)
            .sections
            .iter()
            .enumerate()
            .filter(|(other, team)| *other != id && team.count >= 2 && team.goal == goal && team.patrol.is_none())
            .count()
    }

    #[cfg_attr(target_arch = "wasm32", inline(never))]
    fn free_section(&self, run: &Run, side: Side, id: usize) -> bool {
        let army = self.army(side);
        let team = &army.sections[id];
        self.won.is_none()
            && self.outcome.is_none()
            && team.count >= 2
            && !army.worn(0.12)
            && team.push.is_none_or(|(_, until, _)| self.t >= until)
            && self.committed(run, side, id).is_none()
            && !self.needed(run, side, self.posts.len())
    }

    pub(super) fn can_direct(&self, run: &Run, side: Side, id: usize) -> bool {
        let army = self.army(side);
        army.directive.is_none()
            && self.t >= army.next_directive
            && army.sections.iter().filter(|team| team.count > 0).count() >= 3
            && self.free_section(run, side, id)
    }

    pub(super) fn direct(&mut self, side: Side, section: usize, post: usize, route: Option<usize>) {
        let army = &mut self.armies[side as usize];
        army.directive = Some(Directive {
            section: section as u8,
            post: post as u8,
            route: route.map(|id| id as u8),
            until: self.t + COMMIT,
        });
        army.next_directive = self.t + INTERVAL;
    }

    /// Refresh after orders and replacements as well as before reassessment. A subsequent wave that
    /// changes the destination or replaces a lost section must not inherit the old section's call.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(super) fn review_directive(&mut self, run: &Run, side: Side) {
        let army = self.army(side);
        let Some(order) = army.directive else { return };
        let (section, post) = (usize::from(order.section), usize::from(order.post));
        let team = &army.sections[section];
        let valid = team.goal == post
            && team.patrol.map(|patrol| patrol.route) == order.route.map(usize::from)
            && self.free_section(run, side, section)
            && if order.route.is_some() {
                true
            } else if self.t >= order.until {
                false
            } else {
                match self.colours[side as usize] {
                    Gun::Crimson => self.posts[post].holder != Some(side) && self.column(side, section, post) == 1,
                    Gun::Saturnian => self.relief_call(run, side, post),
                    _ => false,
                }
            };
        if !valid {
            self.armies[side as usize].directive = None;
        }
    }

    /// Crimson sends a second section to a single advancing one. Saturnian turns back to relieve a
    /// threatened flag. Both stay within reach and decline a long diversion from a better approach.
    pub(super) fn field_post(&mut self, run: &Run, side: Side, id: usize, normal: usize) -> Option<usize> {
        let army = self.army(side);
        let team = &army.sections[id];
        if let Some(order) = army.directive {
            return (id == usize::from(order.section) && order.route.is_none() && self.free_section(run, side, id))
                .then_some(usize::from(order.post));
        }
        let faction = self.colours[side as usize];
        if !matches!(faction, Gun::Crimson | Gun::Saturnian)
            || team.patrol.is_some()
            || self.t < team.back
            || !self.can_direct(run, side, id)
            || faction == Gun::Crimson && (self.alarm(run, side, team.goal) || self.alarm(run, side, normal))
        {
            return None;
        }
        let land = run.land.as_deref()?;
        let distance = |post: usize| land.by_road(&self.roads[post], team.at);
        let limit = min(distance(normal) + 65., 210.);
        let post = (0..self.posts.len())
            .filter(|&i| {
                if faction == Gun::Crimson {
                    self.posts[i].holder != Some(side) && self.column(side, id, i) == 1
                } else {
                    self.relief_call(run, side, i)
                        && self.column(side, id, i) < 2
                        && (i == normal || !self.alarm(run, side, normal))
                        && (i == team.goal || !self.alarm(run, side, team.goal))
                }
            })
            .filter(|&i| distance(i) <= limit)
            .min_by(|&a, &b| distance(a).total_cmp(&distance(b)))?;
        self.direct(side, id, post, None);
        Some(post)
    }

    /// The wrist and score can identify the allied order. No report locations, witness identities,
    /// enemy intentions or extra player inputs cross the mission interface.
    pub(in crate::conquest) fn write_directive(&self, out: &mut Writer<'_>) {
        // Room and page compare the private state as well. Keep it out of text snapshots.
        out.unseen(|out| {
            for army in &self.armies {
                out.number("nextDirective", army.next_directive);
                if let Some(order) = army.directive {
                    out.whole("assigned", u32::from(order.section));
                    out.whole("destination", u32::from(order.post));
                    out.number("expires", order.until);
                    if let Some(route) = order.route {
                        out.whole("crossing", u32::from(route));
                    }
                }
            }
        });
        if self.won.is_none()
            && self.outcome.is_none()
            && let Some(order) = self.army(Side::Ours).directive
        {
            out.open("directive", "{");
            out.whole("section", u32::from(order.section));
            out.whole("post", u32::from(order.post));
            out.close("}");
        }
    }
}

#[cfg(test)]
mod tests;
