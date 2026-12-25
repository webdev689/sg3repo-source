//! `cargo xtask shaders`: every shader the client compiles, checked as WGSL before any browser runs it. WebGPU reports
//! a shader that fails to compile only as a warning, so without this a broken one draws nothing and says nothing.
//! Each `createShaderModule({ code: … })` in the client names an exported constant; Node runs the client's code for
//! its value, and naga, the WGSL front end wgpu builds on, parses and validates it. A call this cannot read is a
//! problem, never passed over, so no shader goes unchecked.

use crate::checks::{is_script, layers::resolve};
use crate::files::Repo;
use naga::Module;
use naga::back::PipelineConstants;
use naga::back::pipeline_constants::{PipelineConstantError, process_overrides};
use naga::valid::{Capabilities, ModuleInfo, ValidationFlags, Validator};
use std::path::Path;
use std::process::Command;

/// Checks every shader, printing each problem, and says whether there were none.
pub fn pass() -> bool {
    let checked = Repo::load().map_err(|error| vec![error]).and_then(|repo| run(&repo));
    match &checked {
        Ok(count) => println!("shaders: {count} checked, no problems"),
        Err(problems) => problems.iter().for_each(|problem| println!("{problem}")),
    }
    checked.is_ok()
}

/// How many shaders the client compiles, each checked; or every problem found.
fn run(repo: &Repo) -> Result<usize, Vec<String>> {
    let (scripts, unreadable) =
        repo.sources(|path| path.starts_with("client/") && is_script(path) && !path.contains(".test."));
    let mut problems: Vec<String> = unreadable.iter().map(|path| format!("{path}: not UTF-8, so not read")).collect();
    let mut shaders: Vec<(String, &str)> = Vec::new();
    for (path, text) in &scripts {
        for (line, code) in calls(text) {
            let found = code.and_then(|name| {
                let exporter = exporter(path, text, name);
                exporter.map(|from| (from, name)).ok_or_else(|| format!("{name} is not exported where it is made"))
            });
            match found {
                Ok(shader) if shaders.contains(&shader) => {}
                Ok(shader) => shaders.push(shader),
                Err(problem) => problems.push(format!("{path}:{line}: {problem}")),
            }
        }
    }
    if shaders.is_empty() {
        problems.push("no shader in client/ could be read, so none was checked".to_owned());
    }
    match exported(&repo.root, &shaders) {
        Ok(values) => {
            for ((file, name), value) in shaders.iter().zip(&values) {
                let label = format!("{file}#{name}");
                match value.as_str() {
                    Some(source) => problems.extend(problem_in(&label, source)),
                    None => problems.push(format!("{label}: not a string, so not a shader's code")),
                }
            }
        }
        Err(problem) => problems.push(problem),
    }
    if problems.is_empty() { Ok(shaders.len()) } else { Err(problems) }
}

/// How a script names the call.
const CALL: &str = "createShaderModule";

/// Whether a mark may stand in a script's name.
fn in_name(mark: char) -> bool {
    mark.is_alphanumeric() || mark == '_' || mark == '$'
}

/// Each `createShaderModule(…)` call in a script: its line, and the constant its descriptor's `code` names, or what
/// keeps it from being read. The descriptor's keys may come in any order, over any lines; a stand-in that only names
/// the method (`createShaderModule: () => …`) is no call.
fn calls(text: &str) -> Vec<(usize, Result<&str, String>)> {
    text.match_indices(CALL)
        .filter(|(at, _)| !text[..*at].ends_with(in_name))
        .filter_map(|(at, _)| {
            let after = text[at + CALL.len()..].trim_start().strip_prefix('(')?;
            let argument = enclosed(after).unwrap_or_default().trim();
            let code = entries(argument)
                .into_iter()
                .find_map(|entry| entry.strip_prefix("code")?.trim_start().strip_prefix(':'))
                .map(str::trim);
            let named = code.filter(|name| {
                name.starts_with(|mark: char| mark.is_ascii_alphabetic() || mark == '_')
                    && name.chars().all(|mark| mark.is_ascii_alphanumeric() || mark == '_')
            });
            let problem =
                || format!("the shader's code ({}) is not a constant this can read", code.unwrap_or(argument));
            Some((text[..at].matches('\n').count() + 1, named.ok_or_else(problem)))
        })
        .collect()
}

/// The text up to the bracket that closes the one opened just before it, or `None` when none does.
fn enclosed(text: &str) -> Option<&str> {
    let mut depth = 0_usize;
    for (at, mark) in text.char_indices() {
        match mark {
            '(' | '[' | '{' => depth += 1,
            ')' | ']' | '}' if depth == 0 => return Some(&text[..at]),
            ')' | ']' | '}' => depth -= 1,
            _ => {}
        }
    }
    None
}

/// The top-level entries of an object literal, split at its commas; none when the text is not one.
fn entries(literal: &str) -> Vec<&str> {
    let Some(inner) = literal.strip_prefix('{').and_then(|rest| rest.strip_suffix('}')) else { return Vec::new() };
    let (mut found, mut depth, mut start) = (Vec::new(), 0_usize, 0);
    for (at, mark) in inner.char_indices() {
        match mark {
            '(' | '[' | '{' => depth += 1,
            ')' | ']' | '}' => depth = depth.saturating_sub(1),
            ',' if depth == 0 => {
                found.push(inner[start..at].trim());
                start = at + 1;
            }
            _ => {}
        }
    }
    found.push(inner[start..].trim());
    found
}

/// The script that exports `name` to `file`, from the repository's root: the file itself, or the one it imports
/// `name` from by name.
fn exporter(file: &str, text: &str, name: &str) -> Option<String> {
    let declared = format!("export const {name}");
    if text.match_indices(&declared).any(|(at, _)| !text[at + declared.len()..].starts_with(in_name)) {
        return Some(file.to_owned());
    }
    text.split("import").skip(1).find_map(|statement| {
        let (names, rest) = statement.trim_start().strip_prefix('{')?.split_once('}')?;
        let from = rest.trim_start().strip_prefix("from")?.trim_start();
        let quote = from.chars().next().filter(|mark| matches!(mark, '\'' | '"'))?;
        let specifier = from[1..].split(quote).next()?;
        names.split(',').any(|each| each.trim() == name).then(|| resolve(file, specifier))
    })
}

/// What Node runs: it prints, as JSON, the value each `[script, name]` it is handed exports. The client's own code
/// builds its shaders, numbers spliced into some, so only running it gives the WGSL a browser is given.
const READER: &str = "import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const values = [];
for (const [file, name] of JSON.parse(process.argv[1])) {
  values.push((await import(pathToFileURL(resolve(file)).href))[name]);
}
process.stdout.write(JSON.stringify(values));";

/// The value each `(script, name)` exports, in order, read by Node in the checkout.
fn exported(root: &Path, shaders: &[(String, &str)]) -> Result<Vec<serde_json::Value>, String> {
    let wanted = serde_json::to_string(shaders).map_err(|error| error.to_string())?;
    let output = Command::new("node")
        .args(["--input-type=module", "-e", READER, &wanted])
        .current_dir(root)
        .output()
        .map_err(|error| format!("node could not be run to read the shaders: {error}"))?;
    if !output.status.success() {
        return Err(format!("node could not read the shaders: {}", String::from_utf8_lossy(&output.stderr).trim()));
    }
    serde_json::from_slice(&output.stdout).map_err(|error| format!("node's shaders could not be read: {error}"))
}

/// What is wrong with one shader, named `name`, or nothing. It asks for no capability past WebGPU's own.
fn problem_in(name: &str, source: &str) -> Option<String> {
    let module = match naga::front::wgsl::parse_str(source) {
        Ok(module) => module,
        Err(error) => return Some(error.emit_to_string_with_path(source, name)),
    };
    let mut validator = Validator::new(ValidationFlags::all(), Capabilities::empty());
    let info = match validator.validate(&module) {
        Ok(info) => info,
        Err(error) => return Some(error.emit_to_string_with_path(source, name)),
    };
    if let Some(problem) = problem_in_pipelines(name, source, &module, &info) {
        return Some(problem);
    }
    unparenthesised_bitwise(source).map(|(line, bitwise, other)| {
        format!(
            "{name}:{line}: `{bitwise}` shares an expression with `{other}` unparenthesised, which naga accepts and \
             Chrome's Tint refuses: parenthesise it"
        )
    })
}

/// The values each `override` is tried at, which take in every `mode` of the world's shader: what folds away turns on
/// the value.
const OVERRIDDEN: std::ops::Range<u32> = 0..8;

/// What is wrong with a sound shader once a pipeline takes one of its entry points and fills its constants in, as wgpu
/// does in Firefox: it folds what they settle and validates the shader again, and can refuse what it passed before.
fn problem_in_pipelines(name: &str, source: &str, module: &Module, info: &ModuleInfo) -> Option<String> {
    let values = if module.overrides.is_empty() { 0..1 } else { OVERRIDDEN };
    values.into_iter().find_map(|value| {
        let constants: PipelineConstants = module
            .overrides
            .iter()
            .filter_map(|(_, constant)| constant.id.map(|id| id.to_string()).or_else(|| constant.name.clone()))
            .map(|key| (key, f64::from(value)))
            .collect();
        module.entry_points.iter().find_map(|entry| {
            let refused = process_overrides(module, info, Some((entry.stage, &entry.name)), &constants).err()?;
            let why = match refused {
                PipelineConstantError::ValidationError(error) => error.emit_to_string_with_path(source, name),
                error => error.to_string(),
            };
            Some(format!("{name}: a pipeline of `{}` with its constants at {value} is refused: {why}", entry.name))
        })
    })
}

/// Binary operators: the bitwise ones WGSL lets share an expression with no other, the shifts it lets share one only
/// with comparisons and the logical ones, and the rest.
const BITWISE: [&str; 3] = ["&", "|", "^"];
const SHIFTS: [&str; 2] = ["<<", ">>"];
const OTHERS: [&str; 13] = ["+", "-", "*", "/", "%", "<", ">", "<=", ">=", "==", "!=", "&&", "||"];
const ARITHMETIC: [&str; 5] = ["+", "-", "*", "/", "%"];
/// What ends an expression: an assignment, a separator or a block.
const ENDS: [&str; 18] =
    ["=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>=", "->", ",", ";", ":", "{", "}", "@"];
/// Words after which an operator is unary.
const LEADING: [&str; 5] = ["return", "if", "while", "switch", "case"];
/// Every operator of more than one mark, longest first, so each is read whole.
const LONG: [&str; 21] = [
    "<<=", ">>=", "<<", ">>", "<=", ">=", "==", "!=", "&&", "||", "->", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=",
    "++", "--",
];

/// Whether two operators may share an expression unparenthesised, as WGSL's grammar (and so Tint) allows.
fn mixable(one: &str, other: &str) -> bool {
    let (one, other) = if BITWISE.contains(&other) || SHIFTS.contains(&other) { (other, one) } else { (one, other) };
    if BITWISE.contains(&one) {
        return one == other;
    }
    !SHIFTS.contains(&one) || !(SHIFTS.contains(&other) || BITWISE.contains(&other) || ARITHMETIC.contains(&other))
}

/// The source's tokens with the line each starts on, its comments dropped and its template lists' `<` and `>` (as in
/// `array<vec4<f32>, 4>`) turned to parentheses, found as WGSL's template list discovery finds them.
fn tokens(source: &str) -> Vec<(usize, String)> {
    let chars: Vec<char> = source.chars().collect();
    let mut found: Vec<(usize, String)> = Vec::new();
    let (mut at, mut line) = (0, 1);
    // Each open `<` that may start a template list: its token's place and the bracket depth it opened at.
    let (mut open, mut depth): (Vec<(usize, usize)>, usize) = (Vec::new(), 0);
    let starts =
        |at: usize, text: &str| text.chars().enumerate().all(|(step, mark)| chars.get(at + step) == Some(&mark));
    while let Some(&mark) = chars.get(at) {
        if mark == '\n' {
            line += 1;
        }
        if mark.is_whitespace() {
            at += 1;
        } else if starts(at, "//") {
            while chars.get(at).is_some_and(|mark| *mark != '\n') {
                at += 1;
            }
        } else if starts(at, "/*") {
            while at < chars.len() && !starts(at, "*/") {
                line += usize::from(chars[at] == '\n');
                at += 1;
            }
            at += 2;
        } else if mark.is_alphanumeric() || mark == '_' {
            let from = at;
            while chars.get(at).is_some_and(|mark| mark.is_alphanumeric() || *mark == '_' || *mark == '.') {
                at += 1;
            }
            found.push((line, chars[from..at].iter().collect()));
            if chars.get(at) == Some(&'<') && !starts(at, "<<") && !starts(at, "<=") {
                open.push((found.len(), depth));
                found.push((line, "<".to_owned()));
                at += 1;
            }
        } else {
            if mark == '>' && open.last().is_some_and(|(_, opened)| *opened == depth) {
                if let Some((start, _)) = open.pop() {
                    found[start].1 = "(".to_owned();
                }
                found.push((line, ")".to_owned()));
                at += 1;
                continue;
            }
            let text = LONG.into_iter().find(|text| starts(at, text)).map_or_else(|| mark.to_string(), str::to_owned);
            match text.as_str() {
                "(" | "[" => depth += 1,
                ")" | "]" => {
                    open.retain(|(_, opened)| *opened < depth);
                    depth = depth.saturating_sub(1);
                }
                "&&" | "||" => open.retain(|(_, opened)| *opened < depth),
                ";" | "{" | "}" | ":" | "=" => {
                    open.clear();
                    depth = 0;
                }
                _ => {}
            }
            at += text.chars().count();
            found.push((line, text));
        }
    }
    found
}

/// The first binary bitwise operator sharing an expression with an operator WGSL forbids beside it: its line, it and
/// the other operator.
fn unparenthesised_bitwise(source: &str) -> Option<(usize, String, String)> {
    // The operators of each expression still open, the innermost last.
    let mut levels: Vec<Vec<String>> = vec![Vec::new()];
    let mut operand = false;
    for (line, token) in tokens(source) {
        let text = token.as_str();
        match text {
            "(" | "[" => levels.push(Vec::new()),
            ")" | "]" => {
                levels.pop();
                if levels.is_empty() {
                    levels.push(Vec::new());
                }
            }
            _ if ENDS.contains(&text) => {
                if let Some(level) = levels.last_mut() {
                    level.clear();
                }
            }
            _ if operand && (BITWISE.contains(&text) || SHIFTS.contains(&text) || OTHERS.contains(&text)) => {
                let level = levels.last_mut()?;
                if let Some(other) = level.iter().find(|other| !mixable(text, other)) {
                    let (bitwise, other) = if BITWISE.contains(&text) || SHIFTS.contains(&text) {
                        (text, other.as_str())
                    } else {
                        (other.as_str(), text)
                    };
                    return Some((line, bitwise.to_owned(), other.to_owned()));
                }
                // A comparison or a logical operator ends the operand before it: a shift there and arithmetic after
                // it (`a << 1u < b + c`) are each a whole operand of their own.
                if OTHERS.contains(&text) && !ARITHMETIC.contains(&text) {
                    level.retain(|other| !SHIFTS.contains(&other.as_str()) && !ARITHMETIC.contains(&other.as_str()));
                }
                level.push(token.clone());
            }
            _ => {}
        }
        operand = matches!(text, ")" | "]")
            || (text.starts_with(|mark: char| mark.is_alphanumeric() || mark == '_') && !LEADING.contains(&text));
    }
    None
}

#[cfg(test)]
#[path = "shaders_tests.rs"]
mod tests;
