//! What a room writes to a browser.

use crate::PROTOCOL;
use crate::wire::from_room::{
    Body, Dressed, DressedArgs, FromRoom, FromRoomArgs, FromRoomBody, Snapshot, SnapshotArgs, Welcome, WelcomeArgs,
    finish_from_room_buffer,
};
use flatbuffers::{FlatBufferBuilder, UnionWIPOffset, WIPOffset};
use room::{PlayerId, SNAPSHOT_EVERY};

/// A player's welcome: the room's protocol, their number, and its rates.
#[must_use]
pub fn welcome_bytes(player: PlayerId) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let args = WelcomeArgs { protocol: PROTOCOL, player, tick_hz: rules::TICK_HZ, snapshot_every: SNAPSHOT_EVERY };
    let welcome = Welcome::create(&mut builder, &args).as_union_value();
    finished(builder, FromRoomBody::Welcome, welcome)
}

/// A player's snapshot, as the room built it for them.
#[must_use]
pub fn snapshot_bytes(snapshot: &room::Snapshot) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let bodies: Vec<Body> = snapshot.bodies.iter().map(|(player, body)| wire_body(*player, body)).collect();
    let dressed: Vec<_> = snapshot
        .dressed
        .iter()
        .map(|(player, dress)| {
            let dress = Some(builder.create_string(dress));
            Dressed::create(&mut builder, &DressedArgs { player: *player, dress })
        })
        .collect();
    let args = SnapshotArgs {
        tick: snapshot.tick,
        base: snapshot.base,
        acknowledged: snapshot.acknowledged,
        bodies: Some(builder.create_vector(&bodies)),
        gone: Some(builder.create_vector(&snapshot.gone)),
        dressed: Some(builder.create_vector(&dressed)),
    };
    let built = Snapshot::create(&mut builder, &args).as_union_value();
    finished(builder, FromRoomBody::Snapshot, built)
}

/// A player's body as it crosses: its state, exact, and nothing it reads as.
fn wire_body(player: PlayerId, body: &walker::Body) -> Body {
    let (over, [from_x, from_y, from_z], [to_x, to_y, to_z]) = (&body.over, body.over.from, body.over.to);
    Body::new(
        player,
        body.settled,
        body.x,
        body.y,
        body.z,
        body.vx,
        body.vy,
        body.vz,
        body.facing,
        from_x,
        from_y,
        from_z,
        to_x,
        to_y,
        to_z,
        over.lip,
        over.elapsed,
        over.ticks,
        body.mode as u8,
        body.crouched,
    )
}

fn finished(mut builder: FlatBufferBuilder, body_type: FromRoomBody, body: WIPOffset<UnionWIPOffset>) -> Vec<u8> {
    let message = FromRoom::create(&mut builder, &FromRoomArgs { body_type, body: Some(body) });
    finish_from_room_buffer(&mut builder, message);
    builder.finished_data().to_vec()
}
