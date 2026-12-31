//! A page's run of a mission its Company shares (`company::Page`) behind the same door, beside the run it plays alone.
//! It is joined with what the room gave everyone, told what the room says, and ticked with the player's input, which
//! gives the bytes the room is to be told.

use company::Page;
use mission::Input;
use mission::json::{Text, Writer, parse};
use std::cell::RefCell;

thread_local! {
    /// Boxed as the run is (`crate::RUN`).
    static PAGE: RefCell<Option<Box<Page>>> = const { RefCell::new(None) };
}

fn with_page<T>(act: impl FnOnce(&mut Page) -> T) -> Option<T> {
    PAGE.try_with(|page| page.try_borrow_mut().ok()?.as_deref_mut().map(act)).ok().flatten()
}

/// Joins a mission, in place of any before: whether the bytes make one with that seat.
fn join(land: &[u8], orders: &[u8], manifest: &[u8], seed: u32, seat: u32) -> bool {
    let Some(page) = Page::new(land, orders, manifest, seed, seat as usize) else { return false };
    PAGE.try_with(|held| held.try_borrow_mut().map(|mut held| *held = Some(Box::new(page))).is_ok()).unwrap_or(false)
}

/// A tick with the input the JSON in `bytes` holds: the turn for the room, empty while the page waits for it; `None`
/// where they hold none or no mission is joined.
fn tick(bytes: &[u8]) -> Option<Vec<u8>> {
    let input = core::str::from_utf8(bytes).ok().and_then(parse).as_ref().and_then(Input::from_json)?;
    with_page(|page| page.tick(&input))
}

fn events() -> String {
    let mut text = Text::default();
    let mut out = Writer::new(&mut text);
    out.open("", "[");
    for event in with_page(Page::events).unwrap_or_default() {
        event.write(&mut out);
    }
    out.close("]");
    text.0
}

/// Joins the mission of the ground at `land`, the orders at `orders` and the squad at `manifest`, each as many bytes
/// long as its length says, as the commander at `seat`: 1, or 0 where they make none with that seat, any before going
/// on.
///
/// # Safety
/// Each address must point at as many bytes as its length says, which `reserve` handed out and nothing writes during
/// the call.
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments, reason = "three stretches of bytes, a seed and a seat")]
pub unsafe extern "C" fn company_join(
    land: *const u8,
    land_length: usize,
    orders: *const u8,
    orders_length: usize,
    manifest: *const u8,
    manifest_length: usize,
    seed: u32,
    seat: u32,
) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s, for all three.
    let (land, orders, manifest) = unsafe {
        (
            door::bytes_at(land, land_length),
            door::bytes_at(orders, orders_length),
            door::bytes_at(manifest, manifest_length),
        )
    };
    join(land, orders, manifest, seed, seat).into()
}

/// The room has the page again, and last heard the player's turn numbered `received` (`Page::joined`).
#[unsafe(no_mangle)]
pub extern "C" fn company_joined(received: u32) {
    with_page(|page| page.joined(received));
}

/// The next tick of the room's the page has not been told of (`Page::wants`).
#[unsafe(no_mangle)]
pub extern "C" fn company_wants() -> u32 {
    with_page(|page| page.wants()).unwrap_or(1)
}

/// Takes in the room's news or a piece of the mission, the `length` bytes at `address`: 0 where they do not follow on
/// from what the page has, and it must begin again.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn company_hear(address: *const u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s.
    let bytes = unsafe { door::bytes_at(address, length) };
    with_page(|page| page.hear(bytes) && !page.parted()).unwrap_or(false).into()
}

/// A tick with the input at `address`, `length` bytes of JSON (`tick`): what to tell the room, handed over; 0 where
/// they hold no input.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn company_tick(address: *const u8, length: usize) -> u64 {
    // SAFETY: the caller's promise is `door::bytes_at`'s.
    tick(unsafe { door::bytes_at(address, length) }).map_or(0, door::hand_over)
}

/// The events since the last drain, a JSON array, handed over.
#[unsafe(no_mangle)]
pub extern "C" fn company_events() -> u64 {
    door::hand_over(events().into_bytes())
}

/// The mission as the player sees it (`Page::state`), handed over; `null` without one.
#[unsafe(no_mangle)]
pub extern "C" fn company_state() -> u64 {
    door::hand_over(crate::after_marks(|marks| with_page(|page| page.state(marks))).into_bytes())
}

/// How many of the room's ticks wait to be taken, while the page catches up with it.
#[unsafe(no_mangle)]
pub extern "C" fn company_behind() -> u32 {
    with_page(|page| page.behind()).unwrap_or(0)
}

/// Only the diagnostic module offers this read. A missing deployment returns JSON null.
#[cfg(feature = "director")]
#[unsafe(no_mangle)]
pub extern "C" fn company_director() -> u64 {
    door::hand_over(with_page(|page| page.director()).unwrap_or_else(|| "null".to_owned()).into_bytes())
}
