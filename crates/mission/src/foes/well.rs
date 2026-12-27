//! The gravity well a chain of kills opens with Red Planet, and a Vortex where it bursts: it draws in what it reaches
//! on its own floor, holds its blows back and wears it down. A Bulwark stands its ground and only takes the harm.
//! One of each can be open at a time.

use super::navigation;
use crate::faction::RADIUS;
use crate::json::Writer;
use crate::land::{BODY, STEP};
use crate::maths::{hypot, min};
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;

/// Seconds it lasts, seconds between its bites and what one takes in the armory's points.
const LASTS: f64 = 2.;
const EVERY: f64 = 0.2;
const BITE: f64 = 12.;
/// How far it reaches, as far as a frag's blast does, and how near and how fast it draws a body in.
const REACH: f64 = 4.8;
const NEAR: f64 = 0.7;
const PULL: f64 = 2.4;
/// Seconds a bite holds a blow back, and that a body rocks from any blow (`Enemy::stagger`).
const HOLDS: f64 = 0.24;
const ROCKS: f64 = 0.48;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Well {
    x: f64,
    /// How high the floor is that whoever fell belonged to, or that a Vortex burst over.
    y: f64,
    z: f64,
    born: f64,
    next: f64,
    reach: f64,
}

/// Those a commander has open: the last chain of kills', and the last Vortex's.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Wells {
    pub(crate) chain: Option<Well>,
    vortex: Option<Well>,
}

impl Wells {
    /// A page draws a Vortex from the grenade itself.
    pub(crate) fn write(self, out: &mut Writer<'_>) {
        if let Some(well) = self.chain {
            well.write("well", out);
        }
        if let Some(well) = self.vortex {
            out.unseen(|out| well.write("vortex", out));
        }
    }
}

impl Well {
    fn write(self, name: &str, out: &mut Writer<'_>) {
        out.open(name, "{");
        for (key, value) in [("x", self.x), ("y", self.y), ("z", self.z), ("born", self.born)] {
            out.number(key, value);
        }
        out.unseen(|out| out.number("next", self.next));
        out.number("radius", self.reach);
        out.number("until", self.born + LASTS);
        out.close("}");
    }

    /// Whether a body belongs to the well's own floor, whatever it is up on there: the ground, however that slopes, or
    /// one about as high.
    fn shares(self, run: &Run, foe: &Enemy) -> bool {
        let Some(land) = run.land.as_deref() else { return true };
        let floor = land.roof([foe.x, foe.lift, foe.z]);
        let ground = |x, y, z| y <= land.bed(x, z) + STEP;
        ground(self.x, self.y, self.z) && ground(foe.x, floor, foe.z) || (floor - self.y).abs() < BODY
    }
}

impl Run {
    /// Opens one where a body fell with its feet at `at`.
    pub(crate) fn open_well(&mut self, at: [f64; 3]) {
        self.wells.chain = Some(self.well_at(at, REACH));
    }

    /// Opens one for a Vortex that bursts at `at` and reaches `reach` metres.
    pub(crate) fn open_vortex(&mut self, at: [f64; 3], reach: f64) {
        self.wells.vortex = Some(self.well_at(at, reach));
    }

    fn well_at(&mut self, [x, feet, z]: [f64; 3], reach: f64) -> Well {
        self.panned("rupture", self.pan(x, z));
        let y = self.land.as_ref().map_or(feet, |land| land.roof([x, feet, z]));
        Well { x, y, z, born: self.t, next: self.t + EVERY, reach }
    }

    pub(crate) fn tend_wells(&mut self, dt: f64) {
        let Wells { chain, vortex } = self.wells;
        let [chain, vortex] = [chain, vortex].map(|open| open.and_then(|well| self.tend_well(well, dt)));
        self.wells = Wells { chain, vortex };
    }

    /// One tick of `well`, for as long as it lasts.
    fn tend_well(&mut self, mut well: Well, dt: f64) -> Option<Well> {
        let bites = self.t + 1e-6 >= well.next;
        if bites {
            well.next += EVERY;
        }
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            let gap = hypot(&[well.x - foe.x, well.z - foe.z]);
            if foe.phased() || foe.hp <= 0. || foe.t < 0. || gap >= well.reach || !well.shares(self, foe) {
                continue;
            }
            if foe.kind != Kind::Bulwark {
                self.draw_in(index, well, gap, dt);
            }
            if bites {
                self.well_bite(index);
            }
        }
        (self.t + 1e-6 < well.born + LASTS).then_some(well)
    }

    fn draw_in(&mut self, index: usize, well: Well, gap: f64, dt: f64) {
        let foe = &self.host[index];
        if gap <= NEAR {
            return;
        }
        let step = min(PULL * dt, gap - NEAR) / gap;
        let (x, z) = (foe.x + (well.x - foe.x) * step, foe.z + (well.z - foe.z) * step);
        let lift = if self.perched(foe) {
            self.slides(foe, x, z)
        } else {
            // The brood's vault is a room of its own, with nothing but cover in it.
            let walled = (!self.outside() || self.land.is_some()) && foe.brood_id.is_none();
            let free = if walled { navigation::free(self, x, z) } else { !self.apron_blocked(x, z, RADIUS) };
            // A bridge is no step up from beside it.
            let floor = self.footing(x, z);
            (free && self.cover_at(x, z) == 0. && (floor - foe.lift).abs() <= STEP).then_some(floor)
        };
        if let Some(lift) = lift {
            let foe = &mut self.host[index];
            (foe.x, foe.z, foe.lift) = (x, z, lift);
        }
    }

    /// How high one on an upper floor stands a step from there, where that floor goes on. One up on something keeps
    /// its place.
    fn slides(&self, foe: &Enemy, x: f64, z: f64) -> Option<f64> {
        let land = self.land.as_deref()?;
        let floor = land.floor_at(x, z, foe.lift, navigation::RADIUS);
        let level = land.roof([foe.x, foe.lift, foe.z]) == foe.lift && (floor - foe.lift).abs() <= STEP;
        (level && land.clear_at(x, z, floor, navigation::RADIUS)).then_some(floor)
    }

    fn well_bite(&mut self, index: usize) {
        let now = self.t;
        let foe = &mut self.host[index];
        let damage = crate::outgoing::mission_damage(foe, BITE);
        let at = [foe.x, foe.lift + foe.size() * 0.6, foe.z];
        if foe.kind == Kind::Bulwark {
            // Its shoulders first, and its chest once both have opened it.
            let open = foe.mask & 3 == 3;
            let Some(organ) = (0..3).find(|&organ| foe.parts[organ] > 0. && (organ < 2 || open)) else { return };
            self.wound(index, organ, damage, at);
        } else {
            if foe.stagger.is_none_or(|last| now - last >= ROCKS - HOLDS) {
                foe.stagger = Some(now - (ROCKS - HOLDS));
            }
            foe.interrupt();
            if foe.kind == Kind::Soldier {
                return self.soldier_damage(index, damage, 2, &["cross", "back"], at, true);
            }
            self.lattice_hit(index, damage, at);
        }
        if self.host[index].hp <= 0. {
            self.kill(index);
        }
    }
}

impl crate::parts::Enemy {
    /// Its blow or its shot, broken off.
    pub(crate) fn interrupt(&mut self) {
        if self.status != Status::Attack {
            return;
        }
        if let Some(mut rifle) = self.rifle {
            rifle.lower(self, 0.);
            self.rifle = Some(rifle);
        } else {
            self.status = Status::Idle;
            self.age = 0.;
            self.wind = false;
            self.dealt = false;
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::land::decks::tests::gorge;
    use crate::land::vertical::tests::tower;
    use crate::land::{Land, ground};
    use crate::stage::Stage;
    use crate::tables::Kind;
    use crate::tick::DT;
    use crate::{Options, Profile, Run};

    #[test]
    fn a_well_works_on_the_floor_it_opens_on_and_on_no_other() {
        // From a chain of kills, and from a Vortex: one that lies there, and one still in the air over it.
        for (opened, bursts) in
            [(3.2, None), (0., None), (3.2, Some(3.2)), (0., Some(0.)), (3.2, Some(4.4)), (0., Some(1.9))]
        {
            let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
            run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
            run.stand_on(tower(0.));
            for lift in [3.2, 0.] {
                let foe = run.spawn(Kind::Husk, 2.6, 2., 0.);
                (run.host[foe].lift, run.host[foe].hp) = (lift, 1e6);
            }
            match bursts {
                Some(y) => run.open_vortex([2.6, y, -1.5], 4.8),
                None => run.open_well([2.6, opened, -1.5]),
            }
            for _ in 0..90 {
                run.t += DT;
                run.tend_wells(DT);
            }
            for foe in &run.host {
                let (drawn, hurt) = (2. - foe.z, foe.hp < 1e6);
                let right = if foe.lift == opened { drawn > 2. && hurt } else { drawn == 0. && !hurt };
                assert!(right, "from {opened}, {bursts:?}: at {} it is drawn {drawn:.2} m, hurt {hurt}", foe.lift);
            }
        }
    }

    #[test]
    fn a_vortex_on_a_bridge_or_under_it_leaves_those_on_the_other_floor_alone() {
        let (bank, deck) = (2., 12.);
        // Where it bursts, and who stands how high beside it: on its own floor or not.
        for (burst, [x, lift, z], shares) in [
            ([0., bank, 3.], [2., deck, 0.], false),
            ([0., bank, 3.], [0., bank, 6.5], true),
            ([0., bank + 1.9, 3.], [2., deck, 0.], false),
            ([0., bank + 1.9, 3.], [0., bank, 6.5], true),
            ([0., bank, 6.5], [0., deck, 3.], false),
            ([0., deck, 3.], [0., bank, 6.5], false),
            ([0., deck, 3.], [2., deck, 0.], true),
        ] {
            let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
            run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
            run.stand_on(gorge(true));
            let foe = run.spawn(Kind::Husk, x, z, 0.);
            (run.host[foe].lift, run.host[foe].hp) = (lift, 1e6);
            run.open_vortex(burst, 4.8);
            for _ in 0..90 {
                run.t += DT;
                run.tend_wells(DT);
            }
            let foe = &run.host[0];
            let moved = (foe.x, foe.z) != (x, z);
            assert_eq!((moved, foe.hp < 1e6), (shares, shares), "from {burst:?} on {x} {lift} {z}");
            assert!((foe.lift - lift).abs() < 0.01, "from {burst:?} it goes from {lift} to {}", foe.lift);
        }
    }

    /// A roof at 3.2 m that no stairs lead to, with a crate on it, and a container beside it on the ground.
    fn shed() -> Land {
        let roof = (0, [0., 2.96, 0.], [8., 0.24, 6.], 0.);
        let crated = (1, [-3., 3.2, -2.], [1., 1.2, 1.], 0.);
        let container = (0, [12., 0., 0.], [2.4, 2.6, 6.], 0.);
        let mut land = Land::read(&ground::bytes(&ground::Ground {
            west: -20,
            north: -20,
            side: 41,
            height: &|_, _| 0.,
            flags: &|_, _| 0,
            sides: &[(0., 19.), (90., 19.), (180., 19.), (270., 19.)],
            solids: &[roof, crated, container],
        }))
        .expect("a shed");
        land.lead(0., 12., 1.);
        land
    }

    #[test]
    fn a_well_on_a_roof_that_no_stairs_lead_to_works_up_there_and_not_in_the_street() {
        // Where it opens, and who stands where near it: on its own floor or not.
        for (opens, [x, lift, z], shares) in [
            ([0., 3.2, 0.], [2., 3.2, 2.], true),
            ([0., 5.1, 0.], [2., 3.2, 2.], true),
            ([-3., 4.4, -2.], [0., 3.2, 0.], true),
            ([0., 3.2, 0.], [2., 0., 2.], false),
            ([0., 3.2, 2.5], [0., 0., 5.], false),
            ([0., 0., 0.], [2., 0., 2.], true),
            ([0., 0., 0.], [2., 3.2, 2.], false),
            ([0., 0., 4.], [0., 3.2, 1.5], false),
            ([12., 2.6, 0.], [15., 0., 0.], true),
        ] {
            for chain in [false, true] {
                let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
                run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
                run.stand_on(shed());
                let foe = run.spawn(Kind::Husk, x, z, 0.);
                (run.host[foe].lift, run.host[foe].hp) = (lift, 1e6);
                if chain {
                    run.open_well(opens);
                } else {
                    run.open_vortex(opens, 4.8);
                }
                for _ in 0..90 {
                    run.t += DT;
                    run.tend_wells(DT);
                }
                let foe = &run.host[0];
                let found = ((foe.x, foe.z) != (x, z), foe.hp < 1e6, (foe.lift - lift).abs() < 0.01);
                assert_eq!(found, (shares, shares, true), "from {opens:?} on {x} {lift} {z}, a chain's {chain}");
            }
        }
    }

    #[test]
    fn a_vortex_goes_on_drawing_when_a_chain_of_kills_opens_a_well_elsewhere() {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
        run.stand_on(tower(0.));
        let foes = [15., -9.].map(|x| run.spawn(Kind::Husk, x, 12., 0.));
        run.open_vortex([12., 0., 12.], 4.8);
        run.open_well([-12., 0., 12.]);
        for _ in 0..90 {
            run.t += DT;
            run.tend_wells(DT);
        }
        for (foe, from) in foes.into_iter().zip([15., -9.]) {
            let drawn = from - run.host[foe].x;
            assert!(drawn > 2., "from {from} it is drawn {drawn:.2} m");
        }
    }
}
