//! The flight for the page. The page reserves one exchange buffer for good, `STEP_FLOATS` numbers long, writes a
//! world and its controls into it, steps them, and reads the next world back from the same bytes: little-endian
//! 64-bit floats in the flight's layout. The module imports nothing, so an empty import object loads it, which proves
//! the flight reaches nothing of the host's.
#![allow(unsafe_code, reason = "the WebAssembly door hands raw memory between JavaScript and Rust")]

use flight::layout::{CONTROLS_FLOATS, EXPORTED, STEP_FLOATS, WORLD_FLOATS};
use flight::{Controls, World};

/// What became of a step, as `flight_step` answers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Stepped {
    /// The next world is written over the one handed in.
    Stepped = 0,
    /// The buffer holds fewer bytes than a step's numbers; it is left as it was.
    TooShort = 1,
    /// The world handed in is no world: a number not finite, a turn not about unit length, a share outside 0 to 1,
    /// or a count it cannot hold. Left as it was.
    NotAWorld = 2,
    /// The next world's numbers would not all be finite, as for a world handed in at the edge of what a float holds;
    /// the buffer is left as it was, so a world read back is always one.
    Overflowed = 3,
}

/// Steps the world at the start of `bytes` by one tick under the controls after it, and writes the next world over
/// it.
pub fn step(bytes: &mut [u8]) -> Stepped {
    let Some(exchange) = bytes.first_chunk_mut::<{ STEP_FLOATS * 8 }>() else { return Stepped::TooShort };
    let mut floats = [0.0; STEP_FLOATS];
    for (number, chunk) in floats.iter_mut().zip(exchange.as_chunks::<8>().0) {
        *number = f64::from_le_bytes(*chunk);
    }
    let Some((world, rest)) = floats.split_first_chunk::<WORLD_FLOATS>() else { return Stepped::TooShort };
    let Some(controls) = rest.first_chunk::<CONTROLS_FLOATS>() else { return Stepped::TooShort };
    let Some(world) = World::from_floats(world) else { return Stepped::NotAWorld };
    let next = flight::step(&world, &Controls::from_floats(controls));
    if !next.is_finite() {
        return Stepped::Overflowed;
    }
    for (chunk, number) in exchange.as_chunks_mut::<8>().0.iter_mut().zip(next.to_floats()) {
        *chunk = number.to_le_bytes();
    }
    Stepped::Stepped
}

/// The flight's layout as little-endian 32-bit numbers, in `EXPORTED`'s order: the page compares them with the
/// layout it was built with, and refuses a flight laid out otherwise.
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

/// Steps the world in the exchange buffer at `address`, `length` bytes long: a `Stepped` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing else touches during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn flight_step(address: *mut u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at_mut`'s.
    step(unsafe { door::bytes_at_mut(address, length) }) as u32
}

/// The flight's layout (`layout`), handed over.
#[unsafe(no_mangle)]
pub extern "C" fn flight_layout() -> u64 {
    door::hand_over(layout())
}

#[cfg(test)]
#[path = "door_tests.rs"]
mod tests;
