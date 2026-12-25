//! Several commanders on one mission: each plays their own soldier, hears and sees what is theirs, and helps the
//! others. On the squad tests' own field.
mod common;

use common::field::{CAMP, LANDING, kits, land, orders};
use common::{IDLE, PLAIN, SEED, file, ticks};
use mission::armory::Loadout;
use mission::haul::Supplies;
use mission::json::{Value, parse};
use mission::maths::hypot;
use mission::operation::Operation;
use mission::ordnance::Landed;
use mission::ordnance::{ARTILLERY, BEAM, FLAMETHROWER, LOBBER, PACK, STRAFE};
use mission::soldier::Soldier;
use mission::squad::{Commander, Kits, Manifest, SEATS};
use mission::tables::{Gun, Kind, Step};
use mission::worlds::Worlds;
use mission::{Act, Command, Event, Held, Input, Profile, Run};

const USE: Held = Held { interact: true, ..IDLE };
const WALK: Held = Held { z: 1., ..IDLE };
const GUNS: [Gun; 4] = [Gun::Crimson, Gun::Jovian, Gun::Saturnian, Gun::Dorset];

/// A mission with this many commanders and their squadmates, and what each of them heard.
struct Party {
    run: Run,
    seats: usize,
    here: [bool; SEATS],
    heard: [Vec<Event>; SEATS],
}

impl Party {
    fn new(seats: usize, mates: &[usize]) -> Self {
        Self::of(seats, mates, Vec::new())
    }

    fn of(seats: usize, mates: &[usize], soldiers: Vec<Soldier>) -> Self {
        Self::supplied(&vec![Supplies::default(); seats], mates, soldiers)
    }

    fn supplied(supplies: &[Supplies], mates: &[usize], soldiers: Vec<Soldier>) -> Self {
        let seats = supplies.len();
        let mut land = land(&[]);
        let operation = Operation::read(&orders(1), &mut land).expect("a sortie");
        let commanders = GUNS.iter().zip(supplies).map(|(&gun, &supplies)| Commander {
            profile: Profile { supplies, ..file("Kestrel", Some(gun)) },
            options: PLAIN,
            kit: None,
        });
        let mates = mates.iter().copied().zip(kits(mates.len())).collect();
        let manifest = Manifest { commanders: commanders.collect(), mates, soldiers, worlds: Worlds::default() };
        let run = Run::company(land, operation, &manifest, SEED).expect("a Company");
        let mut party = Self { run, seats, here: [true; SEATS], heard: Default::default() };
        party.tick(&[]);
        party
    }

    /// A tick in which some seats hold something and the rest nothing, with no creature but the tests' own.
    fn tick(&mut self, held: &[(usize, Held)]) {
        self.play(held, &[]);
    }

    fn play(&mut self, held: &[(usize, Held)], acts: &[(usize, Act)]) {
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

    fn ticks(&mut self, seconds: f64, held: &[(usize, Held)]) {
        for _ in 0..ticks(seconds) {
            self.tick(held);
        }
    }

    fn until(&mut self, seconds: f64, held: &[(usize, Held)], done: impl Fn(&mut Self) -> bool) -> bool {
        (0..ticks(seconds)).any(|_| {
            let so = done(self);
            if !so {
                self.tick(held);
            }
            so
        }) || done(self)
    }

    fn command(&mut self, seat: usize, command: Command) {
        self.play(&[], &[(seat, Act::Command(command))]);
    }

    fn view(&mut self, seat: usize) -> Value {
        parse(&self.run.seen_by(seat, |run| run.state_json())).expect("JSON")
    }

    fn squad(&mut self, seat: usize) -> Value {
        self.view(seat).get("squad").expect("a squad").clone()
    }

    /// One of the others by pad, as a commander's page is told of them.
    fn other(&mut self, seat: usize, pad: u32) -> Value {
        let squad = self.squad(seat);
        let Some(Value::Array(mates)) = squad.get("mates") else { panic!("no mates") };
        mates.iter().find(|mate| (number(mate, "slot") - f64::from(pad)).abs() < 0.1).expect("a pad").clone()
    }

    fn at(&mut self, seat: usize) -> [f64; 2] {
        self.run.seen_by(seat, |run| [run.player.x, run.player.z])
    }

    fn put(&mut self, seat: usize, [x, z]: [f64; 2]) {
        self.run.seen_by(seat, |run| (run.player.x, run.player.z) = (x, z));
    }

    /// One creature that nothing hurts beside a commander, who has next to no health left.
    fn fell(&mut self, seat: usize) {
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

    fn sounds(&self, seat: usize, name: &str) -> Vec<Option<[f64; 2]>> {
        let of = |event: &Event| match event {
            Event::Fx { name: said, at, .. } if *said == name => Some(*at),
            _ => None,
        };
        self.heard[seat].iter().filter_map(of).collect()
    }

    fn hush(&mut self) {
        self.heard = Default::default();
    }
}

fn number(value: &Value, key: &str) -> f64 {
    value.get(key).and_then(Value::number).unwrap_or_else(|| panic!("{key} in {value:?}"))
}
fn down(value: &Value) -> bool {
    !matches!(value.get("fall"), Some(Value::Null))
}
fn place(mate: &Value) -> [f64; 2] {
    let body = mate.get("p").expect("a body");
    [number(body, "x"), number(body, "z")]
}
fn gap([x, z]: [f64; 2], [tx, tz]: [f64; 2]) -> f64 {
    hypot(&[x - tx, z - tz])
}

#[test]
fn a_company_is_four_soldiers_at_most_and_every_squadmate_is_somebodys() {
    let run = |seats: usize, mates: &[usize]| {
        let mut land = land(&[]);
        let operation = Operation::read(&orders(1), &mut land).expect("a sortie");
        let commander = Commander { profile: file("Kestrel", Some(Gun::Crimson)), options: PLAIN, kit: None };
        let kit = Loadout::new(Gun::Dorset, 0, 0).expect("a gun");
        let mates = mates.iter().map(|&owner| (owner, kit)).collect();
        let worlds = Worlds::default();
        let manifest = Manifest { commanders: vec![commander; seats], mates, soldiers: Vec::new(), worlds };
        Run::company(land, operation, &manifest, SEED).is_some()
    };
    assert!(run(1, &[]) && run(1, &[0, 0, 0]) && run(2, &[0, 1]) && run(4, &[]));
    assert!(!run(0, &[]) && !run(0, &[0]) && !run(5, &[]) && !run(4, &[0]) && !run(2, &[0, 1, 1]) && !run(2, &[2]));
}

#[test]
fn a_company_of_one_plays_as_that_commander_would_alone() {
    let mut company = Party::new(1, &[0, 0]).run;
    let commander = file("Kestrel", Some(Gun::Crimson));
    let mut alone = Run::new(Profile::new_file(), Some(commander), PLAIN, SEED);
    let mut field = land(&[]);
    let operation = Operation::read(&orders(1), &mut field).expect("a sortie");
    alone.deploy(field, operation);
    alone.muster(&Kits { mates: kits(2), ..Default::default() });
    alone.tick(&Input { held: IDLE, look: None, acts: Vec::new() });
    for run in [&mut company, &mut alone] {
        for n in 0..6 {
            let at = run.spawn(Kind::Husk, f64::from(n) * 3. - 9., 128. - f64::from(n), 0.);
            (run.host[at].t, run.host[at].appearance) = (1., 1.);
        }
    }
    let (mut fought, mut fell) = (false, false);
    for n in 0..ticks(24.) {
        let held = Held { fire: n % 90 < 50, z: f64::from(u8::from(n % 240 > 150)), ..IDLE };
        let acts = if n % 200 == 120 { vec![Act::Command(Command::Reload)] } else { Vec::new() };
        let input = Input { held, look: Some((n as f64 * 0.002 - 1., -0.05)), acts };
        alone.tick(&input);
        company.tick_company([Some(&input), None, None, None]);
        let (one, other) = (alone.state_json(), company.state_json());
        assert_eq!(one, other, "tick {n}");
        fought |= alone.host.iter().any(|foe| foe.hp < foe.full);
        fell |= alone.player.hp < 100.;
    }
    assert!(fought && fell, "nothing was put to the test");
}

#[test]
fn each_calls_down_what_their_own_vessel_was_bought() {
    let mut land = land(&[]);
    let operation = Operation::read(&orders(1), &mut land).expect("a sortie");
    let saved = Profile {
        cleared: true,
        save: Step::Orbit,
        armory: Loadout::new(Gun::Crimson, 0, 0),
        ..file("Kestrel", Some(Gun::Crimson))
    }
    .json();
    let commander = |bombs: u32| {
        let refit = format!(r#""modules":48,"ordnance":{{"artillery":{bombs}}}"#);
        let intro = format!(r#"{{"seed":7,"vessel":"Night Heron","livery":3,"rack":0,{refit},"commander":true}}"#);
        let saved = format!(r#"{{"intro":{intro},{}"#, saved.strip_prefix('{').expect("an object"));
        let options = r#"{"assist":false,"story":false,"steady":false}"#;
        format!(r#"{{"saved":{saved},"options":{options},"kit":null}}"#)
    };
    let words = format!(r#"{{"commanders":[{},{}],"mates":[]}}"#, commander(1), commander(4));
    let manifest = Manifest::read(words.as_bytes()).expect("two commanders");
    let mut run = Run::company(land, operation, &manifest, SEED).expect("a Company");
    let left = |state: Value| {
        let Some(Value::Array(pieces)) = state.get("brought").cloned() else { panic!("nothing is brought") };
        let ids: Vec<_> = pieces.iter().filter_map(|piece| piece.get("id").and_then(Value::text)).collect();
        assert_eq!(ids, ["gatling", "supply", "artillery", "boost"], "the intro's own strike stays in the intro");
        number(&pieces[2], "left")
    };
    let mut seen = |seat| parse(&run.seen_by(seat, |run| run.state_json())).expect("JSON");
    assert_eq!([left(seen(0)), left(seen(1))], [1., 2.]);
}

#[test]
fn each_moves_and_looks_with_their_own_hands_and_the_others_see_them_do_it() {
    let mut party = Party::new(4, &[]);
    let from: Vec<_> = (0..4).map(|seat| party.at(seat)).collect();
    party.ticks(2., &[(2, WALK)]);
    for (seat, &from) in from.iter().enumerate() {
        let went = gap(party.at(seat), from);
        assert!(if seat == 2 { went > 4. } else { went < 0.01 }, "seat {seat} went {went} m");
    }
    let walked = party.at(2);
    for seat in [0, 1, 3] {
        assert!(gap(place(&party.other(seat, 2)), walked) < 1e-9);
        assert!((number(&party.other(seat, 2), "seat") - 2.).abs() < 1e-9);
    }
    // Who looks on is nobody's business: the run goes on the same whoever is asked about.
    let (mut one, mut other) = (Party::new(3, &[1]), Party::new(3, &[1]));
    for _ in 0..ticks(3.) {
        one.tick(&[(0, WALK), (1, Held { fire: true, ..IDLE })]);
        other.tick(&[(0, WALK), (1, Held { fire: true, ..IDLE })]);
        other.view(2);
        other.view(1);
    }
    for seat in 0..3 {
        assert_eq!(one.view(seat), other.view(seat));
    }
}

#[test]
fn each_goes_down_as_their_own_soldier_and_stays_them_whoever_acts() {
    let who = |conditioning: &str| {
        let marks = format!(r#""handling":"","skill":"","habit":"","conditioning":"{conditioning}""#);
        let raw = parse(&format!(r#"{{{marks},"drills":[],"bionics":["left arm"],"effects":[]}}"#)).expect("JSON");
        Soldier::read(&raw).expect("a soldier")
    };
    let mut party = Party::of(2, &[1], vec![Soldier::default(), who("C1"), who("C2")]);
    party.ticks(1., &[(0, WALK), (1, WALK)]);
    let told = |party: &mut Party, seat| {
        let own = party.view(seat).get("soldier").expect("a soldier").clone();
        (number(&own, "maxHp"), number(&own, "maxStamina"), own.get("bionicArm").cloned())
    };
    assert_eq!(told(&mut party, 0), (100., 100., Some(Value::Bool(false))));
    assert_eq!(told(&mut party, 1), (110., 95., Some(Value::Bool(true))));
    let most = |party: &mut Party, seat, pad| number(party.other(seat, pad).get("p").expect("a body"), "most");
    assert_eq!([most(&mut party, 0, 1), most(&mut party, 1, 0), most(&mut party, 0, 2)], [110., 100., 95.]);
}

#[test]
fn a_shot_is_the_shooters_and_everyone_hears_where_it_was_fired() {
    let mut party = Party::new(2, &[]);
    party.put(1, [40., 100.]);
    let at = party.run.spawn(Kind::Husk, 40., 88., 0.);
    let foe = &mut party.run.host[at];
    (foe.id, foe.t, foe.appearance) = (9000, 1., 1.);
    party.run.seen_by(1, |run| (run.player.yaw, run.player.pitch) = (0., 0.05));
    party.hush();
    let killed =
        party.until(8., &[(1, Held { fire: true, ..IDLE })], |party| party.run.host.iter().all(|foe| foe.hp <= 0.));
    assert!(killed, "they never killed it");
    assert_eq!([0, 1].map(|seat| number(&party.view(seat), "kills")), [0., 1.]);
    assert!((number(&party.other(0, 1), "kills") - 1.).abs() < 1e-9, "the other is not told whose it was");
    let damage = |heard: &[Event]| heard.iter().any(|event| matches!(event, Event::Damage { .. }));
    assert_eq!([0, 1].map(|seat| damage(&party.heard[seat])), [false, true]);
    let shot = party.heard[1].iter().find_map(|event| match event {
        Event::Fx { name, at: None, .. } if *name != "step" => Some(*name),
        _ => None,
    });
    let shot = shot.expect("they heard their own gun");
    let far = party.sounds(0, shot);
    assert!(!far.is_empty() && far.iter().all(|at| at.is_some_and(|at| gap(at, [40., 100.]) < 1.)), "{shot}: {far:?}");
}

#[test]
fn whoever_is_down_is_brought_back_by_another_commander_for_one_of_the_shared_revives() {
    let mut party = Party::new(3, &[]);
    party.put(1, [LANDING[0] + 20., LANDING[1]]);
    party.fell(1);
    let given = number(&party.squad(0), "charges");
    assert!(down(&party.other(0, 1)) && down(&party.other(2, 1)));
    // They can do nothing for themselves.
    let lies = party.at(1);
    party.ticks(1., &[(1, WALK)]);
    assert!(gap(party.at(1), lies) < 1e-9);
    party.put(2, [lies[0] + 0.8, lies[1]]);
    let aid = party.squad(2).get("aid").cloned().expect("aid");
    assert_eq!(aid.get("does").and_then(Value::text), Some("revive"));
    assert!(party.until(8., &[(2, USE)], |party| !down(&party.squad(1))), "nobody brought them back");
    for seat in 0..3 {
        assert!((number(&party.squad(seat), "charges") - (given - 1.)).abs() < 1e-9);
    }
    party.ticks(1., &[(1, WALK)]);
    assert!(gap(party.at(1), lies) > 1.5, "they are not back in their own hands");
}

#[test]
fn each_orders_only_their_own_squadmates_who_see_to_their_own_commander_first() {
    let mut party = Party::new(2, &[0, 1]);
    party.command(0, Command::HoldPosition);
    let order = |party: &mut Party, pad: u32| {
        party.other(0, pad).get("order").and_then(Value::text).expect("an order").to_owned()
    };
    assert_eq!([2, 3].map(|pad| order(&mut party, pad)), ["hold", "follow"]);
    party.command(0, Command::Follow);
    party.put(1, [LANDING[0] + 60., LANDING[1]]);
    party.ticks(14., &[]);
    let theirs = place(&party.other(0, 3));
    assert!(gap(theirs, party.at(1)) < 8., "the other's squadmate stays with the other: {theirs:?}");
    party.fell(1);
    assert!(party.until(12., &[], |party| !down(&party.squad(1))), "their own squadmate left them there");
}

#[test]
fn a_blast_hurts_every_commander_near_it_whoever_set_it_off() {
    let mut party = Party::new(3, &[]);
    party.put(1, [LANDING[0], LANDING[1] - 12.]);
    party.put(2, [LANDING[0] + 40., LANDING[1]]);
    // At the ground before the one who stands over there.
    party.run.seen_by(0, |run| (run.player.yaw, run.player.pitch) = (0., 0.05));
    party.command(0, Command::Frag);
    let hurt = |party: &mut Party| [0, 1, 2].map(|seat| party.run.seen_by(seat, |run| run.player.hp) < 100.);
    assert!(party.until(5., &[], |party| hurt(party)[1]), "it went off by nobody");
    assert_eq!(hurt(&mut party), [false, true, false]);
    // They feel it at their own screen, and nobody else does.
    assert!(!party.sounds(1, "trauma").is_empty() || !party.sounds(1, "hit").is_empty());
    assert!(party.sounds(2, "trauma").is_empty() && party.sounds(2, "hit").is_empty());
}

#[test]
fn what_one_has_in_their_hands_the_others_leave_there() {
    let mut party = Party::new(2, &[]);
    let cell = [LANDING[0] + 2., LANDING[1]];
    party.put(1, cell);
    let held = |party: &mut Party, seat: usize| {
        let job = party.view(seat).get("sortie").and_then(|sortie| sortie.get("jobs")).cloned();
        let Some(Value::Array(jobs)) = job else { panic!("no jobs") };
        (jobs[0].get("held").cloned(), jobs[0].get("by").and_then(Value::number))
    };
    assert!(party.until(4., &[(1, USE)], |party| held(party, 1).0 == Some(Value::Bool(true))), "they left it there");
    assert_eq!(held(&mut party, 0), (Some(Value::Bool(false)), Some(1.)));
    party.put(0, cell);
    party.ticks(3., &[(0, USE)]);
    assert_eq!(held(&mut party, 0), (Some(Value::Bool(false)), Some(1.)));
    // A frag needs both hands, and then it is anybody's.
    party.command(1, Command::Frag);
    assert_eq!(held(&mut party, 0), (Some(Value::Bool(false)), None));
}

#[test]
fn each_goes_down_with_what_their_commander_bought_and_a_supply_crate_fills_it_again() {
    let bought = [Supplies::default(), Supplies { pouch: true, patch: 2 }];
    let mut party = Party::supplied(&bought, &[], Vec::new());
    let issue = [(2, [3, 0, 0, 0, 0]), (4, [0, 0, 3, 0, 0])];
    let kit = |run: &mut Run| (run.frags, run.profile.haul.field.medkit);
    assert_eq!([0, 1].map(|seat| party.run.seen_by(seat, kit)), issue);
    party.run.seen_by(0, |run| run.support.supplies = Some([0., 140.]));
    for seat in 0..2 {
        party.run.seen_by(seat, |run| (run.frags, run.profile.haul.field.medkit) = (0, [0; 5]));
        party.put(seat, [0.5, 140.]);
        party.command(seat, Command::Use);
    }
    assert_eq!([0, 1].map(|seat| party.run.seen_by(seat, kit)), issue);
}

#[test]
fn a_squadmate_heals_by_the_grade_their_commander_bought() {
    for (patch, healed) in [(0, 45.), (1, 70.), (2, 95.)] {
        let supplies = [Supplies::default(), Supplies { pouch: false, patch }];
        let mut party = Party::supplied(&supplies, &[], Vec::new());
        party.run.seen_by(1, |run| run.player.hp = 20.);
        // With their commander gone they see to themselves.
        party.here[1] = false;
        party.ticks(1.2, &[]);
        let hp = party.other(0, 1).get("p").and_then(|body| body.get("hp")).cloned();
        assert_eq!(hp, Some(Value::Number(healed)), "grade {patch}");
    }
}

#[test]
fn a_supply_crate_has_a_share_for_every_commander() {
    let mut party = Party::new(2, &[]);
    let supplies = |party: &mut Party, seat: usize| {
        party.view(seat).get("support").and_then(|support| support.get("crate")).cloned().expect("a crate, or none")
    };
    party.run.seen_by(0, |run| run.support.supplies = Some([0., 140.]));
    for seat in 0..2 {
        assert_ne!(supplies(&mut party, seat), Value::Null);
        party.run.seen_by(seat, |run| run.frags = 0);
        party.put(seat, [0.5, 140.]);
        party.command(seat, Command::Use);
        assert!(party.run.seen_by(seat, |run| run.frags) > 0, "seat {seat} had no share");
        assert_eq!(supplies(&mut party, seat), Value::Null);
    }
}

#[test]
fn a_soldier_whose_commander_is_gone_goes_on_and_is_theirs_again_when_they_are_back() {
    let mut party = Party::new(2, &[]);
    party.ticks(1., &[(0, WALK), (1, WALK)]);
    party.here[0] = false;
    // The one who stayed walks off, and the soldier left behind comes along.
    party.ticks(12., &[(1, Held { z: 1., sprint: true, ..IDLE })]);
    let (left, stayed) = (party.at(0), party.at(1));
    assert!(gap(left, stayed) < 14., "{left:?} was left far from {stayed:?}");
    assert!(gap(left, LANDING) > 20.);
    party.here[0] = true;
    party.ticks(0.5, &[]);
    let back = party.at(0);
    party.ticks(1., &[(0, WALK)]);
    assert!(gap(party.at(0), back) > 1.5, "they are not back in their own hands");
    party.ticks(1., &[(1, WALK)]);
    assert!(gap(party.at(1), stayed) < 40.);
}

#[test]
fn in_last_stand_a_squadmates_own_commander_chooses_first() {
    let mut party = Party::new(2, &[0, 1]);
    party.run.host.clear();
    party.spend();
    for seat in 0..2 {
        party.fell(seat);
    }
    let me = |party: &mut Party, seat: usize| number(&party.squad(seat), "me") as u32;
    // Neither may have the other's yet, and is told how long that lasts.
    party.play(&[], &[(1, Act::Take { slot: 2 })]);
    assert_eq!(me(&mut party, 1), 1);
    assert!(number(&party.other(1, 2), "held") > 3.);
    assert!(party.other(0, 2).get("held").is_none());
    party.play(&[], &[(0, Act::Take { slot: 2 })]);
    assert_eq!(me(&mut party, 0), 2);
    // The other goes on lying there while somebody stands.
    party.ticks(6., &[]);
    party.play(&[], &[(1, Act::Take { slot: 3 })]);
    assert_eq!(me(&mut party, 1), 1);
    assert!(!party.run.dead);
}

impl Party {
    /// Uses up every revive, the first commander's on the second.
    fn spend(&mut self) {
        while number(&self.squad(0), "charges") > 0. {
            self.fell(1);
            let [x, z] = self.at(1);
            self.put(0, [x + 0.8, z]);
            assert!(self.until(8., &[(0, USE)], |party| !down(&party.squad(1))));
            self.ticks(3.2, &[]);
        }
    }
}

#[test]
fn it_is_over_for_everyone_once_nobody_stands() {
    let mut party = Party::new(2, &[]);
    party.put(1, CAMP);
    party.fell(0);
    assert!(!party.run.dead);
    party.fell(1);
    assert!(party.run.dead);
    for heard in &party.heard[..2] {
        assert_eq!(heard.iter().filter(|event| matches!(event, Event::Defeat)).count(), 1);
    }
}

#[test]
fn a_company_is_read_from_the_words_of_its_room() {
    let kit = r#"{"foundry":"Jovian","variant":3,"sight":1}"#;
    let settings = r#"{"assist":true,"story":false,"steady":false}"#;
    let one = |kit: &str| {
        let saved = file("Kestrel", Some(Gun::Crimson)).json();
        format!(r#"{{"saved":{saved},"options":{settings},"kit":{kit}}}"#)
    };
    let of = |commanders: &[String], mates: &str| {
        Manifest::read(format!(r#"{{"commanders":[{}],"mates":[{mates}]}}"#, commanders.join(",")).as_bytes())
    };
    let two = of(&[one("null"), one(kit)], &format!(r#"{{"owner":1,"kit":{kit}}}"#)).expect("two and one of theirs");
    assert_eq!(two.commanders.len(), 2);
    assert!(two.commanders[0].kit.is_none() && two.commanders[1].kit.is_some() && two.commanders[0].options.assist);
    assert_eq!(two.mates[0].0, 1);
    let issued = |supplies: &str| {
        let one = one("null").replacen(r#""version":3"#, &format!(r#""version":3,"supplies":{supplies}"#), 1);
        of(&[one], "").expect("one").commanders[0].profile.supplies
    };
    assert_eq!(issued(r#"{"pouch":true,"patch":2}"#), Supplies { pouch: true, patch: 2 });
    assert_eq!(issued(r#"{"pouch":1,"patch":9}"#), Supplies { pouch: false, patch: 2 });
    assert_eq!(issued("null"), Supplies::default());
    for wrong in [
        of(&[], ""),
        of(&[one("7")], ""),
        of(&[one("null")], &format!(r#"{{"owner":1,"kit":{kit}}}"#)),
        of(&vec![one("null"); 4], &format!(r#"{{"owner":0,"kit":{kit}}}"#)),
        of(&vec![one("null"); 5], ""),
        Manifest::read(b"[]"),
    ] {
        assert!(wrong.is_none());
    }
}

/// Each planet a squad's factions hold gives every one of its commanders something, and none of it is there without.
#[test]
fn what_their_planets_send_is_every_commanders() {
    let bought = Supplies { pouch: true, patch: 1 };
    let words = |perks: &str| {
        let saved = Profile { supplies: bought, ..file("Kestrel", Some(Gun::Crimson)) }.json();
        let one =
            format!(r#"{{"saved":{saved},"options":{{"assist":false,"story":false,"steady":false}},"kit":null}}"#);
        format!(r#"{{"commanders":[{one},{one}],"mates":[],"perks":[{perks}]}}"#)
    };
    let sent = |perks: &str| {
        let mut land = land(&[]);
        let operation = Operation::read(&orders(1), &mut land).expect("a sortie");
        let manifest = Manifest::read(words(perks).as_bytes()).expect("a manifest");
        Run::company(land, operation, &manifest, SEED).expect("a Company")
    };
    let kit = |run: &Run| {
        let state = parse(&run.state_json()).expect("JSON");
        let squad = state.get("squad").expect("a squad");
        let mate = match squad.get("mates") {
            Some(Value::Array(mates)) => &mates[0],
            _ => panic!("the other commander"),
        };
        [
            run.frags,
            run.profile.haul.field.medkit[bought.patch as usize],
            run.support.strikes,
            number(squad, "charges") as u32,
            number(mate, "patches") as u32,
        ]
    };
    let plain = kit(&sent(""));
    assert_eq!(plain[..2], [4, 3], "what they bought, which is added to");
    assert_eq!(kit(&sent(r#""spore","ocean","cinder","storm""#)), plain.map(|each| each + 1));
    assert_eq!(kit(&sent(r#""frost","desert","crystal""#)), plain, "these change waits and the map");
    assert!(Manifest::read(words(r#""gas""#).as_bytes()).is_none(), "nobody lands on a gas giant");
}

#[test]
fn a_carrier_who_goes_down_lets_go_of_the_cell_and_another_carries_it_on() {
    let mut party = Party::new(2, &[]);
    let cell = [LANDING[0] + 2., LANDING[1]];
    let carry = |party: &mut Party, seat: usize| {
        let view = party.view(seat);
        let Some(Value::Array(jobs)) = view.get("sortie").expect("a mission").get("jobs").cloned() else { panic!() };
        jobs.into_iter().next().expect("the cell")
    };
    let holds = |party: &mut Party, seat: usize| carry(party, seat).get("held") == Some(&Value::Bool(true));
    party.put(0, [LANDING[0] + 30., LANDING[1]]);
    party.put(1, cell);
    assert!(party.until(3., &[(1, USE)], |party| holds(party, 1)));
    party.fell(1);
    let job = carry(&mut party, 0);
    assert!(!holds(&mut party, 1) && !job.get("by").is_some_and(|by| by.number().is_some()));
    // It lies by the body, and in reach of whoever stands a little off from that.
    let at = job.get("cell").map(|cell| [number(cell, "x"), number(cell, "z")]).expect("a place");
    assert!(gap(at, party.at(1)) < 0.1);
    party.put(0, [at[0], at[1] + 2.6]);
    assert!(party.until(3., &[(0, USE)], |party| holds(party, 0)), "nobody could lift it");
}

#[test]
fn a_commander_back_after_everyone_had_gone_is_helped_like_any_other() {
    let mut party = Party::new(2, &[]);
    party.here = [false, true, false, false];
    party.ticks(1., &[]);
    party.here = [false; SEATS];
    party.ticks(1., &[]);
    party.here = [true, false, false, false];
    party.ticks(1., &[]);
    party.fell(0);
    assert!(party.until(20., &[], |party| !down(&party.squad(0))), "the soldier of the one who is away left them");
}

/// One of them throws a piece where they look, whatever their vessel has: whether it went.
fn throw(party: &mut Party, seat: usize, piece: u32) -> bool {
    party.run.seen_by(seat, |run| run.support.calls.brought = [ARTILLERY, STRAFE, BEAM, 2]);
    party.play(&[], &[(seat, Act::Call { piece })]);
    party.command(seat, Command::Ordnance);
    party.run.seen_by(seat, |run| run.support.flight.is_some())
}
fn works(party: &mut Party, seat: usize) -> Vec<Value> {
    let Some(Value::Array(works)) = party.view(seat).get("works").cloned() else { panic!("no works") };
    works
}

#[test]
fn a_strike_is_one_strike_for_the_whole_company_and_its_callers_alone() {
    let mut party = Party::new(4, &[]);
    for (seat, at) in [[0., 150.], [3., 121.], [-3., 121.], [60., 150.]].into_iter().enumerate() {
        party.put(seat, at);
        party.run.seen_by(seat, |run| (run.player.yaw, run.player.pitch) = (0., 0.));
    }
    // One creature by where it will land.
    let foe = party.run.spawn(Kind::Husk, 0., 130., 0.);
    let foe = &mut party.run.host[foe];
    (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (9001, 5., 5., 1., 1.);
    assert!(throw(&mut party, 0, ARTILLERY));
    let from = party.run.t;
    party.ticks(2., &[]);
    let [own, others] = [0, 2].map(|seat| works(&mut party, seat));
    assert!(own.len() == 1 && own[0].get("anothers").is_none() && others[0].get("anothers").is_some());
    // Its clock goes once a tick, however many are there.
    assert!((number(&own[0], "age") - (party.run.t - from)).abs() < 0.1, "{own:?}");
    party.ticks(1.5, &[]);
    let [caller, first, second, far] =
        [0, 1, 2, 3].map(|seat| party.run.seen_by(seat, |run| (run.player.hp, run.kills)));
    assert!(first.0 < 90. && second.0 < 90. && caller.0 == 100. && far.0 == 100., "{caller:?} {first:?} {second:?}");
    assert_eq!([caller.1, first.1, second.1, far.1], [1, 0, 0, 0]);
    let bomb = |event: &&Event| matches!(event, Event::Ordnance { what: "bomb", .. });
    assert!((0..4).all(|seat| party.heard[seat].iter().filter(bomb).count() == 1));
}

#[test]
fn nobody_on_the_ground_calls_anything_down() {
    let mut party = Party::new(2, &[]);
    party.fell(1);
    assert!(!throw(&mut party, 1, ARTILLERY) && throw(&mut party, 0, ARTILLERY));
}

#[test]
fn a_strike_goes_on_for_a_commander_who_is_gone() {
    let mut party = Party::new(2, &[]);
    assert!(throw(&mut party, 1, ARTILLERY));
    party.ticks(0.3, &[]);
    party.here[1] = false;
    party.ticks(3.5, &[]);
    assert!(party.heard[0].iter().any(|event| matches!(event, Event::Ordnance { what: "bomb", .. })));
}

/// A link has set a piece down on this spot, and it can be taken.
fn set_down(party: &mut Party, piece: u32, at: [f64; 2]) {
    let born = party.run.t - 3.;
    party.run.works.landed.push(Landed { piece, rank: 1, at, born });
}
/// Each of them holds a weapon that a link set down at their feet.
fn arm(party: &mut Party, pieces: &[u32]) {
    for (seat, &piece) in pieces.iter().enumerate() {
        party.run.seen_by(seat, |run| run.support.calls.brought = [piece, PACK, BEAM, STRAFE]);
        let at = party.at(seat);
        set_down(party, piece, at);
        party.command(seat, Command::Use);
    }
    party.ticks(1., &[]);
}

#[test]
fn what_a_link_brings_lies_there_for_whoever_takes_it_first() {
    let mut party = Party::new(2, &[]);
    party.put(1, [1., 150.]);
    party.put(0, [0., 150.]);
    for seat in 0..2 {
        party.run.seen_by(seat, |run| run.support.calls.brought = [LOBBER, PACK, BEAM, STRAFE]);
    }
    set_down(&mut party, PACK, [0.5, 150.]);
    party.tick(&[]);
    let there = |party: &mut Party, seat| party.view(seat).get("landed").is_some();
    assert!(there(&mut party, 0) && there(&mut party, 1));
    party.play(&[], &[(0, Act::Command(Command::Use)), (1, Act::Command(Command::Use))]);
    assert!(!there(&mut party, 0) && !there(&mut party, 1));
    let pack = |value: &Value| value.get("heavy").and_then(|heavy| heavy.get("pack")).and_then(Value::number);
    assert_eq!([0, 1].map(|seat| pack(&party.view(seat))), [Some(4.), None]);
    assert_eq!(pack(&party.other(1, 0)), Some(4.), "it is seen on the back of the one who took it");
}

#[test]
fn a_grenade_flies_once_a_tick_and_hurts_whoever_is_near_it() {
    let mut party = Party::new(3, &[]);
    for (seat, at) in [[0., 150.], [1.5, 126.5], [40., 150.]].into_iter().enumerate() {
        party.put(seat, at);
        party.run.seen_by(seat, |run| (run.player.yaw, run.player.pitch) = (0., 0.05));
    }
    arm(&mut party, &[LOBBER]);
    let foe = party.run.spawn(Kind::Husk, 0., 128., 0.);
    let foe = &mut party.run.host[foe];
    (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (9001, 5., 5., 1., 1.);
    assert!(matches!(party.other(1, 0).get("gun"), Some(Value::Text(gun)) if gun == "Lobber"));
    party.tick(&[(0, Held { fire: true, ..IDLE })]);
    party.ticks(0.3, &[]);
    let Some(Value::Array(lobs)) = party.view(1).get("lobs").cloned() else { panic!("not in the air") };
    let Value::Array(lob) = &lobs[0] else { panic!("a grenade") };
    let gone = 150. - lob[3].number().expect("where it is");
    let hurt = |party: &mut Party| party.run.seen_by(1, |run| run.player.hp);
    assert!(lobs.len() == 1 && hurt(&mut party) == 100. && (gone - 29. * 0.3).abs() < 1.2, "it went {gone} m in 0.3 s");
    party.ticks(0.7, &[]);
    let [caller, near, far] = [0, 1, 2].map(|seat| party.run.seen_by(seat, |run| (run.player.hp, run.kills)));
    assert!(caller == (100., 1) && near.0 < 100. && near.1 == 0 && far == (100., 0), "{caller:?} {near:?} {far:?}");
    let burst = |event: &&Event| matches!(event, Event::Ordnance { what: "lob", .. });
    assert!((0..3).all(|seat| party.heard[seat].iter().filter(burst).count() == 1));
}

#[test]
fn two_flamethrowers_burn_apart_and_each_is_told_whose_fuel_it_is() {
    let mut party = Party::new(2, &[]);
    for (seat, at) in [[0., 150.], [8., 150.]].into_iter().enumerate() {
        party.put(seat, at);
        party.run.seen_by(seat, |run| (run.player.yaw, run.player.pitch) = (0., 0.));
    }
    arm(&mut party, &[FLAMETHROWER, FLAMETHROWER]);
    let fire = Held { fire: true, ..IDLE };
    party.ticks(1., &[(0, fire), (1, fire)]);
    let view = party.view(0);
    let Some(Value::Array(globs)) = view.get("fire").and_then(|fire| fire.get("globs")).cloned() else {
        panic!("nothing burns")
    };
    let whose = |glob: &Value| {
        let Value::Array(glob) = glob else { panic!("fuel") };
        (glob[11].number(), glob[0].number().expect("x") > 4.)
    };
    assert!(globs.iter().map(whose).all(|(by, right)| by == Some(if right { 1. } else { 0. })));
    assert!([0., 1.].iter().all(|seat| globs.iter().filter(|glob| whose(glob).0 == Some(*seat)).count() > 10));
    let press = |mate: &Value| mate.get("heavy").and_then(|heavy| heavy.get("press")).and_then(Value::number);
    assert!(press(&party.other(0, 1)).is_some_and(|press| press > 0.9));
    // One whose page is gone lets go of it, and goes on with the gun of their own.
    party.here[1] = false;
    party.ticks(0.5, &[(0, fire)]);
    let mate = party.other(0, 1);
    assert!(press(&mate).is_none_or(|press| press == 0.));
    assert!(matches!(mate.get("gun"), Some(Value::Text(gun)) if gun == "Jovian"));
}
