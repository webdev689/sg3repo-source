use super::html::normalized;
use super::{Problem, SCRIPT_EXTENSIONS, is_script};

/// A part of the client and the parts it may import. Every folder directly under `client/src` is one, and every
/// client script sits in one: nothing stands beside the layers, free of them.
#[derive(Debug)]
pub struct Layer {
    pub name: &'static str,
    pub may_import: &'static [&'static str],
}

/// The client's layers, by folder name under `client/src`, each importing only those below it. `platform` is the one
/// both threads share; `page` runs on the page's thread, `room` on the solo room's, `music` on the one that composes
/// for the page, `speech` on the one that voices its lines, the rest on the game's. Any layer may import `shared/`, the
/// code the client and the server both run.
pub const LAYERS: [Layer; 10] = [
    Layer { name: "platform", may_import: &[] },
    Layer { name: "music", may_import: &["platform"] },
    Layer { name: "speech", may_import: &["platform"] },
    Layer { name: "rules", may_import: &[] },
    Layer { name: "room", may_import: &[] },
    Layer { name: "page", may_import: &["platform", "music", "speech"] },
    Layer { name: "gpu", may_import: &["platform"] },
    Layer { name: "net", may_import: &["platform", "rules"] },
    Layer { name: "mission", may_import: &["platform", "gpu", "rules"] },
    Layer { name: "game", may_import: &["platform", "gpu", "mission", "net", "rules"] },
];

/// The files a thread starts from: the page's, the workers of the game, the music and the speech, which the page
/// starts, and the solo room's worker, which the game starts. An entry point sits above every layer, so nothing
/// imports it but another entry point, as the page names the game's worker.
const ENTRY_POINTS: [&str; 5] = [
    "client/src/page/main.ts",
    "client/src/game/gameWorker.ts",
    "client/src/room/roomWorker.ts",
    "client/src/music/musicWorker.ts",
    "client/src/speech/speechWorker.ts",
];

/// A script's path without its extension, the TypeScript one or the JavaScript one an import may spell it with
/// (`./main.js` is `./main.ts`).
pub fn script_stem(path: &str) -> &str {
    let ending = SCRIPT_EXTENSIONS.iter().find(|ending| path.ends_with(*ending));
    ending.map_or(path, |ending| &path[..path.len() - ending.len()])
}

/// Whether `target`, resolved from an import, is an entry point: named with or without its extension, in either
/// language's spelling, or with a query (`?worker`).
fn is_entry_point(target: &str) -> bool {
    let named = target.split(['?', '#']).next().unwrap_or(target);
    ENTRY_POINTS.iter().any(|entry| script_stem(named) == script_stem(entry))
}

/// Node's modules, by the name before any subpath (`fs/promises` is `fs`'s): the game runs in the browser, so only
/// tests may reach them. The list is Node's own (`builtinModules`) whole, a test holds it to Node's; those only
/// `node:` reaches (`node:test`) are caught by the prefix.
const NODE_MODULES: [&str; 56] = [
    "_http_agent",
    "_http_client",
    "_http_common",
    "_http_incoming",
    "_http_outgoing",
    "_http_server",
    "_stream_duplex",
    "_stream_passthrough",
    "_stream_readable",
    "_stream_transform",
    "_stream_wrap",
    "_stream_writable",
    "_tls_common",
    "_tls_wrap",
    "assert",
    "async_hooks",
    "buffer",
    "child_process",
    "cluster",
    "console",
    "constants",
    "crypto",
    "dgram",
    "diagnostics_channel",
    "dns",
    "domain",
    "events",
    "fs",
    "http",
    "http2",
    "https",
    "inspector",
    "module",
    "net",
    "os",
    "path",
    "perf_hooks",
    "process",
    "punycode",
    "querystring",
    "readline",
    "repl",
    "stream",
    "string_decoder",
    "sys",
    "timers",
    "tls",
    "trace_events",
    "tty",
    "url",
    "util",
    "v8",
    "vm",
    "wasi",
    "worker_threads",
    "zlib",
];

/// What a client file may not name, whatever its layer: the game draws with WebGPU only. Read in a line's plainest
/// spelling (strings joined where `+` joins them) and in any case, `webgl` catches every context name, the
/// `WebGL...RenderingContext` types and any mention in a comment.
const WEBGL: &str = "webgl";

/// The contexts a client script may ask a canvas for, in either quote: WebGPU's, which draws, and the 2D context,
/// which paints pictures (a texture, the HUD's layer, a menu's portrait) that WebGPU then draws or the page shows.
/// Any other argument could name WebGL's, built where the line's search cannot see it: across lines, in a template,
/// in a name.
const CONTEXTS: [&str; 4] = ["'webgpu'", "\"webgpu\"", "'2d'", "\"2d\""];

/// Whether a line, in its plainest spelling, calls `getContext(` with anything but one of `CONTEXTS`. The call's
/// argument is read from the lines below it too, as a formatter may wrap it onto them.
fn asks_another_context(line: &str, below: &[&str]) -> bool {
    let call = "getContext(";
    let calls = line.match_indices(call).count();
    if calls == 0 {
        return false;
    }
    let text = normalized(&below.join("\n"));
    text.match_indices(call).take(calls).any(|(at, _)| {
        let whole = !text[..at].ends_with(|ch: char| ch.is_ascii_alphanumeric() || ch == '_' || ch == '$');
        let argument = text[at + call.len()..].trim_start();
        let plain = CONTEXTS.iter().any(|literal| {
            argument.strip_prefix(literal).is_some_and(|after| after.trim_start().starts_with([')', ',']))
        });
        whole && !plain
    })
}

/// Where a module is named: `import … from '…'`, `export … from '…'`, `import '…'`, `import('…')`, a worker's
/// `new URL('…', import.meta.url)` and Vite's `import.meta.glob('…')`, in any quote.
const IMPORT_MARKERS: [&str; 5] = ["from ", "import ", "import(", "new URL(", "import.meta.glob("];

/// Every module a script file imports, with its line. A glob's list of patterns yields each pattern, and a call
/// whose argument starts on the lines below (as Prettier wraps a long list) is read on them to its close.
pub fn imports_of(text: &str) -> Vec<(String, usize)> {
    let lines: Vec<&str> = text.lines().collect();
    let mut found = Vec::new();
    for (offset, line) in lines.iter().enumerate() {
        for marker in IMPORT_MARKERS {
            let mut rest = *line;
            while let Some(at) = rest.find(marker) {
                let after = rest[at + marker.len()..].trim_start().trim_start_matches('[').trim_start();
                if after.is_empty() && marker.ends_with('(') {
                    for (below, next) in lines.iter().enumerate().skip(offset + 1) {
                        let quoted = quoted_of(next.trim_start().trim_start_matches('[').trim_start());
                        found.extend(quoted.into_iter().map(|name| (name, below + 1)));
                        if next.contains(')') || next.contains(']') {
                            break;
                        }
                    }
                }
                found.extend(quoted_of(after).into_iter().map(|name| (name, offset + 1)));
                rest = &rest[at + marker.len()..];
            }
        }
    }
    found
}

/// The quoted names a line starts with, one after another, apart by commas.
fn quoted_of(mut after: &str) -> Vec<String> {
    let mut names = Vec::new();
    while let Some(quote) = after.chars().next().filter(|ch| matches!(ch, '\'' | '"' | '`'))
        && let Some(close) = after[1..].find(quote)
    {
        names.push(after[1..=close].to_owned());
        after = after[close + 2..].trim_start().trim_start_matches(',').trim_start();
    }
    names
}

/// The two sides that never import each other: the game in the browser, and the Workers that serve it. Code both
/// need goes in `SHARED`, beside them.
const SIDES: [&str; 2] = ["client", "server"];

/// The code both sides run, which each may import and which imports neither.
const SHARED: &str = "shared/";

/// The side a path sits on, by its top folder.
fn side_of(path: &str) -> Option<&'static str> {
    let top = path.split('/').next()?;
    SIDES.into_iter().find(|side| *side == top)
}

/// The one part of the client the server runs, by the name `package.json` gives it: what makes a mission's ground,
/// which the rooms and the pages must each make the same. Types of its own stand for it there, as the client's need a
/// browser's.
const GROUND: &str = "#ground";

/// Where it may be named.
const ROOMS: &str = "server/rooms/";

/// An import from one side into the other, the server's code bundled into the page or the page's into a Worker, or
/// from the shared code into either.
fn crossing(path: &str, specifier: &str) -> Option<String> {
    if specifier.starts_with('#') {
        let theirs = specifier == GROUND && path.starts_with(ROOMS);
        return (!theirs).then(|| format!("only the rooms import by such a name, and only \"{GROUND}\""));
    }
    let other = side_of(&resolve(path, specifier)).filter(|_| specifier.starts_with('.'))?;
    if path.starts_with(SHARED) {
        return Some(format!("shared code may not import {other} code: the client and the server both import it"));
    }
    let own = side_of(path)?;
    (other != own).then(|| format!("{own} code may not import {other} code: what both need goes in shared/"))
}

/// Whether an import names one of Node's modules, with `node:` or by its bare name.
fn names_node_module(specifier: &str) -> bool {
    let bare = specifier.strip_prefix("node:").unwrap_or(specifier);
    specifier.starts_with("node:") || NODE_MODULES.contains(&bare.split('/').next().unwrap_or(bare))
}

/// Whether a script is a test (`*.test.ts`), or, in the shared code, an aid only tests reach (`*ForTests.ts`).
fn is_test(path: &str) -> bool {
    let stem = path.rsplit_once('.').map_or(path, |(stem, _)| stem);
    stem.ends_with(".test") || (path.starts_with(SHARED) && stem.ends_with("ForTests"))
}

/// The layer folder a client path sits in, if it is below `client/src/<folder>/`.
fn layer_folder(path: &str) -> Option<&str> {
    path.strip_prefix("client/src/")?.split_once('/').map(|(folder, _)| folder)
}

/// Resolves `./x.ts` or `../y/z.ts` against the importing file's folder.
pub fn resolve(from_file: &str, specifier: &str) -> String {
    let mut parts: Vec<&str> = from_file.split('/').collect();
    parts.pop();
    for piece in specifier.split('/') {
        match piece {
            "." | "" => {}
            ".." => {
                parts.pop();
            }
            other => parts.push(other),
        }
    }
    parts.join("/")
}

/// What is wrong with one import of a client script: Node's module outside a test, an entry point reached from
/// another file, or a layer its own may not import.
fn import_problem(path: &str, own_layer: &str, specifier: &str) -> Option<String> {
    if names_node_module(specifier) && !is_test(path) {
        return Some(format!("client code runs in the browser: \"{specifier}\" is Node's"));
    }
    if !specifier.starts_with('.') {
        return None;
    }
    let target = resolve(path, specifier);
    if is_entry_point(&target) {
        return (!ENTRY_POINTS.contains(&path)).then(|| format!("{own_layer} may not import an entry point"));
    }
    let to = layer_folder(&target)?;
    let allowed = LAYERS.iter().any(|layer| layer.name == own_layer && layer.may_import.contains(&to));
    (own_layer != to && !allowed).then(|| format!("{own_layer} may not import {to}"))
}

/// Client code sits in a declared layer, imports only what its layer allows, never Node's modules, and never draws
/// with WebGL; no script of the client or the server imports the other's; and the shared code imports neither, nor
/// Node's modules outside its tests.
pub fn check(sources: &[(String, String)]) -> Vec<Problem> {
    let mut problems = Vec::new();
    for (path, text) in sources.iter().filter(|(path, _)| is_script(path)) {
        for (specifier, line) in imports_of(text) {
            if let Some(message) = crossing(path, &specifier) {
                problems.push(Problem::new("layers", path, Some(line), message));
            }
            if path.starts_with(SHARED) && names_node_module(&specifier) && !is_test(path) {
                let message = format!("shared code runs in the browser and the Workers: \"{specifier}\" is Node's");
                problems.push(Problem::new("layers", path, Some(line), message));
            }
        }
    }
    for (path, text) in sources.iter().filter(|(path, _)| path.starts_with("client/src/") && is_script(path)) {
        let Some(own_layer) = layer_folder(path) else {
            let message = "a script beside the layers: put it in the layer it belongs to (LAYERS)";
            problems.push(Problem::new("layers", path, None, message));
            continue;
        };
        if !LAYERS.iter().any(|layer| layer.name == own_layer) {
            let message = format!("client/src/{own_layer}/ is not a declared layer: add it to LAYERS with a reason");
            problems.push(Problem::new("layers", path, None, message));
            continue;
        }
        for (specifier, line) in imports_of(text) {
            if let Some(message) = import_problem(path, own_layer, &specifier) {
                problems.push(Problem::new("layers", path, Some(line), message));
            }
        }
        let lines: Vec<&str> = text.lines().collect();
        for (offset, line_text) in lines.iter().enumerate() {
            let line = normalized(line_text);
            let message = if line.to_ascii_lowercase().contains(WEBGL) {
                "the game draws with WebGPU only: no WebGL"
            } else if asks_another_context(&line, &lines[offset..]) {
                "the game draws with WebGPU only: ask for the context as getContext('webgpu')"
            } else {
                continue;
            };
            problems.push(Problem::new("layers", path, Some(offset + 1), message));
        }
    }
    problems
}

#[cfg(test)]
#[path = "layers_tests.rs"]
mod tests;
