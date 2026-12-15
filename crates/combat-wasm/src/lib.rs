//! Combat for the page: the same step the room takes of each player, a fighter's body and then its arms. The page
//! hands it the course's blocks once, then reserves one exchange buffer for good, `FIGHTER_STEP_FLOATS` numbers long,
//! writes a fighter and its controls into it (the walker's, then the arms'), steps them, and reads the next fighter
//! back from the same bytes: little-endian 64-bit floats in the walker's layout, then combat's. A fighter the room
//! sent, which carries no reading, is filled in the same buffer. The module imports nothing, so an empty import object
//! loads it, which proves combat reaches nothing of the host's.
#![allow(unsafe_code, reason = "the WebAssembly door hands raw memory between JavaScript and Rust")]

use combat::layout::{ARMS_CONTROLS_FLOATS, FIGHTER_FLOATS, FIGHTER_STEP_FLOATS};
use combat::{ArmsControls, Controls, Fighter};
use std::cell::RefCell;
use walker::Block;
use walker::layout::{BLOCK_FLOATS, CONTROLS_FLOATS};

thread_local! {
    /// The course the instance steps fighters on. WebAssembly here has one thread, so this is the module's own.
    static COURSE: RefCell<Vec<Block>> = const { RefCell::new(Vec::new()) };
}

/// What became of a step, as `combat_step` answers it, or of a fill, as `combat_fill` does.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Stepped {
    /// The next fighter is written over the one handed in; for a fill, the fighter with what it reads as.
    Stepped = 0,
    /// The buffer holds fewer bytes than a step's numbers, or a fill's; it is left as it was.
    TooShort = 1,
    /// The fighter handed in is no fighter: a body's number not finite, or a mode, a weapon or a count it cannot
    /// hold. Left as it was.
    NotAFighter = 2,
    /// The course was in use, which it never is, as calls come one at a time; left as it was.
    Busy = 3,
}

/// What became of a course, as `combat_course` answers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Coursed {
    /// The blocks are the course from the next step on.
    Set = 0,
    /// The bytes are not a whole number of blocks; the course before is kept.
    NotWhole = 1,
    /// A block's number is not finite, or the block is turned inside out; the course before is kept.
    NotABlock = 2,
}

/// Steps the fighter at the start of `bytes` by one tick under the controls after it, on the course, and writes the
/// next fighter over it, as the room steps a player: a body whose next numbers would not all be finite is kept.
pub fn step(bytes: &mut [u8]) -> Stepped {
    let Some(exchange) = bytes.first_chunk_mut::<{ FIGHTER_STEP_FLOATS * 8 }>() else { return Stepped::TooShort };
    let floats: [f64; FIGHTER_STEP_FLOATS] = floats_in(exchange);
    let Some((fighter, rest)) = floats.split_first_chunk::<FIGHTER_FLOATS>() else { return Stepped::TooShort };
    let Some((walker, arms)) = rest.split_first_chunk::<CONTROLS_FLOATS>() else { return Stepped::TooShort };
    let Some(arms) = arms.first_chunk::<ARMS_CONTROLS_FLOATS>() else { return Stepped::TooShort };
    let Some(fighter) = Fighter::from_floats(fighter) else { return Stepped::NotAFighter };
    let controls = Controls { walker: walker::Controls::from_floats(walker), arms: ArmsControls::from_floats(arms) };
    let stepped =
        COURSE.try_with(|course| course.try_borrow().ok().map(|blocks| combat::step(&fighter, &controls, &blocks)));
    let Some(next) = stepped.ok().flatten() else { return Stepped::Busy };
    write_fighter(exchange, &next);
    Stepped::Stepped
}

/// Writes what the fighter at the start of `bytes` reads as (its body's pose, progress over a lip, speed and eye)
/// over those of its numbers, as a step writes them: for a fighter this module did not step, as one the room sent.
/// What its arms did is written as nothing: that is a step's alone.
pub fn fill(bytes: &mut [u8]) -> Stepped {
    let Some(exchange) = bytes.first_chunk_mut::<{ FIGHTER_FLOATS * 8 }>() else { return Stepped::TooShort };
    let Some(fighter) = Fighter::from_floats(&floats_in(exchange)) else { return Stepped::NotAFighter };
    write_fighter(exchange, &fighter);
    Stepped::Stepped
}

/// The little-endian floats `bytes` hold, as many as fill the array.
fn floats_in<const FLOATS: usize>(bytes: &[u8]) -> [f64; FLOATS] {
    let mut floats = [0.0; FLOATS];
    for (number, chunk) in floats.iter_mut().zip(bytes.as_chunks::<8>().0) {
        *number = f64::from_le_bytes(*chunk);
    }
    floats
}

/// Writes `fighter`'s numbers over the start of `bytes`.
fn write_fighter(bytes: &mut [u8], fighter: &Fighter) {
    for (chunk, number) in bytes.as_chunks_mut::<8>().0.iter_mut().zip(fighter.to_floats()) {
        *chunk = number.to_le_bytes();
    }
}

/// Sets the course to the blocks `bytes` hold, each `BLOCK_FLOATS` numbers in the layout's order, in place of any
/// before; refused whole if one is no block.
pub fn course(bytes: &[u8]) -> Coursed {
    let (blocks, rest) = bytes.as_chunks::<{ BLOCK_FLOATS * 8 }>();
    if !rest.is_empty() {
        return Coursed::NotWhole;
    }
    let read = |chunk: &[u8; BLOCK_FLOATS * 8]| Block::from_floats(&floats_in(chunk));
    let Some(blocks) = blocks.iter().map(read).collect::<Option<Vec<Block>>>() else { return Coursed::NotABlock };
    // As in `step`, the course is never in use here; were it, the course before would be kept.
    let _ = COURSE.try_with(|course| course.try_borrow_mut().map(|mut course| *course = blocks));
    Coursed::Set
}

/// The walker's layout and then combat's as little-endian 32-bit numbers, each in its `EXPORTED` order: the page
/// compares them with the layouts it was built with, and refuses a module laid out otherwise.
#[must_use]
pub fn layout() -> Vec<u8> {
    let numbers = walker::layout::EXPORTED.iter().chain(&combat::layout::EXPORTED).map(|(_, value)| *value);
    numbers.flat_map(|value| u32::try_from(value).unwrap_or(u32::MAX).to_le_bytes()).collect()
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

/// Steps the fighter in the exchange buffer at `address`, `length` bytes long: a `Stepped` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing else touches during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn combat_step(address: *mut u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at_mut`'s.
    step(unsafe { door::bytes_at_mut(address, length) }) as u32
}

/// Fills the fighter in the exchange buffer at `address`, `length` bytes long, with what it reads as (`fill`): a
/// `Stepped` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing else touches during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn combat_fill(address: *mut u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at_mut`'s.
    fill(unsafe { door::bytes_at_mut(address, length) }) as u32
}

/// Sets the course to the blocks at `address`, `length` bytes long: a `Coursed` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn combat_course(address: *const u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s.
    course(unsafe { door::bytes_at(address, length) }) as u32
}

/// The layouts (`layout`), handed over.
#[unsafe(no_mangle)]
pub extern "C" fn combat_layout() -> u64 {
    door::hand_over(layout())
}

#[cfg(test)]
#[path = "door_tests.rs"]
mod tests;
