//! A field group has one representation at a time. A dormant group walks a short known-clear
//! segment analytically, without ticking actors, moving colliders, or running a route search.
use super::*;
use crate::sortie::level::Level;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Route {
    pub(super) sector: Point,
    pub(super) origin: Point,
    pub(super) order: &'static str,
    pub(super) kind: Kind,
    pub(super) from: Point,
    pub(super) to: Point,
    pub(super) onward: Point,
    pub(super) since: f64,
    /// Empty after admission. Only a whole surviving group can return to this list.
    pub(super) survivors: Vec<(Rank, Option<f64>)>,
    pub(super) tries: u8,
    pub(super) called: bool,
}

fn shift(a: Point, b: Point, along: f64) -> Point {
    [a[0] + (b[0] - a[0]) * along, a[1] + (b[1] - a[1]) * along]
}

impl Route {
    pub(super) fn leg(&self, now: f64) -> (Point, Point) {
        let stride = if self.kind == Kind::Husk { 0.8 } else { 1.5 };
        let phase = ((now - self.since) * stride / max(1., apart(self.from, self.to))) % 2.;
        let fraction = if phase < 1. { phase } else { 2. - phase };
        let at = shift(self.from, self.to, fraction);
        let goal = if fraction > 0.75 || phase >= 1. && fraction > 0.25 { self.from } else { self.to };
        (at, goal)
    }

    pub(super) fn nearby(&self, now: f64, at: Point) -> bool {
        !self.survivors.is_empty() && (53.0..=133.).contains(&apart(at, self.leg(now).0))
    }

    pub(super) fn initial(&mut self, count: usize, rules: &Level, dice: &mut Random) {
        self.survivors
            .extend((0..count).map(|_| (if dice.draw() < rules.lessers { Rank::Lesser } else { Rank::Minor }, None)));
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        out.list("sector", &self.sector);
        out.list("home", &self.origin);
        out.text("order", self.order);
        out.text("species", self.kind.name());
        out.list("from", &self.from);
        out.list("to", &self.to);
        out.list("onward", &self.onward);
        out.number("since", self.since);
        out.whole("calls", self.tries.into());
        out.flag("toPad", self.called);
        for (rank, hp) in &self.survivors {
            out.text("rank", rank.name());
            out.number("wounds", hp.unwrap_or(-1.));
        }
    }
}

fn clear(land: &Land, at: Point) -> bool {
    land.free(at[0], at[1], 0.6) && land.reaches(at[0], at[1]) && outside(land, at)
}

/// First travel a short clear leg. The shared band navigator owns any further turns.
pub(super) fn leg(land: &Land, at: Point, angle: f64) -> Option<Point> {
    for turn in [0., 0.85, -0.85, 1.7, -1.7, core::f64::consts::PI] {
        let bearing = angle + turn;
        let step = [libm::sin(bearing), libm::cos(bearing)];
        for length in [24., 14.] {
            let to = [at[0] + length * step[0], at[1] + length * step[1]];
            if clear(land, to) && land.straight(at, to, RADIUS) {
                return Some(to);
            }
        }
    }
    None
}

impl Sortie {
    pub(super) fn dispatch(&mut self, run: &Run, at: Point, spare: u32) -> Option<(Route, Vec<Point>)> {
        let land = run.land.as_deref()?;
        // Respect a cleared camp, even while another nest on the far side of the map lives.
        let source = self
            .camps
            .iter()
            .filter(|camp| !camp.nests.is_empty())
            .min_by(|a, b| apart(at, [a.x, a.z]).total_cmp(&apart(at, [b.x, b.z])))?;
        if !source.lives() && apart(at, [source.x, source.z]) < 120. {
            return None;
        }
        let source = self
            .camps
            .iter()
            .filter(|camp| camp.lives() && self.available([camp.x, camp.z]) >= 2)
            .min_by(|a, b| apart(at, [a.x, a.z]).total_cmp(&apart(at, [b.x, b.z])))?;
        let origin = [source.x, source.z];
        let spare = spare.min(self.available(origin));
        let bearing = libm::atan2(source.x - at[0], source.z - at[1]);
        let ruins = self
            .caches
            .iter()
            .filter(|site| site.opened.is_none())
            .map(|site| [site.x, site.z])
            .chain(
                self.camps
                    .iter()
                    .filter(|site| site.nests.is_empty() && site.cleared.is_none())
                    .map(|site| [site.x, site.z]),
            )
            .filter(|&site| (57.0..125.).contains(&apart(at, site)))
            .min_by(|&a, &b| apart(at, a).total_cmp(&apart(at, b)));
        let pad = [self.exit.x, self.exit.z];
        let leaving = self.exit.phase == Exit::Ready && apart(at, pad) < 170.;
        let dice = &mut self.director.dice;
        let size = run.local_strength(at[0], at[1]);
        for attempt in 0..6 {
            let turn = dice.draw() * TAU;
            let angle = if attempt < 3 { bearing + (turn - TAU * 0.5) * 0.35 } else { turn };
            let radius = 66. + dice.draw() * 52.;
            let site = ruins.filter(|_| attempt < 2 && !leaving);
            let from = site.map_or([at[0] + libm::sin(angle) * radius, at[1] + libm::cos(angle) * radius], |site| {
                [site[0] + libm::sin(turn) * 11., site[1] + libm::cos(turn) * 11.]
            });
            if self.camps.iter().any(|camp| camp.cleared.is_some() && apart(from, [camp.x, camp.z]) < 45.)
                || !clear(land, from)
                || !run.vacant(53., |x, z| apart(from, [x, z]))
            {
                continue;
            }
            let kind = if site.is_some() || dice.draw() < 0.30 { Kind::Husk } else { Kind::Skitter };
            if !hidden_from_team(run, from, kind) {
                continue;
            }
            // Offset the patrol past the sampled position. No subsequent movement from a player
            // can drag this route round. Near a ruin, Husk groups make a circuit of the site.
            let side = if dice.draw() < 0.5 { 1. } else { -1. };
            let offset = (angle + side * TAU * 0.25, 36. + dice.draw() * 14.);
            let drift = [at[0] + libm::sin(offset.0) * offset.1, at[1] + libm::cos(offset.0) * offset.1];
            let goal = if leaving { pad } else { site.unwrap_or(drift) };
            let Some(to) = leg(land, from, libm::atan2(goal[0] - from[0], goal[1] - from[1])) else { continue };
            let onward = if clear(land, goal) && apart(to, goal) > 10. { goal } else { from };
            let count = 2 + u32::from(kind == Kind::Skitter) + u32::from(size >= 3) + u32::from(self.level >= 2);
            let spots = formation(run, from, to, count.min(spare), kind);
            if spots.len() < 2 {
                return None;
            }
            return Some((
                Route {
                    sector: at,
                    origin,
                    order: if leaving {
                        "extraction"
                    } else if site.is_some() {
                        "ruins"
                    } else {
                        "patrol"
                    },
                    kind,
                    from,
                    to,
                    onward,
                    since: self.t,
                    survivors: Vec::new(),
                    tries: 0,
                    called: false,
                },
                spots,
            ));
        }
        None
    }

    pub(super) fn materialize(&mut self, run: &mut Run, slot: usize, spots: Vec<Point>) {
        let route = &mut self.director.routes[slot];
        let (_, goal) = route.leg(self.t);
        let kind = route.kind;
        let group = Band {
            count: spots.len() as u32,
            field: Some(slot),
            tries: route.tries,
            next: alloc::vec![route.onward],
            ..Band::new(goal)
        };
        let roster = core::mem::take(&mut route.survivors);
        let id = self.form(group);
        for ([x, z], (rank, hp)) in spots.into_iter().zip(roster) {
            let index = run.hatch(kind, rank, x, z, 0.);
            let foe = &mut run.host[index];
            foe.roam = Some(Roam::new(id));
            foe.after = crate::foes::siege::Quarry::Band;
            foe.hp = hp.unwrap_or(foe.full);
            foe.status = Status::Idle;
        }
    }

    /// Do not retire one creature out of a visible formation, an active fight or a building visit.
    /// Never process a casualty as a sleeping actor or produce a drop on retirement.
    pub(super) fn put_away(&mut self, run: &mut Run) {
        let Some(land) = run.land.as_deref() else { return };
        for (id, band) in self.bands.iter_mut().enumerate() {
            let Some(slot) = band.field else { continue };
            if band.count == 0 {
                band.field = None;
                continue;
            }
            if band.wary(self.t) || band.crossing.is_some() {
                continue;
            }
            let ours = |foe: &crate::parts::Enemy| foe.hp > 0. && foe.roam.is_some_and(|route| route.band == id);
            let members = run.host.iter().filter(|foe| ours(foe));
            let Some(leader) = members.clone().next() else { continue };
            // The vanguard needs time to come within the sentries' sight. A stalled
            // approach cannot keep remote actors alive indefinitely.
            let route = &self.director.routes[slot];
            if route.order == "migration"
                && self.t < route.since + 45.
                && run.front.as_deref().is_some_and(|line| {
                    line.posts().any(|(at, held)| {
                        held && apart(route.onward, at) < 22. && apart([leader.x, leader.z], at) < 85.
                    })
                })
            {
                continue;
            }
            if members.clone().any(|foe| {
                foe.roam.is_some_and(|route| route.visit.is_some())
                    || foe.status == Status::Attack
                    || foe.intent.cast.is_some()
                    || foe.climb.is_some()
                    || foe.scavenger.is_some()
                    || foe.hurt > 0.
                    || run.front.as_ref().is_some_and(|line| line.in_contact(foe))
                    || !run.vacant(160., |x, z| apart([foe.x, foe.z], [x, z]))
                    || !hidden_from_team(run, [foe.x, foe.z], foe.kind)
            }) {
                continue;
            }
            let from = [leader.x, leader.z];
            let angle = libm::atan2(band.bound[0] - from[0], band.bound[1] - from[1]);
            let route = &mut self.director.routes[slot];
            let Some(to) = leg(land, from, angle) else { continue };
            route.from = from;
            route.to = to;
            route.since = self.t;
            route.onward = band.bound;
            route.tries = band.tries;
            route.survivors.extend(members.map(|foe| (foe.rank, Some(foe.hp))));
            run.host.retain(|foe| !ours(foe));
            band.field = None;
            band.count = 0;
            self.intelligence.reset(id);
        }
    }
}
