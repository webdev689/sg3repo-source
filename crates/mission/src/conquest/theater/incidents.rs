//! A warning always precedes a hazard. The chosen mark and the clock are replicated, never rolled
//! by an individual client. Sudden losses can change the next draw, never an incident in progress.
use super::{Conquest, Run, Side, apart};
use crate::ordnance::blast::{ARTILLERY, Charge};
use crate::parts::{Enemy, Status};
use crate::tables::Kind;
use alloc::vec::Vec;

type Quarry = (Side, u32, Option<([f64; 2], f64)>);

impl Conquest {
    pub(super) fn incidents(&mut self, run: &mut Run) {
        let field = &self.theater;
        if field.event == 2 && self.t >= field.started + 10. && !field.impact {
            let at = self.posts[field.target].at;
            let [x, z] = at;
            let floor = run.floor(x, z);
            let blast = Charge { core: 6., edge: super::FLEETFALL_RADIUS, power: 23., hull: 380., ..ARTILLERY };
            for side in Side::BOTH {
                self.impact(run, side, [x, floor, z], &blast);
            }
            self.blast_lattice(run, [x, floor, z], &blast);
            for dx in [-6., 0., 6.] {
                run.strike_ground(x + dx, z + dx * 0.5, 14.);
            }
            run.burst([x, floor + 3., z], "#ffac57", 52, 12.);
            run.loud([x, floor, z]);
            let field = &mut self.theater;
            field.impact = true;
            field.damaged |= 1 << field.target;
            field.broken |= 1 << field.target;
        }
        let field = &mut self.theater;
        if field.event != 0 {
            if self.t < field.ends {
                return;
            }
            field.last = field.event;
            field.event = 0;
        }
        if self.t < field.next {
            return;
        }
        let hq = self.theater.roles.iter().position(|&role| role == 3);
        let lost_hq = self.theater.hq && !self.controls(Side::Theirs, 3);
        self.theater.hq = self.controls(Side::Theirs, 3);
        let danger = self
            .posts
            .iter()
            .enumerate()
            .filter(|(_, post)| post.holder == Some(Side::Ours) && (post.slips() || post.near[1] > 0.))
            .max_by(|(_, a), (_, b)| a.near[1].total_cmp(&b.near[1]))
            .map(|(i, _)| i);
        let isolated = self
            .posts
            .iter()
            .enumerate()
            .rev()
            .find(|(_, post)| post.near[0] > 0. && post.holder != Some(Side::Ours))
            .map(|(i, _)| i);
        let front = (1..=3)
            .max_by(|&a, &b| {
                let mass = |i: usize| self.posts[i].near.iter().sum::<f64>();
                mass(a).total_cmp(&mass(b)).then_with(|| b.abs_diff(2).cmp(&a.abs_diff(2)))
            })
            .unwrap_or(2);
        let field = &mut self.theater;
        let swarm = field.variant == 6 && self.t >= field.next_breach;
        let vehicles = self.level > 0 && self.armour.motor_pool().is_some();
        let weights: [u32; 8] = [
            if danger.is_some() { 7 } else { 0 },
            if field.phase >= 2 { 4 } else { 0 },
            if isolated.is_some() { 4 } else { 0 },
            if vehicles && field.phase >= 2 { 4 } else { 0 },
            2,
            if self.level == 0 || self.t < field.next_breach { 0 } else { 3 + self.level as u32 },
            if vehicles && self.armies[0].worn(0.48) { 8 } else { 0 },
            if lost_hq { 10 } else { 0 },
        ];
        let mut options = Vec::new();
        for (i, weight) in weights.into_iter().enumerate() {
            if (i + 1) as u8 != field.last {
                options.extend(core::iter::repeat_n((i + 1) as u8, weight as usize));
            }
        }
        let draw = (field.random.draw() * options.len() as f64) as usize;
        field.event = if swarm {
            6
        } else if lost_hq {
            8
        } else {
            options.get(draw).copied().unwrap_or(5)
        };
        field.serial += 1;
        field.started = self.t;
        field.ends = self.t + [0., 24., 25., 28., 36., 18., 32., 42., 26.][usize::from(field.event)];
        field.next = field.ends + if field.phase >= 3 { 15. } else { 24. + 12. * field.random.draw() };
        field.target = match field.event {
            1 => danger.unwrap_or(front),
            3 => isolated.unwrap_or(front),
            7 => 0,
            8 => hq.unwrap_or(front),
            _ => front,
        };
        field.impact = false;
        let at = self.posts[field.target].at;
        let event = field.event;
        if event == 6 {
            field.next_breach = self.t + 84.;
        }
        match event {
            1 => {
                // A relief section drops outside the contested circle.
                if let Some(near) = run.land.as_ref().and_then(|terrain| terrain.beside(&mut self.random, at, 20., 35.))
                {
                    self.muster(run, Side::Ours, 0, near, 3, true);
                }
            }
            3 => {
                // Cut the road behind a stranded patrol. Never materialise directly on a player.
                if let Some(near) = run.land.as_ref().and_then(|terrain| terrain.beside(&mut self.random, at, 32., 50.))
                    && run.nearest(near[0], near[1]) > 28.
                {
                    self.muster(run, Side::Theirs, 0, near, 3, true);
                }
            }
            6 => self.breach(run, at),
            _ => {}
        }
    }

    fn breach(&mut self, run: &mut Run, at: [f64; 2]) {
        let alive = run.host.iter().filter(|soldier| soldier.hp > 0. && soldier.march.is_none()).count();
        // A breach scatters attackers into clear spaces round the post. The cap also counts
        // those still arriving, so a second incident cannot double a wave mid-transmat.
        let surge = self.theater.variant == 6;
        let strength = if surge { 12 + self.level * 2 } else { 7 + self.level * 2 };
        // A nearby fire team can draw more of a breach. Both armies still have to fight it.
        let nearby = run.standing_within(at[0], at[1], 80.);
        let strength = strength + if self.level > 0 { 2 + usize::from(nearby.saturating_sub(1)) } else { 0 };
        let ceiling = if surge { 26 } else { 18 };
        for k in 0..strength.min(usize::saturating_sub(ceiling, alive)) {
            let mut spot = None;
            for _ in 0..6 {
                let Some(point @ [x, z]) =
                    run.land.as_ref().and_then(|terrain| terrain.beside(&mut self.theater.random, at, 8., 33.))
                else {
                    continue;
                };
                if run.nearest(x, z) >= 14.
                    && Self::off_hulls(run, point)
                    && run.vacant(2., |east, south| apart([east, south], point))
                    && self
                        .friends
                        .iter()
                        .chain(&run.host)
                        .all(|other| other.hp <= 0. || apart(point, [other.x, other.z]) > 1.6)
                {
                    spot = Some(point);
                    break;
                }
            }
            let Some([x, z]) = spot else { continue };
            let delay = 1. + k as f64 * 0.21;
            if self.level >= 2 && k % 8 == 5 {
                run.hatch_flicker(crate::rank::Rank::Minor, x, z, delay);
            } else {
                let rank =
                    if self.level >= 3 && k % 7 == 3 { crate::rank::Rank::Major } else { crate::rank::Rank::Minor };
                run.hatch(if k % 3 == 0 { Kind::Husk } else { Kind::Skitter }, rank, x, z, delay);
            }
            run.burst([x, run.floor(x, z) + 1., z], "#ce7390", 8, 2.);
        }
    }

    pub(crate) fn quarry_at(&self, run: &Run, id: u32) -> Option<Quarry> {
        let &(_, side, target) = self.theater.contacts.iter().find(|&&(beast, _, _)| beast == id)?;
        let pos = self
            .soldiers(run, side)
            .find(|soldier| soldier.id == target)
            .map(|soldier| ([soldier.x, soldier.z], soldier.lift));
        Some((side.other(), target, pos))
    }

    /// A soldier with a round ready fires it at what the two armies' own rifle rules leave out, a creature or a
    /// section of the second line. What it takes there, or nothing if he has no round for it.
    pub(super) fn snap_shot(
        &mut self,
        run: &mut Run,
        side: Side,
        id: u32,
        from: [f64; 3],
        to: [f64; 3],
    ) -> Option<f64> {
        let army = if side == Side::Ours { &mut self.friends } else { &mut run.host };
        let ready = |foe: &Enemy| foe.id == id && foe.hp > 0. && foe.cool <= 0. && foe.status != Status::Attack;
        let shooter = army.iter_mut().find(|foe| ready(foe))?;
        let mut rifle = shooter.rifle.filter(|rifle| !rifle.reloading && rifle.suppressed <= 0.)?;
        rifle.launch = from;
        rifle.tracer = to;
        rifle.fired = Some(run.t);
        rifle.facing = libm::atan2(to[0] - from[0], from[2] - to[2]);
        rifle.spend(shooter, self.theater.random.draw());
        shooter.rifle = Some(rifle);
        rifle.discharge(run, from);
        Some(rifle.field_damage())
    }

    // Native creature AI still handles the squad. Resolve contact with either army and return fire
    // here so the third force never belongs to the attacking faction or consumes its reinforcement pool.
    pub(super) fn lattice(&mut self, run: &mut Run) {
        let beasts: Vec<_> = run
            .host
            .iter()
            .filter(|soldier| soldier.march.is_none() && soldier.hp > 0. && soldier.t >= 0.)
            .map(|soldier| {
                (
                    soldier.id,
                    [soldier.x, soldier.z],
                    run.soles(soldier) + 0.65,
                    soldier.status == Status::Attack,
                    soldier.flicker.is_some() || soldier.independent(),
                )
            })
            .collect();
        let mut picked = Vec::with_capacity(beasts.len());
        for (id, at, y, committed, ranged) in beasts {
            // Soldiers still engage a Flicker, but never route it into the Husk melee controller.
            let mut closest = if ranged { 0. } else { run.nearest(at[0], at[1]) * 0.9 };
            let mut target = None;
            let to = [at[0], y, at[1]];
            for side in Side::BOTH {
                // A creature can hunt a busy or reloading soldier. Only a soldier with
                // a free weapon may return fire. Never steal a telegraphed attack on the squad.
                let mut shot = None;
                let mut range = f64::INFINITY;
                for soldier in self.soldiers(run, side) {
                    let gap = apart(at, [soldier.x, soldier.z]);
                    let can = gap < range
                        && soldier.cool <= 0.
                        && soldier.status != Status::Attack
                        && !self.crew_busy(soldier.id)
                        && !self.assisted(soldier.id)
                        && !soldier.march.is_some_and(|march| march.tends())
                        && soldier
                            .rifle
                            .is_some_and(|gun| !gun.reloading && gun.suppressed <= 0. && gap <= gun.issue().range);
                    if !can && (gap >= closest || gap > 34.) {
                        continue;
                    }
                    let from = [soldier.x, run.soles(soldier) + 1.3, soldier.z];
                    if !Self::sight_past(run, from, to, None)
                        || self.obscured(from, to)
                        || self.parapet(from, to).is_some()
                    {
                        continue;
                    }
                    if gap < closest && gap <= 34. {
                        closest = gap;
                        target = Some((id, side, soldier.id));
                    }
                    if can && !self.masked(run, side, soldier.id, from, to) {
                        range = gap;
                        shot = Some((soldier.id, from));
                    }
                }
                let Some((unit_id, from)) = shot else { continue };
                let Some(damage) = self.snap_shot(run, side, unit_id, from, to) else { continue };
                if let Some(index) = run.host.iter().position(|soldier| soldier.id == id) {
                    if run.host[index].independent() {
                        run.struck_by_army(id, damage, &["chest", "back"], to);
                    } else {
                        run.faction_hit(index, damage);
                    }
                }
                if !run.host.iter().any(|soldier| soldier.id == id && soldier.hp > 0.) {
                    break;
                }
            }
            // Keep the original target during the entire melee warning, even if it just died.
            if committed {
                target = self.theater.contacts.iter().copied().find(|&(beast, _, _)| beast == id);
            }
            if let Some(contact) = target {
                picked.push(contact);
            }
        }
        self.theater.contacts = picked;
    }
}
