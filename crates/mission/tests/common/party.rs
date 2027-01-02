//! Several commanders on one mission and their squadmates, on the squad tests' own field, and what a test asks of them.

use super::field::{kits, land, orders};
use super::{IDLE, PLAIN, SEED, file, ticks};
use mission::haul::Supplies;
use mission::json::{Value, parse};
use mission::maths::hypot;
use mission::operation::Operation;
use mission::soldier::Soldier;
use mission::squad::{Commander, Manifest, SEATS};
use mission::tables::{Gun, Kind};
use mission::worlds::Worlds;
use mission::{Act, Command, Event, Held, Input, Profile, Run};

pub const USE: Held = Held { interact: true, ..IDLE };
pub const GUNS: [Gun; 4] = [Gun::Crimson, Gun::Jovian, Gun::Saturnian, Gun::Dorset];

/// A mission with this many commanders and their squadmates, and what each of them heard.
pub struct Party {
    pub run: Run,
    pub seats: usize,
    pub here: [bool; SEATS],
    pub heard: [Vec<Event>; SEATS],
}

impl Party {
    pub fn new(seats: usize, mates: &[usize]) -> Self {
        Self::of(seats, mates, Vec::new())
    }

    pub fn of(seats: usize, mates: &[usize], soldiers: Vec<Soldier>) -> Self {
        Self::supplied(&vec![Supplies::default(); seats], mates, soldiers)
    }

    pub fn supplied(supplies: &[Supplies], mates: &[usize], soldiers: Vec<Soldier>) -> Self {
        let seats = supplies.len();
        let mut land = land(&[]);
        let operation = Operation::read(&orders(1), &mut land).expect("a sortie");
        let commanders = GUNS.iter().zip(supplies).map(|(&gun, &supplies)| Commander {
            profile: Profile { supplies, ..file("Kestrel", Some(gun)) },
            options: PLAIN,
            kit: None,
        });
        let mates = mates.iter().copied().zip(kits(mates.len())).collect();
        let manifest = Manifest {
            cargo: None,
            commanders: commanders.collect(),
            mates,
            soldiers,
            worlds: Worlds::default(),
            minds: Default::default(),
        };
        let run = Run::company(land, operation, &manifest, SEED).expect("a Company");
        let mut party = Self { run, seats, here: [true; SEATS], heard: Default::default() };
        party.tick(&[]);
        party
    }

    /// A tick in which some seats hold something and the rest nothing, with no creature but the tests' own.
    pub fn tick(&mut self, held: &[(usize, Held)]) {
        self.play(held, &[]);
    }

    pub fn play(&mut self, held: &[(usize, Held)], acts: &[(usize, Act)]) {
        self.run.host.retain(|foe| foe.id >= 9000);
        let inputs: Vec<Input> = (0..SEATS)
            .map(|seat| Input {
                held: held.iter().find(|(at, _)| *at == seat).map_or(IDLE, |(_, held)| *held),
                look: None,
                acts: acts.iter().filter(|(at, _)| *at == seat).map(|(_, act)| act.clone()).collect(),
            })
            .collect();
        self.run
            .tick_company(core::array::from_fn(|seat| (seat < self.seats && self.here[seat]).then(|| &inputs[seat])));
        let said = self.run.said();
        for seat in 0..self.seats {
            self.heard[seat].extend(self.run.heard_by(seat, &said));
        }
    }

    pub fn ticks(&mut self, seconds: f64, held: &[(usize, Held)]) {
        for _ in 0..ticks(seconds) {
            self.tick(held);
        }
    }

    pub fn until(&mut self, seconds: f64, held: &[(usize, Held)], done: impl Fn(&mut Self) -> bool) -> bool {
        (0..ticks(seconds)).any(|_| {
            let so = done(self);
            if !so {
                self.tick(held);
            }
            so
        }) || done(self)
    }

    pub fn command(&mut self, seat: usize, command: Command) {
        self.play(&[], &[(seat, Act::Command(command))]);
    }

    pub fn view(&mut self, seat: usize) -> Value {
        parse(&self.run.seen_by(seat, |run| run.state_json())).expect("JSON")
    }

    pub fn squad(&mut self, seat: usize) -> Value {
        self.view(seat).get("squad").expect("a squad").clone()
    }

    /// One of the others by pad, as a commander's page is told of them.
    pub fn other(&mut self, seat: usize, pad: u32) -> Value {
        let squad = self.squad(seat);
        let Some(Value::Array(mates)) = squad.get("mates") else { panic!("no mates") };
        mates.iter().find(|mate| (number(mate, "slot") - f64::from(pad)).abs() < 0.1).expect("a pad").clone()
    }

    pub fn at(&mut self, seat: usize) -> [f64; 2] {
        self.run.seen_by(seat, |run| [run.player.x, run.player.z])
    }

    pub fn put(&mut self, seat: usize, [x, z]: [f64; 2]) {
        self.run.seen_by(seat, |run| (run.player.x, run.player.z) = (x, z));
    }

    /// One creature that nothing hurts beside a commander, who has next to no health left.
    pub fn fell(&mut self, seat: usize) {
        let [x, z] = self.at(seat);
        self.run.seen_by(seat, |run| run.player.hp = 1.);
        for (east, south) in [(0., -1.2), (1.2, 0.), (-1.2, 0.), (0., 1.2)] {
            let at = self.run.spawn(Kind::Husk, x + east, z + south, 0.);
            let foe = &mut self.run.host[at];
            (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (9000 + at as u32, 1e6, 1e6, 1., 1.);
        }
        let fell = self.until(6., &[], |party| party.run.dead || down(&party.squad(seat)));
        self.run.host.clear();
        assert!(fell, "none of them ever struck");
    }

    pub fn sounds(&self, seat: usize, name: &str) -> Vec<Option<[f64; 2]>> {
        let of = |event: &Event| match event {
            Event::Fx { name: said, at, .. } if *said == name => Some(*at),
            _ => None,
        };
        self.heard[seat].iter().filter_map(of).collect()
    }

    pub fn hush(&mut self) {
        self.heard = Default::default();
    }

    /// Uses up every revive, the first commander's on the second.
    pub fn spend(&mut self) {
        while number(&self.squad(0), "charges") > 0. {
            self.fell(1);
            let [x, z] = self.at(1);
            self.put(0, [x + 0.8, z]);
            assert!(self.until(8., &[(0, USE)], |party| !down(&party.squad(1))));
            self.ticks(3.2, &[]);
        }
    }
}

pub fn number(value: &Value, key: &str) -> f64 {
    value.get(key).and_then(Value::number).unwrap_or_else(|| panic!("{key} in {value:?}"))
}
pub fn down(value: &Value) -> bool {
    !matches!(value.get("fall"), Some(Value::Null))
}
pub fn place(mate: &Value) -> [f64; 2] {
    let body = mate.get("p").expect("a body");
    [number(body, "x"), number(body, "z")]
}
pub fn gap([x, z]: [f64; 2], [tx, tz]: [f64; 2]) -> f64 {
    hypot(&[x - tx, z - tz])
}
