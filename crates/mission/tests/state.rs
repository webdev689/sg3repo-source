//! What a page is told of a run, and what its fingerprint is over besides.
mod common;

use common::{IDLE, PLAIN, Rig};
use mission::Run;
use mission::json::{Value, parse};
use mission::parts::{Mark, Stain, Wound};
use mission::tables::{Kind, Step};

/// In the wastes, with a Bulwark that has lost a shoulder and a soldier.
fn fight() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Siege);
    for (kind, x) in [(Kind::Bulwark, 6.), (Kind::Soldier, -6.)] {
        let at = rig.run.spawn(kind, x, -110., 0.);
        (rig.run.host[at].t, rig.run.host[at].appearance) = (1., 1.);
    }
    rig.tick(IDLE);
    let boss = rig.run.host.iter_mut().find(|foe| foe.kind == Kind::Bulwark).expect("a Bulwark");
    boss.wounds.push(Wound { j: 1, x: 6., y: 2., z: -110., yaw: 0., born: 0., next: 4., n: 3 });
    (boss.kill_at, boss.last_break) = (Some(1.), Some(1));
    rig
}

#[test]
fn a_page_is_told_nothing_it_has_no_use_for_and_the_fingerprint_tells_of_it() {
    let mut rig = fight();
    let told = rig.run.state_json();
    for key in [
        ["stagger", "round", "lastBreak", "killAt", "severed"],
        ["think", "course", "trail", "guard", "next"],
        ["broodCalls", "broodKills", "podsBroken", "seededAt", "stepTimer"],
        ["chain", "lastKill", "n", "random", "scatter"],
        ["jump", "duck", "still", "walked", "owed"],
    ]
    .concat()
    {
        assert!(!told.contains(&format!(r#""{key}":"#)), "{key}");
    }
    assert!(told.contains(r#""rifle":{"class":"#) && told.contains(r#""wounds":[{"j":1,"#));
    assert!(parse(&told).is_some());
    type Change = fn(&mut Run);
    let changes: [Change; 6] = [
        |run| run.random.state ^= 1,
        |run| run.n += 1,
        |run| run.step_timer += 0.1,
        |run| run.last_kill += 0.1,
        |run| run.host.iter_mut().for_each(|foe| foe.round += 1),
        |run| run.host.iter_mut().flat_map(|foe| &mut foe.wounds).for_each(|wound| wound.n += 1),
    ];
    let mut before = rig.run.fingerprint();
    for change in changes {
        change(&mut rig.run);
        assert_eq!(rig.run.state_json(), told);
        assert_ne!(core::mem::replace(&mut before, rig.run.fingerprint()), rig.run.fingerprint());
    }
}

#[test]
fn a_page_is_told_of_the_marks_again_whenever_any_of_them_has_changed() {
    let mut run = Rig::kestrel(PLAIN).run;
    let mut kept = Vec::new();
    // Whether the page was told, and whether it then has the run's marks, however it came by them.
    let mut told = |run: &Run| {
        let state = parse(&run.state_after(&mut kept)).expect("JSON");
        let all = parse(&run.state_json()).expect("JSON").get("marks").cloned();
        assert_eq!(kept, run.marks);
        state.get("marks").is_some_and(|marks| {
            assert_eq!(Some(marks), all.as_ref());
            true
        })
    };
    let mark = |n: i32| Mark {
        x: f64::from(n),
        z: 2.,
        kind: if n == 3 { Stain::Seep } else { Stain::Scorch },
        radius: 0.5,
        level: 0.,
        seed: n,
        born: f64::from(n),
    };
    assert!(!told(&run), "a page begins with none, as a run does");
    for n in 0..52 {
        run.marks.push(mark(n));
        assert!(told(&run));
        assert!(!told(&run));
    }
    // A pool grows where it lies, and is no newer than the rest.
    run.marks[3].radius += 0.01;
    assert!(told(&run));
    run.marks[3].born += 0.5;
    assert!(told(&run));
    // Of 52 the oldest goes as another comes.
    run.marks.remove(0);
    run.marks.push(mark(52));
    assert!(told(&run));
    let print = run.fingerprint();
    assert!(!told(&run));
    assert_eq!(run.fingerprint(), print, "a fingerprint is over them all the same");
    // Another run has none.
    let other = Rig::kestrel(PLAIN).run;
    assert!(told(&other));
    assert!(!told(&other));
    assert!(told(&run), "and the first has its own yet");
    assert!(
        matches!(parse(&run.state_json()).expect("JSON").get("marks"), Some(Value::Array(marks)) if marks.len() == 52)
    );
}
