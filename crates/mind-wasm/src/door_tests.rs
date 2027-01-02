use super::*;

fn numbers(said: &str) -> Vec<i64> {
    said.split([' ', '\n']).map(|number| number.parse().expect("a number")).collect()
}

#[test]
fn a_mind_lives_behind_the_door_from_one_day_to_the_next() {
    let ada = say("open new -").expect("one that knows nothing");
    assert_eq!(numbers(&say(&format!("expect {ada} 3 7,8")).expect("a guess"))[..3], [0, 0, 0]);
    let first = numbers(&say(&format!("learn {ada} 10 3 0 100000 0 7,8")).expect("a surprise"));
    for _ in 0..20 {
        say(&format!("learn {ada} 11 3 0 100000 0 7,8")).expect("a surprise");
    }
    let last = numbers(&say(&format!("learn {ada} 12 3 0 100000 0 7,8")).expect("a surprise"));
    assert!(first[1] > 90_000 && last[1] < first[1] / 5, "{first:?} {last:?}");
    assert_eq!(say(&format!("choose {ada} 3:0,4:0 7,8")).as_deref(), Some("3 4"));
    assert!(say(&format!("why {ada} 3 4 7,8")).expect("its reasons").starts_with("0 "), "what is always so first");
    let text = say(&format!("write {ada}")).expect("a mind written down");
    say(&format!("shut {ada}")).expect("it was open");
    assert_eq!(say(&format!("write {ada}")), None, "and no longer is");

    let again = say(&format!("open {text} -")).expect("read back");
    assert_eq!(again, ada, "a number is free again");
    assert_eq!(say(&format!("write {again}")), Some(text));
    assert!(numbers(&say(&format!("scenes {again}")).expect("what it remembers")).len() >= 10);
    say(&format!("shut {again}"));
}

#[test]
fn it_goes_on_a_mission_and_tells_others_and_misses_who_is_gone() {
    let (ada, bo) = (say("open new -").expect("one"), say("open - -").expect("one that is born"));
    let who = PEOPLE + 7 * 3;
    for _ in 0..9 {
        say(&format!("learn {ada} 1 40 0 100000 0 {who}")).expect("a surprise");
    }
    let sent = say(&format!("sent {ada} -,7,-,- -,-")).expect("what it takes along");
    assert!(Mind::read(&sent).is_some_and(|sent| sent.knows(mind::WHO + 1)));
    say(&format!("bring {ada} {sent} 50 -,7,-,- -,-")).expect("home");
    say(&format!("lose {ada} 7")).expect("gone");
    let missed = say(&format!("sent {ada} -,-,-,- 7,-")).expect("what it takes along");
    assert!(Mind::read(&missed).is_some_and(|sent| sent.knows(mind::GONE) && !sent.knows(mind::WHO + 1)));
    say(&format!("find {ada} 7")).expect("back");
    say(&format!("teach {ada} {bo} 90000")).expect("told");
    assert!(numbers(&say(&format!("expect {bo} 40 {who}")).expect("a guess"))[1] > 30_000);
    say(&format!("forget {bo} 7")).expect("forgotten");
    assert_eq!(numbers(&say(&format!("expect {bo} 40 {who}")).expect("a guess"))[1].signum(), 1, "but not the lesson");
    for mind in [ada, bo] {
        say(&format!("shut {mind}"));
    }
}

#[test]
fn words_nobody_can_make_anything_of_change_nothing() {
    for words in
        ["", "open", "open half -", "open - half", "write 9", "learn 0 1 2", "sing 0", "teach 0 1 1", "shut -1"]
    {
        assert_eq!(say(words), None, "{words}");
    }
    let many: Vec<String> = core::iter::from_fn(|| say("open new -")).take(MOST * 2).collect();
    assert_eq!(many.len(), MOST, "nobody opens minds without end");
    for mind in many {
        say(&format!("shut {mind}")).expect("it was open");
    }
    assert!(say("open new -").and_then(|mind| say(&format!("shut {mind}"))).is_some());
}

/// Two short lives in words and everything the door said to them, which the test of the same through WebAssembly holds
/// too (`shared/minds/door.test.ts`). Where a change to the mind is meant, `BLESS=1` writes down what it says now.
#[test]
fn the_same_words_get_the_same_answer_wherever_they_are_said() {
    let agreed = concat!(env!("CARGO_MANIFEST_DIR"), "/agreed.txt");
    let told = std::fs::read_to_string(agreed).expect("what was agreed");
    let mut said = String::new();
    for words in told.lines().filter_map(|line| line.strip_prefix("> ")) {
        let _ = writeln!(said, "> {words}\n{}", say(words).as_deref().unwrap_or("nothing"));
    }
    if std::env::var_os("BLESS").is_some() {
        std::fs::write(agreed, &said).expect("room");
    }
    assert_eq!(said, told);
}
