//! AI commanders do a mission's work themselves, by a player's rules, from a seat of their own or from none.
use crate::events::Input;
use crate::extraction::Phase;
use crate::json::{Value, parse};
use crate::land::field;
use crate::operation::Operation;
use crate::soldier::{Role, Soldier};
use crate::sortie::Sortie;
use crate::squad::Run;
use crate::squad::tests::two_commanders;
use crate::tables::Kind;

/// A while with no enemy about.
fn calm(run: &mut Run, ticks: usize) {
    for _ in 0..ticks {
        run.host.clear();
        step(run, 1);
    }
}

/// A player who stands still at the landing, and a soldier whose own seat nobody is at, an AI commander's or not.
fn guest(role: Option<Role>) -> Run {
    let mut run = two_commanders();
    run.host.clear();
    run.squad.as_mut().expect("team").mates[0].soldier.role = role;
    run
}

fn step(run: &mut Run, ticks: usize) {
    let idle = Input::default();
    for _ in 0..ticks {
        run.tick_company([Some(&idle), None, None, None]);
    }
}

fn sortie(run: &Run) -> &Sortie {
    let Some(Operation::Sortie(sortie)) = run.operation.as_deref() else { panic!("a sortie") };
    sortie
}

fn exit(run: &Run) -> Phase {
    run.operation.as_ref().expect("mission").exit().phase
}

fn until(run: &mut Run, most: usize, done: impl Fn(&Run) -> bool) {
    for _ in 0..most {
        if done(run) {
            return;
        }
        step(run, 1);
    }
    panic!("not within {most} ticks: {:?}", run.squad.as_ref().expect("team").mates[0]);
}

#[test]
fn an_ai_commander_does_the_work_and_calls_the_way_out_once_the_player_is_there() {
    let mut run = guest(Some(Role::Gunner));
    until(&mut run, 1200, |run| sortie(run).laden(1));
    assert!(!sortie(&run).laden(0));
    until(&mut run, 1800, |run| exit(run) == Phase::Ready);
    calm(&mut run, 1200);
    assert_eq!(exit(&run), Phase::Ready, "forty metres off, the player still has time");
    (run.player.x, run.player.z) = (field::EXIT[0] + 6., field::EXIT[1]);
    until(&mut run, 900, |run| exit(run) != Phase::Ready);
}

#[test]
fn they_do_not_wait_for_ever_for_a_player_who_can_still_be_there_in_time() {
    let mut run = guest(Some(Role::Scout));
    until(&mut run, 3000, |run| exit(run) == Phase::Ready);
    calm(&mut run, 60 * 85);
    assert_eq!(exit(&run), Phase::Ready);
    calm(&mut run, 60 * 20);
    assert_eq!(exit(&run), Phase::Arriving);
}

#[test]
fn a_disconnected_players_soldier_and_a_recruit_work_nothing_by_themselves() {
    let mut run = guest(None);
    step(&mut run, 1800);
    assert_eq!(sortie(&run).chores(1, false).len(), 1);
    assert!(!run.squad.as_ref().expect("team").mates[0].works());
    let mut recruit = guest(None);
    recruit.squad.as_mut().expect("team").mates[0].own = None;
    step(&mut recruit, 1800);
    assert_eq!(sortie(&recruit).chores(1, false).len(), 1);
}

#[test]
fn a_cell_is_put_down_for_an_enemy_at_hand_and_taken_up_again_after() {
    let mut run = guest(Some(Role::Gunner));
    until(&mut run, 1200, |run| sortie(run).laden(1));
    step(&mut run, 60);
    let [x, z] = run.squad.as_ref().expect("team").mates[0].at();
    let foe = run.spawn(Kind::Husk, x + 5., z, 0.);
    run.host[foe].t = 1.;
    until(&mut run, 30, |run| !sortie(run).laden(1));
    until(&mut run, 1200, |run| run.host.iter().all(|foe| foe.hp <= 0.) && sortie(run).laden(1));
}

#[test]
fn they_search_what_lies_about_into_their_own_pack() {
    let mut run = guest(Some(Role::Medic));
    let supplies = ["medkit", "material", "repairTool", "alloy", "shards"].map(|kind| {
        format!(r#"{{"id":"{kind}","kind":"{kind}","count":1,"width":1,"height":1,"tier":0,"yield":[0,0,0]}}"#)
    });
    let pack = r#"{"width":5,"height":4,"items":[]}"#;
    let manifest = format!(
        r#"{{"packs":[{pack},{pack}],"weapons":[],"supplies":[{}],"pilots":[null,{{"patch":0}}]}}"#,
        supplies.join(",")
    );
    let manifest = parse(&manifest).expect("manifest");
    let mut soldiers = [Soldier::default(); 2];
    soldiers[1].role = Some(Role::Medic);
    let finds = run.operation.as_mut().expect("mission").finds_mut();
    finds.load(&manifest, &[0, 1]).expect("stock");
    finds.pilots(&manifest, &soldiers, &mut [0, 1], 2).expect("a pilot");
    let empty = |run: &Run, pad: usize| {
        let result = parse(&run.result_json()).expect("a result");
        let Some(Value::Array(packs)) = result.get("cargo") else { panic!("packs") };
        matches!(packs[pad].get("items"), Some(Value::Array(items)) if items.is_empty())
    };
    // The work comes first. What lies further off waits until they have nothing to do and nobody to fight.
    for _ in 0..90 {
        if empty(&run, 1) {
            calm(&mut run, 60);
        }
    }
    assert!(!empty(&run, 1));
    assert!(empty(&run, 0), "the player's pack is the player's");
}

#[test]
fn what_an_enemy_lets_fall_goes_in_an_ai_commanders_pack_and_never_in_a_stand_ins() {
    let mut run = guest(Some(Role::Medic));
    step(&mut run, 1);
    assert_eq!(run.loot_pad(), Some(0));
    assert_eq!(run.as_commander(1, |run| (run.pack_pad(), run.loot_pad())), (None, Some(1)));
    // With a player at that seat it is theirs to say, who took the soldier over as a guest.
    let idle = Input::default();
    run.tick_company([Some(&idle), Some(&idle), None, None]);
    assert_eq!(run.as_commander(1, |run| run.loot_pad()), None);
}

/// The last one standing calls it, and fetches whoever lies there while it comes.
#[test]
fn nobody_is_left_lying_when_the_way_out_goes() {
    let mut run = guest(Some(Role::Medic));
    run.squad.as_mut().expect("team").charges = 0;
    run.operation.as_mut().expect("mission").exit_mut().unlock();
    run.drop_player();
    calm(&mut run, 60 * 30);
    assert_eq!(exit(&run), Phase::Arriving);
    calm(&mut run, 60 * 60);
    assert_eq!(run.ended(), Some(true));
    assert!(run.squad.as_ref().expect("team").out, "and the player is out with them");
}

/// A player in a fight, forty metres off, has the time to get there while it comes. One who is in none is waited for,
/// whatever is going on at the way out.
#[test]
fn they_call_it_in_a_fight_as_soon_as_everybody_can_be_there_in_time() {
    let mut run = guest(Some(Role::Scout));
    until(&mut run, 3000, |run| exit(run) == Phase::Ready);
    let fight = |run: &mut Run, [x, z]: [f64; 2]| {
        for _ in 0..60 * 12 {
            run.host.clear();
            run.spawn(Kind::Husk, x + 12., z, 0.);
            run.squad.as_mut().expect("team").hot = run.t + 1.;
            step(run, 1);
        }
    };
    fight(&mut run, field::EXIT);
    assert_eq!(exit(&run), Phase::Ready);
    let player = [run.player.x, run.player.z];
    fight(&mut run, player);
    assert_ne!(exit(&run), Phase::Ready);
}
