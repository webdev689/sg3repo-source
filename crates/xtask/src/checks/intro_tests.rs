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
    let called = "if (['title', 'account'].includes(step() ?? '') || step() === 'pad' || HELD.has(shell.run?.step)) {}";
    assert_eq!(ties("client/src/mission/scene/hud.ts", called), 3);
}

#[test]
fn a_step_read_through_another_name_counts_where_that_name_is_the_runs_step() {
    let ties = |text: &str| ties("client/src/mission/scene/hud.ts", text);
    assert_eq!(ties("const { step: s, p } = run;\nif (s === 'pad' || !['siege'].includes(s) || TABLE[s]) {}"), 3);
    assert_eq!(ties("const { p: { x }, step: s } = this.run;\nif (s !== 'pad') {}"), 1);
    assert_eq!(ties("const s = run.step,\n  t = run.t;\nif (s === 'pad') {}"), 1);
    assert_eq!(ties("const t = run.t,\n  s = shell.run?.step;\nif (s === 'pad') {}"), 1);
    // A run that may be missing is read through `!`, `?.` and `??`.
    assert_eq!(ties("const { step: s } = shell.run!;\nif (s === 'pad' || rows[s!]) {}"), 2);
    assert_eq!(ties("['pad'].includes(shell.run!.step) || rows[run!.step] || HELD.has(run!.step)"), 3);
    assert_eq!(ties("const s = run?.step ?? '';\nif (s === 'pad') {}"), 1);
    // The name ends with its block: the next function's `s` is another value.
    let two = "function a() {\n  const { step: s } = run;\n  if (s === 'pad') { go(); }\n}\n\
               function b(s: string) {\n  return s === 'pad' || rows[s];\n}";
    assert_eq!(ties(two), 1);
    // A figure's stride is no run's step, and neither is another thing's field of the same name.
    assert_eq!(ties("function bob({ step: walk }: Pose) { return rows[walk]; }"), 0);
    assert_eq!(ties("const { step: s } = gait;\nif (s === 'long') {}"), 0);
    assert_eq!(ties("const { step: s } = run;\nif (gauge.s === 'long' || rows[gauge.s]) {}"), 0);
    // A run given a name of its own takes no step out of the destructure before it.
    assert_eq!(ties("const { step: walk } = gait;\nconst run = shell.run;\nreturn rows[walk];"), 0);
    let twice = "const { step: s } = run;\nif (s === 'pad') {}\nconst live = this.run;\nif (s === 'siege') {}";
    assert_eq!(ties(twice), 2);
}

#[test]
fn only_the_rules_and_the_page_are_read_and_their_tests_are_not() {
    assert!(reads("crates/mission/src/foes/routing.rs") && reads("client/src/game/shell.ts"));
    assert!(!reads("crates/mission/tests/play.rs") && !reads("crates/mission/src/loot_tests.rs"));
    assert!(!reads("crates/mission/src/loot/tests.rs"));
    assert!(!reads("client/src/game/shell.test.ts") && !reads("crates/room/src/lib.rs"));
}

#[test]
fn a_shared_file_may_not_ask_and_the_intro_asks_freely() {
    let intro = ["crates/mission/src/steps.rs"];
    let sources = [
        source("crates/mission/src/steps.rs", "Step::A Step::B Step::C"),
        source("crates/mission/src/foes.rs", "Step::A Step::B"),
        source("crates/mission/src/frag.rs", "self.stage.frags"),
    ];
    let problems = check_against(&sources, &intro, &[]);
    let files: Vec<&str> = problems.iter().map(|problem| problem.file.as_str()).collect();
    assert_eq!(files, ["crates/mission/src/foes.rs"]);
    assert!(problems[0].message.starts_with("asks for the intro's steps 2 times"), "{}", problems[0].message);
}

#[test]
fn a_file_on_the_list_keeps_to_its_count_and_a_lower_one_is_written_down() {
    let path = "client/src/mission/scene/hud.ts";
    let sources = [source(path, "if (step === 'pad' || step === 'siege') {}")];
    assert!(check_against(&sources, &[], &[(path, 2)]).is_empty());
    let over = check_against(&sources, &[], &[(path, 1)]);
    assert!(over[0].message.contains("2 times, and 1 are let pass"), "{}", over[0].message);
    let under = check_against(&sources, &[], &[(path, 3)]);
    assert!(under[0].message.contains("fewer than the 3 let pass"), "{}", under[0].message);
}
