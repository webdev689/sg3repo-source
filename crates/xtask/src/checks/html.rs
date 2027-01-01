//! The game draws its interface on its canvas: a page holds one canvas and the module that draws on it, no
//! stylesheet stands in the client or is imported by its code, and no script builds, styles or writes into the
//! page's elements. Only the page's bridge (`BRIDGE`) may use what the scripts are refused, each for the little it
//! must do on the page.

use super::layers::{imports_of, resolve, script_stem};
use super::{Problem, SCRIPT_EXTENSIONS, is_script};
use std::collections::BTreeSet;

/// The page's files that may use what other scripts are refused, each listed with what it must do on the page that
/// the canvas cannot.
const BRIDGE: &[&str] = &[
    // The line of words that says why the game stopped, which no canvas shows once nothing draws on it, and the one
    // region a screen reader hears.
    "client/src/page/notice.ts",
    // Native visibility changes share Web Animations, with outgoing controls inert and isolated from focus.
    "client/src/page/pageMotion.ts",
    // The performance readout `?perf` asks for, written on the page so it costs the game's drawing nothing.
    "client/src/page/perfReadout.ts",
    // The opening, played as ChatGPT's player for it was built: a film only the page's video can decode, under
    // controls a keyboard and a screen reader reach, before the game's thread starts.
    "client/src/page/opening.ts",
    "client/src/page/openingFilm.ts",
    "client/src/page/openingLook.ts",
    // How much of that film the browser has in hand, which only its video tells.
    "client/src/page/besideFilm.ts",
    // The Hollow Orbit's menus, as ChatGPT built them: forms, sliders and tabs a keyboard, a pad and a screen reader
    // work, over a stage that holds the canvas, kept in their own markup and style.
    "client/src/page/menu.ts",
    "client/src/page/menuForms.ts",
    "client/src/page/menuStage.ts",
    // Court and vessel terminals share native dialog focus, live mail announcements and a scrollable reader.
    "client/src/page/solRelay.ts",
    "client/src/page/relayReader.ts",
    "client/src/page/registryForm.ts",
    "client/src/page/operationsDesk.ts",
    "client/src/page/menuAccount.ts",
    "client/src/page/menuOutcome.ts",
    "client/src/page/menuConfirm.ts",
    // The selected piece uses the browser video decoder and native modal focus in the Operations desk.
    "client/src/page/ordnanceFilm.ts",
    // Chat needs native text composition, keyboard focus, the phone keyboard viewport and screen reader output.
    "client/src/page/chatPanel.ts",
    // The shared, focus-trapped inspection dialogs and the faction menu that hosts the same Starfarer ID
    // while the city continues drawing. Both need native focus, keyboard navigation and screen reader output.
    "client/src/page/inspect.ts",
    "client/src/page/envoyScreen.ts",
    // Shared Unionmaster dialog, mobile text composition, keyboard focus and screen-reader order confirmations.
    "client/src/page/unionScreen.ts",
    // The same envoy dialog's trading controls, native focus, scroll position and accessible item announcements.
    "client/src/page/marketCounter.ts",
    // The Titles card is one of those dialogs: its seals and pages turn under the same keys, pad and screen reader.
    "client/src/page/titlesCard.ts",
    // The titles' seals in it are pixel art, drawn once each and shown in its canvas elements by `evenPixels.ts`.
    "client/src/page/sealShield.ts",
    // The vessel's crew console, open on that same menu: its rows of Starfarers and weapons, and the press that equips.
    "client/src/page/consoleDesk.ts",
    // Native dialog, focus and drag events for the console’s modular weapon inspection and storage grids.
    "client/src/page/workshopDesk.ts",
    // The storage dialog shares native focus, pointer capture and live status text between the ship and field.
    "client/src/page/cargoDesk.ts",
    "client/src/page/cargoScreens.ts",
    // Blit the menu's actor portraits into their canvas elements at integral pixel scale.
    "client/src/page/evenPixels.ts",
    "client/src/page/armoryPanel.ts",
    // A transmat pad's briefing: the landing map a pointer, keys or a stick work, the orders beside it and the squad.
    "client/src/page/briefingScreen.ts",
    "client/src/page/briefingFocus.ts",
    "client/src/page/briefingPictures.ts",
    "client/src/page/menuKeys.ts",
    "client/src/page/menuLook.ts",
    // The title's commander screen: slots and presses a keyboard, a pad and a screen reader work, in the menus' panel.
    "client/src/page/commanderScreen.ts",
    // Settings' App part, in the desktop app alone: the graphics API's choice and the update's presses.
    "client/src/page/menuDesktop.ts",
    // Settings' Account section: the password's fields and the presses of the player's own account.
    "client/src/page/accountPart.ts",
    // The Hollow Orbit's title film, a video only the page can play, whose pictures the game draws.
    "client/src/page/film.ts",
];

/// What builds, styles or writes into a page's elements, and what each is called in a problem. A line is read
/// `normalized`, so `document['createElement'] ('div')` is read as `document.createElement('div')`, and a word that
/// ends in a letter is read whole, so `new Image` is refused but `new ImageData` is not, and `.style` is refused
/// wherever it is read, as a style taken into a name is set through it.
const REFUSED: [(&str, &str); 66] = [
    ("createElement", "makes an element"),
    ("createElementNS", "makes an element"),
    ("createTextNode", "makes an element"),
    ("createContextualFragment", "makes an element"),
    ("new Image", "makes an element"),
    ("new Option", "makes an element"),
    ("new Audio", "makes an element"),
    ("new DocumentFragment", "makes an element"),
    ("new Text", "makes an element"),
    ("importNode", "makes an element"),
    ("cloneNode", "makes an element"),
    ("attachShadow", "makes an element"),
    ("customElements", "makes an element"),
    ("appendChild", "puts an element into the page"),
    ("insertBefore", "puts an element into the page"),
    ("moveBefore", "puts an element into the page"),
    ("insertAdjacentElement", "puts an element into the page"),
    ("insertNode", "puts an element into the page"),
    ("insertAdjacentHTML", "writes HTML"),
    ("insertAdjacentText", "writes words into the page"),
    ("replaceChild", "puts an element into the page"),
    ("replaceChildren", "puts an element into the page"),
    ("replaceWith", "puts an element into the page"),
    ("innerHTML", "writes HTML"),
    ("outerHTML", "writes HTML"),
    ("setHTML", "writes HTML"),
    ("setHTMLUnsafe", "writes HTML"),
    ("DOMParser", "writes HTML"),
    ("document.write", "writes HTML"),
    ("document.writeln", "writes HTML"),
    (".textContent", "writes words into the page"),
    ("'textContent'", "writes words into the page"),
    ("\"textContent\"", "writes words into the page"),
    ("textContent:", "writes words into the page"),
    ("{ textContent", "writes words into the page"),
    ("textContent }", "writes words into the page"),
    ("innerText", "writes words into the page"),
    ("outerText", "writes words into the page"),
    ("nodeValue", "writes words into the page"),
    ("alert(", "writes words into the page"),
    ("confirm(", "writes words into the page"),
    ("prompt(", "writes words into the page"),
    ("setAttribute", "styles an element"),
    ("setAttributeNS", "styles an element"),
    ("setAttributeNode", "styles an element"),
    ("setAttributeNodeNS", "styles an element"),
    ("toggleAttribute", "styles an element"),
    ("removeAttribute", "styles an element"),
    ("createAttribute", "styles an element"),
    ("createAttributeNS", "styles an element"),
    (".classList", "styles an element"),
    (".className", "styles an element"),
    ("'className'", "styles an element"),
    ("\"className\"", "styles an element"),
    ("'classList'", "styles an element"),
    (".style", "styles an element"),
    (".dataset", "styles an element"),
    (".attributes", "styles an element"),
    (".animate(", "styles an element"),
    ("cssText", "styles an element"),
    ("setProperty", "styles an element"),
    ("attributeStyleMap", "styles an element"),
    ("adoptedStyleSheets", "wears a stylesheet"),
    ("styleSheets", "wears a stylesheet"),
    ("CSSStyleSheet", "wears a stylesheet"),
    ("insertRule", "wears a stylesheet"),
];

/// What a stylesheet's file name ends with, in any case: plain CSS and the languages written into it.
const STYLESHEETS: [&str; 9] = [".css", ".scss", ".sass", ".less", ".styl", ".stylus", ".pcss", ".postcss", ".sss"];

/// The tags a page may hold: its head's, the canvas and the script.
const PAGE_TAGS: [&str; 10] =
    ["!doctype", "html", "head", "meta", "title", "link", "style", "body", "canvas", "script"];

/// Whether a script's `src` is a module's file in the client, read by the html check: a path, never another site's
/// address or a script written into a `data:` one.
fn from_its_file(source: &str) -> bool {
    let path = source.split(['?', '#']).next().unwrap_or("").to_ascii_lowercase();
    !path.contains(':') && !path.starts_with("//") && [".ts", ".js", ".mjs"].iter().any(|ending| path.ends_with(ending))
}

fn in_client(path: &str) -> bool {
    path.starts_with("client/")
}

/// A page in the client, by its name's ending in any case.
pub fn is_page(path: &str) -> bool {
    let lower = path.to_ascii_lowercase();
    in_client(path) && [".html", ".htm", ".xhtml"].iter().any(|ending| lower.ends_with(ending))
}

fn is_stylesheet(path: &str) -> bool {
    let lower = path.to_ascii_lowercase();
    STYLESHEETS.iter().any(|ending| lower.ends_with(ending))
}

/// Whether `specifier` brings in a stylesheet, whatever its query.
fn wears_stylesheet(specifier: &str) -> bool {
    is_stylesheet(specifier.split(['?', '#']).next().unwrap_or(specifier))
}

fn stem(path: &str) -> &str {
    path.rsplit_once('.').map_or(path, |(stem, _)| stem)
}

/// A test, or an aid made for tests (`...ForTests.ts`).
fn test_side(path: &str) -> bool {
    stem(path).ends_with(".test") || stem(path).ends_with("ForTests")
}

/// The source `specifier` names from `from`, if it is one of `paths`, with or without its extension, in either
/// language's spelling (`./aid.js` is `./aid.ts`).
fn imported<'a>(from: &str, specifier: &str, paths: &BTreeSet<&'a str>) -> Option<&'a str> {
    let target = resolve(from, specifier.split(['?', '#']).next().unwrap_or(specifier));
    let found = paths.get(target.as_str());
    let stem = script_stem(&target);
    found
        .or_else(|| SCRIPT_EXTENSIONS.iter().find_map(|ending| paths.get(format!("{target}{ending}").as_str())))
        .or_else(|| SCRIPT_EXTENSIONS.iter().find_map(|ending| paths.get(format!("{stem}{ending}").as_str())))
        .copied()
}

/// The tests and the aids for them that the game never runs: those that nothing but tests and their aids reach.
fn for_tests(scripts: &[&(String, String)]) -> BTreeSet<String> {
    let paths: BTreeSet<&str> = scripts.iter().map(|(path, _)| path.as_str()).collect();
    let mut edges = Vec::new();
    for (path, text) in scripts {
        for (specifier, _) in imports_of(text).into_iter().filter(|(specifier, _)| specifier.starts_with('.')) {
            edges.extend(imported(path, &specifier, &paths).map(|target| (path.as_str(), target)));
        }
    }
    let mut run: BTreeSet<&str> = paths.iter().copied().filter(|path| !test_side(path)).collect();
    while let Some(reached) = edges.iter().find(|(from, to)| run.contains(from) && !run.contains(to)).map(|(_, to)| *to)
    {
        run.insert(reached);
    }
    paths.iter().filter(|path| !run.contains(*path)).map(|path| (*path).to_owned()).collect()
}

/// A line as the refused words are looked for in it: whitespace run together, none before a bracket or round a dot,
/// strings joined where `+` joins them, and a member named in a string (`['x']`) read as `.x`.
pub fn normalized(line: &str) -> String {
    let mut text = line.split_whitespace().collect::<Vec<_>>().join(" ");
    for (spaced, joined) in [(" (", "("), (" [", "["), ("[ ", "["), (" ]", "]"), (" .", "."), (". ", "."), (" + ", "+")]
    {
        text = text.replace(spaced, joined);
    }
    for quote in ['\'', '"', '`'] {
        text = text.replace(&format!("{quote}+{quote}"), "");
    }
    let mut read = String::with_capacity(text.len());
    let mut rest = text.as_str();
    while let Some(at) = rest.find('[') {
        read.push_str(&rest[..at]);
        let inner = &rest[at + 1..];
        let quote = inner.chars().next().filter(|ch| matches!(ch, '\'' | '"' | '`'));
        let name = quote.and_then(|quote| inner[1..].split_once(quote)).map(|(name, _)| name);
        match name.filter(|name| !name.is_empty() && name.chars().all(|ch| ch.is_ascii_alphanumeric() || ch == '_')) {
            Some(name) if inner[name.len() + 2..].starts_with(']') => {
                read.push('.');
                read.push_str(name);
                rest = &inner[name.len() + 3..];
            }
            _ => {
                read.push('[');
                rest = inner;
            }
        }
    }
    read.push_str(rest);
    read
}

/// An element type named in a script: `HTML...Element`, but for the canvas the game draws on.
fn element_type(line: &str) -> Option<&str> {
    let mut rest = line;
    while let Some(at) = rest.find("HTML") {
        let word: String =
            rest[at..].chars().take_while(|letter| letter.is_ascii_alphanumeric() || *letter == '_').collect();
        if word.len() > "HTMLElement".len() - 1 && word.ends_with("Element") && word != "HTMLCanvasElement" {
            return Some(&rest[at..at + word.len()]);
        }
        rest = &rest[at + word.len().max(4)..];
    }
    None
}

fn is_name(letter: char) -> bool {
    letter.is_ascii_alphanumeric() || letter == '_' || letter == '$'
}

/// Whether `line` holds `word`, read whole where it ends in a letter.
fn holds(line: &str, word: &str) -> bool {
    let whole = word.ends_with(is_name);
    line.match_indices(word).any(|(at, _)| !whole || !line[at + word.len()..].starts_with(is_name))
}

/// Whether `line` sets `field` (`.title`, `.hidden`) on anything but `this`: `x.title = ...`, or `+=` and the like.
/// `this` is never an element here, as a class of one names an element's type, which is refused.
fn sets(line: &str, field: &str) -> bool {
    line.match_indices(field).any(|(at, word)| {
        let after = line[at + word.len()..].trim_start().trim_start_matches(['+', '?', '|', '&']);
        let own = line[..at].strip_suffix("this").is_some_and(|before| !before.ends_with(is_name));
        after.starts_with('=') && !after.starts_with("==") && !own
    })
}

/// Whether `line` names an `aria…` property, what a screen reader hears of an element: `ariaLabel`, `ariaHidden`.
fn names_aria(line: &str) -> bool {
    line.match_indices("aria").any(|(at, word)| {
        !line[..at].ends_with(is_name) && line[at + word.len()..].starts_with(|ch: char| ch.is_ascii_uppercase())
    })
}

/// What writes into an element through it, so a script may not take it out of one: `const { style } = canvas`.
const WRITE_TARGETS: [&str; 4] = ["style", "classList", "dataset", "attributes"];

/// Whether `line` takes one of `WRITE_TARGETS` out of an object by destructuring it, renamed or not.
fn destructures(line: &str) -> bool {
    line.match_indices('}').any(|(at, _)| {
        let after = line[at + 1..].trim_start();
        let assigned = after.starts_with('=') && !after.starts_with("==") && !after.starts_with("=>");
        let inside = &line[line[..at].rfind('{').map_or(0, |open| open + 1)..at];
        let keys = inside.split(',').map(|part| part.split(':').next().unwrap_or_default().trim());
        assigned && keys.map(|key| key.trim_matches(['\'', '"'])).any(|key| WRITE_TARGETS.contains(&key))
    })
}

/// The client's layers that run off the page's thread, on the game's or a room's, where there is no page: an object
/// their scripts write into is none of its elements.
const OFF_THE_PAGE: [&str; 6] = ["game", "gpu", "mission", "net", "rules", "room"];

/// Whether a script runs on the page's thread, where the elements are: the page's layer, the shared `platform`, and
/// any client script outside the layers.
fn on_the_page(path: &str) -> bool {
    let layer = path.strip_prefix("client/src/").and_then(|inside| inside.split_once('/')).map(|(layer, _)| layer);
    !layer.is_some_and(|layer| OFF_THE_PAGE.contains(&layer))
}

/// Whether `line` writes with `Object.assign` into anything but an object it makes there: `{}`, `[]` or `new`.
fn assigns_into_another(line: &str) -> bool {
    line.match_indices("Object.assign(").any(|(at, call)| {
        let target = line[at + call.len()..].trim_start();
        !(target.starts_with(['{', '[']) || target.starts_with("new "))
    })
}

/// Whether `text` gives the name `receiver` only what `new` makes: it is assigned, each time as a whole name, and
/// each time with `new` (a list of the game's own, a `URLSearchParams`, a `FormData`).
fn made_only_with_new(receiver: &str, text: &str) -> bool {
    let assigned = format!("{receiver} = ");
    let mut made = false;
    for (at, _) in text.match_indices(&assigned) {
        if text[..at].ends_with(is_name) {
            continue;
        }
        if !text[at + assigned.len()..].starts_with("new ") {
            return false;
        }
        made = true;
    }
    made
}

/// The game's own types whose methods share a name with an element's (the clock's `after`).
const OWN_TYPES: [&str; 1] = ["Clock"];

/// Whether `text` declares the name `receiver` with one of `OWN_TYPES`, each a whole name: `clock: Clock`.
fn declared_own(receiver: &str, text: &str) -> bool {
    OWN_TYPES.iter().any(|own| {
        let declared = format!("{receiver}: {own}");
        text.match_indices(&declared)
            .any(|(at, _)| !text[..at].ends_with(is_name) && !text[at + declared.len()..].starts_with(is_name))
    })
}

/// Whether `line` calls `.append(`, `.prepend(`, `.after(` or `.before(` on what may be an element: anything but a
/// name `text` gives only what `new` makes or declares with one of the game's own types, a URL's `searchParams` or a
/// request's `headers`.
fn appends_to_page(line: &str, text: &str) -> bool {
    [".append(", ".prepend(", ".after(", ".before("].iter().any(|call| {
        line.match_indices(call).any(|(at, _)| {
            let before = &line[..at];
            let receiver = &before[before.trim_end_matches(is_name).len()..];
            let named = !receiver.is_empty() && receiver != "this";
            let made = named && (made_only_with_new(receiver, text) || declared_own(receiver, text));
            !made && !["searchParams", "headers"].contains(&receiver)
        })
    })
}

/// The writes into the page that no refused word names, by what each does: these refuse their plain spellings.
/// `Object.assign`, which can write into any object, is read only on the page's thread.
fn other_write(line: &str, text: &str, on_page: bool) -> Option<&'static str> {
    if sets(line, ".title") {
        Some("writes words into the page")
    } else if names_aria(line) {
        Some("writes what a screen reader hears")
    } else if sets(line, ".hidden") || destructures(line) {
        Some("styles an element")
    } else if line.contains(".prototype.") && [".call(", ".apply(", ".bind("].iter().any(|call| line.contains(call)) {
        Some("calls a prototype's method on another object")
    } else if on_page && assigns_into_another(line) {
        Some("writes into what may be an element")
    } else if appends_to_page(line, text) {
        Some("puts an element into the page")
    } else {
        None
    }
}

/// Every script in the client but the bridge and the tests the game never runs, read for what builds HTML.
pub fn check_scripts(sources: &[(String, String)]) -> Vec<Problem> {
    scripts_against(BRIDGE, sources)
}

/// The scripts check over a given bridge, each of whose files must exist, so the list never holds a file now gone.
fn scripts_against(bridge: &[&str], sources: &[(String, String)]) -> Vec<Problem> {
    let scripts: Vec<&(String, String)> =
        sources.iter().filter(|(path, _)| in_client(path) && is_script(path)).collect();
    let mut problems: Vec<Problem> = bridge
        .iter()
        .filter(|file| !scripts.iter().any(|(path, _)| path == *file))
        .map(|file| Problem::new("html", file, None, "on the page's bridge (BRIDGE), but no such script: take it off"))
        .collect();
    let tests = for_tests(&scripts);
    for (path, text) in scripts {
        if tests.contains(path) || bridge.contains(&path.as_str()) {
            continue;
        }
        let said = |line: usize, what: &str| {
            let fix = "draw it on the canvas, or make the page's bridge file for it (BRIDGE)";
            Problem::new("html", path, Some(line), format!("{what}: {fix}"))
        };
        for (index, raw) in text.lines().enumerate() {
            let line = normalized(raw);
            let refused = REFUSED.iter().find(|(word, _)| holds(&line, word)).map(|(_, what)| *what);
            if let Some(what) = refused.or_else(|| other_write(&line, text, on_the_page(path))) {
                problems.push(said(index + 1, what));
            } else if let Some(name) = element_type(&line) {
                problems.push(said(index + 1, &format!("names {name}, a page's element")));
            }
        }
        for (specifier, line) in imports_of(text) {
            if wears_stylesheet(&specifier) {
                problems.push(said(line, "wears a stylesheet"));
            }
        }
    }
    problems
}

/// A tag's attributes, each name lowercased, with its value unquoted (empty where it has none).
fn attributes(tag: &str) -> Vec<(String, String)> {
    let mut found = Vec::new();
    let mut rest = tag.trim_start_matches(|ch: char| !ch.is_whitespace() && ch != '/');
    loop {
        rest = rest.trim_start_matches(|ch: char| ch.is_whitespace() || ch == '/');
        let end = rest.find(|ch: char| ch.is_whitespace() || ch == '=' || ch == '/').unwrap_or(rest.len());
        if end == 0 {
            return found;
        }
        let name = rest[..end].to_ascii_lowercase();
        rest = rest[end..].trim_start();
        let mut value = String::new();
        if let Some(after) = rest.strip_prefix('=').map(str::trim_start) {
            let (taken, left) = match after.chars().next().filter(|ch| matches!(ch, '"' | '\'')) {
                Some(quote) => after[1..].split_once(quote).unwrap_or((&after[1..], "")),
                None => after.split_at(after.find(char::is_whitespace).unwrap_or(after.len())),
            };
            value = taken.to_owned();
            rest = left;
        }
        found.push((name, value));
    }
}

/// The selectors a page's style sets beyond the page itself (`html`, `body`, `:root`) and its canvas (`#id`); a
/// rule that is no plain selector, an `@import` or `@media`, is one too.
fn styled_beyond(css: &str, canvas: &str) -> Vec<String> {
    let mut text = css.to_owned();
    while let Some(start) = text.find("/*") {
        let end = text[start..].find("*/").map_or(text.len(), |at| start + at + 2);
        text.replace_range(start..end, "");
    }
    // CSS passes the comment marks HTML keeps from old browsers by.
    let text = text.replace("<!--", "").replace("-->", "");
    let own = format!("#{canvas}");
    // A rule nested in another's (`body { &::before { ... } }`) styles what its own selector names.
    let nested = text.split('}').filter_map(|rule| {
        let (selectors, inside) = rule.split_once('{')?;
        let (nested, _) = inside.rsplit_once('{')?;
        Some(format!("{} {{ {} }}", selectors.trim(), nested.trim()))
    });
    let nested: Vec<String> = nested.collect();
    text.split('}')
        .flat_map(|rule| rule.split_once('{').map_or(rule, |(selectors, _)| selectors).split(','))
        .map(str::trim)
        .filter(|selector| {
            !selector.is_empty()
                && !["html", "body", ":root"].contains(&selector.to_ascii_lowercase().as_str())
                && (canvas.is_empty() || *selector != own)
        })
        .map(str::to_owned)
        .chain(nested)
        .collect()
}

/// What is wrong with a page: it holds one canvas and the module that draws on it, words only in its title, and a
/// style only for itself and its canvas.
fn page_problems(html: &str) -> Vec<String> {
    let mut problems = Vec::new();
    let mut canvases: Vec<String> = Vec::new();
    let mut scripts = 0;
    let mut css = String::new();
    let mut inside = String::new();
    let mut rest = html;
    while !rest.is_empty() {
        // A title, style or script holds text to its own end tag, a `<` or a comment's mark within it its text too.
        let raw = matches!(inside.as_str(), "title" | "style" | "script");
        let ends = format!("</{inside}");
        let open = if raw { rest.to_ascii_lowercase().find(&ends) } else { rest.find('<') }.unwrap_or(rest.len());
        let words = rest[..open].trim();
        match inside.as_str() {
            "title" => {}
            "style" => css.push_str(&rest[..open]),
            "script" if !words.is_empty() => {
                problems.push("a script written in the page: load a module from its file".to_owned())
            }
            _ if !words.is_empty() => problems.push(format!("words written in the page (\"{words}\"): draw them")),
            _ => {}
        }
        rest = &rest[open..];
        if let Some(comment) = rest.strip_prefix("<!--") {
            // A browser also ends a comment at once on `<!-->` or `<!--->`, and on `--!>`.
            let ends = [comment.strip_prefix('>'), comment.strip_prefix("->")].into_iter().flatten().next();
            rest = ends.unwrap_or_else(|| {
                let closes = [comment.find("-->").map(|at| at + 3), comment.find("--!>").map(|at| at + 4)];
                closes.into_iter().flatten().min().map_or("", |at| &comment[at..])
            });
            continue;
        }
        let Some((tag, after)) = rest.get(1..).and_then(|tag| tag.split_once('>')) else { break };
        rest = after;
        let name = tag.split(|ch: char| ch.is_whitespace() || ch == '/').find(|part| !part.is_empty()).unwrap_or("");
        let name = name.to_ascii_lowercase();
        if tag.starts_with('/') {
            inside.clear();
            continue;
        }
        if !PAGE_TAGS.contains(&name.as_str()) {
            problems.push(format!("holds a <{name}>: a page is one canvas and its script"));
        }
        let attributes = attributes(tag);
        let value = |wanted: &str| attributes.iter().find(|(name, _)| name == wanted).map(|(_, value)| value.as_str());
        for (attribute, said) in &attributes {
            let said = said.to_ascii_lowercase();
            if attribute.starts_with("on") {
                problems.push(format!("<{name} {attribute}=...>: a script written in the page"));
            } else if attribute == "style" {
                problems.push(format!("<{name} style=...>: styles an element"));
            } else if said.contains("stylesheet") || (attribute == "as" && said == "style") {
                problems.push(format!("<{name} {attribute}={said}>: links a stylesheet"));
            } else if attribute == "href" && wears_stylesheet(&said) {
                problems.push(format!("<{name} href={said}>: links a stylesheet"));
            }
        }
        scripts += usize::from(name == "script");
        match name.as_str() {
            "canvas" => canvases.push(value("id").unwrap_or_default().to_owned()),
            "script"
                if value("type").map(str::to_ascii_lowercase).as_deref() != Some("module")
                    || !value("src").is_some_and(from_its_file) =>
            {
                problems
                    .push("a script that is not a module from its file: <script type=\"module\" src=...>".to_owned());
            }
            _ => {}
        }
        if matches!(name.as_str(), "title" | "style" | "script") {
            inside = name;
        }
    }
    if canvases.len() != 1 {
        problems.push(format!("holds {} canvases: the game draws on one", canvases.len()));
    }
    if scripts != 1 {
        problems.push(format!("holds {scripts} scripts: the page starts from one module"));
    }
    let canvas = canvases.first().map_or("", String::as_str);
    for selector in styled_beyond(&css, canvas) {
        problems.push(format!("its style sets {selector}: only the page and its canvas may be styled"));
    }
    problems
}

/// Every page and stylesheet in the client: a page is its canvas and its script, and no stylesheet stands in the
/// client. `sources` may hold other files; only the pages are read.
pub fn check_pages(sources: &[(String, String)], files: &[String]) -> Vec<Problem> {
    let mut problems: Vec<Problem> = files
        .iter()
        .filter(|path| in_client(path) && is_stylesheet(path))
        .map(|path| Problem::new("html", path, None, "a stylesheet: the game draws its interface, so nothing wears it"))
        .collect();
    for (path, html) in sources.iter().filter(|(path, _)| is_page(path)) {
        problems.extend(page_problems(html).into_iter().map(|message| Problem::new("html", path, None, message)));
    }
    problems
}

#[cfg(test)]
#[path = "html_tests.rs"]
mod tests;
