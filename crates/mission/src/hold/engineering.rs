//! Physical controls on the existing machine and gate posts. Work consumes a shared kit only on completion.
//! A rebuilt gate always comes back open. The normal obstruction check is the only way to shut it.
use super::{Bars, GATE, Gate, Hold, MACHINE, Phase, REACH, Run, Use};
use crate::aftermath::{ENGINEERS, POWER};
use crate::chores::Chore;
use crate::front::Survey;
use crate::hold::READY;
use crate::json::Writer;
use crate::maths::min;
use alloc::vec::Vec;

const SHIELD: f64 = 450.;
const GRID: f64 = 126.;
const BRACE: f64 = 210.;
/// The players have the set-up to themselves until this many seconds of it are left. Then the AI see to what is undone.
const LATE: f64 = 20.;
/// A gate is mended with no creature this near it, metres, and no wave on its way.
const QUIET: f64 = 30.;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Work {
    Shield,
    Grid(usize),
    Brace(usize),
    Repair(usize),
    Rebuild(usize),
    Patch,
    Reset,
}
impl Work {
    pub(super) const fn name(self) -> &'static str {
        match self {
            Self::Shield => "shield",
            Self::Grid(_) => "grid",
            Self::Brace(_) => "brace",
            Self::Repair(_) => "repair",
            Self::Rebuild(_) => "rebuild",
            Self::Patch => "patch",
            Self::Reset => "reset",
        }
    }
    pub(super) const fn seconds(self) -> f64 {
        match self {
            Self::Shield | Self::Grid(_) => 2.,
            Self::Brace(_) | Self::Repair(_) => 2.5,
            Self::Rebuild(_) => 4.,
            Self::Patch | Self::Reset => 3.,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Power {
    Standby,
    Machine,
    Gates,
    Both,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Fort {
    kits: u32,
    power: Power,
}
impl Fort {
    pub(super) fn from(survey: Option<&Survey>) -> Option<Self> {
        let survey = survey?;
        survey.after?;
        Some(Self {
            kits: if survey.has(ENGINEERS) { 5 } else { 3 },
            power: if survey.has(POWER) { Power::Both } else { Power::Standby },
        })
    }

    pub(super) fn write(self, out: &mut Writer<'_>, outage: f64) {
        out.open("fort", "{");
        out.text(
            "power",
            match self.power {
                Power::Standby => "standby",
                Power::Machine => "machine",
                Power::Gates => "gates",
                Power::Both => "both",
            },
        );
        out.whole("kits", self.kits);
        if outage > 0. {
            out.number("outage", outage);
        }
        out.close("}");
    }
}
impl Hold {
    pub(super) fn outage(&self) -> f64 {
        if self.finished() {
            return 0.;
        }
        self.trip.map_or(0., |until| (until - self.t).clamp(0., 30.))
    }
    /// What is left of the machine: two is all of it.
    pub(crate) fn progress(&self) -> f64 {
        2. * self.machine / self.core_full()
    }
    pub(crate) const fn machine_lost(&self) -> bool {
        self.machine <= 0.
    }
    pub(crate) fn issue_kit(&mut self) {
        if let Some(fort) = &mut self.fort {
            fort.kits += 1;
        }
    }
    pub(super) fn core_full(&self) -> f64 {
        if self.fort.is_some_and(|fort| matches!(fort.power, Power::Machine | Power::Both)) {
            MACHINE + SHIELD
        } else {
            MACHINE
        }
    }
    pub(super) fn gate_full(&self, gate: &Gate) -> f64 {
        let grid = self.fort.is_some_and(|fort| matches!(fort.power, Power::Gates | Power::Both));
        GATE + if grid { GRID } else { 0. } + if gate.braced { BRACE } else { 0. }
    }
    pub(super) fn install(&mut self) {
        if let Some(fort) = self.fort {
            self.machine = self.core_full();
            let engineers = self.survey.as_ref().is_some_and(|survey| survey.has(ENGINEERS));
            for gate in &mut self.gates {
                gate.braced = engineers && gate.inner;
                gate.hp += if gate.braced { BRACE } else { 0. };
                if fort.power == Power::Both {
                    gate.hp += GRID;
                }
            }
        }
    }

    pub(super) fn engineering(&self, run: &Run) -> Option<Work> {
        let fort = self.fort?;
        if self.phase == Phase::Done || run.hauls() || self.machine_lost() {
            return None;
        }
        let me = &run.player;
        let level = |x, z| (run.grade(x, z) - me.motion.height).abs() < 1.65;
        let [x, z] = self.core;
        let at_machine = run.near(x, z) < 3.8 && level(x, z);
        if self.outage() > 0. {
            return at_machine.then_some(Work::Reset);
        }
        if at_machine {
            if fort.power == Power::Standby {
                return Some(Work::Shield);
            }
            return (fort.kits > 0 && self.machine < self.core_full()).then_some(Work::Patch);
        }
        let (id, gate) =
            self.gates.iter().enumerate().find(|(_, gate)| gate.gap(me.x, me.z) < REACH && level(gate.x, gate.z))?;
        // The two ends of a gate are maintenance controls. The centre is always reserved for opening it.
        if !gate.panel(me.x, me.z) {
            return None;
        }
        if fort.power == Power::Standby {
            return Some(Work::Grid(id));
        }
        if fort.kits == 0 {
            return None;
        }
        if gate.bars == Bars::Broken {
            return Some(Work::Rebuild(id));
        }
        if !gate.braced {
            return Some(Work::Brace(id));
        }
        (gate.hp < self.gate_full(gate)).then_some(Work::Repair(id))
    }

    /// Whether an AI commander would spend the shared battery or a kit on this. Players have the choice of circuit for
    /// as long as there is time for one.
    fn due(&self, work: Work) -> bool {
        let worn = |id: usize| self.gates[id].hp < self.gate_full(&self.gates[id]) * 0.5;
        match work {
            Work::Reset | Work::Rebuild(_) => true,
            Work::Shield => self.t > READY - LATE,
            Work::Grid(_) => false,
            Work::Patch => self.machine < self.core_full() * 0.6,
            Work::Brace(id) | Work::Repair(id) => worn(id),
        }
    }

    /// Whether the set-up is so nearly over that whoever is out should come in.
    pub(crate) fn nears(&self) -> bool {
        self.t > READY - 2. * LATE && self.phase != Phase::Done
    }

    /// The controls that want somebody, each where a commander stands to work it. Whether a gate is to be shut is the
    /// players' to say: over eight missions AI commanders who shut them all were overrun far sooner.
    pub(crate) fn chores(&self, run: &Run) -> Vec<Chore> {
        let mut list = Vec::new();
        if self.phase == Phase::Done || self.machine_lost() {
            return list;
        }
        let here = |gate: &Gate, along: f64| {
            let [ox, oz] = gate.out;
            [gate.x + along * oz - 1.5 * ox, gate.z - along * ox - 1.5 * oz]
        };
        if let Some(fort) = self.fort {
            let out = self.outage() > 0.;
            let machine = if fort.power == Power::Standby { Work::Shield } else { Work::Patch };
            if out || self.due(machine) && (machine == Work::Shield || fort.kits > 0) {
                list.push(Chore::machine(self.core, 0.));
            }
            for (id, gate) in self.gates.iter().enumerate() {
                let broken = gate.bars == Bars::Broken;
                let calm = !self.assault() && !run.host.iter().any(|foe| foe.hp > 0. && gate.gap(foe.x, foe.z) < QUIET);
                let kits = fort.power != Power::Standby && fort.kits > 0;
                if calm && !out && kits && (broken || self.due(Work::Repair(id))) {
                    list.push(Chore::at(here(gate, 5.2), if broken { 5. } else { 15. }));
                }
            }
        }
        list
    }

    pub(crate) fn wants(&self, run: &Run, calls: bool) -> bool {
        match self.offers(run) {
            Some(Use::Work(work)) => self.due(work),
            Some(Use::Call) => calls,
            _ => false,
        }
    }

    pub(super) fn build(&mut self, run: &mut Run, work: Work) {
        let Some(fort) = &mut self.fort else { return };
        // Two commanders may have started the same repair, or selected different circuits at the same time.
        // A losing press may never roll straight into a second repair or open the gate.
        for hands in &mut self.hands {
            if hands.held(Use::Work(work)) > 0.
                || matches!(work, Work::Grid(_) | Work::Shield)
                    && (hands.held(Use::Work(Work::Shield)) > 0.
                        || (0..self.gates.len()).any(|i| hands.held(Use::Work(Work::Grid(i))) > 0.))
            {
                hands.spend();
            }
        }
        let [x, z] = match work {
            Work::Reset => {
                self.trip = Some(self.t);
                self.core
            }
            Work::Shield => {
                fort.power = Power::Machine;
                self.machine += SHIELD;
                self.core
            }
            Work::Grid(id) => {
                fort.power = Power::Gates;
                for gate in &mut self.gates {
                    if gate.bars != Bars::Broken {
                        gate.hp += GRID;
                    }
                }
                [self.gates[id].x, self.gates[id].z]
            }
            Work::Patch => {
                fort.kits -= 1;
                self.machine = min(self.core_full(), self.machine + 300.);
                self.core
            }
            Work::Brace(id) | Work::Repair(id) | Work::Rebuild(id) => {
                fort.kits -= 1;
                let full = self.gate_full(&self.gates[id]);
                let gate = &mut self.gates[id];
                if gate.bars == Bars::Broken {
                    gate.bars = Bars::Open;
                }
                gate.hp = full;
                if work == Work::Brace(id) {
                    gate.braced = true;
                    gate.hp += BRACE;
                }
                [gate.x, gate.z]
            }
        };
        run.sound_at("gate", x, z);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::aftermath::{INFESTED, INTEL};
    use crate::conquest::tests::deployed;
    use crate::foes::siege::Quarry;
    use crate::land::{
        Land,
        ground::{self, Ground},
    };
    use crate::operation::Operation;
    use alloc::vec::Vec;

    fn play(flags: Option<u8>) -> Run {
        let mut land = Land::read(&ground::bytes(&Ground {
            west: -110,
            north: -110,
            side: 221,
            height: &|_, _| 4.,
            flags: &|_, _| 0,
            sides: &[(0., 108.), (90., 108.), (180., 108.), (270., 108.)],
            solids: &[],
        }))
        .expect("flat ground");
        let mut words: Vec<i32> = [
            1,
            17,
            100,
            1,
            0,
            7000,
            0,
            0,
            0,
            0,
            -77000,
            3,
            0,
            -38000,
            0,
            0,
            0,
            38000,
            3141593,
            0,
            0,
            21000,
            3141593,
            1,
            0,
            0x4652_4e54,
            1,
            1,
            0,
        ]
        .into();
        if let Some(bits) = flags {
            words.extend([0x4146_5452, i32::from(bits)]);
        }
        let bytes: Vec<u8> = words.into_iter().flat_map(i32::to_le_bytes).collect();
        deployed(&mut land, &bytes)
    }
    fn use_at(hold: &mut Hold, run: &mut Run, x: f64, z: f64, task: Use) {
        run.reset_player(z, x);
        run.player.motion.height = run.grade(x, z);
        run.player.y += run.player.motion.height;
        hold.work(run, false, 0.1);
        assert_eq!(hold.offers(run), Some(task));
        hold.work(run, true, 6.);
        // The same press cannot go on to spend another kit or throw the switch back.
        hold.work(run, true, 6.);
    }
    fn change(flags: Option<u8>, check: impl FnOnce(&mut Hold, &mut Run)) {
        let mut run = play(flags);
        run.with_operation(|operation, run| {
            let Operation::Hold(hold) = operation else { panic!("defense") };
            check(hold, run);
        });
    }

    #[test]
    fn field_extension_preserves_old_gates_and_links_the_expedition_and_escort() {
        change(None, |hold, _| {
            assert!(hold.fort.is_none());
            assert_eq!(hold.core_full(), MACHINE);
            assert_eq!(hold.gates[2].hp, GATE);
        });
        change(Some(POWER | ENGINEERS), |hold, run| {
            assert_eq!(hold.fort, Some(Fort { kits: 5, power: Power::Both }));
            assert_eq!(hold.machine, MACHINE + SHIELD);
            assert_eq!(hold.gates[0].hp, GATE + GRID);
            assert_eq!(hold.gates[2].hp, GATE + GRID + BRACE);
            hold.struck(run, Quarry::Core, MACHINE);
            assert!(!hold.machine_lost());
            use_at(hold, run, 0., 3., Use::Work(Work::Patch));
            assert_eq!(hold.machine, SHIELD + 300.);
            assert_eq!(hold.fort.unwrap().kits, 4);
            hold.struck(run, Quarry::Core, 1000.);
            assert!(hold.machine_lost());
            assert!(hold.offers(run).is_none());
        });
    }

    #[test]
    fn the_battery_can_only_feed_one_circuit_and_rebuilding_does_not_close_a_gate() {
        change(Some(0), |hold, run| {
            use_at(hold, run, 5., -36., Use::Work(Work::Grid(0)));
            assert_eq!(hold.core_full(), MACHINE);
            assert_eq!(hold.gates[1].hp, GATE + GRID);
            use_at(hold, run, 5., -36., Use::Work(Work::Brace(0)));
            assert_eq!(hold.gates[0].hp, GATE + GRID + BRACE);
            assert_eq!(hold.gates[0].bars, Bars::Open);
            use_at(hold, run, 0., -36., Use::Shut(0));
            hold.struck(run, Quarry::Gate(0), 100.);
            use_at(hold, run, 5., -36., Use::Work(Work::Repair(0)));
            assert_eq!(hold.gates[0].hp, GATE + GRID + BRACE);
            hold.struck(run, Quarry::Gate(0), 1000.);
            assert_eq!(hold.gates[0].bars, Bars::Broken);
            use_at(hold, run, 5., -36., Use::Work(Work::Rebuild(0)));
            assert_eq!(hold.gates[0].bars, Bars::Open);
            assert_eq!(hold.fort.unwrap().kits, 0);
            assert!(run.land.as_ref().unwrap().free(0., -38., 0.4));
            assert!(hold.engineering(run).is_none());
        });
        change(Some(0), |hold, run| {
            let other = &mut hold.hands[1];
            assert_eq!(other.work(true, || Some((Use::Work(Work::Grid(0)), 2.)), 1.8), None);
            use_at(hold, run, 0., 3., Use::Work(Work::Shield));
            assert_eq!(hold.core_full(), MACHINE + SHIELD);
            assert_eq!(hold.gates[0].hp, GATE);
            assert_eq!(hold.fort.unwrap().kits, 3);
            assert_eq!(hold.hands[1].work(true, || Some((Use::Work(Work::Brace(0)), 2.5)), 4.), None);
        });
    }

    #[test]
    fn an_ai_commander_leaves_the_circuit_to_the_players_until_the_last_of_the_set_up() {
        change(Some(0), |hold, run| {
            run.reset_player(3., 0.);
            run.player.motion.height = run.grade(0., 3.);
            hold.t = READY - 2. * LATE;
            assert!(hold.chores(run).is_empty() && !hold.wants(run, true));
            hold.t = READY - LATE / 2.;
            assert_eq!(hold.chores(run), [Chore::machine(hold.core, 0.)]);
            assert!(hold.wants(run, false));
            use_at(hold, run, 0., 3., Use::Work(Work::Shield));
            assert!(hold.chores(run).is_empty());
            // A kit goes on a gate that is broken or worn, once nothing is on its way to it.
            hold.struck(run, Quarry::Gate(0), 1000.);
            assert_eq!(hold.chores(run).len(), 1);
            run.spawn(crate::tables::Kind::Husk, 0., -45., 0.);
            run.host[0].hp = 1.;
            assert!(hold.chores(run).is_empty());
        });
    }

    #[test]
    fn an_interrupted_repair_cannot_open_a_gate() {
        change(Some(POWER), |hold, run| {
            use_at(hold, run, 0., -36., Use::Shut(0));
            hold.phase = Phase::Held;
            run.reset_player(-36., 5.);
            run.player.motion.height = run.grade(5., -36.);
            hold.work(run, false, 0.1);
            assert_eq!(hold.offers(run), Some(Use::Work(Work::Brace(0))));
            hold.work(run, true, 1.);
            // A breach elsewhere trips the breaker while the player is still holding the key.
            hold.struck(run, Quarry::Gate(1), 1500.);
            assert!(hold.offers(run).is_none());
            hold.work(run, true, 2.);
            assert_eq!(hold.gates[0].bars, Bars::Shut);
            hold.trip = None;
            hold.fort.as_mut().expect("engineering").kits = 0;
            assert!(hold.offers(run).is_none());
            use_at(hold, run, 0., -36., Use::Open(0));
            assert_eq!(hold.gates[0].bars, Bars::Open);
        });
    }

    #[test]
    fn intel_advances_only_the_warning_and_infestation_is_counted_once() {
        change(Some(INTEL | INFESTED), |hold, run| {
            hold.t = 51.1;
            hold.send(run);
            assert!(hold.waves[0].called);
            assert_eq!(hold.waves[0].at, 60.);
            assert!(run.host.is_empty());
            hold.waves.remove(0);
            hold.phase = Phase::Held;
            hold.t = hold.waves[0].at - 8.;
            let count = hold.waves[0].count;
            hold.send(run);
            let first = hold.waves[0].count;
            // This survey has no sites or defenders. Only the infestation augments the wave.
            assert_eq!(first, count + 2);
            hold.send(run);
            assert_eq!(hold.waves[0].count, first);
        });
    }

    #[test]
    fn splitting_an_odd_wave_and_retrying_a_full_field_preserves_the_force() {
        change(Some(INFESTED), |hold, run| {
            hold.phase = Phase::Held;
            hold.t = 100.;
            hold.waves.clear();
            hold.waves.push(super::super::Wave { at: hold.t, gates: [Some(0), Some(1)], count: 5, called: true });
            // Fill the field so every attacker is deferred to a retry at the same gate.
            for _ in 0..super::super::LEVELS[hold.level].1 {
                run.spawn(crate::tables::Kind::Husk, 80., 80., 0.);
            }
            for _ in 0..2 {
                hold.send(run);
                assert_eq!(hold.waves.len(), 2);
                assert_eq!((hold.waves[0].count, hold.waves[1].count), (3, 2));
                hold.t += super::super::AGAIN;
            }
        });
    }

    #[test]
    fn the_first_breach_trips_repairs_and_the_breaker_is_free() {
        change(Some(POWER), |hold, run| {
            hold.phase = Phase::Held;
            hold.struck(run, Quarry::Gate(0), 1500.);
            assert_eq!(hold.outage(), 30.);
            let full = hold.machine;
            hold.struck(run, Quarry::Core, 100.);
            assert_eq!(hold.machine, full - 130.);
            use_at(hold, run, 0., 3., Use::Work(Work::Reset));
            assert_eq!(hold.outage(), 0.);
            assert_eq!(hold.fort.unwrap().kits, 3);
            hold.struck(run, Quarry::Gate(1), 1500.);
            assert_eq!(hold.outage(), 0.);
            hold.struck(run, Quarry::Core, 100.);
            assert_eq!(hold.machine, full - 230.);
        });
    }
}
