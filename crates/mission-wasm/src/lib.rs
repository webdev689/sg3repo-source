//! The mission for the page and the rooms: one run per instance, made from a saved file, its settings and a seed,
//! stepped a tick at a time with an input, its events drained and its state, its file and its fingerprint read. What
//! crosses is JSON: the page writes its bytes into memory it reserves here, and reads each answer from the one number
//! it is handed over as. The module imports nothing, so an empty import object loads it.
#![allow(unsafe_code, reason = "the WebAssembly door hands raw memory between JavaScript and Rust")]

mod company;
#[cfg(feature = "operations")]
mod field;
#[cfg(feature = "operations")]
mod survey;

use mission::json::{Text, Value, Writer, parse};
use mission::land::Land;
use mission::operation::Operation;
use mission::parts::Mark;
use mission::profile::normalize;
use mission::squad::Kits;
use mission::{Input, Options, Run};
use std::cell::{Cell, RefCell};

thread_local! {
    /// The instance's run. WebAssembly here has one thread, so this is the module's own. It is boxed, as the module
    /// carries as many bytes as a static has room for.
    static RUN: RefCell<Option<Box<Run>>> = const { RefCell::new(None) };
    /// The marks the page was last handed, of whichever run, which it keeps: they seldom change, and a state has them
    /// only once they have.
    static MARKS: Cell<Vec<Mark>> = const { Cell::new(Vec::new()) };
}

/// What became of a make, as `mission_make` answers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Made {
    /// A run at the title, in place of any before.
    Made = 0,
    /// The bytes are not `{"saved": file or null, "options": {assist, story, steady}, "seed": n}`; nothing changed.
    NotAStart = 1,
    /// The run was in use, which it never is, as calls come one at a time; nothing changed.
    Busy = 2,
}

/// What became of a tick, as `mission_tick` answers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Ticked {
    Ticked = 0,
    /// No run has been made.
    NoRun = 1,
    /// The bytes are not an input (`Input::from_json`); the run was not stepped.
    NotAnInput = 2,
    Busy = 3,
}

/// What became of a deployment, as `mission_deploy` answers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Deployed {
    /// The run is on the mission's ground, at its start.
    Deployed = 0,
    NoRun = 1,
    /// The bytes are not a ground (`Land::read`), a mission that fits it (`Operation::read`) or a squad's guns
    /// (`Kits::read`); nothing changed.
    NotAMission = 2,
}

/// A flag of a settings object, false when absent.
fn flag(options: Option<&Value>, key: &str) -> Option<bool> {
    match options.and_then(|options| options.get(key)) {
        None => Some(false),
        Some(Value::Bool(flag)) => Some(*flag),
        Some(_) => None,
    }
}

/// Makes the run `bytes` ask for: a fresh file at the title, with the saved file the crossing resumes, if it reads as
/// one, the settings and the seed of its generators. A saved file that does not read is no file, as the reference
/// treats one.
pub fn make(bytes: &[u8]) -> Made {
    let Some(start) = core::str::from_utf8(bytes).ok().and_then(parse) else { return Made::NotAStart };
    let options = start.get("options");
    let (Some(assist), Some(story), Some(steady)) =
        (flag(options, "assist"), flag(options, "story"), flag(options, "steady"))
    else {
        return Made::NotAStart;
    };
    let Some(seed) = start
        .get("seed")
        .and_then(Value::number)
        .filter(|seed| (0.0..=f64::from(u32::MAX)).contains(seed) && seed.fract() == 0.0)
    else {
        return Made::NotAStart;
    };
    let saved = start.get("saved").and_then(normalize);
    // A whole number in range, as the filter above holds it.
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss, reason = "a whole number in range")]
    let seed = seed as u32;
    let run = Box::new(Run::at_title(saved, Options { assist, story, steady }, seed));
    let made = RUN.try_with(|cell| cell.try_borrow_mut().map(|mut held| *held = Some(run)).is_ok());
    if made.unwrap_or(false) { Made::Made } else { Made::Busy }
}

/// Steps the run one tick with the input `bytes` hold.
pub fn tick(bytes: &[u8]) -> Ticked {
    let Some(input) = core::str::from_utf8(bytes).ok().and_then(parse).as_ref().and_then(Input::from_json) else {
        return Ticked::NotAnInput;
    };
    let ticked = RUN.try_with(|cell| {
        let Ok(mut held) = cell.try_borrow_mut() else { return Ticked::Busy };
        let Some(run) = held.as_mut() else { return Ticked::NoRun };
        run.tick(&input);
        Ticked::Ticked
    });
    ticked.unwrap_or(Ticked::Busy)
}

/// Puts the run's player down on the ground `land` holds, on the mission `orders` give, with the squad `kits` names
/// beside them. The file, the settings and the generators carry over.
pub fn deploy(land: &[u8], orders: &[u8], kits: &[u8]) -> Deployed {
    let (Some(mut land), Some(kits)) = (Land::read(land), Kits::read(kits)) else { return Deployed::NotAMission };
    let Some(operation) = Operation::read(orders, &mut land) else { return Deployed::NotAMission };
    let down = |run: &mut Run| {
        run.deploy(land, operation);
        run.muster(&kits);
    };
    with_run(down).map_or(Deployed::NoRun, |()| Deployed::Deployed)
}

/// What the run answers to `read`, or nothing without one.
fn with_run<T>(read: impl FnOnce(&mut Run) -> T) -> Option<T> {
    RUN.try_with(|cell| cell.try_borrow_mut().ok()?.as_deref_mut().map(read)).ok().flatten()
}

/// The events since the last drain, as a JSON array, oldest first; empty without a run.
#[must_use]
pub fn events() -> String {
    with_run(|run| {
        let mut text = Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "[");
        for event in run.drain() {
            event.write(&mut out);
        }
        out.close("]");
        text.0
    })
    .unwrap_or_else(|| "[]".to_owned())
}

/// The state `read` writes after the marks the page has (`Run::state_after`); `null` where it writes none.
fn after_marks(read: impl FnOnce(&mut Vec<Mark>) -> Option<String>) -> String {
    let mut marks = MARKS.take();
    let state = read(&mut marks);
    MARKS.set(marks);
    state.unwrap_or_else(|| "null".to_owned())
}

/// The run's state as JSON, but for the marks where the page has them already; `null` without a run.
#[must_use]
pub fn state() -> String {
    after_marks(|marks| with_run(|run| run.state_after(marks)))
}

/// The run's file as JSON, as the reference saves it; `null` without a run.
#[must_use]
pub fn profile() -> String {
    with_run(|run| run.profile.json()).unwrap_or_else(|| "null".to_owned())
}

/// `length` zeroed bytes for the page to write into, kept until it releases them.
#[unsafe(no_mangle)]
pub extern "C" fn reserve(length: usize) -> *mut u8 {
    door::reserve(length)
}

/// Gives back bytes from `reserve` or an answer.
///
/// # Safety
/// `address` and `length` must be exactly what `reserve` returned or what an answer's number held, released once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn release(address: *mut u8, length: usize) {
    // SAFETY: the caller's promise is `door::release`'s.
    unsafe { door::release(address, length) }
}

/// Makes the run the JSON at `address`, `length` bytes long, asks for (`make`): a `Made` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mission_make(address: *const u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s.
    make(unsafe { door::bytes_at(address, length) }) as u32
}

/// Steps the run with the input at `address`, `length` bytes long (`tick`): a `Ticked` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mission_tick(address: *const u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s.
    tick(unsafe { door::bytes_at(address, length) }) as u32
}

/// Deploys the run on the ground at `land`, `land_length` bytes long, with the orders at `orders`, `orders_length`
/// bytes long, and the squad's guns at `kits`, `kits_length` bytes long (`deploy`): a `Deployed` as its number.
///
/// # Safety
/// Each address must point at as many bytes as its length says, which `reserve` handed out and nothing writes during
/// the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mission_deploy(
    land: *const u8,
    land_length: usize,
    orders: *const u8,
    orders_length: usize,
    kits: *const u8,
    kits_length: usize,
) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s, for all three.
    let (land, orders, kits) = unsafe {
        (door::bytes_at(land, land_length), door::bytes_at(orders, orders_length), door::bytes_at(kits, kits_length))
    };
    deploy(land, orders, kits) as u32
}

/// The events drained (`events`), handed over.
#[unsafe(no_mangle)]
pub extern "C" fn mission_events() -> u64 {
    door::hand_over(events().into_bytes())
}

/// The state (`state`), handed over.
#[unsafe(no_mangle)]
pub extern "C" fn mission_state() -> u64 {
    door::hand_over(state().into_bytes())
}

/// The file (`profile`), handed over.
#[unsafe(no_mangle)]
pub extern "C" fn mission_profile() -> u64 {
    door::hand_over(profile().into_bytes())
}

/// The run's fingerprint (`Run::fingerprint`); 0 without a run.
#[unsafe(no_mangle)]
pub extern "C" fn mission_fingerprint() -> u64 {
    with_run(|run| run.fingerprint()).unwrap_or(0)
}

/// The fingerprint of the mission's agreement, the scripted campaign (`mission::agreement::fingerprint`).
#[unsafe(no_mangle)]
pub extern "C" fn mission_agreement() -> u64 {
    mission::agreement::fingerprint()
}

#[cfg(test)]
#[path = "door_tests.rs"]
mod tests;

/// Only the diagnostic module offers this read. A missing deployment returns JSON null.
#[cfg(feature = "director")]
#[unsafe(no_mangle)]
pub extern "C" fn mission_director() -> u64 {
    door::hand_over(with_run(|run| run.director_json()).unwrap_or_else(|| "null".to_owned()).into_bytes())
}
