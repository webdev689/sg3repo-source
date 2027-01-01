//! A pad can return one witnessed two-part manoeuvre. The rule has no text, authors or
//! account data. Use the flight clock, the actual controller and the regular field goals.
use super::super::{HEARS, Tally};
use super::{HURT, RUNS, Run, Squad, Writer, apart};
use crate::extraction::Phase;
use crate::parts::{Enemy, Player};
use crate::soldier::Response;
use crate::soldier::Soldier;
use crate::tables::Kind;
use crate::tick::DT;

const FIRST: u32 = rules::TICK_HZ * 3 / 2;
const TOTAL: u32 = FIRST * 3;
const AUTO: u32 = 1 << 12;
const HARM: u32 = 1 << 13;
const SPLIT: u32 = 1 << 14;
const DOWN: u32 = 1 << 15;
const KILL: u32 = 1 << 16;
const WITNESS: u32 = 17;
const TARGET: u32 = 25;

impl Enemy {
    pub(in crate::squad) fn contact_class(&self) -> u8 {
        if self.shrike.is_some() {
            return 7;
        }
        if self.flicker.is_some() {
            return 6;
        }
        match self.kind {
            Kind::Skitter => 1,
            Kind::Husk => 2,
            Kind::Bulwark => 3,
            Kind::Soldier => 4,
            Kind::Nest => 5,
        }
    }
}

impl Run {
    /// Called only at a confirmed primary bullet hit, never splash, drone,
    /// incidental penetration, crosshair hover, blind shot or shield deflection.
    pub(crate) fn record_contact(&mut self, foe: usize, before: f64) {
        let struck = &self.host[foe];
        if struck.hp >= before || before <= 0. {
            return;
        }
        let Some(squad) = self.squad.as_mut() else { return };
        let target = u32::from(struck.contact_class()) << TARGET;
        if let Some(index) = squad.acting {
            let tally = &mut squad.tallies[squad.mates[index].slot as usize];
            if tally.ongoing(self.t, AUTO) {
                tally.trial.tag(target);
            }
        } else if squad.mates.iter().any(|mate| mate.soldier.role.is_some()) {
            squad.tallies[squad.me as usize].contact = (target, self.t);
        }
    }
}

fn gear(frame: u32, soldier: Soldier) -> u32 {
    let utility = if soldier.medkit() {
        1
    } else if soldier.mends() {
        2
    } else if soldier.issue().is_some() {
        3
    } else {
        0
    };
    (frame << 21) | (utility << 28)
}

/// A discontinuity ends the attempt. Seat changes, aid, dodges with no goal,
/// stair falls and boarding cannot splice unrelated pieces of two moves.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(in crate::squad) struct Trial {
    ticks: u32,
    last: f64,
    bits: u32,
    damage: f64,
    kills: u32,
    origin: [f64; 2],
    yaw: f64,
    gap: f64,
    shots: u32,
}

impl Tally {
    /// One manoeuvre per separation. Otherwise a pilot with a standing regroup drill
    /// turns back every time they advance eight metres past the player.
    pub(super) fn split_drill(&mut self, now: f64, gap: f64, regroup: bool) -> bool {
        if regroup {
            self.regroup_at(now, gap);
        }
        if gap <= RUNS {
            if gap <= RUNS * 0.5 {
                self.split_until = None;
            }
            return false;
        }
        now < *self.split_until.get_or_insert(now + f64::from(TOTAL) * DT)
    }

    /// Only a continuous autonomous interval proves a local result.
    fn regroup_at(&mut self, now: f64, gap: f64) {
        if self.regrouped.is_some() {
            return;
        }
        let (ticks, last) = self.regroup;
        let continued = ticks != 0 && now - last < DT * 1.5;
        let close = gap <= RUNS;
        if continued && (close || ticks >= TOTAL) {
            self.regrouped = Some(close);
        } else if !close {
            self.regroup = (if continued { ticks + 1 } else { 1 }, now);
        }
    }

    fn ongoing(&self, now: f64, who: u32) -> bool {
        self.trial.ticks > 0 && self.trial.bits & AUTO == who && now - self.trial.last < DT * 1.5
    }

    pub(in crate::squad) fn record(&mut self, trial: Trial) {
        if trial.ticks == TOTAL {
            self.sample = trial.bits;
            self.trial = Trial::default();
        } else {
            self.trial = trial;
        }
    }

    pub(in crate::squad) fn interrupted(&mut self, now: f64, autonomous: bool) {
        // Do not selectively discard an attempted follow-up that ended in a casualty.
        if autonomous && self.ongoing(now, AUTO) && self.trial.ticks > FIRST {
            self.sample = self.trial.bits | HARM | DOWN;
        }
        self.trial = Trial::default();
    }

    pub(in crate::squad) fn write_trial(&self, out: &mut Writer<'_>, pad: u32) {
        if let Some(end) = self.split_until {
            out.whole("pad", pad);
            out.number("splitUntil", end);
        }
        if self.regroup.0 != 0 {
            out.whole("pad", pad);
            out.whole("closing", self.regroup.0);
            out.number("since", self.regroup.1);
            if let Some(result) = self.regrouped {
                out.flag("regrouped", result);
            }
        }
        let tick = self.trial;
        if tick.ticks != 0 || self.sample != 0 {
            out.whole("pad", pad);
            out.whole("sample", self.sample);
            if tick.ticks != 0 {
                out.whole("window", tick.bits);
                out.whole("ticks", tick.ticks);
                out.number("last", tick.last);
                out.number("damage", tick.damage);
                out.whole("kills", tick.kills);
                out.list("origin", &tick.origin);
                out.number("yaw", tick.yaw);
                out.number("gap", tick.gap);
                out.whole("shots", tick.shots);
            }
        }
    }
}

impl Trial {
    fn tag(&mut self, target: u32) {
        if self.bits & (7 << TARGET) == 0 {
            self.bits |= target;
        }
    }

    fn count(&mut self, tally: &Tally, now: f64, gap: f64, kills: u32) {
        self.ticks += 1;
        self.last = now;
        self.bits = (self.bits & !SPLIT)
            | if gap > RUNS { SPLIT } else { 0 }
            | if tally.damage > self.damage { HARM } else { 0 }
            | if kills > self.kills { KILL } else { 0 };
    }

    // A stationary shooter gives cover. Moving closer to a distant ally counts as
    // closing ranks. Otherwise use lateral or forward travel relative to the initial
    // facing. A backward step that cannot be identified is not an advance.
    fn observed(self, here: [f64; 2], shots: u32, gap: f64) -> u32 {
        let distance = apart(here, self.origin);
        if distance < 1. {
            return 1 + u32::from(shots > self.shots);
        }
        if self.gap > RUNS && self.gap - gap > 1. {
            return 3;
        }
        let forward =
            (here[0] - self.origin[0]) * libm::sin(self.yaw) - (here[1] - self.origin[1]) * libm::cos(self.yaw);
        if forward.abs() < distance * 0.65 {
            4
        } else if forward > 0. {
            5
        } else {
            0
        }
    }
}

impl Squad {
    fn context(&self, run: &Run, body: &Player, gap: f64, contact: bool, hurt: f64) -> u32 {
        let near = |place| apart(place, [body.x, body.z]) < HEARS;
        let down = self.down.is_some() && near([run.player.x, run.player.z])
            || self.mates.iter().any(|mate| !mate.up() && !mate.out && near(mate.at()));
        let leaving = run.operation.as_ref().is_some_and(|job| job.exit().phase == Phase::Arriving);
        u32::from(contact && hurt > 0.)
            | u32::from(gap > RUNS) << 1
            | u32::from(down) << 2
            | u32::from(leaving) << 3
            | u32::from(contact) << 4
            | u32::from(body.hp < HURT) << 5
    }

    /// The mask gates the first move only. The second can close ranks even if
    /// the first already cleared a threat. Only a legal goal advances the clock.
    pub(super) fn begin_move(&self, run: &Run, at: usize, gap: f64, plans: [u32; 3]) -> Option<(Response, Trial)> {
        let mate = &self.mates[at];
        let tally = &self.tallies[mate.slot as usize];
        if plans[0] == 0 || tally.sample & AUTO != 0 {
            return None;
        }
        let mut next = if tally.ongoing(run.t, AUTO) {
            tally.trial
        } else {
            let start = self.context(run, &mate.body, gap, mate.mind.target.is_some(), mate.hurt);
            let plan = plans.into_iter().find(|&rule| rule != 0 && start & rule == rule >> 6 & 63)?;
            let bits = start | AUTO | (plan >> 12) << 6 | gear(mate.kit.frame_id(), mate.soldier);
            Trial { bits, damage: tally.damage, kills: mate.kills, ..Trial::default() }
        };
        next.count(tally, run.t, gap, mate.kills);
        let action = match (next.bits >> if next.ticks <= FIRST { 6 } else { 9 }) & 7 {
            1 => Response::Hold,
            2 => Response::Cover,
            3 => Response::Regroup,
            4 => Response::Flank,
            5 => Response::Push,
            _ => return None,
        };
        Some((action, next))
    }

    /// Called for the actual player, once per turn. Limit observations to a nearby
    /// autonomous visitor with line of sight at both ends of each leg. Any loss of
    /// eligibility in between removes that observer for the entire exercise.
    pub(in crate::squad) fn observe(&mut self, run: &Run) {
        let pad = self.me as usize;
        let tally = &self.tallies[pad];
        if tally.sample != 0 || self.down.is_some() || self.out || run.rides_in().is_some() || self.is_away(run.seat) {
            return;
        }
        let body = &run.player;
        let here = [body.x, body.z];
        let active = tally.ongoing(run.t, 0);
        let shots = tally.shots + tally.secondary_shots;
        let mut trial = if active { tally.trial } else { Trial::default() };
        let contact = tally.contact.0 != 0 && tally.contact.1 == run.t;
        if !active && !contact && run.hurt <= 0. && body.vx.abs() + body.vz.abs() < 1. {
            return;
        }
        let mut witnesses = 0;
        let mut gap = f64::MAX;
        let boundary = !active || matches!(trial.ticks + 1, FIRST | TOTAL);
        for (at, mate) in self.mates.iter().enumerate() {
            if mate.soldier.role.is_none() || self.played(mate) || !mate.up() || mate.out || mate.seat.is_some() {
                continue;
            }
            let far = apart(here, mate.at());
            if far > HEARS {
                continue;
            }
            let eye = [mate.body.x, mate.body.y, mate.body.z];
            let point = [body.x, body.y, body.z];
            if !boundary
                || self.sight(run, at, eye, point)
                    && run.land.as_ref().is_some_and(|land| land.sees(&run.damage, eye, point))
            {
                witnesses |= 1 << mate.slot;
                gap = crate::maths::min(gap, far);
            }
        }
        if active {
            witnesses &= trial.bits >> WITNESS;
        }
        if witnesses == 0 {
            return;
        }
        if !active {
            trial.bits = self.context(run, body, gap, contact, run.hurt);
            if trial.bits == 0 && run.hurt <= 0. {
                return;
            }
            trial.bits |= gear(run.gun.and_then(|gun| run.equipped(gun)).map_or(0, |kit| kit.frame_id()), run.soldier);
            trial.damage = tally.damage;
            trial.kills = run.kills;
        }
        trial.bits = (trial.bits & !(15 << WITNESS)) | witnesses << WITNESS;
        if contact {
            trial.tag(tally.contact.0);
        }
        trial.count(tally, run.t, gap, run.kills);
        if active && boundary {
            let act = trial.observed(here, shots, gap);
            if act == 0 {
                return;
            }
            trial.bits |= act << if trial.ticks == FIRST { 6 } else { 9 };
        }
        if boundary {
            trial.origin = here;
            trial.gap = gap;
            trial.yaw = body.yaw;
            trial.shots = shots.saturating_sub(u32::from(!active && contact));
        }
        self.tallies[pad].record(trial);
    }
}
