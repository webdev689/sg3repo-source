//! What a room reads from a browser: never trusted, so held to the size and shape of an honest message before any of
//! it is read.

use crate::MESSAGE_MOST;
use crate::wire::to_room::{Buttons, Controls as Held, TO_ROOM_IDENTIFIER, root_as_to_room_with_opts};
use combat::{ArmsControls, Ask, Button, Controls};
use flatbuffers::{InvalidFlatbuffer, VerifierOptions};

/// A message to a room, as read.
#[derive(Debug, PartialEq)]
pub enum ToRoom {
    /// The protocol the page was built with. Its ticket is the host's, redeemed before the player joins, so the room
    /// reads only the protocol.
    Hello { protocol: u32 },
    /// The newest inputs, oldest first.
    Inputs(Vec<room::Input>),
}

/// Why a message to a room was not read.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Unread {
    /// Over `MESSAGE_MOST` bytes: how many it had.
    TooBig(usize),
    /// Not a message to a room: too short to hold the identifier, or another one there.
    NotToARoom,
    /// Not the shape of an honest message, as the verifier found.
    Refused(InvalidFlatbuffer),
    /// A body this room does not know.
    Unknown,
    /// More inputs than a page sends at once: how many it held.
    TooMany(usize),
}

/// What the verifier lets a browser's message be: two tables deep and two in all (the message and its body), and no
/// bigger than an honest message of 8 inputs, so a ninth is refused before a field is read. `cargo test -p protocol`
/// measures that size anew and fails when the schema has moved it.
pub(crate) const FROM_A_BROWSER: VerifierOptions =
    VerifierOptions { max_depth: 2, max_tables: 2, max_apparent_size: 497, ignore_missing_null_terminator: false };

/// The most inputs a message holds: the newest a page sends again each time (`SENT_MOST` in its prediction).
pub(crate) const INPUTS_MOST: usize = 8;

/// Reads a browser's message.
pub fn read_to_room(bytes: &[u8]) -> Result<ToRoom, Unread> {
    if bytes.len() > MESSAGE_MOST {
        return Err(Unread::TooBig(bytes.len()));
    }
    // By hand: flatbuffers' own identifier check panics on fewer than 8 bytes.
    if bytes.get(4..8) != Some(TO_ROOM_IDENTIFIER.as_bytes()) {
        return Err(Unread::NotToARoom);
    }
    let message = root_as_to_room_with_opts(&FROM_A_BROWSER, bytes).map_err(Unread::Refused)?;
    if let Some(hello) = message.body_as_hello() {
        return Ok(ToRoom::Hello { protocol: hello.protocol() });
    }
    let inputs = message.body_as_inputs().ok_or(Unread::Unknown)?;
    let held = inputs.inputs().map_or(0, |held| held.len());
    if held > INPUTS_MOST {
        return Err(Unread::TooMany(held));
    }
    let read = inputs.inputs().into_iter().flatten().map(|input| room::Input {
        sequence: input.sequence(),
        seen: input.seen(),
        controls: controls_of(input.controls()),
    });
    Ok(ToRoom::Inputs(read.collect()))
}

/// The controls a tick's input holds, as they are: the walker holds each axis to its range as it steps, and the aim
/// the look's tilt, an ask no page sends asks nothing, and a button's bit no page sets is let go.
fn controls_of(held: &Held) -> Controls {
    let (forward, sideways, yaw) = (held.forward(), held.sideways(), held.yaw());
    let walker = walker::Controls { forward, sideways, yaw, run: held.run(), crouch: held.crouch(), jump: held.jump() };
    let buttons = held.buttons();
    let button = |pressed, held| Button { pressed: buttons.contains(pressed), held: buttons.contains(held) };
    let arms = ArmsControls {
        ask: Ask::of(held.ask()),
        swing: button(Buttons::SwingPressed, Buttons::SwingHeld),
        fire: button(Buttons::FirePressed, Buttons::FireHeld),
        aim: buttons.contains(Buttons::Aim),
        reload: buttons.contains(Buttons::Reload),
        pitch: held.pitch(),
    };
    Controls { walker, arms }
}
