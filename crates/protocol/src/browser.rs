//! A browser's side of the messages, in Rust: what a page writes to its room and reads back, as the TypeScript does
//! it, so tests in Rust speak to a room as a page does.

use crate::wire::from_room::{self, FROM_ROOM_IDENTIFIER, root_as_from_room};
use crate::wire::to_room::{
    self, Dress, DressArgs, Hello, HelloArgs, Inputs, InputsArgs, ToRoom, ToRoomArgs, ToRoomBody, finish_to_room_buffer,
};
use flatbuffers::{FlatBufferBuilder, UnionWIPOffset, WIPOffset};
use room::PlayerId;
use walker::{Mode, Over};

/// A welcome, as read.
#[derive(Debug, PartialEq, Eq)]
pub struct Welcome {
    pub protocol: u32,
    pub player: PlayerId,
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
            let held = &input.controls;
            let controls =
                to_room::Controls::new(held.forward, held.sideways, held.yaw, held.run, held.crouch, held.jump);
            to_room::Input::new(input.sequence, input.seen, &controls)
        })
        .collect();
    let args = InputsArgs { inputs: Some(builder.create_vector(&wire)) };
    let built = Inputs::create(&mut builder, &args).as_union_value();
    finished(builder, ToRoomBody::Inputs, built)
}

/// What the player wears, as the page writes it.
#[must_use]
pub fn dress_bytes(dress: &str) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let dress = Some(builder.create_string(dress));
    let built = Dress::create(&mut builder, &DressArgs { dress }).as_union_value();
    finished(builder, ToRoomBody::Dress, built)
}

fn finished(mut builder: FlatBufferBuilder, body_type: ToRoomBody, body: WIPOffset<UnionWIPOffset>) -> Vec<u8> {
    let message = ToRoom::create(&mut builder, &ToRoomArgs { body_type, body: Some(body) });
    finish_to_room_buffer(&mut builder, message);
    builder.finished_data().to_vec()
}

/// A body as it crossed; `None` when it is none: its mode none of the walker's, or a number of it not finite.
fn body_of(body: &from_room::Body) -> Option<walker::Body> {
    let mode = Mode::ALL.into_iter().find(|mode| *mode as u8 == body.mode())?;
    let over = Over {
        from: [body.from_x(), body.from_y(), body.from_z()],
        to: [body.to_x(), body.to_y(), body.to_z()],
        lip: body.lip(),
        elapsed: body.elapsed(),
        ticks: body.ticks(),
    };
    let read = walker::Body {
        x: body.x(),
        y: body.y(),
        z: body.z(),
        vx: body.vx(),
        vy: body.vy(),
        vz: body.vz(),
        facing: body.facing(),
        mode,
        crouched: body.crouched(),
        settled: body.settled(),
        over,
    };
    read.is_finite().then_some(read)
}

/// Reads a room's message; `None` when it is not one this page reads, or holds a body that is none.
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
            tick_hz: welcome.tick_hz(),
            snapshot_every: welcome.snapshot_every(),
        }));
    }
    let snapshot = message.body_as_snapshot()?;
    let bodies = snapshot.bodies().into_iter().flatten().map(|body| Some((body.player(), body_of(body)?)));
    Some(FromRoom::Snapshot(room::Snapshot {
        tick: snapshot.tick(),
        base: snapshot.base(),
        acknowledged: snapshot.acknowledged(),
        bodies: bodies.collect::<Option<_>>()?,
        gone: snapshot.gone().into_iter().flatten().collect(),
        dressed: snapshot
            .dressed()
            .into_iter()
            .flatten()
            .map(|dressed| (dressed.player(), dressed.dress().unwrap_or_default().into()))
            .collect(),
    }))
}
