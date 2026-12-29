//! One side's army: what it has left to send, the sections it fights in and which post each of them makes for.

mod doctrine;
pub(super) mod front;

use super::march::March;
use super::post::{CIRCLE, SQUAD};
use super::{Conquest, LEVELS, REAR, REAR_GAP, Side, apart};
use crate::extraction::Phase as Exit;
use crate::json::Writer;
use crate::maths::{max, min};
use crate::parts::Status;
use crate::rank::recruit;
use crate::run::Run;
use alloc::vec::Vec;

/// How many fight together, and the seconds between one lot sent down and the next.
const SECTION: u32 = 4;
const WAVE: f64 = 9.;
/// Nobody comes down at a post with one of the other side this near, metres.
const PRESSED: f64 = 34.;
/// Seconds a section keeps to where it was sent before that is thought over, and how much longer it may be.
const ORDERS: f64 = 2.5;
const LONGER: f64 = 1.5;

/// What a post is worth to go for: one nobody holds, one the other side does, one's own that is being lost, and one's
/// own that is not.
const NOBODYS: f64 = 1.3;
const OTHERS: f64 = 1.1;
const SLIPPING: f64 = 1.45;
const OWN: f64 = 0.3;
/// What going as far as the nearest post its side does not hold takes off that, and the least that is taken for,
/// metres: however wide the ground, somebody goes for the next one. Then each section already on its way, and each
/// enemy there the section is short of.
const FAR: f64 = 0.62;
const NEXT: f64 = 120.;
const CROWDED: f64 = 0.42;
const FEARED: f64 = 0.07;
/// What it is worth more for being where they were going, and for the squad being near it.
const GOING: f64 = 0.22;
const BESIDE: f64 = 0.4;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Section {
    /// Which of the mission's roads it takes: the post of that number, or the last, to the way out.
    pub(super) goal: usize,
    count: u32,
    /// The middle of it.
    at: [f64; 2],
    orders: f64,
    patrol: Option<front::Patrol>,
    last: Option<usize>,
    back: f64,
    /// A short attack order shared with the covering pair. Never follows a section to a different post.
    push: Option<(usize, f64, bool)>,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Army {
    /// How many more soldiers it can lose, and could at the start.
    pub(super) strength: f64,
    pub(super) full: f64,
    pub(super) most: u32,
    sections: Vec<Section>,
    directive: Option<doctrine::Directive>,
    next_directive: f64,
    /// Seconds until more come down, and how many have so far.
    wave: f64,
    sent: u32,
    /// Seconds it has held every post.
    pub(super) sweep: f64,
}

impl Army {
    pub(super) fn lanes(&self) -> usize {
        self.sections.len()
    }

    pub(super) fn new(strength: f64, most: u32) -> Self {
        let section = |n: u32| Section {
            patrol: None,
            last: None,
            back: 0.,
            push: None,
            goal: 0,
            count: 0,
            at: [0.; 2],
            orders: f64::from(n) * 0.4,
        };
        Self {
            strength,
            full: strength,
            most,
            sections: (0..most.div_ceil(SECTION)).map(section).collect(),
            directive: None,
            next_directive: 5.,
            wave: WAVE,
            sent: 0,
            sweep: 0.,
        }
    }

    #[cfg(test)]
    pub(super) fn target(&self, id: usize) -> usize {
        self.sections[id].goal
    }

    #[cfg(test)]
    pub(super) fn directed(&self, id: usize) -> bool {
        self.directive.is_some_and(|order| usize::from(order.section) == id)
    }

    /// Nobody of it comes for a while.
    #[cfg(test)]
    pub(super) fn rest(&mut self) {
        self.wave = WAVE;
    }

    /// Whether no more than a share of what it could lose is left.
    pub(super) fn worn(&self, share: f64) -> bool {
        self.strength <= self.full * share
    }

    pub(super) fn write(&self, out: &mut Writer<'_>, sweep: f64) {
        out.open("", "{");
        out.number("strength", self.strength);
        out.number("full", self.full);
        out.number("sweep", self.sweep / sweep);
        out.close("}");
    }
}

impl Conquest {
    /// Faster reassessment on harder ground. Every class keeps its own damage, aim lock and warning.
    pub(super) fn tempo(&self, side: Side) -> f64 {
        match side {
            Side::Ours => 1.,
            Side::Theirs => [1.28, 1., 0.9, 0.8, 0.72][self.level],
        }
    }

    fn army(&self, side: Side) -> &Army {
        &self.armies[side as usize]
    }

    /// Enemy relief on current orders. Keep the original cadence for allies, Easy and old deployments.
    fn responds(&self, side: Side) -> bool {
        self.theater.enabled && self.level > 0 && side == Side::Theirs && self.won.is_none() && self.outcome.is_none()
    }

    fn wave_gap(&self, side: Side, foothold: bool, stressed: bool) -> f64 {
        match (foothold, self.responds(side), self.level, stressed) {
            (false, true, 1, _) => 10.5,
            (false, true, _, _) => WAVE,
            (false, false, _, _) => WAVE * 1.7,
            (true, true, 1, true) => 5.5,
            (true, true, 1, false) => 7.5,
            (true, _, 0..=1, _) => WAVE,
            (true, _, _, true) => 4.5,
            (true, _, _, false) => 6.5,
        }
    }

    /// The road a section takes, where it ends, and how near its end is there.
    pub(super) fn bound(&self, side: Side, section: usize) -> (usize, [f64; 2], f64) {
        let team = &self.army(side).sections[section];
        if self.won.is_none()
            && let Some(patrol) = team.patrol
        {
            let road = self.posts.len() + 1 + patrol.route;
            if road < self.roads.len() {
                return (road, self.crossings[patrol.route].at, 12.);
            }
        }
        let goal = team.goal;
        self.posts.get(goal).map_or((goal, [self.exit.x, self.exit.z], 14.), |post| (goal, post.at, CIRCLE * 0.8))
    }

    /// Check the centre before mustering. The soldiers themselves disperse up to 13 m around it.
    fn clear_relief(&self, run: &Run, side: Side, at: [f64; 2]) -> bool {
        self.posts.iter().all(|post| apart(post.at, at) > 38.)
            && self.around(run, side.other(), at, PRESSED + 9.) == 0.
            && (side == Side::Ours || run.nearest(at[0], at[1]) > 62.)
            && self.incoming(side, at).is_none()
            && Self::off_hulls(run, at)
    }

    /// A section already on the way from a held post. A relief wave can use that approach only while
    /// its side still has boots there. Keep the drop outside every other post and beyond contact range.
    fn approach(&mut self, run: &Run, side: Side, home: [f64; 2], point: [f64; 2], opening: bool) -> Option<[f64; 2]> {
        let [x, z] = point;
        if self.won.is_some() || apart(home, point) < 105. || self.level < 2 && (opening || !self.responds(side)) {
            return None;
        }
        // A supported approach can be pinned just beyond the ordinary relief radius.
        let forward = !opening && self.level >= 2 && self.t >= 55. && self.around(run, side, point, 40.) < 2.;
        if !opening
            && (apart(home, point) < 145. || self.around(run, side, point, if forward { 85. } else { 40. }) < 2.)
        {
            return None;
        }
        let eye = [x, run.floor(x, z) + 1.6, z];
        let band = if opening {
            [44., 66.]
        } else if forward {
            [88., 110.]
        } else {
            [56., 80.]
        };
        for _ in 0..3 {
            let at = run.cover(&mut self.random, eye, band, Some(home))?;
            if (!forward || self.around(run, side, at, 60.) >= 2.) && self.clear_relief(run, side, at) {
                return Some(at);
            }
        }
        None
    }

    /// Come in from opposite ends of a crossing. An oblique line from the nearest garrison can pass
    /// through a neutral flag, so sweep the friendly half of the approach for a clear, detached position.
    fn wing(&self, run: &Run, side: Side, route: usize) -> Option<[f64; 2]> {
        let land = run.land.as_deref()?;
        let point = self.crossings[route].at;
        let mut axis = [0.; 2];
        for end in Side::BOTH {
            let mut centre = [0.; 2];
            let mut count = 0.;
            for post in self.posts.iter().filter(|post| post.holder == Some(end)) {
                centre = [centre[0] + post.at[0], centre[1] + post.at[1]];
                count += 1.;
            }
            if count == 0. {
                return None;
            }
            let sign = if side == end { 1. } else { -1. };
            for i in 0..2 {
                axis[i] += sign * centre[i] / count;
            }
        }
        let bearing = libm::atan2(axis[0], axis[1]);
        let road = self.roads.get(self.posts.len() + 1 + route)?;
        let mut best = (f64::INFINITY, None);
        for i in 0..36 {
            let turn = bearing + if i % 2 == 0 { 1. } else { -1. } * f64::from(i / 2) * 0.074;
            let out = 43. + f64::from(i % 4) * 4.;
            let at @ [x, z] = [point[0] + out * libm::sin(turn), point[1] + out * libm::cos(turn)];
            if !land.free(x, z, 1.)
                || !land.reaches(x, z)
                || land.past(x, z).is_some()
                || self.posts.iter().any(|post| apart(post.at, at) < 51.)
                || !run.vacant(25., |east, south| apart([east, south], at))
                || self.around(run, side.other(), at, PRESSED + 9.) > 0.
                || self.around(run, side, at, 19.) > 0.
                || side == Side::Theirs && run.nearest(x, z) < 70.
                || !Self::off_hulls(run, at)
                || self.incoming(side, at).is_some()
            {
                continue;
            }
            let cost = land.by_road(road, at) + f64::from(i) * 0.55;
            if cost < best.0 {
                best = (cost, Some(at));
            }
        }
        best.1
    }

    /// The vanguard takes the direct approach. The wings reach the same ground from opposite directions.
    pub(super) fn open(&mut self, run: &mut Run) {
        for side in Side::BOTH {
            let held: Vec<_> = self.posts.iter().filter(|post| post.holder == Some(side)).map(|post| post.at).collect();
            if held.is_empty() {
                continue;
            }
            for section in 0..self.army(side).sections.len() {
                let left = self.army(side).most - SECTION * section as u32;
                let home = held[section % held.len()];
                let goal = self.posts.len() / 2;
                let mut patrol = self.opening_route(section);
                let target = patrol.map_or(self.posts[goal].at, |order| self.crossings[order.route].at);
                let ahead = self.level >= 2 && (section == 0 || patrol.is_some());
                let at = if let Some(order) = patrol {
                    self.wing(run, side, order.route).or_else(|| self.approach(run, side, home, target, true))
                } else if ahead {
                    self.approach(run, side, home, target, true)
                } else {
                    None
                };
                // A failed staging search must not leave a wing marching out from the wrong garrison.
                if at.is_none() {
                    patrol = None;
                }
                if at.is_some() {
                    let lead = &mut self.armies[side as usize].sections[section];
                    lead.goal = goal;
                    lead.patrol = patrol;
                    lead.orders = if patrol.is_some() { 5. } else { 11. };
                }
                self.muster(run, side, section, at.unwrap_or(home), left.min(SECTION), self.theater.enabled);
                if self.theater.enabled && section == 0 {
                    run.sound_at("arrive", home[0], home[1]);
                }
            }
        }
    }

    /// So many more of a side's soldiers about a place, for one of its sections.
    pub(super) fn muster(
        &mut self,
        run: &mut Run,
        side: Side,
        section: usize,
        at: [f64; 2],
        count: u32,
        down: bool,
    ) -> u32 {
        for n in 0..count {
            let Some(land) = run.land.as_deref() else { return n };
            // Check the actual boots, including troops still materialising. Exhausting the search
            // must never stack replacements at an unchecked point under a vehicle or strike.
            let mut place = None;
            for trial in 0..12 {
                let radius = if trial < 5 { 8. } else { 13. };
                let Some(near) = land.beside(&mut self.random, at, 1.5, radius) else { continue };
                if Self::off_hulls(run, near)
                    && self.incoming(side, near).is_none()
                    && run.vacant(1.2, |x, z| apart([x, z], near))
                    && self
                        .friends
                        .iter()
                        .chain(&run.host)
                        .all(|other| other.hp <= 0. || apart([other.x, other.z], near) > 1.1)
                {
                    place = Some(near);
                    break;
                }
            }
            let Some(spot) = place else { return n };
            self.join_line(run, side, section, spot, if down { 0.05 + f64::from(n) * 0.35 } else { 0. });
        }
        count
    }

    /// A checked placement, whether from a wave or a distant section joining the close fight.
    pub(super) fn join_line(&mut self, run: &mut Run, side: Side, section: usize, [x, z]: [f64; 2], delay: f64) {
        let press = if side == Side::Theirs { LEVELS[self.level].press } else { 1 };
        let army = &mut self.armies[side as usize];
        let (legacy, rank) = recruit(army.sent, press);
        let faction = self.colours[side as usize];
        let equipment = self.theater.enabled.then(|| doctrine::roster(faction, army.sent));
        let class = equipment.map_or(legacy, |(class, _)| class);
        army.sent += 1;
        let index = run.enlist(class, rank, x, z, delay);
        let mut foe = run.host.remove(index);
        foe.march = Some(March::new(side, section, foe.id));
        foe.status = Status::Idle;
        if let Some(gun) = &mut foe.rifle {
            gun.faction = faction;
            if let Some((_, variant)) = equipment {
                gun.equip(variant);
            }
        }
        match side {
            Side::Ours => self.friends.push(foe),
            Side::Theirs => run.host.push(foe),
        }
    }

    /// The crew of a vehicle joins whichever of its side's sections is nearest.
    pub(super) fn bail_out(&mut self, run: &mut Run, side: Side, at: [f64; 2], count: u32) {
        let sections = &self.army(side).sections;
        let far = |id: usize| if sections[id].count > 0 { apart(sections[id].at, at) } else { f64::INFINITY };
        let section = (0..sections.len()).min_by(|&a, &b| far(a).total_cmp(&far(b))).unwrap_or(0);
        self.muster(run, side, section, at, count, false);
    }

    /// Whoever has fallen since, taken from what their side can still lose, and how each section stands.
    pub(super) fn count(&mut self, run: &mut Run) {
        for side in Side::BOTH {
            let all = match side {
                Side::Ours => &mut self.friends,
                Side::Theirs => &mut run.host,
            };
            let army = &mut self.armies[side as usize];
            for section in &mut army.sections {
                (section.count, section.at) = (0, [0.; 2]);
            }
            for foe in all.iter_mut() {
                let Some(march) = &mut foe.march else { continue };
                if foe.hp > 0. {
                    let section = &mut army.sections[march.section];
                    section.count += 1;
                    section.at = [section.at[0] + foe.x, section.at[1] + foe.z];
                } else if march.falls() && self.won.is_none() {
                    army.strength = max(0., army.strength - 1.);
                }
            }
            for section in army.sections.iter_mut().filter(|section| section.count > 0) {
                section.at = section.at.map(|sum| sum / f64::from(section.count));
            }
        }
    }

    /// Where each section goes, and who comes down to join them.
    pub(super) fn command(&mut self, run: &mut Run, dt: f64) {
        for side in Side::BOTH {
            self.review_directive(run, side);
            let tempo = self.tempo(side);
            let due = self.army(side).sections.iter().any(|team| team.orders <= dt);
            let push = if due { self.counterattack(run, side) } else { None };
            let together = self.responds(side);
            for id in 0..self.army(side).sections.len() {
                let paired = push.filter(|(_, pair)| pair.contains(&id));
                let section = &mut self.armies[side as usize].sections[id];
                section.orders -= dt;
                // Both ends of the pair hear a call together. Keep their own reassessment clocks.
                if section.orders <= 0. || together && paired.is_some() {
                    if section.orders <= 0. {
                        section.orders = (ORDERS + LONGER * self.random.draw()) * tempo;
                    }
                    let goal = if let Some((post, pair)) = paired
                        && self.committed(run, side, id).is_none()
                    {
                        let team = &mut self.armies[side as usize].sections[id];
                        team.back = self.t + 8.;
                        team.push = Some((post, team.back, id == pair[0].min(pair[1])));
                        post
                    } else {
                        self.goal(run, side, id)
                    };
                    self.orders(run, side, id, goal);
                }
            }
            if side == Side::Ours || self.won.is_none() {
                self.reinforce(run, side, dt);
            }
            self.review_directive(run, side);
        }
        if self.won.is_some() && self.exit.phase == Exit::Arriving && self.rear > 0 && self.t >= self.next {
            self.next = self.t + REAR_GAP;
            let me = [self.exit.x, self.exit.z];
            let eye = [me[0], run.floor(me[0], me[1]) + 1.6, me[1]];
            let Some(at) = run.cover(&mut self.random, eye, REAR, None) else { return };
            let count = SECTION.min(self.rear);
            let section = (self.rear - count) as usize / SECTION as usize % self.army(Side::Theirs).sections.len();
            self.rear -= self.muster(run, Side::Theirs, section, at, count, true);
        }
    }

    /// The post most worth going for from where a section is.
    fn goal(&self, run: &Run, side: Side, id: usize) -> usize {
        if self.won.is_some() {
            return self.posts.len();
        }
        let army = self.army(side);
        let section = &army.sections[id];
        let Some(land) = run.land.as_deref() else { return section.goal };
        if let Some(post) = self.committed(run, side, id) {
            return post;
        }
        let from = if section.count > 0 { Some(section.at) } else { self.landing_for(run, side, None) };
        let others = army.sections.iter().enumerate().filter(|&(other, section)| other != id && section.count > 0);
        // A patrol beyond the ridge is not a relief section already on the way.
        let mut going = [0_u8; super::MAX_POSTS as usize];
        for (_, other) in others {
            if other.patrol.is_none() {
                going[other.goal] += 1;
            }
        }
        let way = |goal: usize| from.map_or(0., |from| land.by_road(&self.roads[goal], from));
        let open = (0..self.posts.len()).filter(|&goal| self.posts[goal].holder != Some(side)).map(way);
        let next = open.fold(f64::INFINITY, min);
        let next = if next.is_finite() { max(NEXT, next) } else { NEXT };
        let held = self.posts.iter().filter(|post| post.holder == Some(side)).count();
        let worth = |goal: usize| {
            let post = &self.posts[goal];
            let there = f64::from(going[goal]);
            // Count the squad's actual weight inside a circle, as the flag does. Pressure outside it
            // merits a guard, but the whole army need not abandon its offensive to chase a single scout.
            let [x, z] = post.at;
            let squad = f64::from(run.standing_within(x, z, CIRCLE)) * SQUAD;
            let foes = self.around(run, side.other(), post.at, PRESSED) + if side == Side::Theirs { squad } else { 0. };
            let contest = post.near[side.other() as usize] - post.near[side as usize]
                + if side == Side::Theirs { squad } else { -squad };
            let value = match post.holder {
                None => NOBODYS,
                Some(holder) if holder != side => OTHERS,
                Some(_) if post.slips() || foes > 0. => SLIPPING,
                Some(_) => OWN,
            };
            let far = min(4., way(goal) / next);
            let short = max(0., foes - (there + 1.) * f64::from(SECTION));
            let beside = side == Side::Ours && value > OWN && run.nearest(post.at[0], post.at[1]) < 45.;
            // Commit a second section to break a contested tie or save the last reinforcement point.
            // Keep a route to armour valuable enough to split a column between two neutral posts.
            let defending = post.holder == Some(side);
            let urgent = defending && (post.slips() || contest > 0.);
            let tied = contest >= 0. && post.near[side as usize] > 0. && foes > 0.;
            let relief = if urgent && held == 1 {
                0.55
            } else if urgent || tied {
                0.3
            } else {
                0.
            };
            let pool = self.armour.motor_pool() == Some(goal) && (!defending || urgent);
            value + self.objective_weight(side, goal) - far * FAR - there * CROWDED - short * FEARED
                + if there < 2. { relief } else { 0. }
                + if pool { 0.2 } else { 0. }
                + if section.goal == goal { GOING } else { 0. }
                + if beside { BESIDE } else { 0. }
        };
        let best = (0..self.posts.len()).map(|goal| (worth(goal), goal));
        best.max_by(|a, b| a.0.total_cmp(&b.0)).map_or(section.goal, |(_, goal)| goal)
    }

    /// The post a side's next soldiers come down at: the nearest to where they are going of those it holds, with none
    /// of the other side about.
    fn landing_for(&self, run: &Run, side: Side, goal: Option<usize>) -> Option<[f64; 2]> {
        let land = run.land.as_deref()?;
        let quiet = |at: [f64; 2]| {
            let squad = side == Side::Theirs && run.nearest(at[0], at[1]) < PRESSED;
            !squad && self.around(run, side.other(), at, PRESSED) == 0.
        };
        let held = self.posts.iter().filter(|post| post.holder == Some(side) && !post.slips() && quiet(post.at));
        let far = |at: [f64; 2]| goal.map_or(0., |goal| land.by_road(&self.roads[goal], at));
        held.map(|post| post.at).min_by(|a, b| far(*a).total_cmp(&far(*b)))
    }

    fn reinforce(&mut self, run: &mut Run, side: Side, dt: f64) {
        let rate = self.reinforcement_rate(side);
        let boarded = self.embarked(side);
        let army = &mut self.armies[side as usize];
        army.wave -= dt * rate;
        if army.wave > 0. {
            return;
        }
        // Looked at again soon, unless some do come.
        army.wave = 0.7;
        let alive: u32 = army.sections.iter().map(|section| section.count).sum();
        let ceiling = army.most;
        let room = army.most.min(libm::ceil(army.strength) as u32).saturating_sub(alive + boarded);
        let weakest = army.sections.iter().enumerate().min_by_key(|(_, section)| section.count);
        let Some((id, count)) = weakest.map(|(id, section)| (id, section.count)) else { return };
        let count = SECTION.saturating_sub(count).min(room);
        if count == 0 {
            return;
        }
        let goal = self.relief_goal(run, side, id);
        let (at, wave) = match self.landing_for(run, side, Some(goal)) {
            Some(at) => {
                let stressed = alive * 2 < ceiling;
                let ahead = self
                    .posts
                    .get(goal)
                    .map(|post| post.at)
                    .and_then(|point| self.approach(run, side, at, point, false));
                (ahead.unwrap_or(at), self.wave_gap(side, true, stressed))
            }
            // Without a safe post, use the existing covered landing outside the circle.
            None => {
                let from = self.posts.get(goal).map_or([self.exit.x, self.exit.z], |post| post.at);
                let eye = [from[0], run.floor(from[0], from[1]) + 1.6, from[1]];
                let check = self.responds(side);
                let Some(at) = (0..if check { 3 } else { 1 }).find_map(|_| {
                    let at = run.cover(&mut self.random, eye, REAR, None)?;
                    (!check || self.clear_relief(run, side, at)).then_some(at)
                }) else {
                    return;
                };
                (at, self.wave_gap(side, false, false))
            }
        };
        let aboard = if self.theater.enabled { self.embark(run, side, id, count) } else { 0 };
        if aboard == 0 && self.muster(run, side, id, at, count, true) == 0 {
            return;
        }
        let responding = self.responds(side);
        let army = &mut self.armies[side as usize];
        army.wave = wave;
        if responding && (army.sections[id].count == 0 || army.sections[id].goal != goal) {
            army.sections[id].push = None;
        }
        if army.sections[id].count < 2 {
            army.sections[id].patrol = None;
        }
        army.sections[id].goal = goal;
        if aboard == 0 {
            run.sound_at("arrive", at[0], at[1]);
        }
    }
}
