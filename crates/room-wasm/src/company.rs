//! The room's run of a mission a Company shares (`company::Host`) behind the same door: opened when the squad goes
//! down, told each commander's turns, ticked at the rules' rate, and asked for the news every page is sent and the
//! pieces one that comes back is.

use company::{Host, Refused};
use std::cell::RefCell;

thread_local! {
    /// Boxed, as the module carries as many bytes as a static has room for.
    static HOST: RefCell<Option<Box<Host>>> = const { RefCell::new(None) };
}

fn with_host<T>(act: impl FnOnce(&mut Host) -> T) -> Option<T> {
    HOST.try_with(|host| host.try_borrow_mut().ok()?.as_deref_mut().map(act)).ok().flatten()
}

/// Opens the mission in place of any before: whether the bytes make one.
fn open(land: &[u8], orders: &[u8], manifest: &[u8], seed: u32) -> bool {
    let Some(host) = Host::new(land, orders, manifest, seed) else { return false };
    HOST.try_with(|held| held.try_borrow_mut().map(|mut held| *held = Some(Box::new(host))).is_ok()).unwrap_or(false)
}

/// A commander's turns, taken or refused, as `room_input` answers a player's inputs.
fn hear(seat: u32, bytes: &[u8]) -> crate::Answer {
    match with_host(|host| host.hear(seat as usize, bytes)) {
        None => crate::Answer::NoSuchPlayer,
        Some(Ok(())) => crate::Answer::Taken,
        Some(Err(Refused::NotTurns)) => crate::Answer::NotAMessage,
        Some(Err(Refused::OutOfOrder)) => crate::Answer::OutOfOrder,
    }
}

/// Opens the mission of the ground at `land`, the orders at `orders` and the squad at `manifest` (`mission::squad::
/// Manifest`), each as many bytes long as its length says: 1, or 0 where they make none, any before going on.
///
/// # Safety
/// Each address must point at as many bytes as its length says, which `reserve` handed out and nothing writes during
/// the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn company_open(
    land: *const u8,
    land_length: usize,
    orders: *const u8,
    orders_length: usize,
    manifest: *const u8,
    manifest_length: usize,
    seed: u32,
) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s, for all three.
    let (land, orders, manifest) = unsafe {
        (
            door::bytes_at(land, land_length),
            door::bytes_at(orders, orders_length),
            door::bytes_at(manifest, manifest_length),
        )
    };
    open(land, orders, manifest, seed).into()
}

/// The turns of the commander at `seat`, in the `length` bytes at `address`: an `Answer` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn company_hear(seat: u32, address: *const u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s.
    hear(seat, unsafe { door::bytes_at(address, length) }) as u32
}

/// The number of the newest turn heard of the commander at `seat` (`Host::received`).
#[unsafe(no_mangle)]
pub extern "C" fn company_received(seat: u32) -> u32 {
    with_host(|host| host.received(seat as usize)).unwrap_or(0)
}

/// The page of the commander at `seat` is gone (`Host::leave`).
#[unsafe(no_mangle)]
pub extern "C" fn company_leave(seat: u32) {
    with_host(|host| host.leave(seat as usize));
}

/// Steps the mission a tick, and answers how many it has had.
#[unsafe(no_mangle)]
pub extern "C" fn company_tick() -> u32 {
    with_host(|host| {
        host.tick();
        host.clock()
    })
    .unwrap_or(0)
}

/// What every page is told next (`Host::news`), handed over.
#[unsafe(no_mangle)]
pub extern "C" fn company_news() -> u64 {
    with_host(Host::news).map_or(0, door::hand_over)
}

/// The piece of the mission that holds its tick `from` (`Host::piece`), handed over; 0 for one yet to come.
#[unsafe(no_mangle)]
pub extern "C" fn company_piece(from: u32) -> u64 {
    with_host(|host| host.piece(from).map(<[u8]>::to_vec)).flatten().map_or(0, door::hand_over)
}

/// What the mission came to so far, as JSON (`Host::result`), handed over.
#[unsafe(no_mangle)]
pub extern "C" fn company_result() -> u64 {
    with_host(|host| host.result().into_bytes()).map_or(0, door::hand_over)
}

/// How the mission stands: 0 while it goes on, 1 once the squad is out with its work done, 2 once it ended otherwise.
#[unsafe(no_mangle)]
pub extern "C" fn company_ended() -> u32 {
    with_host(|host| host.ended().map_or(0, |won| if won { 1 } else { 2 })).unwrap_or(0)
}
