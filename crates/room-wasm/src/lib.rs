//! One room behind a WebAssembly door, for whatever hosts it: the host opens the room, lets players join and leave,
//! hands in each player's messages as they come, ticks it at the rules' rate, and sends each player the welcome and
//! the snapshots built for them. The module imports nothing, so an empty import object loads it. Messages come in
//! through bytes the host reserved and go out handed over (`door::hand_over`), as one number the host reads them by.
#![allow(unsafe_code, reason = "the WebAssembly door hands raw memory between JavaScript and Rust")]

use protocol::{MESSAGE_MOST, PROTOCOL, ToRoom, Unread, read_to_room, snapshot_bytes, welcome_bytes};
use room::{PlayerId, Refused, Room};
use std::cell::RefCell;

thread_local! {
    /// The instance's one room, once opened. WebAssembly here has one thread, so this is the module's own.
    static ROOM: RefCell<Option<Room>> = const { RefCell::new(None) };
}

/// What became of a player's message, as `room_input` answers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Answer {
    /// Taken: a hello in the room's protocol, or inputs that wait for the next tick.
    Taken = 0,
    /// Not a message to a room, or not one this room reads: a dress no page writes among them.
    NotAMessage = 1,
    /// An input skipped one; those before it are taken.
    OutOfOrder = 2,
    /// The player is not in the room, or no room is open.
    NoSuchPlayer = 3,
    /// Over `MESSAGE_MOST` bytes, refused unread.
    TooBig = 4,
    /// A hello in another protocol: the page must reload.
    Refused = 5,
}

/// Acts on the open room; `None` when none is, or when it is in use already, as a door never panics.
fn with_room<T>(act: impl FnOnce(&mut Room) -> T) -> Option<T> {
    ROOM.try_with(|room| room.try_borrow_mut().ok()?.as_mut().map(act)).ok().flatten()
}

/// Opens a room, empty at tick 0, in place of any open before.
pub fn open() {
    // Calls come one at a time, so the room is never in use here; were it, it would be left as it was.
    let _ = ROOM.try_with(|room| room.try_borrow_mut().map(|mut room| *room = Some(Room::default())));
}

/// A player's message, taken or refused.
pub fn input(player: PlayerId, bytes: &[u8]) -> Answer {
    let inputs = match read_to_room(bytes) {
        Ok(ToRoom::Hello { protocol }) => {
            let known = with_room(|room| room.contains(player)).unwrap_or(false);
            return match (known, protocol == PROTOCOL) {
                (false, _) => Answer::NoSuchPlayer,
                (true, true) => Answer::Taken,
                (true, false) => Answer::Refused,
            };
        }
        Ok(ToRoom::Inputs(inputs)) => inputs,
        Ok(ToRoom::Dress(dress)) => {
            let worn = with_room(|room| match room.dress(player, &dress) {
                Ok(()) => Answer::Taken,
                Err(Refused::NoSuchPlayer) => Answer::NoSuchPlayer,
                Err(Refused::BadDress | Refused::OutOfOrder { .. } | Refused::NotTheirs) => Answer::NotAMessage,
            });
            return worn.unwrap_or(Answer::NoSuchPlayer);
        }
        Err(Unread::TooBig(_)) => return Answer::TooBig,
        Err(Unread::NotToARoom | Unread::Refused(_) | Unread::Unknown | Unread::TooMany(_)) => {
            return Answer::NotAMessage;
        }
    };
    let taken = with_room(|room| {
        if !room.contains(player) {
            return Answer::NoSuchPlayer;
        }
        for input in inputs {
            match room.input(player, input) {
                Ok(()) => {}
                Err(Refused::NoSuchPlayer) => return Answer::NoSuchPlayer,
                Err(Refused::OutOfOrder { .. }) => return Answer::OutOfOrder,
                Err(Refused::BadDress | Refused::NotTheirs) => return Answer::NotAMessage,
            }
        }
        Answer::Taken
    });
    taken.unwrap_or(Answer::NoSuchPlayer)
}

/// A player's welcome; `None` for a player not in the room.
#[must_use]
pub fn welcome(player: PlayerId) -> Option<Vec<u8>> {
    with_room(|room| room.contains(player).then(|| welcome_bytes(player))).flatten()
}

/// The snapshot built for a player after the last tick; `None` for a player not in the room.
#[must_use]
pub fn snapshot_for(player: PlayerId) -> Option<Vec<u8>> {
    with_room(|room| room.snapshot_for(player).map(|snapshot| snapshot_bytes(&snapshot))).flatten()
}

/// What the host checks the module by and runs it at, as little-endian 32-bit numbers: the protocol it speaks, the
/// most bytes a message to it may have, which the host refuses before handing a message in, and how many times a
/// second the host ticks it.
#[must_use]
pub fn layout() -> Vec<u8> {
    let most = u32::try_from(MESSAGE_MOST).unwrap_or(u32::MAX);
    [PROTOCOL, most, rules::TICK_HZ].iter().flat_map(|number| number.to_le_bytes()).collect()
}

/// `length` zeroed bytes for the host to write a message into, kept until it releases them.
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

/// Opens a room (`open`).
#[unsafe(no_mangle)]
pub extern "C" fn room_open() {
    open();
}

/// A new player's number, or 0 when the room is full or none is open: on foot, or in a ship when `flies` is 1, as the
/// page's hello asked.
#[unsafe(no_mangle)]
pub extern "C" fn room_join(flies: u32) -> u32 {
    with_room(|room| if flies == 1 { room.join_flying() } else { room.join() }).flatten().unwrap_or(0)
}

/// Takes a player out of the room: 1 when they were in it, else 0.
#[unsafe(no_mangle)]
pub extern "C" fn room_leave(player: u32) -> u32 {
    with_room(|room| room.leave(player)).unwrap_or(false).into()
}

/// Lets `ticks` of the room's clock go by unstepped (`Room::let_go`), when its host could not run them.
#[unsafe(no_mangle)]
pub extern "C" fn room_let_go(ticks: u32) {
    with_room(|room| room.let_go(ticks.into()));
}

/// A player's message, in the `length` bytes at `address`: an `Answer` as its number.
///
/// # Safety
/// `address` must point at `length` bytes `reserve` handed out, which nothing writes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn room_input(player: u32, address: *const u8, length: usize) -> u32 {
    // SAFETY: the caller's promise is `door::bytes_at`'s.
    input(player, unsafe { door::bytes_at(address, length) }) as u32
}

/// The number of a player's last input received (`Room::received`), which moves only as an input the room had not had
/// comes: its host counts a player's new inputs by it. 0 for a player not in the room.
#[unsafe(no_mangle)]
pub extern "C" fn room_received(player: u32) -> u32 {
    with_room(|room| room.received(player)).flatten().unwrap_or(0)
}

/// One tick of the room: 1 when snapshots are due after it, else 0.
#[unsafe(no_mangle)]
pub extern "C" fn room_tick() -> u32 {
    with_room(|room| {
        room.tick();
        room.snapshots_due()
    })
    .unwrap_or(false)
    .into()
}

/// A player's snapshot (`snapshot_for`), handed over; 0 for a player not in the room.
#[unsafe(no_mangle)]
pub extern "C" fn room_snapshot_for(player: u32) -> u64 {
    snapshot_for(player).map_or(0, door::hand_over)
}

/// A player's welcome (`welcome`), handed over; 0 for a player not in the room.
#[unsafe(no_mangle)]
pub extern "C" fn room_welcome(player: u32) -> u64 {
    welcome(player).map_or(0, door::hand_over)
}

/// The module's layout (`layout`), handed over.
#[unsafe(no_mangle)]
pub extern "C" fn room_layout() -> u64 {
    door::hand_over(layout())
}

#[cfg(test)]
#[path = "door_tests.rs"]
mod tests;
