//! What a room writes to a browser.

use crate::PROTOCOL;
use crate::wire::from_room::{
    FromRoom, FromRoomArgs, FromRoomBody, Stepped, SteppedArgs, Welcome, WelcomeArgs, finish_from_room_buffer,
};
use flatbuffers::{FlatBufferBuilder, UnionWIPOffset, WIPOffset};
use room::PlayerId;

/// A player's welcome: the room's protocol, their number, its rate, and what it made their run from: the file it
/// resumes, its JSON (`None` for none), and its seed.
#[must_use]
pub fn welcome_bytes(player: PlayerId, saved: Option<&str>, seed: u32) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let saved = saved.map(|saved| builder.create_string(saved));
    let args = WelcomeArgs { protocol: PROTOCOL, player, tick_hz: rules::TICK_HZ, saved, seed };
    let welcome = Welcome::create(&mut builder, &args).as_union_value();
    finished(builder, FromRoomBody::Welcome, welcome)
}

/// How a player's run stands after the room's last tick.
#[must_use]
pub fn stepped_bytes(stepped: room::Stepped) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let args = SteppedArgs { sequence: stepped.sequence, fingerprint: stepped.fingerprint };
    let built = Stepped::create(&mut builder, &args).as_union_value();
    finished(builder, FromRoomBody::Stepped, built)
}

fn finished(mut builder: FlatBufferBuilder, body_type: FromRoomBody, body: WIPOffset<UnionWIPOffset>) -> Vec<u8> {
    let message = FromRoom::create(&mut builder, &FromRoomArgs { body_type, body: Some(body) });
    finish_from_room_buffer(&mut builder, message);
    builder.finished_data().to_vec()
}
