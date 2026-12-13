//! What a room writes to a browser.

use crate::PROTOCOL;
use crate::wire::from_room::{
    Body, FromRoom, FromRoomArgs, FromRoomBody, Snapshot, SnapshotArgs, Welcome, WelcomeArgs, finish_from_room_buffer,
};
use flatbuffers::{FlatBufferBuilder, UnionWIPOffset, WIPOffset};
use room::{PlayerId, SNAPSHOT_EVERY};

/// A player's welcome: the room's protocol, their number, the room's clock, and its rates.
#[must_use]
pub fn welcome_bytes(player: PlayerId, tick: u64) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let args =
        WelcomeArgs { protocol: PROTOCOL, player, tick, tick_hz: rules::TICK_HZ, snapshot_every: SNAPSHOT_EVERY };
    let welcome = Welcome::create(&mut builder, &args).as_union_value();
    finished(builder, FromRoomBody::Welcome, welcome)
}

/// A player's snapshot, as the room built it for them.
#[must_use]
pub fn snapshot_bytes(snapshot: &room::Snapshot) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let bodies: Vec<Body> = snapshot
        .bodies
        .iter()
        .map(|(player, probe)| Body::new(*player, probe.x, probe.y, probe.vx, probe.vy))
        .collect();
    let args = SnapshotArgs {
        tick: snapshot.tick,
        base: snapshot.base,
        acknowledged: snapshot.acknowledged,
        held: snapshot.held,
        bodies: Some(builder.create_vector(&bodies)),
        gone: Some(builder.create_vector(&snapshot.gone)),
    };
    let built = Snapshot::create(&mut builder, &args).as_union_value();
    finished(builder, FromRoomBody::Snapshot, built)
}

fn finished(mut builder: FlatBufferBuilder, body_type: FromRoomBody, body: WIPOffset<UnionWIPOffset>) -> Vec<u8> {
    let message = FromRoom::create(&mut builder, &FromRoomArgs { body_type, body: Some(body) });
    finish_from_room_buffer(&mut builder, message);
    builder.finished_data().to_vec()
}
