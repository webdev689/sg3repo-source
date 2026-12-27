//! The package's brood.cjs at 60 Hz: the Bulwark's first slam or shoulder break seeds a pair of pods, a second pair
//! once its chest is open, never more than the cap; a shot cancels a pod, a pod left alone hatches a Skitterling that
//! shows before it can be shot and can be shot before it chases; and the Bulwark's death takes its brood with it.
//! Every shot goes through the run's own tick; only the look is scripted.

mod common;

use common::{FIRE, IDLE, Rig, event, file, ticks};
use mission::foes::bulwark_sites;
use mission::parts::{Enemy, Pod, Status};
use mission::tables::{BULWARK_ASPECT, BULWARK_FOOT, Gun, Kind, Step};
use mission::{Command, Held, Options};
use std::collections::BTreeSet;

const DT: f64 = 1.0 / 60.0;

/// brood.cjs's `vault(hz, story, x, z)`: Kite, with the Gatling in hand, at the Bulwark.
struct Vault {
    rig: Rig,
    story: bool,
}

impl Vault {
    fn new(story: bool, x: f64, z: f64) -> Self {
        let options = Options { steady: true, story, assist: false };
        let mut rig = Rig::new(file("Kite", Some(Gun::Crimson)), options);
        rig.start(Step::Vault);
        (rig.run.player.x, rig.run.player.z) = (x, z);
        rig.run.gun = Some(Gun::Gatling);
        rig.enter(Step::Boss);
        Self { rig, story }
    }

    fn boss(&self) -> &Enemy {
        &self.rig.run.host[0]
    }

    /// The hatchlings still alive.
    fn living(&self) -> Vec<&Enemy> {
        self.rig.run.host.iter().filter(|foe| foe.brood_id.is_some() && foe.hp > 0.0).collect()
    }

    /// The pods neither hatched nor cancelled.
    fn pending(&self) -> Vec<&Pod> {
        self.rig.run.brood.iter().filter(|pod| pod.hatched.is_none() && pod.cancelled.is_none()).collect()
    }

    /// A tick, then everything the brood must always hold.
    fn tick(&mut self, held: Held) {
        self.rig.tick(held);
        let run = &self.rig.run;
        let cap = if self.story {
            2
        } else if run.brood_calls < 3 {
            3
        } else {
            5
        };
        assert!(self.living().len() + self.pending().len() <= cap, "spawn budget exceeded");
        let limit = if self.story { 2 } else { 3 };
        assert!(run.brood_calls <= limit && run.brood.len() <= limit as usize * 2, "too many pairs in one encounter");
        assert_eq!(run.brood_calls as usize, self.rig.log.count("bwSeed"), "one call cue a wave");
        let hatched = run.brood.iter().filter(|pod| pod.hatched.is_some()).count();
        assert_eq!(hatched, self.rig.log.count("bwHatch"), "one hatch cue a birth");
        assert_eq!(run.brood.iter().map(|pod| pod.id).collect::<BTreeSet<_>>().len(), run.brood.len(), "a pod twice");
        let adds: Vec<_> = run.host.iter().filter(|foe| foe.brood_id.is_some()).collect();
        assert_eq!(adds.iter().map(|foe| foe.brood_id).collect::<BTreeSet<_>>().len(), adds.len(), "hatched twice");
        for add in adds {
            assert_eq!(add.kind, Kind::Skitter);
            let pod = run.brood.iter().find(|pod| Some(pod.id) == add.brood_id).expect("its pod");
            assert!(pod.hatched.is_some_and(|at| at >= pod.hatch - 1e-7), "a spawn without its warning");
            if add.t < event("Hatchling may start chase")[0] / 1000.0 {
                assert_eq!((add.x, add.z), (pod.x, pod.z), "a hatchling chased before it rose");
            }
        }
    }

    /// `until(test, seconds, step)`.
    fn until(&mut self, seconds: f64, done: impl Fn(&Self) -> bool, mut step: impl FnMut(&mut Self)) {
        for _ in 0..ticks(seconds) {
            if done(self) {
                return;
            }
            step(self);
        }
        assert!(done(self), "timed out at {:?}, {} s", self.rig.run.step, self.rig.run.t);
    }

    /// Idle ticks until `done`.
    fn wait(&mut self, seconds: f64, done: impl Fn(&Self) -> bool) {
        self.until(seconds, done, |vault| vault.tick(IDLE));
    }

    /// `aim(point, height, off)`: the look straight onto a point.
    fn aim(&mut self, (x, z): (f64, f64), height: f64, off: f64) {
        let me = &mut self.rig.run.player;
        let (dx, dz) = (x - me.x, me.z - z);
        let dist = libm::hypot(dx, dz);
        me.yaw = libm::atan2(dx, dz) + libm::asin(off / dist);
        me.pitch = libm::atan2(height - me.y, roots::sqrt(dist * dist - off * off));
    }

    /// `part(j)`: the Bulwark's organ `j`, where its sprite shows it each tick, until it breaks.
    fn part(&mut self, j: usize) {
        let step = |vault: &mut Self| {
            let boss = vault.boss();
            let [across, high, _] = bulwark_sites(boss, vault.rig.run.t)[j];
            let at = (boss.x, boss.z);
            vault.aim(at, (high - BULWARK_FOOT) * 4.6, (across - 0.5) * BULWARK_ASPECT * 4.6);
            vault.tick(FIRE);
        };
        self.until(8.0, |vault| vault.boss().parts[j] == 0.0, step);
    }

    /// The hatchling of pod `id`, shot until it is down.
    fn shoot_add(&mut self, id: u32) {
        let add = |vault: &Self| vault.rig.run.host.iter().position(|foe| foe.brood_id == Some(id)).expect("its add");
        let step = |vault: &mut Self| {
            let foe = &vault.rig.run.host[add(vault)];
            vault.aim((foe.x, foe.z), 0.4, 0.0);
            vault.tick(FIRE);
        };
        self.until(2.0, |vault| vault.rig.run.host[add(vault)].hp <= 0.0, step);
    }
}

#[test]
fn the_first_slam_seeds_a_pair_and_the_core_takes_the_brood_with_it() {
    let mut vault = Vault::new(false, 0.0, -58.9);
    let step = |vault: &mut Vault| {
        assert!(vault.rig.run.brood.is_empty());
        vault.tick(IDLE);
    };
    vault.until(4.0, |vault| vault.boss().dealt, step);
    assert_eq!((vault.pending().len(), vault.living().len()), (2, 0));
    let first = vault.rig.run.brood[0];
    let delays = event("Hatch delay");
    assert!((first.born - vault.rig.run.t).abs() <= DT + 1e-7);
    assert!((first.hatch - first.born - delays[0] / 1000.0).abs() < 1e-7);
    assert!((vault.rig.run.brood[1].hatch - first.hatch - event("Second pod")[0] / 1000.0).abs() < 1e-7);
    // Test the last few shots of each part in the warning window of the original
    // encounter. The full new health pools run through vault.rs and the campaign.
    let boss = &mut vault.rig.run.host[0];
    boss.parts = [6.0, 6.0, 9.0];
    boss.hp = boss.parts.iter().sum();
    // A shoulder shot while the first warning runs does not seed another pair.
    vault.part(1);
    assert_eq!(vault.rig.run.brood.len(), 2);
    vault.rig.paused_tick(Command::Use);
    vault.wait(4.0, |vault| vault.living().len() == 2);
    for pod in &vault.rig.run.brood {
        assert!(pod.hatched.expect("hatched") - pod.hatch <= DT + 1e-7);
        assert_eq!(pod.cancelled, None);
    }
    vault.part(0);
    assert_eq!(vault.boss().mask, 3);
    vault.wait(6.0, |vault| vault.rig.run.brood.len() > 2);
    assert!(vault.rig.run.brood[2].born >= first.born + event("Second call eligible")[0] / 1000.0 - 1e-7);
    assert_eq!(vault.rig.run.brood_calls, 2);
    assert_eq!(vault.rig.run.brood.len(), 3, "two living adds leave one slot");
    assert_eq!(vault.pending().len(), 1);
    // Through the exposed core while living and unborn adds are about.
    vault.part(2);
    let run = &vault.rig.run;
    assert_eq!(run.step, Step::Exit);
    assert_eq!((run.kills, run.brood_kills, run.pods_broken), (1, 0, 0));
    assert_eq!(vault.living().len() + vault.pending().len(), 0);
    assert_eq!(run.profile.save, Step::Exit);
    assert!(run.brood[2].cancelled.is_some() && !run.brood[2].shot);
    assert!(run.host[1..].iter().all(|foe| foe.status == Status::Death && foe.severed));
    vault.wait(10.0, |vault| vault.rig.run.age > 5.0);
    let run = &vault.rig.run;
    assert_eq!((run.player.hp, run.door), (100.0, 1.0));
    assert_eq!(run.host.iter().filter(|foe| foe.brood_id.is_some()).count(), 2, "the dead Bulwark released an add");
}

#[test]
fn a_broken_shoulder_seeds_a_pair_whose_pods_and_hatchlings_can_be_shot() {
    let mut vault = Vault::new(true, 0.0, -58.9);
    // Hold the first cast long enough to exercise the alternate trigger, a shoulder break.
    vault.rig.run.host[0].cool = 3.9;
    vault.part(0);
    assert!(!vault.boss().dealt);
    assert_eq!(vault.pending().len(), 2);
    let pod = |vault: &Vault, k: usize| vault.rig.run.brood[k];
    let left = pod(&vault, 0);
    let story = event("All story pods")[0] / 1000.0;
    assert!((left.hatch - left.born - event("Hatch delay")[0] / 1000.0 - story).abs() < 1e-7, "story's warning");
    vault.aim((left.x, left.z), 0.4, 0.0);
    let shootable = event("Pod becomes shootable")[0] / 1000.0;
    let step = |vault: &mut Vault| {
        assert_eq!(vault.rig.run.target_pod(&pod(vault, 0)), None, "an unseen pod took a hit");
        vault.tick(IDLE);
    };
    vault.until(1.0, |vault| vault.rig.run.t - left.born >= shootable, step);
    assert!(vault.rig.run.target_pod(&pod(&vault, 0)).is_some());
    vault.wait(10.0, |vault| vault.rig.run.t >= left.born + 0.68);
    let ammo = vault.rig.run.rounds(Gun::Gatling);
    vault.aim((left.x, left.z), 0.4, 0.0);
    vault.tick(FIRE);
    assert_eq!(ammo.map(|rounds| rounds - 1), vault.rig.run.rounds(Gun::Gatling));
    let left = pod(&vault, 0);
    assert!(left.cancelled.is_some() && left.shot && left.hatched.is_none());
    assert_eq!(vault.rig.run.target_pod(&left), None);
    assert_eq!((vault.rig.run.pods_broken, vault.rig.run.kills, vault.pending().len()), (1, 0, 1));
    vault.wait(10.0, |vault| pod(vault, 1).hatched.is_some());
    assert_eq!((vault.rig.run.brood.len(), vault.living().len()), (2, 1));
    let right = pod(&vault, 1);
    let add = vault.rig.run.host.iter().position(|foe| foe.brood_id == Some(right.id)).expect("its add");
    assert_eq!(vault.rig.run.host[add].appearance, 0.0);
    let at = |vault: &Vault| (vault.rig.run.host[add].x, vault.rig.run.host[add].z);
    vault.aim(at(&vault), 0.4, 0.0);
    assert_eq!(vault.rig.run.target(&vault.rig.run.host[add]), None, "an unseen hatchling took a shot");
    vault.wait(10.0, |vault| vault.rig.run.host[add].appearance >= 1.0);
    let foe = &vault.rig.run.host[add];
    assert!(foe.t < 0.32 && vault.rig.run.target(foe).is_some(), "a hatchling can be shot before it chases");
    vault.shoot_add(right.id);
    vault.part(1);
    assert_eq!((vault.rig.run.brood_kills, vault.rig.run.kills), (1, 1));
    assert_eq!(vault.rig.run.host[add].status, Status::Death);
    vault.wait(6.0, |vault| vault.rig.run.brood.len() > 2);
    let second = pod(&vault, 2);
    assert!(second.born >= left.born + 4.5 - 1e-7);
    assert_eq!((vault.rig.run.brood.len(), vault.rig.run.brood_calls), (4, 2));
    assert!((second.hatch - second.born - event("Hatch delay")[1] / 1000.0 - story).abs() < 1e-7);
    vault.wait(4.0, |vault| vault.living().len() == 2);
    assert_eq!(vault.pending().len(), 0);
    assert!(pod(&vault, 0).cancelled.is_some() && pod(&vault, 0).hatched.is_none());
    vault.part(2);
    assert_eq!((vault.rig.run.kills, vault.rig.run.brood_kills), (2, 1));
    assert_eq!(vault.living().len() + vault.pending().len(), 0);
    let save = vault.rig.run.profile.save;
    vault.rig.start(save);
    let run = &vault.rig.run;
    assert_eq!(run.step, Step::Exit);
    assert!(run.brood.is_empty() && run.host.is_empty());
    assert_eq!(run.brood_kills, 0);
}

#[test]
fn on_story_the_next_call_waits_for_a_slot_and_never_comes_a_third_time() {
    let mut vault = Vault::new(true, 0.0, -53.5);
    vault.part(0);
    vault.part(1);
    let seeded = vault.rig.run.seeded_at.expect("seeded");
    vault.wait(10.0, |vault| vault.rig.run.t > seeded + 4.7);
    assert_eq!((vault.living().len(), vault.rig.run.brood_calls), (2, 1));
    let first = |vault: &Vault| vault.living()[0].brood_id.expect("a hatchling");
    vault.shoot_add(first(&vault));
    assert_eq!((vault.rig.run.brood_calls, vault.living().len(), vault.pending().len()), (2, 1, 1));
    vault.shoot_add(first(&vault));
    vault.wait(10.0, |vault| vault.living().len() == 1 && vault.living()[0].appearance == 1.0);
    vault.shoot_add(first(&vault));
    let last = vault.rig.run.t;
    vault.wait(10.0, |vault| vault.rig.run.t >= last + 5.0);
    assert_eq!((vault.rig.run.brood_calls, vault.rig.run.brood_kills), (2, 3));
    assert_eq!(vault.living().len() + vault.pending().len(), 0);
    vault.part(2);
    assert_eq!(vault.rig.run.kills, 4);
}

#[test]
fn a_hatchling_bites_on_its_clock_and_a_defeat_restarts_the_encounter_clean() {
    let mut vault = Vault::new(false, 0.0, -58.9);
    // The Bulwark's own strike held back, to leave the bite alone.
    vault.rig.run.host[0].cool = 60.0;
    vault.part(0);
    let step = |vault: &mut Vault| {
        assert_eq!(vault.rig.run.player.hp, 100.0, "damage before the Skitterling wound up");
        vault.tick(IDLE);
    };
    vault.until(12.0, |vault| vault.living().iter().any(|foe| foe.status == Status::Attack), step);
    let start = vault.rig.run.t;
    vault.wait(2.0, |vault| vault.rig.run.player.hp < 100.0);
    assert!(vault.rig.run.t - start >= 0.45 - DT - 1e-7, "a premature bite");
    assert!(vault.living().iter().any(|foe| foe.dealt));
    vault.wait(40.0, |vault| vault.rig.log.defeats > 0);
    assert_eq!(vault.rig.log.defeats, 1);
    assert_eq!(vault.rig.run.profile.save, Step::Vault);
    vault.rig.start(Step::Vault);
    let run = &vault.rig.run;
    assert!(run.brood.is_empty() && run.host.is_empty());
    assert_eq!((run.brood_kills, run.kills), (0, 0));
    vault.rig.log.fx.clear();
    vault.rig.run.player.z = -58.9;
    // The reveal plays first on a file that has not seen it.
    vault.wait(10.0, |vault| vault.rig.run.step == Step::Boss);
    assert_eq!((vault.rig.run.host.len(), vault.rig.run.player.hp), (1, 100.0));
    vault.wait(4.0, |vault| !vault.rig.run.brood.is_empty());
    assert_eq!(vault.rig.run.brood.len(), 2);
}

#[test]
fn pods_rise_inside_the_vault_apart_and_never_underfoot() {
    for x in [-7.25, 0.0, 7.25] {
        for z in [-53.2, -66.0, -78.8] {
            let mut vault = Vault::new(false, x, z);
            vault.wait(4.0, |vault| !vault.rig.run.brood.is_empty());
            let run = &vault.rig.run;
            assert_eq!(run.brood.len(), 2);
            for pod in &run.brood {
                assert!(pod.x.abs() <= 6.64 && (-78.28..=-53.91).contains(&pod.z), "a pod outside the vault");
                assert!(run.near(pod.x, pod.z) >= 3.55, "a pod underneath the player");
            }
            let [a, b] = [run.brood[0], run.brood[1]];
            assert!(libm::hypot(a.x - b.x, a.z - b.z) >= 1.85, "pods overlap");
        }
    }
}

#[test]
fn the_last_pair_needs_an_open_core_and_an_actual_fourth_impact() {
    let mut vault = Vault::new(false, 0.0, -57.0);
    // Isolate a late core phase. The fourth lock spans the ten-second brood threshold,
    // so the previous attack's "dealt" flag must never count as the fourth impact.
    let boss = &mut vault.rig.run.host[0];
    boss.first_break = Some(1);
    (boss.mask, boss.hp, boss.parts) = (3, 54.0, [0.0, 0.0, 54.0]);
    (boss.round, boss.cool) = (2, 7.5);
    let before_contact = |vault: &mut Vault| {
        for nest in &mut vault.rig.run.brood {
            nest.cancelled.get_or_insert(vault.rig.run.t);
        }
        vault.tick(IDLE);
        assert!(vault.rig.run.brood_calls <= 2);
    };
    vault.until(11.0, |vault| vault.boss().round == 4 && vault.rig.run.age >= 10.1, before_contact);
    assert_eq!((vault.rig.run.brood.len(), vault.rig.run.brood_calls), (4, 2));
    vault.wait(1.0, |vault| vault.rig.run.brood_calls == 3);
    let boss = vault.boss();
    assert!(boss.status == Status::Attack && boss.dealt);
    assert_eq!(vault.pending().len(), 2);
    assert!(vault.rig.run.brood[4].born - vault.rig.run.brood[0].born >= 10.0);
}
