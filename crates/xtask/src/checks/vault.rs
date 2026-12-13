use super::comments::{overlong, too_wide};
use super::{Problem, is_script};

/// Where the Obsidian vault lives in the repository.
pub const VAULT_ROOT: &str = "bible/";

/// A link inside a note: what it names, the heading it names in it, and its 1-based line; `split` for one left open
/// at its line's end, broken across lines, which Obsidian resolves to nothing. A link to a heading of its own note
/// names no target.
#[derive(Debug, PartialEq, Eq)]
pub struct Link {
    pub target: String,
    pub heading: Option<String>,
    pub line: usize,
    pub split: bool,
}

/// The wikilinks of a note, outside code blocks and inline code. `[[Note]]`, `[[Note|shown]]`, `[[Note\|shown]]` (as
/// a table escapes it), `[[Note#Heading]]`, `[[#Heading]]` and embeds `![[Picture.png]]` all name their target
/// before any `|`, `#` or `^`; a heading is what follows `#`, but a block's `#^id`.
pub fn wikilinks_of(text: &str) -> Vec<Link> {
    let mut links = Vec::new();
    let mut in_fence = false;
    for (offset, raw) in text.lines().enumerate() {
        let trimmed = raw.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            continue;
        }
        if in_fence {
            continue;
        }
        let without_code: String = raw.split('`').step_by(2).collect::<Vec<_>>().join(" ");
        let mut rest = without_code.as_str();
        while let Some(open) = rest.find("[[") {
            let after = &rest[open + 2..];
            let Some(close) = after.find("]]") else {
                links.push(Link { target: after.trim().to_owned(), heading: None, line: offset + 1, split: true });
                break;
            };
            let named = after[..close].split('|').next().unwrap_or_default();
            let named = named.strip_suffix('\\').unwrap_or(named);
            let (target, heading) =
                named.split_once('#').map_or((named, None), |(target, heading)| (target, Some(heading)));
            let target = target.split('^').next().unwrap_or_default().trim().to_owned();
            let heading = heading.map(str::trim).filter(|heading| !heading.is_empty() && !heading.starts_with('^'));
            if !target.is_empty() || heading.is_some() {
                links.push(Link { target, heading: heading.map(str::to_owned), line: offset + 1, split: false });
            }
            rest = &after[close + 2..];
        }
    }
    links
}

/// The `code:` property in a note's front matter: repo paths, each optionally `path#symbol`.
pub fn code_refs_of(text: &str) -> Vec<Link> {
    let mut refs = Vec::new();
    let mut lines = text.lines().enumerate();
    if lines.next().map(|(_, first)| first.trim_end()) != Some("---") {
        return refs;
    }
    let mut in_code = false;
    for (offset, raw) in lines {
        if raw.trim_end() == "---" {
            break;
        }
        let unquote = |value: &str| value.trim().trim_matches(['"', '\'']).to_owned();
        if let Some((key, value)) = raw.split_once(':').filter(|(key, _)| !key.starts_with(' ') && !key.is_empty()) {
            in_code = key.trim() == "code";
            let value = value.trim();
            if in_code && !value.is_empty() && value != "[]" {
                refs.push(Link { target: unquote(value), heading: None, line: offset + 1, split: false });
            }
        } else if let Some(item) = raw.trim_start().strip_prefix("- ").filter(|_| in_code) {
            refs.push(Link { target: unquote(item), heading: None, line: offset + 1, split: false });
        }
    }
    refs
}

/// The headings of a note, outside fenced code: each one's words.
fn headings_of(text: &str) -> Vec<String> {
    let mut in_fence = false;
    let mut headings = Vec::new();
    for line in text.lines().map(str::trim_start) {
        if line.starts_with("```") || line.starts_with("~~~") {
            in_fence = !in_fence;
        } else if !in_fence && line.starts_with('#') {
            let words = line.trim_start_matches('#');
            if words.starts_with(' ') && line.len() - words.len() <= 6 {
                headings.push(words.trim().to_owned());
            }
        }
    }
    headings
}

/// Whether a code path stays in the repository: from its root, with no `..` and no drive.
fn in_repository(path: &str) -> bool {
    !path.starts_with('/') && !path.contains(['\\', ':']) && !path.split('/').any(|part| part == "..")
}

fn is_name_char(ch: char) -> bool {
    ch.is_alphanumeric() || ch == '_' || ch == '$'
}

fn contains_word(text: &str, word: &str) -> bool {
    text.match_indices(word).any(|(start, _)| {
        let before = text[..start].chars().next_back().is_none_or(|ch| !is_name_char(ch));
        let after = text[start + word.len()..].chars().next().is_none_or(|ch| !is_name_char(ch));
        before && after
    })
}

/// The languages whose files a `code:` symbol must be defined in, not only named.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Language {
    Rust,
    Script,
    Python,
}

fn language_of(path: &str) -> Option<Language> {
    if is_script(path) {
        return Some(Language::Script);
    }
    match path.rsplit_once('.').map(|(_, extension)| extension) {
        Some("rs") => Some(Language::Rust),
        Some("py") => Some(Language::Python),
        _ => None,
    }
}

/// A source with its comments blanked, each line kept where it was. Strings are kept whole, so a `/*` or `//` inside
/// one opens no comment.
fn without_comments(source: &str, language: Language) -> String {
    let mut kept = String::with_capacity(source.len());
    let mut rest = source;
    while let Some(ch) = rest.chars().next() {
        let block = language != Language::Python && rest.starts_with("/*");
        let line = if language == Language::Python { rest.starts_with('#') } else { rest.starts_with("//") };
        if block {
            let end = rest[2..].find("*/").map_or(rest.len(), |at| at + 4);
            kept.extend(rest[..end].chars().filter(|ch| *ch == '\n'));
            rest = &rest[end..];
        } else if line {
            rest = &rest[rest.find('\n').unwrap_or(rest.len())..];
        } else if let Some(end) = string_end(rest, &kept, language) {
            kept.push_str(&rest[..end]);
            rest = &rest[end..];
        } else {
            kept.push(ch);
            rest = &rest[ch.len_utf8()..];
        }
    }
    kept
}

/// Where a string opening at `rest`'s start ends (the byte past its close, or its line's end for a script's or
/// Python's string left open), or `None` where none opens there. `before` is the source up to it, for a Rust raw
/// string's `r#`. A Rust `'` opens a character only (`'x'`, `'\n'`), never a lifetime.
fn string_end(rest: &str, before: &str, language: Language) -> Option<usize> {
    let chars: Vec<char> = rest.chars().take(3).collect();
    let quote = *chars.first()?;
    if language == Language::Rust && quote == '\'' {
        return match (chars.get(1), chars.get(2)) {
            (Some('\\'), _) => rest.get(3..)?.find('\'').map(|at| at + 4),
            (Some(inside), Some('\'')) => Some(2 + inside.len_utf8()),
            _ => None,
        };
    }
    let opens = match language {
        Language::Rust => quote == '"',
        Language::Script => matches!(quote, '"' | '\'' | '`'),
        Language::Python => matches!(quote, '"' | '\''),
    };
    if !opens {
        return None;
    }
    let lead: Vec<char> = before.chars().rev().take(8).collect::<Vec<_>>().into_iter().rev().collect();
    let raw = if language == Language::Rust { raw_hashes(&lead) } else { None };
    let triple = language == Language::Python && rest.starts_with(&quote.to_string().repeat(3));
    let closing: String = if triple {
        quote.to_string().repeat(3)
    } else {
        std::iter::once(quote).chain(std::iter::repeat_n('#', raw.unwrap_or(0))).collect()
    };
    let spans_lines = language == Language::Rust || quote == '`' || triple;
    let mut at = if triple { 3 } else { 1 };
    while let Some(mark) = rest[at..].chars().next() {
        if mark == '\\' && raw.is_none() {
            at += 1 + rest[at + 1..].chars().next().map_or(0, char::len_utf8);
            continue;
        }
        if rest[at..].starts_with(&closing) {
            return Some(at + closing.len());
        }
        if mark == '\n' && !spans_lines {
            return Some(at);
        }
        at += mark.len_utf8();
    }
    Some(rest.len())
}

/// The lines of a source with comments, imports, `use` statements and re-exports blanked: naming a symbol there does
/// not define it.
fn defining_lines(source: &str, language: Language) -> Vec<String> {
    let mut lines = Vec::new();
    let mut continued = false;
    for line in without_comments(source, language).lines() {
        let start = line.trim_start();
        let opens = |word: &str| start.strip_prefix(word).is_some_and(|after| after.starts_with([' ', '{', '\'', '"']));
        let begins = !continued
            && match language {
                Language::Rust => strip_visibility(start).starts_with("use "),
                Language::Script => {
                    let exported = start.strip_prefix("export").map(str::trim_start);
                    opens("import")
                        || exported.is_some_and(|after| after.starts_with(['{', '*']) || after.starts_with("type {"))
                }
                Language::Python => opens("import") || opens("from") && start.contains(" import "),
            };
        if !continued && !begins {
            lines.push(line.to_owned());
            continue;
        }
        lines.push(String::new());
        continued = match language {
            Language::Rust => !line.contains(';'),
            Language::Script => {
                let side_effect = begins && (start.starts_with("import '") || start.starts_with("import \""));
                !(side_effect || line.contains(';') || line.contains("from '") || line.contains("from \""))
            }
            Language::Python if begins => line.contains('(') && !line.contains(')'),
            Language::Python => !line.contains(')'),
        };
    }
    lines
}

/// A Rust item's line without its visibility: `pub `, `pub(crate) ` and the like.
fn strip_visibility(line: &str) -> &str {
    let Some(after) = line.strip_prefix("pub") else { return line };
    let after = match after.strip_prefix('(') {
        Some(inside) => inside.split_once(')').map_or(after, |(_, rest)| rest),
        None => after,
    };
    if after.starts_with(char::is_whitespace) { after.trim_start() } else { line }
}

/// A script's line without the words that may come before a member's or a declaration's name.
fn strip_modifiers(line: &str) -> &str {
    const MODIFIERS: [&str; 12] = [
        "export",
        "public",
        "private",
        "protected",
        "static",
        "readonly",
        "async",
        "get",
        "set",
        "override",
        "abstract",
        "declare",
    ];
    let mut rest = line;
    while let Some(after) =
        MODIFIERS.iter().find_map(|word| rest.strip_prefix(word).filter(|after| after.starts_with(char::is_whitespace)))
    {
        rest = after.trim_start();
    }
    rest.strip_prefix('*').unwrap_or(rest)
}

/// The keywords that define the name after them.
fn keywords(language: Language) -> &'static [&'static str] {
    match language {
        Language::Rust => &["fn", "struct", "enum", "trait", "type", "const", "static", "mod", "union", "macro_rules!"],
        Language::Script => {
            &["function", "function*", "class", "interface", "type", "const", "let", "var", "enum", "namespace"]
        }
        Language::Python => &["def", "class"],
    }
}

/// Whether `line` names `symbol` after a keyword that defines it: `fn gust`, `const GUST`, `class Gust`.
fn after_keyword(line: &str, symbol: &str, language: Language) -> bool {
    line.match_indices(symbol).any(|(at, _)| {
        let whole = !line[at + symbol.len()..].starts_with(is_name_char);
        let before = &line[..at];
        let spaced = before.ends_with(char::is_whitespace) || before.ends_with('!');
        let word = before.trim_end();
        whole
            && spaced
            && keywords(language)
                .iter()
                .any(|keyword| word.strip_suffix(keyword).is_some_and(|ahead| !ahead.ends_with(is_name_char)))
    })
}

/// Whether `line` starts by defining `symbol` as a member: a field, a variant, a property or a method, or a Python
/// name given a value.
fn starts_defining(line: &str, symbol: &str, language: Language) -> bool {
    let start = line.trim_start();
    let start = match language {
        Language::Rust => strip_visibility(start),
        Language::Script => strip_modifiers(start),
        Language::Python => start,
    };
    let Some(after) = start.strip_prefix(symbol).filter(|after| !after.starts_with(is_name_char)) else {
        return false;
    };
    let after = after.trim_start();
    let gives = |after: &str| after.strip_prefix('=').is_some_and(|value| !value.starts_with(['=', '>']));
    match language {
        Language::Rust => {
            after.is_empty()
                || after.starts_with([',', '{'])
                || after.starts_with(':') && !after.starts_with("::")
                || gives(after)
                || after.starts_with('(') && line.trim_end().ends_with("),")
        }
        Language::Script => {
            let member = after.strip_prefix(['?', '!']).unwrap_or(after).trim_start();
            member.is_empty() || member.starts_with([':', ',', ';']) || gives(member) || defines_method(after)
        }
        Language::Python => after.starts_with(':') || gives(after),
    }
}

/// Whether what follows a name opens a method's definition: its parameters, and a body or a type before it, or a
/// parameter list that goes on below.
fn defines_method(after: &str) -> bool {
    let after = match after.strip_prefix('<') {
        Some(_) => after.rfind(">(").map_or(after, |at| &after[at + 1..]),
        None => after,
    };
    let Some(parameters) = after.strip_prefix('(') else { return false };
    let line = parameters.trim_end();
    line.is_empty()
        || line.ends_with('{')
            && line.match_indices(')').any(|(at, _)| {
                let rest = line[at + 1..].trim_start();
                rest == "{" || rest.starts_with(':')
            })
}

/// Whether `source`, a file at `path`, holds `symbol`: defined there for Rust, scripts and Python, named anywhere
/// else. A Rust field or variant is defined only in its type's body.
fn holds_symbol(path: &str, source: &str, symbol: &str) -> bool {
    let Some(language) = language_of(path) else { return contains_word(source, symbol) };
    let lines = defining_lines(source, language);
    let bodies = match language {
        Language::Rust => in_type_bodies(source),
        Language::Script | Language::Python => vec![true; lines.len()],
    };
    lines.iter().zip(bodies).any(|(line, in_body)| {
        after_keyword(line, symbol, language) || in_body && starts_defining(line, symbol, language)
    })
}

/// What a Rust block is the body of: a struct's or a union's (or an enum variant's) fields, an enum's variants, or
/// anything else, where a name at a line's start is a call's argument or a struct literal's field.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Body {
    Fields,
    Variants,
    Other,
}

/// For each line of a Rust source, whether it starts directly in a type's body: a struct's, a union's, an enum's or
/// an enum variant's. Comments, strings and character literals are passed over, so their braces open nothing.
fn in_type_bodies(source: &str) -> Vec<bool> {
    let in_body = |bodies: &[Body]| bodies.last().is_some_and(|body| *body != Body::Other);
    let mut lines = vec![false];
    let mut bodies: Vec<Body> = Vec::new();
    let mut header = String::new();
    let chars: Vec<char> = source.chars().collect();
    let mut at = 0;
    // Passes over a comment or a literal from `from` to `end`, counting the lines it crosses.
    let pass = |from: usize, end: usize, bodies: &[Body], lines: &mut Vec<bool>| {
        let crossed = chars[from..end.min(chars.len())].iter().filter(|ch| **ch == '\n').count();
        lines.extend(std::iter::repeat_n(in_body(bodies), crossed));
        end
    };
    while let Some(&ch) = chars.get(at) {
        at += 1;
        let next = chars.get(at).copied();
        match ch {
            '/' if next == Some('/') => {
                at += chars[at..].iter().position(|each| *each == '\n').unwrap_or(chars.len() - at);
            }
            '/' if next == Some('*') => {
                let mut depth = 0_usize;
                let mut end = at - 1;
                while end < chars.len() {
                    match (chars[end], chars.get(end + 1)) {
                        ('/', Some('*')) => (depth, end) = (depth + 1, end + 2),
                        ('*', Some('/')) if depth == 1 => {
                            end += 2;
                            break;
                        }
                        ('*', Some('/')) => (depth, end) = (depth - 1, end + 2),
                        _ => end += 1,
                    }
                }
                at = pass(at, end, &bodies, &mut lines);
            }
            '"' => {
                let raw = raw_hashes(&chars[..at - 1]);
                let closing: Vec<char> =
                    std::iter::once('"').chain(std::iter::repeat_n('#', raw.unwrap_or(0))).collect();
                let mut end = at;
                while end < chars.len()
                    && !(chars[end..].starts_with(&closing) && (raw.is_some() || !escaped(&chars, end)))
                {
                    end += 1;
                }
                at = pass(at, end + closing.len(), &bodies, &mut lines);
            }
            '\'' if next == Some('\\') => {
                at += 2;
                at += chars
                    .get(at..)
                    .and_then(|rest| rest.iter().position(|each| *each == '\''))
                    .map_or(0, |end| end + 1);
            }
            '\'' if chars.get(at + 1) == Some(&'\'') => at += 2,
            '{' => {
                let body = if names_a_type(&header, "enum") {
                    Body::Variants
                } else if names_a_type(&header, "struct")
                    || names_a_type(&header, "union")
                    || bodies.last() == Some(&Body::Variants)
                {
                    Body::Fields
                } else {
                    Body::Other
                };
                bodies.push(body);
                header.clear();
            }
            '}' => {
                bodies.pop();
                header.clear();
            }
            ';' => header.clear(),
            '\n' => {
                lines.push(in_body(&bodies));
                header.push(' ');
            }
            _ => header.push(ch),
        }
    }
    lines
}

/// The `#`s of a raw string (`r"..."`, `br#"..."#`) whose opening quote follows `before`; none for a plain string,
/// whose backslashes escape.
fn raw_hashes(before: &[char]) -> Option<usize> {
    let hashes = before.iter().rev().take_while(|ch| **ch == '#').count();
    let prefix = &before[..before.len() - hashes];
    let word: String = prefix.iter().rev().take_while(|ch| is_name_char(**ch)).collect();
    ["r", "rb", "rc"].contains(&word.as_str()).then_some(hashes)
}

/// Whether the character at `at` follows an odd run of backslashes, so it is escaped.
fn escaped(chars: &[char], at: usize) -> bool {
    chars[..at].iter().rev().take_while(|ch| **ch == '\\').count() % 2 == 1
}

/// Whether a block's header (its text since the last `;`, `{` or `}`) defines a `keyword` (`struct`, `enum`,
/// `union`) by name: the keyword as a word of its own, a name after it.
fn names_a_type(header: &str, keyword: &str) -> bool {
    let words: Vec<&str> = header.split_whitespace().collect();
    words.windows(2).any(|pair| pair[0] == keyword && pair[1].starts_with(|ch: char| ch.is_alphabetic() || ch == '_'))
}

/// A note's lines past the width limit, with their 1-based line and width. Front matter, fenced code, table rows and
/// headings cannot wrap, so they are never counted.
fn wide_lines(text: &str) -> Vec<(usize, usize)> {
    let mut wide = Vec::new();
    let mut in_front_matter = text.starts_with("---");
    let mut fence: Option<&str> = None;
    for (index, line) in text.lines().enumerate() {
        let trimmed = line.trim_start();
        if in_front_matter {
            in_front_matter = index == 0 || trimmed != "---";
            continue;
        }
        let marker = ["```", "~~~"].into_iter().find(|marker| trimmed.starts_with(marker));
        match (fence, marker) {
            (None, Some(marker)) => fence = Some(marker),
            (Some(open), Some(marker)) if open == marker => fence = None,
            (None, None) if !trimmed.starts_with(['|', '#']) => {
                wide.extend(overlong(line).map(|width| (index + 1, width)));
            }
            _ => {}
        }
    }
    wide
}

/// Every wikilink resolves, to a heading its note has where it names one, and every `code:` reference names a file
/// in the repository that exists (and, with `#symbol`, defines it: an import, a `use` or a comment that names it is
/// not where it lives), or a folder that holds files.
/// Obsidian resolves `[[Name]]` by file name anywhere in the vault, `[[folder/Name]]` by path, a picture by its
/// full file name, and a heading in any case. No line that could wrap runs past `MAX_LINE_WIDTH`.
pub fn check(notes: &[(String, String)], repo_files: &[String], read: impl Fn(&str) -> Option<String>) -> Vec<Problem> {
    let mut targets = std::collections::BTreeSet::new();
    for file in repo_files.iter().filter_map(|path| path.strip_prefix(VAULT_ROOT)) {
        let name = file.rsplit('/').next().unwrap_or(file);
        for form in [file, name] {
            targets.insert(form.to_owned());
            targets.insert(form.strip_suffix(".md").unwrap_or(form).to_owned());
        }
    }
    let mut headings = std::collections::BTreeMap::new();
    for (path, text) in notes {
        let file = path.strip_prefix(VAULT_ROOT).unwrap_or(path);
        let name = file.rsplit('/').next().unwrap_or(file);
        for form in [file, name] {
            headings.insert(form.strip_suffix(".md").unwrap_or(form).to_owned(), headings_of(text));
        }
    }
    let mut problems = Vec::new();
    for (path, text) in notes {
        let own = headings_of(text);
        for (line, width) in wide_lines(text) {
            problems.push(Problem::new("vault", path, Some(line), too_wide(width)));
        }
        for link in wikilinks_of(text) {
            if link.split {
                let words = format!("[[{}... breaks across lines: Obsidian resolves no such link", link.target);
                problems.push(Problem::new("vault", path, Some(link.line), words));
            } else if !link.target.is_empty() && !targets.contains(&link.target) {
                problems.push(Problem::new(
                    "vault",
                    path,
                    Some(link.line),
                    format!("[[{}]] links to no note", link.target),
                ));
            } else if let Some(heading) = &link.heading {
                let held = if link.target.is_empty() { Some(&own) } else { headings.get(&link.target) };
                let has = |part: &str| held.is_none_or(|held| held.iter().any(|each| each.eq_ignore_ascii_case(part)));
                if !heading.split('#').all(|part| has(part.trim())) {
                    let message = format!("[[{}#{heading}]] links to no such heading", link.target);
                    problems.push(Problem::new("vault", path, Some(link.line), message));
                }
            }
        }
        for reference in code_refs_of(text) {
            let (file, symbol) = reference.target.split_once('#').unwrap_or((&reference.target, ""));
            let folder = format!("{}/", file.trim_end_matches('/'));
            // Checked before any read: a path outside the repository reads whatever the machine holds there.
            let found = if in_repository(file) { Ok(read(file)) } else { Err(()) };
            let message = match found {
                Err(()) => Some(format!("code: {file} is outside the repository: name it from its root")),
                Ok(None) if repo_files.iter().any(|path| path.starts_with(&folder)) => {
                    (!symbol.is_empty()).then(|| format!("code: {file} is a folder: a symbol is named in its file"))
                }
                Ok(None) => Some(format!("code: {file} does not exist")),
                Ok(Some(source)) if !symbol.is_empty() && !holds_symbol(file, &source, symbol) => {
                    Some(format!("code: {file} defines no \"{symbol}\""))
                }
                Ok(Some(_)) => None,
            };
            if let Some(message) = message {
                problems.push(Problem::new("vault", path, Some(reference.line), message));
            }
        }
    }
    problems
}

#[cfg(test)]
#[path = "vault_tests.rs"]
mod tests;
