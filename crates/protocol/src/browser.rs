//! A browser's side of the messages, in Rust: what a page writes to its room and reads back, as the TypeScript does
//! it, so tests in Rust speak to a room as a page does.

use crate::wire::from_room::{FROM_ROOM_IDENTIFIER, root_as_from_room};
use crate::wire::to_room::{
    self, Hello, HelloArgs, Inputs, InputsArgs, ToRoom, ToRoomArgs, ToRoomBody, finish_to_room_buffer,
};
use flatbuffers::{FlatBufferBuilder, UnionWIPOffset, WIPOffset};
use room::PlayerId;

/// A welcome, as read.
#[derive(Debug, PartialEq, Eq)]
pub struct Welcome {
    pub protocol: u32,
    pub player: PlayerId,
    pub tick: u64,
    pub tick_hz: u32,
    pub snapshot_every: u32,
}

/// A message from a room, as read.
#[derive(Debug, PartialEq)]
pub enum FromRoom {
    Welcome(Welcome),
    Snapshot(room::Snapshot),
}

/// The handshake: the protocol the page was built with, and its ticket to join the room.
#[must_use]
pub fn hello_bytes(protocol: u32, ticket: &str) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let ticket = Some(builder.create_string(ticket));
    let hello = Hello::create(&mut builder, &HelloArgs { protocol, ticket }).as_union_value();
    finished(builder, ToRoomBody::Hello, hello)
}

/// Inputs, oldest first.
#[must_use]
pub fn inputs_bytes(inputs: &[room::Input]) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let wire: Vec<to_room::Input> = inputs
        .iter()
        .map(|input| {
            let controls = to_room::Controls::new(input.controls.x, input.controls.y);
            to_room::Input::new(input.sequence, input.seen, &controls)
        })
        .collect();
    let args = InputsArgs { inputs: Some(builder.create_vector(&wire)) };
    let built = Inputs::create(&mut builder, &args).as_union_value();
    finished(builder, ToRoomBody::Inputs, built)
}

fn finished(mut builder: FlatBufferBuilder, body_type: ToRoomBody, body: WIPOffset<UnionWIPOffset>) -> Vec<u8> {
    let message = ToRoom::create(&mut builder, &ToRoomArgs { body_type, body: Some(body) });
    finish_to_room_buffer(&mut builder, message);
    builder.finished_data().to_vec()
}

/// Reads a room's message; `None` when it is not one this page reads.
#[must_use]
pub fn read_from_room(bytes: &[u8]) -> Option<FromRoom> {
    if bytes.get(4..8) != Some(FROM_ROOM_IDENTIFIER.as_bytes()) {
        return None;
    }
    let message = root_as_from_room(bytes).ok()?;
    if let Some(welcome) = message.body_as_welcome() {
        return Some(FromRoom::Welcome(Welcome {
            protocol: welcome.protocol(),
            player: welcome.player(),
            tick: welcome.tick(),
            tick_hz: welcome.tick_hz(),
            snapshot_every: welcome.snapshot_every(),
        }));
    }
    let snapshot = message.body_as_snapshot()?;
    let bodies = snapshot
        .bodies()
        .into_iter()
        .flatten()
        .map(|body| (body.player(), rules::Probe { x: body.x(), y: body.y(), vx: body.vx(), vy: body.vy() }));
    Some(FromRoom::Snapshot(room::Snapshot {
        tick: snapshot.tick(),
        base: snapshot.base(),
        acknowledged: snapshot.acknowledged(),
        held: snapshot.held(),
        bodies: bodies.collect(),
        gone: snapshot.gone().into_iter().flatten().collect(),
    }))
}
