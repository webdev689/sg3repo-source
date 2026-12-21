use super::*;

fn source(path: &str, text: &str) -> (String, String) {
    (path.to_owned(), text.to_owned())
}

#[test]
fn the_rules_name_a_step_and_the_page_compares_or_looks_one_up() {
    assert_eq!(ties("crates/mission/src/foes.rs", "if self.step == Step::Strafe || x == MyStep::A {}"), 1);
    let tested = "fn f() { Step::A; }\n#[cfg(test)]\nmod tests { fn g() { Step::B; } }";
    assert_eq!(ties("crates/mission/src/foes.rs", tested), 1);
    let page = "if (run.step === 'pad' || step !== 'orbit' || substep === 'x') {}\n\
                const a = ['pad', 'siege'].includes(run.step), b = list.includes(stepper);\n\
                const c = TABLE[run.step], d = rows[step], e = rows[index];";
    assert_eq!(ties("client/src/mission/scene/hud.ts", page), 5);
}

#[test]
fn only_the_rules_and_the_page_are_read_and_their_tests_are_not() {
    assert!(reads("crates/mission/src/foes/routing.rs") && reads("client/src/game/shell.ts"));
    assert!(!reads("crates/mission/tests/play.rs") && !reads("crates/mission/src/loot_tests.rs"));
    assert!(!reads("crates/mission/src/loot/tests.rs"));
    assert!(!reads("client/src/game/shell.test.ts") && !reads("crates/room/src/lib.rs"));
}

#[test]
fn a_shared_file_may_only_ask_less_and_the_intro_asks_freely() {
    let intro = ["crates/mission/src/steps.rs"];
    let tied = [("crates/mission/src/foes.rs", 2), ("client/src/game/gone.ts", 1)];
    let sources = [
        source("crates/mission/src/steps.rs", "Step::A Step::B Step::C"),
        source("crates/mission/src/foes.rs", "Step::A Step::B"),
        source("crates/mission/src/frag.rs", "Step::A"),
    ];
    let problems = check_against(&sources, &intro, &tied);
    let files: Vec<&str> = problems.iter().map(|problem| problem.file.as_str()).collect();
    assert_eq!(files, ["crates/mission/src/frag.rs", "client/src/game/gone.ts"]);
    assert!(problems[0].message.contains("1 times, over the 0 recorded"));

    let fewer = [source("crates/mission/src/foes.rs", "Step::A")];
    let problems = check_against(&fewer, &intro, &tied[..1]);
    assert!(problems[0].message.ends_with("lower it to 1 in checks/intro.rs"), "{}", problems[0].message);
    let none = [source("crates/mission/src/foes.rs", "")];
    assert!(check_against(&none, &intro, &tied[..1])[0].message.contains("drop it from"));
}
