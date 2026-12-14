//! Memory handed across a WebAssembly door, shared by every door: the rules', the room's, the walker's and the
//! flight's. JavaScript reserves bytes here, writes into them and hands their address in; an answer of any length goes
//! back out as one number it reads, then releases. With the code flatc writes for the messages, this is the only code
//! in the workspace that makes or reads raw memory: the doors' own exports hand their addresses straight here.
//!
//! Nothing here panics. Only running out of memory stops a door: reserving bytes the module cannot grow to hold
//! aborts, which traps the instance, as any allocation does.
#![allow(unsafe_code, reason = "a WebAssembly door hands raw memory between JavaScript and Rust")]

use std::ptr::slice_from_raw_parts_mut;

/// `length` zeroed bytes for JavaScript to write into, kept until it releases them.
#[must_use]
pub fn reserve(length: usize) -> *mut u8 {
    Box::into_raw(vec![0_u8; length].into_boxed_slice()).cast::<u8>()
}

/// Gives back bytes from `reserve` or an answer. A null address, as an answer of 0 holds, gives back nothing.
///
/// # Safety
/// `address` and `length` must be exactly what `reserve` returned or what an answer's number held, released once.
pub unsafe fn release(address: *mut u8, length: usize) {
    if address.is_null() {
        return;
    }
    // SAFETY: the caller hands back a boxed slice this module made, with its own length, once.
    drop(unsafe { Box::from_raw(slice_from_raw_parts_mut(address, length)) });
}

/// The `length` bytes at `address`; none for a null address.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes while the slice is read.
#[must_use]
pub unsafe fn bytes_at<'memory>(address: *const u8, length: usize) -> &'memory [u8] {
    if address.is_null() {
        return &[];
    }
    // SAFETY: the caller promises `length` readable bytes at `address`, left alone while they are read.
    unsafe { std::slice::from_raw_parts(address, length) }
}

/// The `length` bytes at `address`, to read and write over; none for a null address.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing else reads or writes meanwhile.
#[must_use]
pub unsafe fn bytes_at_mut<'memory>(address: *mut u8, length: usize) -> &'memory mut [u8] {
    if address.is_null() {
        return &mut [];
    }
    // SAFETY: the caller promises `length` bytes at `address` that this slice alone reaches while it lives.
    unsafe { std::slice::from_raw_parts_mut(address, length) }
}

/// Hands bytes to JavaScript as one number: the address in the high 32 bits, the length in the low 32. JavaScript
/// copies them out and releases them. WebAssembly's addresses are 32 bits; a 64-bit machine's may not fit, and then
/// the bytes are dropped and the answer is 0, which releases nothing.
#[must_use]
pub fn hand_over(bytes: Vec<u8>) -> u64 {
    let length = bytes.len();
    let address = Box::into_raw(bytes.into_boxed_slice()).cast::<u8>();
    packed(address as usize, length).unwrap_or_else(|| {
        // SAFETY: the boxed slice made just above, with its own length, released once.
        unsafe { release(address, length) };
        0
    })
}

/// An address and a length as one number, when each fits in 32 bits.
fn packed(address: usize, length: usize) -> Option<u64> {
    let (address, length) = (u32::try_from(address).ok()?, u32::try_from(length).ok()?);
    Some((u64::from(address) << 32) | u64::from(length))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reserved_bytes_start_zeroed_hold_what_is_written_and_are_released() {
        let address = reserve(16);
        // SAFETY: 16 bytes this test reserved, released once below.
        let written = unsafe { bytes_at_mut(address, 16) };
        assert_eq!(written, [0; 16]);
        written[3] = 7;
        // SAFETY: the same 16 bytes, no longer written.
        assert_eq!(unsafe { bytes_at(address, 16) }[3], 7);
        // SAFETY: what `reserve` returned, released once.
        unsafe { release(address, 16) };
    }

    #[test]
    fn a_null_address_reads_as_nothing_and_releases_nothing() {
        // SAFETY: a null address is never read through.
        unsafe {
            assert!(bytes_at(std::ptr::null(), 8).is_empty());
            assert!(bytes_at_mut(std::ptr::null_mut(), 8).is_empty());
            release(std::ptr::null_mut(), 8);
        }
    }

    #[test]
    fn an_answer_packs_its_address_high_and_its_length_low_or_is_none_past_32_bits() {
        assert_eq!(packed(0x0010_0000, 5), Some(0x0010_0000_0000_0005));
        assert_eq!(packed(1 << 32, 5), None);
        assert_eq!(packed(16, 1 << 32), None);
    }
}
