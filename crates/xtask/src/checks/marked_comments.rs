use super::comments::Comment;

/// The comments of a file whose comments run from `mark` to the line's end, outside quotes: `#` in a shell script,
/// TOML or YAML, `--` in SQL. With `word_start`, a mark counts only where a word starts, as `$#` is no comment in a
/// shell's line. Consecutive lines that are only a comment form one.
/// shortcut: SQL's `/* */` and TOML's and YAML's strings over several lines are not read; read them once one is used.
pub fn marked_comments(text: &str, mark: &str, word_start: bool) -> Vec<Comment> {
    let mut comments: Vec<Comment> = Vec::new();
    let mut last_standalone: Option<usize> = None;
    for (index, line) in text.lines().enumerate() {
        let Some(at) = mark_at(line, mark, word_start) else { continue };
        let number = index + 1;
        let standalone = line[..at].trim().is_empty();
        let body = (number, line[at + mark.len()..].to_owned());
        match comments.last_mut() {
            Some(comment) if standalone && last_standalone == Some(number - 1) => comment.lines.push(body),
            _ => comments.push(Comment { lines: vec![body] }),
        }
        last_standalone = standalone.then_some(number);
    }
    comments
}

/// Where a line's comment `mark` stands outside its `'` or `"` quotes, the second taking `\` escapes.
fn mark_at(line: &str, mark: &str, word_start: bool) -> Option<usize> {
    let mut quote: Option<char> = None;
    let mut escaped = false;
    for (at, ch) in line.char_indices() {
        match quote {
            Some(_) if escaped => escaped = false,
            Some('"') if ch == '\\' => escaped = true,
            Some(open) if ch == open => quote = None,
            Some(_) => {}
            None if ch == '"' || ch == '\'' => quote = Some(ch),
            None if line[at..].starts_with(mark)
                && (!word_start || at == 0 || line[..at].ends_with(char::is_whitespace)) =>
            {
                return Some(at);
            }
            None => {}
        }
    }
    None
}
