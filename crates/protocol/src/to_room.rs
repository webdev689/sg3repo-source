//! What a room reads from a browser: never trusted, so held to the size and shape of an honest message before any of
//! it is read.

use crate::MESSAGE_MOST;
use crate::wire::to_room::{Flags, Held, Options as Wanted, TO_ROOM_IDENTIFIER, root_as_to_room_with_opts};
use flatbuffers::{InvalidFlatbuffer, VerifierOptions};
use mission::json::{Value, parse};
use mission::{Act, Options};

/// A message to a room, as read.
#[derive(Debug, PartialEq)]
pub enum ToRoom {
    /// The protocol the page was built with, and the settings its player's run is made with. Its ticket is the
    /// host's, redeemed before the player joins, so the room reads only these.
    Hello { protocol: u32, options: Options },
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
    /// More inputs than a message may have: how many it held.
    TooMany(usize),
    /// Acts no page's run took: over `ACTS_MOST` bytes, not JSON, an act the run does not know, a second for one
    /// input, or for an input the message does not hold.
    NotActs,
}

/// What the verifier lets a browser's message be: three tables deep (the message, its body, an input's acts), ten in
/// all, and no bigger than an honest message of 8 inputs each with the longest acts, so a ninth is refused before a
/// field is read. `cargo test -p protocol` measures that size anew and fails when the schema has moved it.
pub(crate) const FROM_A_BROWSER: VerifierOptions =
    VerifierOptions { max_depth: 3, max_tables: 10, max_apparent_size: 2989, ignore_missing_null_terminator: false };

pub use rules::ACTS_MOST;
pub(crate) use rules::INPUTS_MOST;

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
        return Ok(ToRoom::Hello { protocol: hello.protocol(), options: options_of(hello.options()) });
    }
    let inputs = message.body_as_inputs().ok_or(Unread::Unknown)?;
    let held = inputs.inputs().map_or(0, |held| held.len());
    if held > INPUTS_MOST {
        return Err(Unread::TooMany(held));
    }
    let mut read: Vec<room::Input> = inputs
        .inputs()
        .into_iter()
        .flatten()
        .map(|input| room::Input {
            sequence: input.sequence(),
            fingerprint: input.fingerprint(),
            tick: tick_of(input.held()),
        })
        .collect();
    for acts in inputs.acts().into_iter().flatten() {
        let input = read.iter_mut().find(|input| input.sequence == acts.sequence()).ok_or(Unread::NotActs)?;
        if !input.tick.acts.is_empty() {
            return Err(Unread::NotActs);
        }
        input.tick.acts = acts_of(acts.json())?;
    }
    Ok(ToRoom::Inputs(read))
}

/// The settings of a hello's flags, which the host reads too and hands the room as their number; a bit no page sets
/// is let go.
#[must_use]
pub fn options_from_bits(bits: u8) -> Options {
    options_of(Wanted::from_bits_truncate(bits))
}

fn options_of(wanted: Wanted) -> Options {
    let (assist, story, steady) =
        (wanted.contains(Wanted::Assist), wanted.contains(Wanted::Story), wanted.contains(Wanted::Steady));
    Options { assist, story, steady }
}

/// What a tick's input holds, as the page's run took it: a number that is no number reads as 0, as the run's JSON
/// writes it, but a look with one is no look, as the page's door drops it. A move or turn past any key, stick or
/// finger's (2 at most) is held at 4, where the run's sums cannot overflow into a position that is no number.
fn tick_of(held: &Held) -> mission::Input {
    let flags = held.flags();
    let finite = |number: f64| if number.is_finite() { number } else { 0.0 };
    let bounded = |number: f64| finite(number).clamp(-4.0, 4.0);
    let look = flags
        .contains(Flags::Look)
        .then(|| (held.yaw(), held.pitch()))
        .filter(|(yaw, pitch)| yaw.is_finite() && pitch.is_finite());
    let moved = mission::Held {
        x: bounded(held.x()),
        z: bounded(held.z()),
        turn: bounded(held.turn()),
        tilt: bounded(held.tilt()),
        sprint: flags.contains(Flags::Sprint),
        aim: flags.contains(Flags::Aim),
        fire: flags.contains(Flags::Fire),
        interact: flags.contains(Flags::Interact),
        brake: flags.contains(Flags::Brake),
        mend: flags.contains(Flags::Mend),
        orbitals: flags.contains(Flags::Orbitals),
    };
    mission::Input { held: moved, look, acts: Vec::new() }
}

/// An input's acts from their JSON, read as the page's run read them.
fn acts_of(json: Option<&str>) -> Result<Vec<Act>, Unread> {
    let json = json.filter(|json| json.len() <= ACTS_MOST).ok_or(Unread::NotActs)?;
    let acts = parse(json).ok_or(Unread::NotActs)?;
    let input = mission::Input::from_json(&Value::Object(vec![("acts".into(), acts)])).ok_or(Unread::NotActs)?;
    Ok(input.acts)
}
