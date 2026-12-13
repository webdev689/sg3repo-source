//! The walker for the page. The page hands it the course's blocks once, then reserves one exchange buffer for good,
//! `STEP_FLOATS` numbers long, writes a body and its controls into it, steps them, and reads the next body back from
//! the same bytes: little-endian 64-bit floats in the walker's layout. The module imports nothing, so an empty import
//! object loads it, which proves the walker reaches nothing of the host's.
#![allow(unsafe_code, reason = "the WebAssembly door hands raw memory between JavaScript and Rust")]

use std::cell::RefCell;
use walker::layout::{BLOCK_FLOATS, BODY_FLOATS, CONTROLS_FLOATS, EXPORTED, STEP_FLOATS};
use walker::{Block, Body, Controls};

thread_local! {
    /// The course the instance steps bodies on. WebAssembly here has one thread, so this is the module's own.
    static COURSE: RefCell<Vec<Block>> = const { RefCell::new(Vec::new()) };
}

/// What became of a step, as `walker_step` answers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Stepped {
    /// The next body is written over the one handed in.
    Stepped = 0,
    /// The buffer holds fewer bytes than a step's numbers; it is left as it was.
    TooShort = 1,
    /// The body handed in is no body: a number not finite, or a mode or a count it cannot hold. Left as it was.
    NotABody = 2,
    /// The next body's numbers would not all be finite, as for a body handed in at the edge of what a float holds;
    /// the buffer is left as it was, so a body read back is always one.
    Overflowed = 3,
}

/// What became of a course, as `walker_course` answers it.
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

/// Steps the body at the start of `bytes` by one tick under the controls after it, on the course, and writes the next
/// body over it.
pub fn step(bytes: &mut [u8]) -> Stepped {
    let Some(exchange) = bytes.first_chunk_mut::<{ STEP_FLOATS * 8 }>() else { return Stepped::TooShort };
    let mut floats = [0.0; STEP_FLOATS];
    for (number, chunk) in floats.iter_mut().zip(exchange.as_chunks::<8>().0) {
        *number = f64::from_le_bytes(*chunk);
    }
    let Some((body, rest)) = floats.split_first_chunk::<BODY_FLOATS>() else { return Stepped::TooShort };
    let Some(controls) = rest.first_chunk::<CONTROLS_FLOATS>() else { return Stepped::TooShort };
    let Some(body) = Body::from_floats(body) else { return Stepped::NotABody };
    let controls = Controls::from_floats(controls);
    // Calls come one at a time, so the course is never in use here; were it, the body would be left as it was.
    let next = COURSE.try_with(|course| course.try_borrow().ok().map(|blocks| walker::step(&body, &controls, &blocks)));
    let Some(next) = next.ok().flatten().filter(Body::is_finite) else { return Stepped::Overflowed };
    for (chunk, number) in exchange.as_chunks_mut::<8>().0.iter_mut().zip(next.to_floats()) {
        *chunk = number.to_le_bytes();
    }
    Stepped::Stepped
}

/// Sets the course to the blocks `bytes` hold, each `BLOCK_FLOATS` numbers in the layout's order, in place of any
/// before; refused whole if one is no block.
pub fn course(bytes: &[u8]) -> Coursed {
    let (blocks, rest) = bytes.as_chunks::<{ BLOCK_FLOATS * 8 }>();
    if !rest.is_empty() {
        return Coursed::NotWhole;
    }
    let read = |chunk: &[u8; BLOCK_FLOATS * 8]| {
        let mut floats = [0.0; BLOCK_FLOATS];
        for (number, bytes) in floats.iter_mut().zip(chunk.as_chunks::<8>().0) {
            *number = f64::from_le_bytes(*bytes);
        }
        Block::from_floats(&floats)
    };
    let Some(blocks) = blocks.iter().map(read).collect::<Option<Vec<Block>>>() else { return Coursed::NotABlock };
    // As in `step`, the course is never in use here; were it, the course before would be kept.
    let _ = COURSE.try_with(|course| course.try_borrow_mut().map(|mut course| *course = blocks));
    Coursed::Set
}

/// The walker's layout as little-endian 32-bit numbers, in `EXPORTED`'s order: the page compares them with the
/// layout it was built with, and refuses a walker laid out otherwise.
#[must_use]
pub fn layout() -> Vec<u8> {
    EXPORTED.iter().flat_map(|(_, value)| u32::try_from(*value).unwrap_or(u32::MAX).to_le_bytes()).collect()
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

/// Steps the body in the exchange buffer at `address`, `length` bytes long: a `Stepped` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing else touches during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn walker_step(address: *mut u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at_mut`'s.
    step(unsafe { door::bytes_at_mut(address, length) }) as u32
}

/// Sets the course to the blocks at `address`, `length` bytes long: a `Coursed` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn walker_course(address: *const u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s.
    course(unsafe { door::bytes_at(address, length) }) as u32
}

/// The walker's layout (`layout`), handed over.
#[unsafe(no_mangle)]
pub extern "C" fn walker_layout() -> u64 {
    door::hand_over(layout())
}

#[cfg(test)]
#[path = "door_tests.rs"]
mod tests;
