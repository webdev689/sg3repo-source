//! Vehicle projectile flight, obstruction, collision and impact prediction for commander and army guns.

use super::{Arms, BULLET, FEELS, FLIES, Round, SLUG, Struck, Trigger};
use crate::casualty::Blast as Source;
use crate::conquest::{Conquest, Side};
use crate::destruction::collapse::ROUND;
use crate::maths::hypot;
use crate::operation::Operation;
use crate::ordnance::blast::{girth, height};
use crate::ordnance::lobber::{Burst, GRENADE, SHELL};
use crate::ordnance::sight::{along, meets, unit_of};
use crate::run::Run;
use crate::squad::Cause;
use crate::vehicle::{Frame, Vehicle};

impl Run {
    /// The arm can reach over low cover, but it may never fire through a wall between the shoulder and the muzzle.
    pub(super) fn obstructed(
        &self,
        car: &Vehicle,
        hostile: bool,
        field: Option<&Conquest>,
    ) -> Option<([f64; 3], Struck)> {
        if car.frame != Frame::Mastiff {
            return None;
        }
        let (joint, way) = car.gun();
        let (far, struck) = self.round_meets(car.id, joint, way, car.frame.mount().barrel, hostile, field)?;
        Some((along(joint, way, far), struck))
    }

    /// One tick of every round in the air, each in the turn of whoever fired it.
    pub(crate) fn fly_rounds(&mut self, dt: f64) {
        for mut round in core::mem::take(&mut self.works.rounds) {
            let by = round.by;
            let mut fly = |run: &mut Run, mut field: Option<&mut Conquest>| {
                (0..2).all(|_| run.round_flies(&mut round, dt / 2., field.as_deref_mut()))
            };
            let flying = match by {
                Trigger::Relief => fly(self, None),
                Trigger::Pilot(seat) => self.as_commander(seat, |run| fly(run, None)),
                Trigger::Crew(side) => {
                    let mut keep = false;
                    self.with_operation(|op, run| {
                        if let Operation::Conquest(fight) = op {
                            keep = fight.against(run, side, |run, fight| fly(run, Some(fight)));
                        }
                    });
                    keep
                }
            };
            if flying {
                self.works.rounds.push(round);
            }
        }
    }

    fn round_flies(&mut self, round: &mut Round, dt: f64, field: Option<&mut Conquest>) -> bool {
        let (line, step) = (unit_of(round.speed), hypot(&round.speed) * dt);
        if let Some((far, struck)) = self.round_meets(
            round.car,
            round.at,
            line,
            step + FEELS,
            round.by == Trigger::Crew(Side::Theirs),
            field.as_deref(),
        ) {
            self.round_lands(round, along(round.at, line, far), line, struck, field);
            return false;
        }
        round.at = along(round.at, round.speed, dt);
        round.speed[1] -= round.arms.gun().drop * dt;
        self.t - round.born < FLIES
    }

    /// A friendly round passes the squad by. A hostile one can catch anyone still in its path.
    fn round_meets(
        &self,
        car: u32,
        from: [f64; 3],
        line: [f64; 3],
        step: f64,
        hostile: bool,
        field: Option<&Conquest>,
    ) -> Option<(f64, Struck)> {
        let met = self.met(from, line, step);
        let mut best = met.map(|met| (met.far, Struck::Land(met)));
        let far = |best: &Option<(f64, Struck)>| best.as_ref().map_or(step, |(far, _)| *far);
        // Army turns detach the operation to present the opposing soldiers. Test the same live
        // barrier geometry on each segment, including the sight prediction and the barrel itself.
        let barrier = match field {
            Some(fight) => fight.barrier_hit(from, line, far(&best)),
            None => self.barrier_hit(from, line, far(&best)),
        };
        if let Some((index, at)) = barrier {
            best = Some((at, Struck::Barrier(index)));
        }
        for other in self.vehicles.iter().filter(|other| other.id != car) {
            if let Some(contact) = other.intercept(from, line, far(&best)) {
                best = Some((contact.at, Struck::Hull(other.id)));
            }
        }
        for (index, foe) in self.host.iter().enumerate() {
            if foe.hp <= 0. || foe.phased() || foe.t < 0. || foe.ordeal.gone.is_some() {
                continue;
            }
            if let Some(gait) = foe.gait {
                if let Some(hit) = self.guard_line(foe, gait, from, line, 1.35)
                    && hit.dist < far(&best)
                {
                    best = Some((hit.dist, Struck::Body(index)));
                }
                continue;
            }
            let foot = [foe.x, self.footing_of(index) + foe.ordeal.up(), foe.z];
            if let Some(at) = meets(from, line, foot, girth(foe.kind) * 1.1, height(foe.kind) * 1.12, far(&best)) {
                best = Some((at, Struck::Body(index)));
            }
        }
        if let Some((man, at)) = self.reserve_on(from, line, far(&best)) {
            best = Some((at, Struck::Section(man)));
        }
        if hostile {
            for (slot, [x, y, z]) in self.afoot() {
                if let Some(at) = meets(from, line, [x, y - 1.6, z], 0.38, 1.8, far(&best)) {
                    best = Some((at, Struck::Squad(slot)));
                }
            }
        }
        best
    }

    pub(super) fn round_lands(
        &mut self,
        round: &Round,
        at: [f64; 3],
        line: [f64; 3],
        struck: Struck,
        field: Option<&mut Conquest>,
    ) {
        if round.arms == Arms::Machine
            && let Some(car) = self.car(round.car)
        {
            car.turret.mark = at;
        }
        let struck = if let Struck::Section(man) = struck { Struck::Body(self.commit_reservist(man)) } else { struck };
        let back = line.map(|part| -part);
        let met = if let Struck::Land(met) = struck { Some(met) } else { None };
        let face = met.map_or(back, |met| self.facing_of(&met));
        if let Struck::Barrier(index) = struck {
            let force = if matches!(round.arms, Arms::Cannon | Arms::Launcher) { 4 } else { 2 };
            match field {
                Some(fight) => fight.strike_barrier(self, index, force),
                None => self.hit_barrier(index, force),
            }
        }
        if let Trigger::Pilot(_) = round.by
            && let Struck::Body(index) = struck
            && self.host[index].kind == crate::tables::Kind::Bulwark
        {
            let harm = match round.arms {
                Arms::Machine => BULLET[0],
                Arms::Autocannon => SLUG[0],
                Arms::Cannon => 14.,
                Arms::Launcher => 7.,
                _ => 0.,
            };
            self.guard_round(index, at, line, harm);
            if matches!(round.arms, Arms::Machine | Arms::Autocannon) {
                return;
            }
        }
        match round.arms {
            Arms::Roof | Arms::Rack => {}
            Arms::Cannon if round.by == Trigger::Relief => self.relief_burst(Burst { at, way: face, met, line }),
            Arms::Cannon => self.lob_bursts(Burst { at, way: face, met, line }, &SHELL),
            Arms::Launcher => self.lob_bursts(Burst { at, way: face, met, line }, &GRENADE),
            Arms::Machine | Arms::Autocannon => {
                let [body, hull] = if round.arms == Arms::Machine { BULLET } else { SLUG };
                match struck {
                    Struck::Body(index) => {
                        let crew = matches!(round.by, Trigger::Crew(_));
                        if round.by == Trigger::Relief || crew && self.host[index].march.is_none() {
                            self.faction_hit(index, body);
                        } else if crew {
                            self.struck_by_army(self.host[index].id, body, &["cross", "back"], at);
                        } else {
                            self.round_in(index, body, line, Source::Local);
                        }
                        self.happened("roundFlesh", at, line, "flesh", 0.);
                    }
                    Struck::Squad(slot) => {
                        self.stand_in(slot);
                        self.harm(Cause::Gunfire, at[0] - line[0], at[2] - line[2], 5.);
                        self.stand_back();
                    }
                    Struck::Hull(id) => {
                        if let Trigger::Crew(side) = round.by {
                            if self.vehicle(id).is_some_and(|car| car.alive() && car.hostile == (side == Side::Ours)) {
                                self.batter_hull(id, hull, [at[0], at[2]], true);
                            }
                        } else {
                            self.hit_hull(id, hull, at, true);
                        }
                        self.happened("roundHit", at, back, "steel", 0.);
                    }
                    Struck::Barrier(_) | Struck::Section(_) => self.happened("roundHit", at, back, "steel", 0.),
                    Struck::Land(met) => {
                        let on = self.stuff_of(&met);
                        if met.solid.is_some() {
                            self.shoot_land(along(at, line, -0.5), line, 1.5, 2);
                            if round.arms == Arms::Autocannon {
                                self.pummel(at, ROUND);
                            }
                        }
                        self.happened("roundHit", at, face, on, 0.);
                    }
                }
            }
        }
    }

    /// Where a round fired now would come down, which is not yet where its gunner looks.
    pub(crate) fn falls_on(&self, car: &Vehicle) -> Option<[f64; 3]> {
        let gun = car.arms().map(Arms::gun).filter(|gun| gun.speed > 0.)?;
        if let Some((at, _)) = self.obstructed(car, false, None) {
            return Some(at);
        }
        let mut at = car.muzzle();
        let mut speed = car.gun().1.map(|part| part * gun.speed);
        if car.frame == Frame::Mastiff {
            speed = along(speed, car.carries(), 0.5);
        }
        let step = if gun.speed > 60. { 0.045 } else { 0.07 };
        for _ in 0..44 {
            let (line, far) = (unit_of(speed), hypot(&speed) * step);
            if let Some((far, _)) = self.round_meets(car.id, at, line, far, false, None) {
                return Some(along(at, line, far));
            }
            at = along(at, speed, step);
            speed[1] -= gun.drop * step;
        }
        Some(at)
    }
}
