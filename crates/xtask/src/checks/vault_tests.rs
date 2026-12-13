use super::*;

fn files(list: &[&str]) -> Vec<String> {
    list.iter().map(|path| (*path).to_owned()).collect()
}

fn note(path: &str, text: &str) -> Vec<(String, String)> {
    vec![(path.to_owned(), text.to_owned())]
}

#[test]
fn links_name_their_target_before_alias_heading_or_block() {
    let text =
        "See [[Sailing]], [[Sailing|the sails]], [[Sailing#Wind]], | [[Sailing\\|in a table]] | and ![[hull.png]].";
    let targets: Vec<String> = wikilinks_of(text).into_iter().map(|link| link.target).collect();
    assert_eq!(targets, ["Sailing", "Sailing", "Sailing", "Sailing", "hull.png"]);
}

#[test]
fn a_link_to_a_heading_the_note_lacks_is_a_problem() {
    let vault = files(&["bible/Sailing.md", "bible/Home.md"]);
    let sailing = "# Sailing\n\n## The Wind\n\n```\n## Not a heading\n```\n";
    let home = "# Home\n\n## Here\n\n[[Sailing#The Wind]] [[Sailing#the wind|wind]] [[Sailing#The Wind\\|in a table]] [[#Here]]\n[[Sailing#Gone]] [[Sailing#Not a heading]] [[#Nowhere]]\n";
    let notes = [note("bible/Sailing.md", sailing), note("bible/Home.md", home)].concat();
    let problems = check(&notes, &vault, |_| None);
    let messages: Vec<&str> = problems.iter().map(|problem| problem.message.as_str()).collect();
    assert_eq!(
        messages,
        [
            "[[Sailing#Gone]] links to no such heading",
            "[[Sailing#Not a heading]] links to no such heading",
            "[[#Nowhere]] links to no such heading"
        ]
    );
    assert!(problems.iter().all(|problem| problem.line == Some(6)));
}

#[test]
fn links_in_code_are_not_links() {
    let text = "`[[Not a link]]`\n```\n[[Also not]]\n```\n[[Real]]\n";
    let links = wikilinks_of(text);
    assert_eq!(links, vec![Link { target: "Real".to_owned(), heading: None, line: 5, split: false }]);
}

#[test]
fn links_resolve_by_name_by_path_and_attachments_by_file_name() {
    let vault = files(&["bible/02-Systems/Sailing.md", "bible/Attachments/hull.png", "bible/Home.md"]);
    let text = "[[Sailing]] [[02-Systems/Sailing]] ![[hull.png]] [[Home]]";
    assert!(check(&note("bible/Home.md", text), &vault, |_| None).is_empty());
}

#[test]
fn a_link_to_no_note_is_a_problem() {
    let vault = files(&["bible/Home.md"]);
    let problems = check(&note("bible/Home.md", "line one\n[[Missing]]\n"), &vault, |_| None);
    assert_eq!(problems.len(), 1);
    assert_eq!(problems[0].line, Some(2));
    assert!(problems[0].message.contains("[[Missing]]"));
}

#[test]
fn code_refs_are_read_from_the_front_matter_only() {
    let text = "---\ntype: system\ncode:\n  - crates/core/src/wind.rs#gust\n  - \"crates/core/src/lib.rs\"\nstatus: live\n---\ncode:\n  - not/front/matter.rs\n";
    let refs: Vec<String> = code_refs_of(text).into_iter().map(|link| link.target).collect();
    assert_eq!(refs, ["crates/core/src/wind.rs#gust", "crates/core/src/lib.rs"]);
}

#[test]
fn code_refs_must_exist_and_hold_their_symbol() {
    let text = "---\ncode:\n  - crates/core/src/wind.rs#gust\n  - crates/core/src/wind.rs#calm\n  - crates/core/src/gone.rs\n---\n";
    let read = |path: &str| {
        (path == "crates/core/src/wind.rs").then(|| "pub fn gust_strength() {}\npub fn gust() {}".to_owned())
    };
    let problems = check(&note("bible/Home.md", text), &files(&["bible/Home.md"]), read);
    let messages: Vec<&str> = problems.iter().map(|problem| problem.message.as_str()).collect();
    assert_eq!(
        messages,
        ["code: crates/core/src/wind.rs defines no \"calm\"", "code: crates/core/src/gone.rs does not exist"]
    );
}

#[test]
fn a_code_path_outside_the_repository_is_refused_though_it_reads() {
    let text = "---\ncode:\n  - /etc/hostname\n  - ../outside/lib.rs\n  - crates/core/../../outside/lib.rs\n---\n";
    let problems = check(&note("bible/Home.md", text), &files(&["bible/Home.md"]), |_| Some(String::new()));
    let lines: Vec<Option<usize>> = problems.iter().map(|problem| problem.line).collect();
    assert_eq!(lines, [Some(3), Some(4), Some(5)]);
    assert!(problems.iter().all(|problem| problem.message.contains("outside the repository")), "{problems:?}");
}

#[test]
fn a_code_folder_holds_files_and_no_symbol() {
    let text = "---\ncode:\n  - crates/core/src/\n  - crates/core\n  - crates/core/src/#gust\n  - crates/gone/\n---\n";
    let vault = files(&["bible/Home.md", "crates/core/src/wind.rs"]);
    let problems = check(&note("bible/Home.md", text), &vault, |_| None);
    let messages: Vec<&str> = problems.iter().map(|problem| problem.message.as_str()).collect();
    assert_eq!(
        messages,
        ["code: crates/core/src/ is a folder: a symbol is named in its file", "code: crates/gone/ does not exist"]
    );
}

#[test]
fn a_symbol_matches_only_as_a_whole_name() {
    assert!(contains_word("fn gust() {}", "gust"));
    assert!(!contains_word("fn gust_strength() {}", "gust"));
}

#[test]
fn a_link_broken_across_two_lines_is_a_problem_obsidian_resolves_none() {
    let vault = files(&["bible/02-Systems/Sailing.md", "bible/Home.md"]);
    let text = "As the [[Sailing]] note says ([[Players Arrive as\nDestiny's Transmat Does]]), and `[[not code\n`.";
    let problems = check(&note("bible/Home.md", text), &vault, |_| None);
    assert_eq!(problems.len(), 1, "{problems:?}");
    assert_eq!(problems[0].line, Some(1));
    assert!(problems[0].message.contains("breaks across lines"), "{}", problems[0].message);
}

#[test]
fn a_symbol_is_found_where_each_language_defines_it() {
    let rust = "pub(crate) fn gust() {}\nstruct Calm;\npub const GALE: u8 = 1;\nenum Wind {\n    Squall,\n    Breeze(f32),\n}\nstruct Sail {\n    pub reef: u8,\n}\nmacro_rules! blow { () => {} }\n";
    for symbol in ["gust", "Calm", "GALE", "Wind", "Squall", "Breeze", "reef", "blow"] {
        assert!(holds_symbol("crates/core/src/wind.rs", rust, symbol), "{symbol}");
    }
    let script = "export async function gust() {}\nexport const GALE = 1;\nexport interface Calm {\n  readonly reef?: number;\n}\nclass Sail {\n  private trim(sheet: (to: number) => void): this {\n    return this;\n  }\n  get luff(): number {\n    return 0;\n  }\n  static hoist<T>(\n    sail: T,\n  ) {}\n}\n";
    for symbol in ["gust", "GALE", "Calm", "reef", "trim", "luff", "hoist"] {
        assert!(holds_symbol("client/src/wind.ts", script, symbol), "{symbol}");
    }
    let python = "def gust():\n    pass\nclass Calm:\n    reef = 1\nGALE: int = 2\n";
    for symbol in ["gust", "Calm", "reef", "GALE"] {
        assert!(holds_symbol("tools/wind.py", python, symbol), "{symbol}");
    }
    assert!(holds_symbol("content/wind.json", "{ \"gust\": 1 }", "gust"), "a file of no language: named anywhere");
}

#[test]
fn a_symbol_only_imported_called_or_commented_on_is_not_defined() {
    let rust = "use crate::wind::{\n    gust,\n    Calm,\n};\n// GALE is the sea's.\nfn sail() {\n    gust();\n    let reef = Calm::new();\n}\n";
    for symbol in ["gust", "Calm", "GALE", "new"] {
        assert!(!holds_symbol("crates/core/src/sail.rs", rust, symbol), "{symbol}");
    }
    let script = "import {\n  gust,\n  type Calm,\n} from './wind.ts';\nimport { GALE } from './gale.ts';\nexport { reef } from './reef.ts';\n/** trim is the sheet's. */\ntest('a sail', () => {\n  gust(1);\n});\n";
    for symbol in ["gust", "Calm", "GALE", "reef", "trim", "test"] {
        assert!(!holds_symbol("client/src/sail.ts", script, symbol), "{symbol}");
    }
    let python = "from wind import (\n    gust,\n    Calm,\n)\nimport gale  # reef\ngust()\n";
    for symbol in ["gust", "Calm", "gale", "reef"] {
        assert!(!holds_symbol("tools/sail.py", python, symbol), "{symbol}");
    }
}

#[test]
fn a_rust_name_on_a_line_of_its_own_defines_only_in_a_types_body() {
    let rust = "fn sail() {\n    hoist(\n        gust,\n        reef(1, 2),\n    );\n    let sheet = Sheet {\n        luff: 1,\n    };\n}\n";
    for symbol in ["gust", "reef", "luff"] {
        assert!(!holds_symbol("crates/core/src/sail.rs", rust, symbol), "a call's argument or a literal's field");
    }
    let typed = "pub struct Sheet<T>\nwhere\n    T: Copy,\n{\n    pub luff: T,\n}\nenum Wind {\n    Squall { gust: u8 },\n    Gale {\n        reef: u8,\n    },\n    Calm = 3,\n}\n";
    for symbol in ["luff", "Squall", "Gale", "reef", "Calm"] {
        assert!(holds_symbol("crates/core/src/wind.rs", typed, symbol), "{symbol}");
    }
    let hidden = "const OPEN: &str = \"{ // }\";\nconst SHUT: char = '}';\n/* { */\nfn sail() {\n    let raw = r#\"\" }\"#;\n    hoist(\n        gust,\n    );\n}\nstruct Sail {\n    reef: u8,\n}\n";
    assert!(!holds_symbol("crates/core/src/sail.rs", hidden, "gust"), "braces in literals and comments open nothing");
    assert!(holds_symbol("crates/core/src/sail.rs", hidden, "reef"), "nor shut the body after them");
}

#[test]
fn a_note_line_past_the_width_is_refused_but_front_matter_code_and_tables_are_not() {
    let long = "word ".repeat(30);
    let text = format!("---\ntags: [{long}]\n---\n{long}\n```\n{long}\n```\n| {long} |\n- {long}\n# {long}\n");
    let lines: Vec<usize> = wide_lines(&text).into_iter().map(|(line, _)| line).collect();
    assert_eq!(lines, vec![4, 9]);
    let problems = check(&note("bible/Sea.md", &text), &files(&["bible/Sea.md"]), |_| None);
    assert_eq!(problems.len(), 2);
    assert!(problems[0].message.contains("150-character"), "{}", problems[0].message);
}

#[test]
fn a_comment_mark_inside_a_string_opens_no_comment() {
    let rust = "const GLOB: &str = \"assets/*.png\";\npub fn sail() {}\n";
    assert!(holds_symbol("crates/x/src/lib.rs", rust, "sail"), "a `/*` in a Rust string");
    let script = "const URL = 'https://a.b'; export function sail() {}\n";
    assert!(holds_symbol("client/src/x.ts", script, "sail"), "a `//` in a script's string");
    let commented = "const GLOB: &str = \"a\"; /* fn sail() {} */\n// pub fn sail() {}\n";
    assert!(!holds_symbol("crates/x/src/lib.rs", commented, "sail"), "a comment after a string is still one");
}
