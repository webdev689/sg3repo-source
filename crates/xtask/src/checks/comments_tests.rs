use super::*;
use crate::checks::marked_comments::marked_comments;

/// A made-up vault's names: notes' titles and folders.
const VAULT: [&str; 5] = ["02-Architecture", "Messages", "Templates", "The Room", "Sign-In Goes Live"];

fn problems_in(path: &str, text: &str) -> Vec<Problem> {
    check(&[(path.to_owned(), text.to_owned())], &VAULT.map(str::to_owned))
}

#[test]
fn consecutive_line_comments_form_one_comment() {
    let text = "// one\n// two\nfn sail() {}\n// three\n";
    let comments = rust_comments(text);
    assert_eq!(comments.len(), 2);
    assert_eq!(comments[0].lines, vec![(1, " one".to_owned()), (2, " two".to_owned())]);
    assert_eq!(comments[1].lines, vec![(4, " three".to_owned())]);
}

#[test]
fn a_trailing_comment_stands_alone() {
    let text = "// above\nlet wind = 3; // beside\n// below\n";
    assert_eq!(rust_comments(text).len(), 3);
}

#[test]
fn strings_raw_strings_and_characters_are_not_comments() {
    let text = r##"let url = "https://example.com"; let raw = r#"a // b "quoted""#; let slash = '/'; let tick = '\''; let life: &'static str = "";
// real
"##;
    let comments = rust_comments(text);
    assert_eq!(comments.len(), 1);
    assert_eq!(comments[0].lines[0].0, 2);
}

#[test]
fn block_comments_nest_and_keep_their_lines() {
    let text = "/* outer /* inner */ still outer\n second line */\nfn helm() {}\n";
    let comments = rust_comments(text);
    assert_eq!(comments.len(), 1);
    assert_eq!(comments[0].lines.len(), 2);
    assert_eq!(comments[0].lines[1].0, 2);
}

#[test]
fn eight_lines_pass_and_nine_do_not() {
    let eight = "/// why\n".repeat(MAX_COMMENT_LINES);
    assert!(problems_in("crates/core/src/lib.rs", &eight).is_empty());
    let nine = "/// why\n".repeat(MAX_COMMENT_LINES + 1);
    let problems = problems_in("crates/core/src/lib.rs", &nine);
    assert_eq!(problems.len(), 1);
    assert_eq!(problems[0].line, Some(1));
}

#[test]
fn a_doc_example_does_not_count_toward_the_limit() {
    let text = format!("/// why\n/// ```\n{}/// ```\n", "/// let speed = 2;\n".repeat(20));
    assert!(problems_in("crates/core/src/lib.rs", &text).is_empty());
}

#[test]
fn an_unclosed_example_counts_toward_the_limit() {
    let text = format!("/// why\n/// ```\n{}", "/// let speed = 2;\n".repeat(MAX_COMMENT_LINES));
    let problems = problems_in("crates/core/src/lib.rs", &text);
    assert_eq!(problems.len(), 1);
    assert!(problems[0].message.contains("9-line comment"));
}

#[test]
fn history_inside_an_example_is_still_a_problem() {
    let text = "/// why\n/// ```\n/// let fixed = 1; // see #1674\n/// ```\n";
    let problems = problems_in("crates/core/src/lib.rs", text);
    assert_eq!(problems.len(), 1);
    assert_eq!(problems[0].line, Some(3));
}

#[test]
fn every_script_extension_is_read_as_a_script() {
    let text = "const page = `\n// see #1674\n`;\n";
    assert_eq!(problems_in("crates/core/src/lib.rs", text).len(), 1);
    for path in ["client/src/a.mts", "client/src/a.cts", "client/src/a.tsx", "client/src/a.mjs", "client/src/a.cjs"] {
        assert!(problems_in(path, text).is_empty(), "{path}");
    }
}

#[test]
fn a_comment_that_links_or_names_a_note_is_a_problem() {
    let cases = [
        "// as [[Sailing]] says, the helm turns\n",
        "/// The waves rise (`Water.md` \"Swell\")\n",
        "// see Comments Say Why.md\n",
        "# the forge's rule, Sprite Forge.md\n",
        "// The hull rolls at 0.5 rad; see the Sailing note.\n",
        "/// as its entry in the Code Map note.\n",
        "// what is fitted to her is in the bible's Modules note\n",
        "// as Hand-off.md says\n",
        "// Lessons from DFO.md\n",
    ];
    for case in cases {
        let path = if case.starts_with('#') { "tools/forge.py" } else { "crates/core/src/lib.rs" };
        assert_eq!(problems_in(path, case).len(), 1, "{case}");
    }
}

#[test]
fn a_wiki_link_in_inline_code_or_a_shouting_file_is_no_note() {
    let cases = [
        "/// Links read as `[[Note]]` and `[[Note|shown]]`\n",
        "// as README.md and CLAUDE.md say\n",
        "/// One note: when, on which channel, its key\n",
        "// Each note is built from the FM bank, and the note wraps where the room is narrow\n",
        "/** Whether `note` was merged since the player last pressed Play. */\n",
        "/// \"borders\": [[a, b]], \"path\": [[x, y]]\n",
    ];
    for case in cases {
        assert!(problems_in("crates/core/src/lib.rs", case).is_empty(), "{case}");
    }
}

#[test]
fn history_in_a_comment_is_a_problem() {
    let cases = [
        "// changed on 2026-11-14 for the patch\n",
        "// see #1674 for the reason\n",
        "// HOST-SPLIT: keeps the host small\n",
        "// WG2-EDIT keeps the layer\n",
        "// explained in bible/03-Code/Sea.md\n",
        "// see PR#1674 for the reason\n",
        "// GH-1674, as JIRA-2210 asked\n",
        "// NAV-12 keeps the helm\n",
        "// changed on 17 Nov 2026\n",
        "// changed on 3 September 2026\n",
        "// changed on 2026/11/14\n",
        "// changed on November 17, 2026\n",
        "// fixed in PR 1674\n",
        "// changed 26/11/2026\n",
        "// changed 3/9/2026\n",
        "// fixed in PR227\n",
        "// as pull request 227 asked\n",
        "// Fixed upstream: https://github.com/a/b/pull/512\n",
        "// see https://github.com/a/b/issues/7\n",
        "// see issue 512\n",
        "// pr 512 changed it\n",
        "// as pr512 asked\n",
    ];
    for case in cases {
        assert_eq!(problems_in("crates/core/src/lib.rs", case).len(), 1, "{case}");
    }
}

#[test]
fn history_told_by_a_word_or_a_month_and_year_is_a_problem() {
    let cases = [
        "// Previously 240 a second, counted in each second of the clock; changed in December 2026 after the audit.\n",
        "// previously 240 a second\n",
        "// changed in December 2026\n",
        "// the swell of May 2026's storms\n",
        "// as asked in Dec 2026\n",
    ];
    for case in cases {
        assert_eq!(problems_in("shared/rooms/tokenBucket.ts", case).len(), 1, "{case}");
    }
}

#[test]
fn a_comment_that_names_the_vaults_own_notes_or_folders_is_a_problem() {
    let cases = [
        "// How the bucket fits the room is in The Room's note, under 02-Architecture/The Room, and in the Server page.\n",
        "// see The Room\n",
        "// kept under 02-Architecture\n",
        "// copied from Templates/ as it stands\n",
        "// as Sign-In Goes Live asks\n",
        "// in The Messages note\n",
        "// what The Sailing note says\n",
    ];
    for case in cases {
        assert_eq!(problems_in("shared/rooms/tokenBucket.ts", case).len(), 1, "{case}");
    }
}

#[test]
fn a_word_a_note_is_named_by_passes_in_its_ordinary_sense() {
    let cases = [
        "/** Messages a second a socket earns: twice an honest page's. */\n",
        "// the room holds its players; the templates are made at start\n",
        "// This note is a sound's, and Each note wraps\n",
        "// `The Room` is quoted code\n",
        "// may 2026 ships sail\n",
    ];
    for case in cases {
        assert!(problems_in("shared/rooms/tokenBucket.ts", case).is_empty(), "{case}");
    }
}

#[test]
fn the_vaults_names_are_its_notes_titles_and_its_folders() {
    let files = ["bible/02-Architecture/The Room.md", "bible/Home.md", "bible/07-Open/Rules.base", "client/src/a.ts"];
    assert_eq!(vault_names(&files.map(str::to_owned)), ["02-Architecture", "07-Open", "Home", "The Room"]);
}

#[test]
fn ordinary_words_are_not_history() {
    let cases = [
        "// UTF-8 text, SHA-256 prints, a 2D grid, item #1 of a list\n",
        "// The hull rolls at 0.5 rad and 20 Hz, at sea.\n",
        "// x-axis and y-axis meet at the keel.\n",
        "// ISO-8601 times, RFC-3339 stamps, 3 maybe 2026 ships\n",
        "// the GPU may issue 64 draws a frame, and the queue will issue 12 more; a sprite/pull/2 frame\n",
        "// CRC-32 sums, AES-256 keys, HTTP-2 frames and TLS-13\n",
        "// the ink #303030, the sea #30a0ff, a glint #fe9 and #fe9a, a shade #30303080\n",
    ];
    for case in cases {
        assert!(problems_in("crates/core/src/lib.rs", case).is_empty(), "{case}");
    }
}

#[test]
fn python_docstrings_and_trailing_comments_are_read() {
    let text = "def sail():\n    \"\"\"Changed on 2026-11-14,\n    see #1674.\"\"\"\n    x = '#1674'  # LOOT-GATE\n";
    let lines: Vec<usize> = problems_in("forge/body.py", text).iter().filter_map(|problem| problem.line).collect();
    assert_eq!(lines, [2, 3, 4], "the docstring's two lines and the trailing comment, not the string");
    let long = format!("\"\"\"{}\"\"\"\n", "why\n".repeat(MAX_COMMENT_LINES + 1));
    assert_eq!(problems_in("forge/body.py", &long).len(), 1, "a long docstring is a long comment");
}

#[test]
fn raw_and_one_line_docstrings_are_read_but_an_assigned_string_is_not() {
    let raw = "def match():\n    r\"\"\"Changed on 2026-11-14.\"\"\"\n";
    assert_eq!(problems_in("forge/body.py", raw).len(), 1, "a raw docstring");
    let one_line = "def sail(x: int) -> dict[str, int]: \"\"\"Fixed in #1674.\"\"\"\n";
    assert_eq!(problems_in("forge/body.py", one_line).len(), 1, "a docstring after a one-line header");
    let class = "class Hull(Base): '''See #1674.'''\n";
    assert_eq!(problems_in("forge/body.py", class).len(), 1, "a class's");
    let assigned = "TEXT = \"\"\"Changed on 2026-11-14.\"\"\"\n";
    assert!(problems_in("forge/body.py", assigned).is_empty(), "a string assigned is data, not a comment");
}

#[test]
fn a_string_assigned_over_several_lines_is_data_and_a_comment_after_it_is_read() {
    let text =
        "TEXT = \"\"\"a line\n# LOOT-GATE, as data\n'quoted' and \\\"\"\" still open\n\"\"\"  # LOOT-GATE\nx = 1\n";
    let lines: Vec<usize> = problems_in("forge/body.py", text).iter().filter_map(|problem| problem.line).collect();
    assert_eq!(lines, [4], "the comment after the string's close, not the line inside it");
    let single = "TEXT = '''a\n# see #1674\n'''\n";
    assert!(problems_in("forge/body.py", single).is_empty(), "in single quotes too");
}

#[test]
fn python_comments_follow_the_same_rules() {
    let text = format!("{}x = 1\n# HULL-FIT tag\n", "# why\n".repeat(MAX_COMMENT_LINES + 1));
    let problems = problems_in("forge/body.py", &text);
    assert_eq!(problems.len(), 2);
}

#[test]
fn a_comment_line_past_the_width_is_refused_unless_it_cannot_wrap() {
    let words = "word ".repeat(30);
    assert_eq!(overlong(&format!("    // {words}")), Some(157));
    assert_eq!(overlong(&format!("// {}", "w".repeat(117))), None, "120 is allowed");
    assert_eq!(overlong(&format!("// see https://{}", "u".repeat(120))), None, "a URL");
    assert_eq!(overlong(&format!("/// `{}`", "c ".repeat(70))), None, "one code span, the line's only word");
    assert_eq!(overlong(&format!("- [[{}]]", "Note ".repeat(30))), None, "one wiki link");
    let problems = problems_in("crates/core/src/sail.rs", &format!("// {words}\nfn sail() {{}}\n"));
    assert_eq!(problems.len(), 1);
    assert_eq!(problems[0].line, Some(1));
    assert!(problems[0].message.contains("153-character"), "{}", problems[0].message);
}

#[test]
fn a_wide_line_inside_a_comment_s_example_is_left() {
    let text = format!("/// ```\n/// let x = \"{}\";\n/// ```\nfn sail() {{}}\n", "y".repeat(120));
    assert!(problems_in("crates/core/src/sail.rs", &text).is_empty());
}

#[test]
fn a_comment_after_a_string_continued_past_a_backslash_keeps_its_line() {
    let text = "const A: &str = \"one \\\n    two\";\n// c\n";
    assert_eq!(rust_comments(text)[0].lines[0].0, 3, "the continued string crosses one line");
    let wide = format!("const A: &str = \"one \\\n    two\";\n// {}\n", "word ".repeat(30));
    let problems = problems_in("crates/core/src/sail.rs", &wide);
    assert_eq!(problems.len(), 1, "the wide comment is judged on its own line");
    assert_eq!(problems[0].line, Some(3));
}

#[test]
fn a_page_s_comments_are_read_in_its_markup_and_its_style() {
    let text = "<!doctype html>\n<!-- one\n two -->\n<style>\n  /* three */\n</style>\n";
    let bodies: Vec<Vec<(usize, String)>> = page_comments(text).into_iter().map(|comment| comment.lines).collect();
    assert_eq!(bodies, [vec![(2, " one".to_owned()), (3, " two ".to_owned())], vec![(5, " three ".to_owned())]]);
    let long = format!("<!--\n{}-->\n<canvas></canvas>\n", "why\n".repeat(MAX_COMMENT_LINES + 1));
    assert_eq!(problems_in("client/index.html", &long).len(), 1);
    assert_eq!(problems_in("client/index.html", "<style>/* see #1674 */</style>\n").len(), 1);
}

#[test]
fn comments_beside_the_code_are_read_in_each_one_s_syntax() {
    for (path, text) in [
        ("crates/protocol/to_room.fbs", "// see #1674\ntable Hello {}\n"),
        ("server/accounts/migrations/0002_ships.sql", "CREATE TABLE ships (id TEXT); -- see #1674\n"),
        ("server/rooms/wrangler.jsonc", "{\n  // see #1674\n  \"name\": \"rooms\"\n}\n"),
        ("tsconfig.page.json", "{ /* see #1674 */ \"files\": [] }\n"),
        ("tools/install-flatc.sh", "#!/usr/bin/env bash\n# see #1674\nset -eu\n"),
        ("clippy.toml", "too-many-lines-threshold = 80 # see #1674\n"),
        (".github/workflows/check.yml", "jobs:\n  check: # see #1674\n"),
    ] {
        assert_eq!(problems_in(path, text).len(), 1, "{path}");
    }
}

#[test]
fn a_mark_inside_quotes_or_a_word_is_no_comment() {
    for (path, text) in [
        ("server/accounts/migrations/0002_ships.sql", "INSERT INTO ships VALUES ('a -- see #1674');\n"),
        ("tools/install-flatc.sh", "[ $# -eq 1 ] || echo \"see # 1674\" && echo ${#1674}\n"),
        ("clippy.toml", "colour = \"#1674\"\nlabel = 'see #1674'\n"),
        (".github/workflows/check.yml", "key: a#1674\n"),
    ] {
        assert!(problems_in(path, text).is_empty(), "{path}");
    }
}

#[test]
fn consecutive_marked_lines_form_one_comment() {
    let text = "# one\n# two\nset -eu # three\n# four\n";
    let comments = marked_comments(text, "#", true);
    let lines: Vec<Vec<usize>> =
        comments.iter().map(|comment| comment.lines.iter().map(|(at, _)| *at).collect()).collect();
    assert_eq!(lines, [vec![1, 2], vec![3], vec![4]]);
}
