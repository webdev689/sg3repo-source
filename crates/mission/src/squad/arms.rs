//! How a squadmate shoots: whom they pick, when they pull the trigger, and what comes of the round. The gun is their
//! own, with the damage, the rate, the magazine and the reload the same gun has in the player's hands. Their aim is not
//! the player's, and their ammunition never runs out.

use super::{Mate, Squad, apart};
use crate::foes::bulwark_sites;
use crate::foes::siege::Quarry;
use crate::maths::{clamp, hypot, max, min, unit};
use crate::parts::{Action, Enemy, Status, Trace};
use crate::run::Run;
use crate::tables::{BULWARK_ASPECT, Gun, Kind};
use alloc::vec::Vec;

/// How far one of them makes an enemy out, metres, on foot and from a vehicle's roof, and how many of the likeliest
/// they look for at a time.
const SEES: f64 = 42.;
const FROM_THE_ROOF: f64 = 60.;
const LOOKS_FOR: usize = 4;
/// Seconds from a new target to the first round at it.
const SETTLES: f64 = 0.35;
/// How far past its range a gun is still fired.
const STRETCH: f64 = 1.6;
/// The share of rounds that hit up close, and what of it is left at the gun's range, on the move and at a small mark.
/// Stand-ins.
const SURE: f64 = 0.4;
const AT_RANGE: f64 = 0.35;
const MOVING: f64 = 0.6;
const SMALL: f64 = 0.85;
/// The room a round leaves about anyone of the squad, metres.
const CLEAR: f64 = 0.55;

/// A round one of them fires: what it hits, if anything, with what, and where it ends.
#[derive(Clone, Copy, Debug)]
pub(super) struct Shot {
    foe: Option<usize>,
    part: Option<usize>,
    power: f64,
    at: [f64; 3],
    impact: bool,
}

/// The middle of an enemy, where they aim.
fn chest(run: &Run, foe: &Enemy) -> [f64; 3] {
    [foe.x, run.soles(foe) + foe.ordeal.up() + foe.size() * if foe.kind == Kind::Nest { 0.45 } else { 0.6 }, foe.z]
}

/// Whether it comes for the squad, or for what they hold, of its own accord.
fn comes(foe: &Enemy) -> bool {
    foe.kind != Kind::Nest
        && foe.spoor.is_none_or(|trail| !trail.sleeping())
        && (foe.roam.is_none() || foe.after == Quarry::Player)
}

impl Mate {
    pub(super) fn eye(&self) -> [f64; 3] {
        [self.body.x, self.body.y, self.body.z]
    }

    /// The previous shot paid its cooldown at the heat it started with.
    fn recovery(&self) -> f64 {
        self.kit.arms().interval / self.kit.rate(self.kit.heat(self.rounds + 1))
    }

    /// Whether their hands are free to shoot.
    fn ready(&self) -> bool {
        self.rounds > 0
            && match self.action {
                Action::Idle => true,
                Action::Fire => self.act >= self.recovery(),
                _ => false,
            }
    }

    /// Like a commander's hands, a change of pace only affects the work still to do.
    pub(super) fn advance_action(&mut self, now: f64, dt: f64) {
        self.act += if self.action == Action::Reload {
            dt * (self.soldier.reload_speed() + self.edge.hurry(self.kit, now, self.body.hp))
        } else {
            dt
        };
    }

    /// The reload and the shot in hand, as far as they have got.
    pub(super) fn handle(&mut self) {
        let arms = self.kit.arms();
        match self.action {
            Action::Reload if self.act >= arms.reload => {
                self.rounds = arms.mag;
                (self.action, self.act) = (Action::Idle, 0.);
            }
            Action::Fire if self.act >= max(self.recovery(), 0.12) => (self.action, self.act) = (Action::Idle, 0.),
            _ => {}
        }
    }

    pub(super) fn reload(&mut self) {
        if self.action != Action::Reload && self.rounds < self.kit.arms().mag {
            (self.action, self.act) = (Action::Reload, 0.);
        }
    }
}

impl Squad {
    /// A recorder guardian has one world position per organ for the whole squad.
    /// Only nest sprites turn towards the gun. If a bulkhead or a friendly body
    /// screens the preferred side, the other exposed side can still present a shot.
    pub(super) fn mark(&self, run: &Run, at: usize, foe: &Enemy) -> Option<([f64; 3], Option<usize>)> {
        Self::mark_from(run, self.mates[at].eye(), foe, |point| self.clear(run, at, point))
    }

    /// A drone sights the same exposed body or vulnerable organ from its own muzzle.
    pub(crate) fn mark_from(
        run: &Run,
        eye: [f64; 3],
        foe: &Enemy,
        clear: impl Fn([f64; 3]) -> bool,
    ) -> Option<([f64; 3], Option<usize>)> {
        if foe.kind != Kind::Bulwark {
            let point = chest(run, foe);
            let line = core::array::from_fn(|i| point[i] - eye[i]);
            let shown = !run.smoke_between(eye, point) && run.barrier_hit(eye, line, 1.).is_none();
            return shown.then_some((point, None));
        }
        let land = run.land.as_deref()?;
        let (dx, dz) = (foe.x - eye[0], foe.z - eye[2]);
        let dist = hypot(&[dx, dz]);
        let sites = bulwark_sites(foe, run.t);
        let first = usize::from(foe.parts[1] < foe.parts[0]);
        for part in [first, 1 - first, 2] {
            if foe.parts[part] <= 0. || part == 2 && foe.mask & 3 != 3 {
                continue;
            }
            let site = sites[part];
            let yaw = if foe.gait.is_some() {
                0.
            } else {
                let offset = (site[0] - 0.5) * foe.size() * BULWARK_ASPECT;
                if dist <= offset.abs() {
                    continue;
                }
                libm::atan2(dx, -dz) + libm::asin(offset / dist)
            };
            let point = run.organ(foe, part, site, yaw);
            let visible = if foe.gait.is_some() {
                let ray = core::array::from_fn(|i| point[i] - eye[i]);
                run.socket_on(foe, eye, ray, 1.).is_some_and(|hit| !hit.shield && hit.part == Some(part))
            } else {
                land.sees(&run.damage, eye, point)
            };
            if visible && clear(point) {
                return Some((point, Some(part)));
            }
        }
        None
    }

    /// Face the same socket as the rifle. Keep looking at a covered target until the next search.
    pub(super) fn facing(&self, run: &Run, at: usize, foe: &Enemy) -> [f64; 2] {
        self.mark(run, at, foe).map_or([foe.x, foe.z], |([x, _, z], _)| [x, z])
    }

    /// Whether anything they may shoot at has come for them, for all of them to know.
    pub(super) fn alert(&mut self, run: &Run) {
        let near = |foe: &Enemy| self.mates.iter().any(|mate| apart(mate.at(), [foe.x, foe.z]) < 40.);
        let coming = |foe: &&Enemy| foe.hp > 0. && foe.t > 0. && comes(foe) && near(foe);
        let shot = run.action == Action::Fire && run.act < crate::tick::DT * 1.5;
        if shot || run.host.iter().any(|foe| coming(&foe)) {
            self.hot = max(self.hot, run.t + super::mind::ANGRY);
        }
    }

    /// The enemy a squadmate shoots at: near before far, one at someone's throat first, and never one that has not
    /// noticed the squad before the squad has begun.
    pub(super) fn pick(&self, run: &Run, at: usize) -> Option<usize> {
        let mate = &self.mates[at];
        let hot = run.t < self.hot;
        let sees = if mate.seat.is_some() { FROM_THE_ROOF } else { SEES };
        let mut likely: Vec<(f64, usize)> = Vec::new();
        for (index, foe) in run.host.iter().enumerate() {
            let far = hypot(&[apart(mate.at(), [foe.x, foe.z]), mate.body.motion.height - run.soles(foe)]);
            let able = foe.hp > 0. && foe.t >= 0. && !foe.phased() && foe.appearance > 0.4;
            // A companion covering a retreat must not open a fresh ward of sleepers.
            if !able || far > sees || foe.spoor.is_some_and(|trail| trail.sleeping()) || !hot && !comes(foe) {
                continue;
            }
            let others = self.mates.iter().filter(|other| other.slot != mate.slot);
            let shared = others.filter(|other| other.mind.target == Some(foe.id)).count() as f64;
            let weight = far
                * if foe.status == Status::Attack { 0.5 } else { 1. }
                * if mate.mind.target == Some(foe.id) { 0.7 } else { 1. }
                * if foe.kind == Kind::Nest { 2.5 } else { 1. }
                * (1. + 0.25 * shared);
            likely.push((weight, index));
        }
        let land = run.land.as_ref()?;
        for _ in 0..LOOKS_FOR.min(likely.len()) {
            let mut best = 0;
            for (n, one) in likely.iter().enumerate() {
                if one.0 < likely[best].0 {
                    best = n;
                }
            }
            let (_, index) = likely.swap_remove(best);
            if let Some((point, part)) = self.mark(run, at, &run.host[index])
                && (part.is_some() || land.sees(&run.damage, mate.eye(), point))
            {
                return Some(index);
            }
        }
        None
    }

    /// A tick with an enemy before them: they bring the gun to bear and fire it in short pulls, held off while anyone
    /// of the squad is in the way.
    pub(super) fn engage(&mut self, run: &mut Run, at: usize, index: usize, dt: f64) -> Option<Shot> {
        let foe = &run.host[index];
        let Some((point, part)) = self.mark(run, at, foe) else {
            self.mates[at].mind.aimed = 0.;
            return None;
        };
        let mate = &mut self.mates[at];
        let eye = mate.eye();
        let [dx, dy, dz] = core::array::from_fn(|i| point[i] - eye[i]);
        let far = max(0.01, hypot(&[dx, dz]));
        mate.body.pitch = clamp(libm::atan2(dy, far), -1.2, 1.2);
        let off = crate::maths::angle(libm::atan2(dx, -dz) - mate.body.yaw).abs();
        let range = mate.kit.reach();
        let mind = &mut mate.mind;
        mind.aimed = if off < 0.12 { mind.aimed + dt } else { 0. };
        if mind.aimed < SETTLES || far > range * STRETCH || run.t < mind.rests {
            return None;
        }
        if mate.rounds == 0 {
            mate.reload();
            return None;
        }
        if !mate.ready()
            || part.is_none()
                && (!self.clear(run, at, point)
                    || run.land.as_deref().is_some_and(|land| !land.sees(&run.damage, eye, point)))
        {
            return None;
        }
        let mate = &mut self.mates[at];
        let heat = mate.kit.heat(mate.rounds);
        let interval = mate.kit.arms().interval / mate.kit.rate(heat);
        // The first round of a pull says how long it is.
        let first = mate.mind.pull == 0;
        if first {
            mate.mind.pull = if mate.kit.is_burst() {
                3.min(mate.rounds)
            } else if interval < 0.2 {
                4 + (self.random.draw() * 4.) as u32
            } else {
                2
            };
        }
        mate.mind.pull -= 1;
        mate.rounds -= 1;
        if mate.mind.pull == 0 {
            // The last two shots are close together. Honour the remaining burst cycle.
            let recovery = if mate.kit.is_burst() { (3. * 2.25 - 2.) * interval } else { interval };
            mate.mind.rests = run.t + recovery + 0.7 + 1.1 * self.random.draw();
        }
        (mate.action, mate.act, mate.sprint) = (Action::Fire, 0., false);
        let relative = far / range;
        let [spread, recoil] = mate.edge.poise(mate.kit, run.t, mate.body.motion.low);
        let chance = SURE
            * (1. - (1. - AT_RANGE) * unit(relative) - 0.5 * unit(relative - 1.))
            * if hypot(&[mate.body.vx, mate.body.vz]) > 0.6 { MOVING } else { 1. }
            * if foe.kind == Kind::Skitter { SMALL } else { 1. }
            / mate.soldier.spread(true, false)
            / spread
            / if first { 1. } else { recoil * mate.soldier.recoil() };
        // The innermost fifth of an aimed hit is a weak point. Use the same accuracy roll.
        let roll = if foe.kind == Kind::Nest { None } else { Some(self.random.draw()) };
        let hit = roll.is_none_or(|value| value < chance);
        mate.edge.aimed(mate.kit, roll.is_some_and(|value| value < 0.2 * unit(chance)));
        let gun = mate.kit.foundry();
        let power =
            mate.kit.power() * mate.edge.power(mate.kit, run.t, heat, None) * mate.kit.executes(foe.hp, foe.full);
        // A miss goes by on one side, and on to whatever stands behind.
        let aside =
            if hit { 0. } else { (0.45 + 0.6 * self.random.draw()) * if foe.id.is_multiple_of(2) { 1. } else { -1. } };
        let aim = if hit && part.is_some() {
            point
        } else {
            [point[0] - dz / far * aside, point[1] + aside.abs() * 0.4 - 0.1, point[2] + dx / far * aside]
        };
        let (end, impact) = if hit { (aim, true) } else { run.flies(eye, aim) };
        let [x, y, z] = end;
        let beam = gun == Gun::Saturnian;
        mate.trace = Some(Trace { x, y, z, born: run.t, beam, kind: gun, impact, organic: hit });
        Some(Shot { foe: hit.then_some(index), part, power, at: end, impact })
    }

    /// Whether nobody of the squad stands between them and where they aim. Those in a vehicle with them do not.
    pub(super) fn clear(&self, run: &Run, at: usize, point: [f64; 3]) -> bool {
        self.lane(run, Some(self.mates[at].slot), self.mates[at].eye(), point)
    }

    pub(crate) fn lane(&self, run: &Run, skip: Option<u32>, eye: [f64; 3], point: [f64; 3]) -> bool {
        let from = [eye[0], eye[2]];
        let line = [point[0] - from[0], point[2] - from[1]];
        let length = max(0.01, hypot(&line));
        let muzzle = eye[1];
        let others = self.mates.iter().filter(|mate| Some(mate.slot) != skip && mate.up()).map(|mate| &mate.body);
        let me = self.down.is_none().then_some(&run.player);
        others.chain(me).all(|body| {
            let (dx, dz) = (body.x - from[0], body.z - from[1]);
            let along = (dx * line[0] + dz * line[1]) / length;
            let aside = (dx * line[1] - dz * line[0]).abs() / length;
            let height = muzzle + (point[1] - muzzle) * along / length - body.motion.height;
            along < 0.
                || along > length
                || aside > CLEAR
                || hypot(&[dx, dz]) < CLEAR / 2.
                || !(0. ..=crate::land::BODY).contains(&height)
        })
    }
}

impl Run {
    /// Where a round that misses ends, and whether it meets anything there.
    fn flies(&mut self, from: [f64; 3], by: [f64; 3]) -> ([f64; 3], bool) {
        let dir: [f64; 3] = core::array::from_fn(|i| by[i] - from[i]);
        let most = 60. / max(0.01, hypot(&dir));
        let ground = self.land.as_ref().map_or(most, |land| self.land_reach(land, from, dir, 60.));
        let limit = min(ground, most);
        let met = self.field_hit(from, dir, limit);
        let end = met.unwrap_or(limit);
        if met.is_some() && end < most {
            self.shoot_cover(from, dir, end, 1);
        }
        (core::array::from_fn(|i| from[i] + dir[i] * end), end < most)
    }

    /// What comes of a round one of them fired: the enemy takes it as it would the player's, and turns on them.
    pub(super) fn mate_shot(&mut self, at: usize, shot: Shot) {
        self.count_round(Some(at));
        let Some(squad) = &mut self.squad else { return };
        squad.acting = Some(at);
        let mate = &squad.mates[at];
        let ([x, z], gun, fx) = (mate.at(), mate.kit.foundry(), mate.kit.arms().fx);
        self.enemy_sound(fx, x, z);
        if let Some(index) = shot.foe {
            let foe = &self.host[index];
            let (alive, x, y, z) = (foe.hp > 0., foe.x, foe.lift, foe.z);
            let harm = crate::outgoing::mission_damage(foe, shot.power);
            self.bullet_hit(index, gun, harm, shot.part, shot.at);
            if alive
                && self.host[index].hp <= 0.
                && let Some(squad) = self.squad.as_mut()
            {
                let mate = &mut squad.mates[at];
                if mate.edge.kill(mate.kit, self.t) {
                    self.open_well([x, y, z]);
                }
            }
        } else if shot.impact {
            self.burst(shot.at, "#c7a884", 5, 2.4);
        }
        if let Some(squad) = &mut self.squad {
            squad.acting = None;
        }
    }
}

impl Run {
    /// Where squadmates fired from this tick.
    pub(super) fn mates_shots(&self) -> impl Iterator<Item = [f64; 3]> {
        let fired = |mate: &&Mate| mate.trace.is_some_and(|shot| shot.born >= self.t);
        self.squad
            .iter()
            // A present commander's own shot already arrived via carry_noise. Their trace is a mirror.
            .flat_map(|squad| squad.mates.iter().filter(|mate| !squad.played(mate)))
            .filter(fired)
            .map(|mate| [mate.body.x, mate.body.motion.height, mate.body.z])
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::squad::Kits;
    use crate::{Options, Profile};

    #[test]
    fn a_pilot_and_a_squadmate_strike_the_same_panel_at_the_visible_face() {
        let mut file = Profile::new_file();
        file.starter = Some(Gun::Crimson);
        let mut run = Run::new(file, None, Options::default(), 4830);
        run.start(crate::Step::Breach);
        run.host.clear();
        run.reset_player(197.44, -8.5);
        run.player.y = 1.4;
        run.player.yaw = -core::f64::consts::FRAC_PI_2;
        run.player.pitch = 0.;
        run.gun = Some(Gun::Crimson);
        run.load(Gun::Crimson, 10);
        run.shoot();
        let trace = run.trace.unwrap();
        assert!(trace.impact && !trace.organic && (trace.x + 9.66).abs() < 1e-8);
        let from = [-8.5, 1.4, 197.44];
        let by = [-9., 1.4, 197.44];
        for n in 1..=3 {
            let (hit, impact) = run.flies(from, by);
            assert!(impact && (hit[0] - trace.x).abs() < 1e-8);
            assert_eq!(run.cover_at(-10., 197.44) > 0., n < 3);
        }
        assert!(run.flies(from, by).0[0] < -10.);
    }

    #[test]
    fn a_squadmate_keeps_its_own_handling_kill_and_revive_bonuses() {
        let kits = Kits::read(
            br#"{"me":null,"mates":[
            {"foundry":"Crimson","variant":1,"archetype":"medium","tuning":{"mag":20,"spread":10},
             "perks":["Field Medic","Desperation","Momentum","Cold Blooded"]}
        ]}"#,
        )
        .unwrap();
        let kit = kits.mates[0];
        let run = Run::new(Profile::new_file(), None, Options::default(), 4827);
        let mut mate = Mate::new(1, kit, Default::default(), run.player, 0);
        assert_eq!(mate.rounds, 36);
        assert_eq!(mate.edge.poise(kit, 0., false), [0.9, 1.]);
        mate.edge.kill(kit, 1.);
        assert_eq!(mate.edge.power(kit, 2., 0., None), 1.04);
        assert_eq!(mate.edge.poise(kit, 2., false), [0.9 * 0.8, 0.75]);
        assert_eq!(mate.edge.power(kit, 5., 0., None), 1.);
        assert_eq!(mate.edge.poise(kit, 5., false), [0.9, 1.]);
        mate.rounds = 0;
        mate.reload();
        mate.body.hp = 30.;
        let reload = kit.arms().reload;
        mate.advance_action(6., reload / 1.5);
        mate.handle();
        assert_eq!(mate.action, Action::Reload);
        mate.edge.aided(6., true);
        mate.advance_action(6.01, 0.01);
        mate.handle();
        assert_eq!(mate.action, Action::Reload, "a new bonus cannot speed up work already done");
        mate.advance_action(6.5, reload / 9.);
        mate.handle();
        assert_eq!((mate.action, mate.rounds), (Action::Idle, 36));
    }
}
