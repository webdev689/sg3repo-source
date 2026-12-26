/// The vault's own names, which a comment may not point at, in order: each note's title and each folder's name.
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
pub fn names_the_vault(prose: &str, vault: &[String]) -> bool {
    let mut before = ' ';
    prose.char_indices().any(|(at, ch)| {
        let inside_a_word = before.is_alphanumeric() || before == '-';
        before = ch;
        // The names are in order, so those that begin with this letter stand together: no other is looked at.
        let (letter, rest) = (&prose[at..at + ch.len_utf8()], &prose[at..]);
        let first = if inside_a_word { vault.len() } else { vault.partition_point(|name| name.as_str() < letter) };
        vault[first..].iter().take_while(|name| name.starts_with(letter)).any(|name| {
            rest.strip_prefix(name.as_str()).is_some_and(|after| {
                !after.starts_with(char::is_alphanumeric) && (name.contains([' ', '-']) || after.starts_with('/'))
            })
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_vaults_names_are_its_notes_titles_and_its_folders() {
        let files =
            ["bible/02-Architecture/The Room.md", "bible/Home.md", "bible/07-Open/Rules.base", "client/src/a.ts"];
        assert_eq!(vault_names(&files.map(str::to_owned)), ["02-Architecture", "07-Open", "Home", "The Room"]);
    }
}
