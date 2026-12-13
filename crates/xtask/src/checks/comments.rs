use super::html::is_page;
use super::marked_comments::marked_comments;
use super::script_comments::script_comments;
use super::{Problem, is_script};

/// A comment says why in at most this many lines. Lines inside a doc comment's code example do not count.
pub const MAX_COMMENT_LINES: usize = 8;

/// One comment: each of its lines with its 1-based line number.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Comment {
    pub lines: Vec<(usize, String)>,
}

/// The comments of a Rust file. Strings, raw strings and character literals are skipped, so their contents are
/// never read as comments; consecutive `//` lines that stand alone form one comment.
pub fn rust_comments(text: &str) -> Vec<Comment> {
    let chars: Vec<char> = text.chars().collect();
    let mut comments: Vec<Comment> = Vec::new();
    let mut line = 1;
    let mut index = 0;
    let mut line_has_code = false;
    let mut last_standalone_line: Option<usize> = None;
    while index < chars.len() {
        let current = chars[index];
        let next = chars.get(index + 1).copied();
        if current == '\n' {
            line += 1;
            line_has_code = false;
            index += 1;
        } else if current == '/' && next == Some('/') {
            let end = chars[index..].iter().position(|&ch| ch == '\n').map_or(chars.len(), |offset| index + offset);
            let body: String = chars[index + 2..end].iter().collect();
            let standalone = !line_has_code;
            let continues = standalone && last_standalone_line.is_some_and(|previous| previous + 1 == line);
            match comments.last_mut() {
                Some(comment) if continues => comment.lines.push((line, body)),
                _ => comments.push(Comment { lines: vec![(line, body)] }),
            }
            last_standalone_line = standalone.then_some(line);
            index = end;
        } else if current == '/' && next == Some('*') {
            let (comment, end, lines_crossed) = block_comment(&chars, index, line);
            comments.push(comment);
            line += lines_crossed;
            last_standalone_line = None;
            line_has_code = true;
            index = end;
        } else if current == '"' {
            let (end, lines_crossed) = skip_string(&chars, index);
            line += lines_crossed;
            line_has_code = true;
            index = end;
        } else if let Some(hashes) = raw_string_start(&chars, index) {
            let (end, lines_crossed) = skip_raw_string(&chars, index, hashes);
            line += lines_crossed;
            line_has_code = true;
            index = end;
        } else if current == '\'' {
            line_has_code = true;
            index = skip_char_or_lifetime(&chars, index);
        } else {
            line_has_code |= !current.is_whitespace();
            index += 1;
        }
    }
    comments
}

/// A Rust file's code alone: each character of a comment, a string or a character literal made spaces of its width
/// (a line break kept), so each byte of the code stands where it stood in the file.
pub fn rust_code(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut code = String::with_capacity(text.len());
    let mut index = 0;
    while index < chars.len() {
        let (current, next) = (chars[index], chars.get(index + 1).copied());
        let end = if current == '/' && next == Some('/') {
            chars[index..].iter().position(|&ch| ch == '\n').map_or(chars.len(), |offset| index + offset)
        } else if current == '/' && next == Some('*') {
            block_comment(&chars, index, 0).1
        } else if current == '"' {
            skip_string(&chars, index).0
        } else if let Some(hashes) = raw_string_start(&chars, index) {
            skip_raw_string(&chars, index, hashes).0
        } else if current == '\'' {
            skip_char_or_lifetime(&chars, index)
        } else {
            code.push(current);
            index += 1;
            continue;
        };
        for &ch in &chars[index..end.min(chars.len())] {
            if ch == '\n' { code.push('\n') } else { code.extend(std::iter::repeat_n(' ', ch.len_utf8())) }
        }
        index = end;
    }
    code
}

/// The comments of a Python file: consecutive `#` lines that stand alone form one comment, a `#` after code is one
/// of its own, and so is a docstring (a statement that is only a `"""` or `'''` string).
pub fn python_comments(text: &str) -> Vec<Comment> {
    let mut comments: Vec<Comment> = Vec::new();
    let mut last_line = 0;
    let mut docstring: Option<(&str, Comment)> = None;
    // The quotes of a string that is not a docstring, left open at the last line's end.
    let mut string: Option<&'static str> = None;
    for (offset, raw) in text.lines().enumerate() {
        let line = offset + 1;
        if let Some((quotes, mut open)) = docstring.take() {
            let closed = raw.contains(quotes);
            open.lines.push((line, raw.split(quotes).next().unwrap_or_default().to_owned()));
            if closed {
                comments.push(open)
            } else {
                docstring = Some((quotes, open))
            }
            continue;
        }
        if let Some((quotes, rest)) = docstring_opening(raw.trim_start()).filter(|_| string.is_none()) {
            let opened = Comment { lines: vec![(line, rest.split(quotes).next().unwrap_or_default().to_owned())] };
            if rest.contains(quotes) {
                comments.push(opened)
            } else {
                docstring = Some((quotes, opened))
            }
            continue;
        }
        let (start, open) = python_comment_start(raw, string);
        string = open;
        let Some(at) = start else { continue };
        let body = raw[at + 1..].to_owned();
        let standalone = raw[..at].trim().is_empty();
        match comments.last_mut() {
            Some(comment) if standalone && last_line + 1 == line => comment.lines.push((line, body)),
            _ => comments.push(Comment { lines: vec![(line, body)] }),
        }
        last_line = if standalone { line } else { 0 };
    }
    comments.extend(docstring.map(|(_, open)| open));
    comments
}

/// The comments of a page: HTML's `<!-- -->` and its style's `/* */`, each one comment with its lines.
pub fn page_comments(text: &str) -> Vec<Comment> {
    let mut comments = Vec::new();
    for (open, close) in [("<!--", "-->"), ("/*", "*/")] {
        let mut from = 0;
        while let Some(at) = text[from..].find(open).map(|offset| from + offset) {
            let start = at + open.len();
            let end = text[start..].find(close).map_or(text.len(), |offset| start + offset);
            let first = text[..at].matches('\n').count() + 1;
            let lines =
                text[start..end].split('\n').enumerate().map(|(offset, body)| (first + offset, body.to_owned()));
            comments.push(Comment { lines: lines.collect() });
            from = (end + close.len()).min(text.len());
        }
    }
    comments
}

/// The quotes a docstring opens with on a Python line (from its first letter) and the text after them: a statement
/// that is only a `"""` or `'''` string, raw or not, standing alone or after a one-line `def` or `class` header.
fn docstring_opening(code: &str) -> Option<(&'static str, &str)> {
    let statement = after_header(code).unwrap_or(code);
    let unprefixed = statement.strip_prefix(['r', 'R', 'u', 'U']).unwrap_or(statement);
    ["\"\"\"", "'''"].into_iter().find_map(|quotes| unprefixed.strip_prefix(quotes).map(|rest| (quotes, rest)))
}

/// What follows a `def` or `class` header's colon on its own line, its parameters' and annotations' colons passed.
fn after_header(code: &str) -> Option<&str> {
    let header = ["def ", "async def ", "class "].iter().any(|word| code.starts_with(word));
    let mut depth = 0_i32;
    for (at, ch) in code.char_indices().filter(|_| header) {
        match ch {
            '(' | '[' | '{' => depth += 1,
            ')' | ']' | '}' => depth -= 1,
            ':' if depth == 0 => return Some(code[at + 1..].trim_start()),
            _ => {}
        }
    }
    None
}

/// Where a Python line's `#` comment starts, outside its quotes, and the triple quotes of a string still open at its
/// end. `open` is the triple quotes of a string the line starts inside, opened on a line before.
fn python_comment_start(line: &str, open: Option<&'static str>) -> (Option<usize>, Option<&'static str>) {
    let mut quote: Option<&'static str> = open;
    let mut escaped = false;
    let mut chars = line.char_indices().peekable();
    while let Some((at, ch)) = chars.next() {
        let rest = &line[at..];
        let triple = ["\"\"\"", "'''"].into_iter().find(|quotes| rest.starts_with(quotes));
        match (quote, ch) {
            (Some(_), '\\') if !escaped => {
                escaped = true;
                continue;
            }
            (Some(open), _) if rest.starts_with(open) && !escaped => {
                quote = None;
                if open.len() > 1 {
                    chars.nth(open.len() - 2);
                }
            }
            (None, '\'' | '"') if triple.is_some() => {
                quote = triple;
                chars.nth(1);
            }
            (None, '\'') => quote = Some("'"),
            (None, '"') => quote = Some("\""),
            (None, '#') => return (Some(at), None),
            _ => {}
        }
        escaped = false;
    }
    // A string in plain quotes ends with its line; one in triple quotes runs on.
    (None, quote.filter(|quotes| quotes.len() == 3))
}

fn block_comment(chars: &[char], start: usize, start_line: usize) -> (Comment, usize, usize) {
    let mut depth = 1;
    let mut position = start + 2;
    let mut body = String::new();
    while position < chars.len() && depth > 0 {
        let pair = (chars[position], chars.get(position + 1).copied());
        if pair == ('/', Some('*')) {
            depth += 1;
            position += 2;
        } else if pair == ('*', Some('/')) {
            depth -= 1;
            position += 2;
        } else {
            body.push(chars[position]);
            position += 1;
        }
    }
    let lines: Vec<(usize, String)> =
        body.split('\n').enumerate().map(|(offset, text)| (start_line + offset, text.to_owned())).collect();
    let crossed = lines.len() - 1;
    (Comment { lines }, position, crossed)
}

fn skip_string(chars: &[char], start: usize) -> (usize, usize) {
    let mut position = start + 1;
    let mut crossed = 0;
    while position < chars.len() {
        match chars[position] {
            '\\' => {
                crossed += usize::from(chars.get(position + 1) == Some(&'\n'));
                position += 1;
            }
            '\n' => crossed += 1,
            '"' => return (position + 1, crossed),
            _ => {}
        }
        position += 1;
    }
    (position, crossed)
}

/// At `r"`, `r#"`, `br"` or `br#"` (not inside a name), the number of `#` marks; otherwise `None`.
fn raw_string_start(chars: &[char], index: usize) -> Option<usize> {
    let after_prefix = match (chars.get(index), chars.get(index + 1)) {
        (Some('r'), _) => index + 1,
        (Some('b'), Some('r')) => index + 2,
        _ => return None,
    };
    if index > 0 && (chars[index - 1].is_alphanumeric() || chars[index - 1] == '_') {
        return None;
    }
    let hashes = chars[after_prefix..].iter().take_while(|&&ch| ch == '#').count();
    (chars.get(after_prefix + hashes) == Some(&'"')).then_some(hashes)
}

fn skip_raw_string(chars: &[char], start: usize, hashes: usize) -> (usize, usize) {
    let open_quote = chars[start..].iter().position(|&ch| ch == '"').map_or(chars.len(), |offset| start + offset);
    let mut position = open_quote + 1;
    let mut crossed = 0;
    while position < chars.len() {
        if chars[position] == '\n' {
            crossed += 1;
        } else if chars[position] == '"'
            && chars[position + 1..].iter().take(hashes).filter(|&&ch| ch == '#').count() == hashes
        {
            return (position + 1 + hashes, crossed);
        }
        position += 1;
    }
    (position, crossed)
}

/// `'x'`, `'\n'` and `'\u{1F30A}'` are characters; `'a` in `&'a str` is a lifetime.
fn skip_char_or_lifetime(chars: &[char], start: usize) -> usize {
    if chars.get(start + 1) == Some(&'\\') {
        let after_escape = (start + 3).min(chars.len());
        let close = chars[after_escape..].iter().position(|&ch| ch == '\'');
        return close.map_or(start + 1, |offset| after_escape + offset + 1);
    }
    if chars.get(start + 2) == Some(&'\'') { start + 3 } else { start + 1 }
}

/// A comment line's words, without its `*`, `/` (for `///`) or `!` (for `//!`) lead.
fn words_of(body: &str) -> &str {
    body.trim_start().trim_start_matches(['/', '!', '*']).trim()
}

/// How wide a comment or note line may be, by the owner's choice: past it, the line wraps.
pub const MAX_LINE_WIDTH: usize = 120;

/// The width of a line past `MAX_LINE_WIDTH` that could wrap, or `None`. A line cannot wrap where the word that
/// crosses the limit is a URL, or is the first word after the line's lead (`//`, `#`, `-`, `>`, `1.`): no break
/// before it would help. A code span or wiki link counts as one word, since a wrap never splits one.
pub fn overlong(line: &str) -> Option<usize> {
    let width = line.chars().count();
    if width <= MAX_LINE_WIDTH {
        return None;
    }
    let chars: Vec<char> = line.chars().collect();
    let mut index = 0;
    let mut content_before = false;
    while index < chars.len() {
        if chars[index].is_whitespace() {
            index += 1;
            continue;
        }
        let start = index;
        while index < chars.len() && !chars[index].is_whitespace() {
            let closer = match (chars[index], chars.get(index + 1)) {
                ('`', _) => Some("`"),
                ('[', Some('[')) => Some("]]"),
                _ => None,
            };
            index += 1;
            if let Some(closer) = closer {
                let rest: String = chars[index..].iter().collect();
                index = rest.find(closer).map_or(chars.len(), |at| index + rest[..at].chars().count() + closer.len());
            }
        }
        let word: String = chars[start..index].iter().collect();
        if index > MAX_LINE_WIDTH {
            return (content_before && !word.contains("://")).then_some(width);
        }
        let lead = word.chars().all(|ch| "/!*#->+|".contains(ch))
            || (word.ends_with(['.', ')']) && word[..word.len() - 1].chars().all(|ch| ch.is_ascii_digit()));
        content_before |= !lead;
    }
    None
}

/// The message for a line past `MAX_LINE_WIDTH`: the comments and vault checks say it the same way.
pub fn too_wide(width: usize) -> String {
    format!("a {width}-character line: wrap it at {MAX_LINE_WIDTH}")
}

/// History belongs in git and pull requests. These mark it in a comment.
fn history_marker(words: &str, vault: &[String]) -> Option<&'static str> {
    if has_date(words) {
        Some("a date")
    } else if words.to_ascii_lowercase().split(|ch: char| !ch.is_ascii_alphabetic()).any(|word| word == "previously") {
        Some("what was before (`previously`)")
    } else if has_issue_number(words) {
        Some("a pull request or issue number")
    } else if has_ticket_tag(words) {
        Some("a ticket tag")
    } else if words.contains("bible/") || names_a_note(words, vault) {
        Some("a pointer into the bible (pages move; the note links to the code, not the other way)")
    } else {
        None
    }
}

/// Markdown files named in capitals by custom, which are no notes of the bible.
const SHOUTED: [&str; 4] = ["README", "CLAUDE", "AGENTS", "LICENSE"];
/// Words that begin a sentence about a note of music or a written one, never a note of the bible's name.
const NOT_NAMES: [&str; 8] = ["A", "An", "The", "One", "Each", "Every", "This", "Its"];

/// The vault's own names, which a comment may not point at: each note's title and each folder's name.
pub fn vault_names(files: &[String]) -> Vec<String> {
    let mut names = std::collections::BTreeSet::new();
    for inside in files.iter().filter_map(|path| path.strip_prefix(super::vault::VAULT_ROOT)) {
        let mut parts: Vec<&str> = inside.split('/').collect();
        let file = parts.pop().unwrap_or_default();
        names.extend(parts.into_iter().map(str::to_owned));
        names.extend(file.strip_suffix(".md").map(str::to_owned));
    }
    names.into_iter().collect()
}

/// Whether `prose` holds one of the vault's names, as a whole word in its own case: one of several words or a
/// hyphen (`The Room`, `02-Architecture`) anywhere, any as a folder (`Templates/`). A one-word title alone is an
/// ordinary word (`Messages`), caught only as a note's name (`the Messages note`).
fn names_the_vault(prose: &str, vault: &[String]) -> bool {
    vault.iter().any(|name| {
        prose.match_indices(name.as_str()).any(|(at, _)| {
            let after = &prose[at + name.len()..];
            let whole = !prose[..at].ends_with(|ch: char| ch.is_alphanumeric() || ch == '-')
                && !after.starts_with(char::is_alphanumeric);
            whole && (name.contains([' ', '-']) || after.starts_with('/'))
        })
    })
}

/// A wiki link to a note outside inline code (a note's name starts with a capital, unlike a nested list's numbers),
/// a note's file by its name (a markdown file whose name starts with a capital, but the readme's kin), one of the
/// vault's own names, or a note named in words outside inline code (`the Sailing note`, `The Code Map note`).
fn names_a_note(words: &str, vault: &[String]) -> bool {
    let linked = words.split('`').step_by(2).any(|outside| {
        outside
            .match_indices("[[")
            .any(|(at, _)| outside[at + 2..].chars().next().is_some_and(|ch| ch.is_ascii_uppercase()))
    });
    let filed = words.match_indices(".md").any(|(at, _)| {
        let after_clear = words[at + 3..].chars().next().is_none_or(|next| !next.is_ascii_alphanumeric());
        let stem: String =
            words[..at].chars().rev().take_while(|ch| ch.is_ascii_alphanumeric() || *ch == '-').collect();
        let stem: String = stem.chars().rev().collect();
        after_clear && stem.starts_with(|ch: char| ch.is_ascii_uppercase()) && !SHOUTED.contains(&stem.as_str())
    });
    let prose: String = words.split('`').step_by(2).collect::<Vec<_>>().join(" ");
    let tokens: Vec<&str> =
        prose.split_whitespace().map(|token| token.trim_matches(|ch: char| !ch.is_alphanumeric())).collect();
    let said = tokens.iter().enumerate().any(|(at, token)| {
        let capital = |word: &&&str| word.starts_with(|ch: char| ch.is_ascii_uppercase());
        let mut named = tokens[..at].iter().rev().take_while(capital);
        *token == "note" && named.any(|word| !NOT_NAMES.contains(word))
    });
    linked || filed || said || names_the_vault(&prose, vault)
}

const MONTHS: [&str; 12] = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
];

/// A year, month and day joined by hyphens or slashes, a day and month before a year by slashes, a day, a month's
/// name and a year in either order, or a month's name in capitals and a year.
fn has_date(words: &str) -> bool {
    let bytes = words.as_bytes();
    let shapes: [&[u8]; 6] = [b"20dd-dd-dd", b"20dd/dd/dd", b"dd/dd/20dd", b"d/dd/20dd", b"dd/d/20dd", b"d/d/20dd"];
    let numbered = shapes.iter().any(|shape| {
        bytes.windows(shape.len()).enumerate().any(|(start, window)| {
            let fits = window.iter().zip(*shape).all(|(&got, &want)| match want {
                b'd' => got.is_ascii_digit(),
                other => got == other,
            });
            let clear_before = start == 0 || !bytes[start - 1].is_ascii_digit();
            let clear_after = bytes.get(start + shape.len()).is_none_or(|next| !next.is_ascii_digit());
            fits && clear_before && clear_after
        })
    });
    let tokens: Vec<&str> =
        words.split(|ch: char| !ch.is_ascii_alphanumeric()).filter(|token| !token.is_empty()).collect();
    let is_day = |token: &str| token.len() <= 2 && token.chars().all(|ch| ch.is_ascii_digit());
    let is_month = |token: &str| {
        let named = token.to_ascii_lowercase();
        MONTHS.iter().any(|full| named == *full || named == full[..3])
    };
    let is_year =
        |token: &str| token.len() == 4 && token.starts_with("20") && token.chars().all(|ch| ch.is_ascii_digit());
    let named = tokens.windows(3).any(|three| {
        is_year(three[2]) && ((is_day(three[0]) && is_month(three[1])) || (is_month(three[0]) && is_day(three[1])))
    });
    let month_year = tokens
        .windows(2)
        .any(|two| two[0].starts_with(|ch: char| ch.is_ascii_uppercase()) && is_month(two[0]) && is_year(two[1]));
    numbered || named || month_year
}

/// Words before "issue" that make it a verb (`may issue 64 draws`), never a numbered issue.
const ISSUE_AS_VERB: [&str; 10] = ["to", "may", "might", "can", "could", "will", "would", "shall", "should", "must"];

/// A number after `#` (not a colour's six or eight hex digits, or three or four with a letter), after "PR" in any case
/// as a word or joined to it, after "pull request" or the noun "issue", or after `/pull/` or `/issues/` in a URL: a
/// pull request's or an issue's.
fn has_issue_number(words: &str) -> bool {
    let bytes = words.as_bytes();
    let marked = bytes.iter().enumerate().any(|(at, &byte)| {
        let clear_before = at == 0 || !bytes[at - 1].is_ascii_digit();
        let digits = bytes[at + 1..].iter().take_while(|next| next.is_ascii_digit()).count();
        let hex = bytes[at + 1..].iter().take_while(|next| next.is_ascii_hexdigit()).count();
        let colour = matches!(hex, 6 | 8) || (matches!(hex, 3 | 4) && hex > digits);
        byte == b'#' && clear_before && digits >= 2 && !colour
    });
    let tokens: Vec<&str> =
        words.split(|ch: char| !ch.is_ascii_alphanumeric()).filter(|token| !token.is_empty()).collect();
    let is_number = |token: &str| token.len() >= 2 && token.chars().all(|ch| ch.is_ascii_digit());
    let named = tokens.windows(2).any(|two| two[0].eq_ignore_ascii_case("PR") && is_number(two[1]));
    let joined = tokens
        .iter()
        .any(|token| token.get(..2).is_some_and(|lead| lead.eq_ignore_ascii_case("PR")) && is_number(&token[2..]));
    let spelled = tokens.windows(3).any(|three| {
        three[0].eq_ignore_ascii_case("pull") && three[1].eq_ignore_ascii_case("request") && is_number(three[2])
    });
    let issue = tokens.iter().enumerate().any(|(at, token)| {
        let verb = at > 0 && ISSUE_AS_VERB.contains(&tokens[at - 1].to_ascii_lowercase().as_str());
        token.eq_ignore_ascii_case("issue") && !verb && tokens.get(at + 1).is_some_and(|next| is_number(next))
    });
    let linked = words.split_whitespace().filter(|word| word.contains("://")).any(|url| {
        ["/pull/", "/issues/"].iter().any(|folder| {
            url.match_indices(folder)
                .any(|(at, _)| url[at + folder.len()..].starts_with(|ch: char| ch.is_ascii_digit()))
        })
    });
    marked || named || joined || spelled || issue || linked
}

/// Standards named the way a ticket is, by capital letters, a hyphen and a number.
const STANDARDS: [&str; 8] = ["UTF", "SHA", "ISO", "RFC", "CRC", "AES", "HTTP", "TLS"];

/// Capital words joined by a hyphen, the first possibly numbered, or a capital word and a number joined by one, save
/// a standard's name.
fn has_ticket_tag(words: &str) -> bool {
    words.split(|ch: char| !(ch.is_ascii_alphanumeric() || ch == '-')).any(|token| {
        let mut parts = token.split('-');
        let (Some(first), Some(second)) = (parts.next(), parts.next()) else { return false };
        let letters = first.chars().take_while(char::is_ascii_uppercase).count();
        let first_ok = letters >= 2 && first.chars().skip(letters).all(|ch| ch.is_ascii_digit());
        let words_joined = second.len() >= 2
            && second.chars().take(2).all(|ch| ch.is_ascii_uppercase())
            && second.chars().all(|ch| ch.is_ascii_uppercase() || ch.is_ascii_digit());
        let numbered =
            !second.is_empty() && second.chars().all(|ch| ch.is_ascii_digit()) && !STANDARDS.contains(&first);
        first_ok && (words_joined || numbered)
    })
}

/// Each comment's lines, width and history, `vault` holding the vault's own names (`vault_names`).
pub fn check(sources: &[(String, String)], vault: &[String]) -> Vec<Problem> {
    let mut problems = Vec::new();
    for (path, text) in sources {
        let comments = if path.ends_with(".py") {
            python_comments(text)
        } else if is_script(path) || path.ends_with(".json") || path.ends_with(".jsonc") {
            script_comments(text)
        } else if is_page(path) {
            page_comments(text)
        } else if path.ends_with(".sql") {
            marked_comments(text, "--", false)
        } else if [".sh", ".toml", ".yml", ".yaml"].iter().any(|ending| path.ends_with(ending)) {
            marked_comments(text, "#", true)
        } else {
            rust_comments(text)
        };
        let source_lines: Vec<&str> = text.lines().collect();
        for comment in comments {
            let mut in_example = false;
            let mut counted = 0;
            let mut example_lines = 0;
            for (line, body) in &comment.lines {
                let words = words_of(body);
                if let Some(marker) = history_marker(words, vault) {
                    let message = format!("this comment holds {marker}: history lives in git and the pull request");
                    problems.push(Problem::new("comments", path, Some(*line), message));
                }
                if words.starts_with("```") {
                    in_example = !in_example;
                    example_lines = 0;
                } else if in_example && !words.is_empty() {
                    example_lines += 1;
                } else if !words.is_empty() {
                    counted += 1;
                }
                if let Some(width) = overlong(source_lines[line - 1]).filter(|_| !in_example) {
                    problems.push(Problem::new("comments", path, Some(*line), too_wide(width)));
                }
            }
            // A fence never closed is no example: its lines count like any other.
            if in_example {
                counted += example_lines;
            }
            if counted > MAX_COMMENT_LINES {
                let first = comment.lines.first().map(|(line, _)| *line);
                let message = format!(
                    "a {counted}-line comment: say why in {MAX_COMMENT_LINES} or fewer; how it works goes in the bible"
                );
                problems.push(Problem::new("comments", path, first, message));
            }
        }
    }
    problems
}

#[cfg(test)]
#[path = "comments_tests.rs"]
mod tests;
