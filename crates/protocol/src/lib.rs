//! Every message between a browser and its room, in the FlatBuffers code flatc makes from `to_room.fbs` and
//! `from_room.fbs` (`cargo xtask schema`): the room reads a browser's messages under tight limits before it trusts a
//! byte of them, and writes its own. The browser's side is here too, in Rust, so tests speak to a room as a page does.

/// The code flatc writes from the two schemas, each in a module of its own, as each puts its types at the top.
#[allow(
    unsafe_code,
    dead_code,
    unused_imports,
    mismatched_lifetime_syntaxes,
    missing_debug_implementations,
    clippy::all,
    clippy::min_ident_chars,
    clippy::unwrap_used,
    reason = "flatc writes this code, and reads past the verifier with unchecked loads"
)]
mod wire {
    /// What a browser sends.
    pub mod to_room {
        include!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../generated/messages/rust/to_room_generated.rs"));
    }

    /// What a room sends.
    pub mod from_room {
        include!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../generated/messages/rust/from_room_generated.rs"));
    }
}

pub mod browser;
mod from_room;
mod to_room;

pub use from_room::{snapshot_bytes, welcome_bytes};
pub use to_room::{ToRoom, Unread, read_to_room};

/// The protocol's version: it moves when the compiled schemas change, or what the walker or combat does, or the course
/// the room steps them on, and a room and a page speak only when theirs agree. `cargo xtask schema` reckons it from
/// the schemas, the walker's and combat's agreements and the course.
pub const PROTOCOL: u32 = include!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../generated/messages/rust/version.rs"));

/// The most bytes a message to a room may have; a longer one is refused before anything reads it. The longest honest
/// message, 8 inputs, is about 430 bytes. The verifier's limits bound only what it reads, while the host has already
/// taken in every byte it was handed, so this bounds that.
pub const MESSAGE_MOST: usize = 1024;

#[cfg(test)]
mod protocol_tests;
