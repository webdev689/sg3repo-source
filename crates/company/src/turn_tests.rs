use super::*;

const COMMANDS: usize = Command::ALL.len();

fn turn(seed: u32) -> Turn {
    let mut draw = mission::maths::Random { state: seed };
    let mut one = || draw.draw();
    Turn::of(&Input {
        held: Held {
            x: one() * 2. - 1.,
            z: one() * 9. - 4.5,
            turn: if one() < 0.5 { 0. } else { one() },
            tilt: 0.,
            sprint: one() < 0.5,
            aim: one() < 0.5,
            fire: one() < 0.5,
            interact: one() < 0.2,
            brake: one() < 0.2,
            mend: one() < 0.2,
            orbitals: one() < 0.2,
        },
        look: (one() < 0.5).then(|| (one() * 6. - 3., one() - 0.5)),
        acts: (0..(one() * 3.) as usize).map(|_| Act::Command(Command::ALL[(one() * 21.) as usize])).collect(),
    })
}

#[test]
fn turns_cross_whole_whoever_is_away() {
    let frames: Vec<Frame> = (0..200)
        .map(|tick: u32| {
            core::array::from_fn(|seat| {
                let at = tick * 4 + seat as u32;
                // One held on, one skipped to, one after another, and one away.
                (!at.is_multiple_of(7)).then(|| (if seat == 2 { tick * 3 } else { tick / 2 + 1 }, turn(at)))
            })
        })
        .collect();
    let (mut pen, mut out) = (Pen::default(), Vec::new());
    for frame in &frames {
        for (seat, taken) in frame.iter().enumerate() {
            pen.write(&mut out, seat, taken.as_ref());
        }
    }
    let (mut from, mut pen) = (Reader(&out), Pen::default());
    for frame in &frames {
        let read: Frame = core::array::from_fn(|seat| pen.read(&mut from, seat).expect("a turn"));
        assert_eq!(&read, frame);
    }
    assert!(from.0.is_empty());
    // A turn told is stepped with to the bit, however fine the stick it came from.
    let told = turn(5);
    assert_eq!(Turn::of(&told.input()), told);
}

#[test]
fn every_act_a_shared_mission_takes_crosses_and_no_other() {
    let settings = Act::Options(Options { assist: true, story: false, steady: true });
    let calls = (1..=PIECES as u32).map(|piece| Act::Call { piece });
    let taken = Command::ALL.map(Act::Command).into_iter().chain([Act::Take { slot: 3 }, settings]).chain(calls);
    for one in taken {
        assert_eq!(act(code(&one).expect("two bytes")), Some(one));
    }
    for never in [Act::Pause, Act::Title { save: true }, Act::Retry { flip_damage: false }, Act::Begin] {
        assert!(code(&never).is_none());
    }
    for wrong in [[0, COMMANDS as u8], [1, 4], [2, 8], [3, 0], [3, PIECES as u8 + 1], [4, 0]] {
        assert!(act(wrong).is_none());
    }
}

#[test]
fn nothing_done_in_two_turns_taken_as_one_is_lost() {
    let both = turn(3).with(turn(4));
    let [first, next] = [turn(3), turn(4)];
    assert_eq!(both.acts.len(), first.acts.len() + next.acts.len());
    assert_eq!(both.axes, next.axes);
    assert_eq!(both.keys & FIRE, (first.keys | next.keys) & FIRE);
    assert_eq!(both.keys & AIM, next.keys & AIM);
}

#[test]
fn combining_turns_never_truncates_commands_or_throws_a_beacon_on_its_selection_tick() {
    let one = |act| Turn { acts: std::vec![act], ..Turn::default() };
    let throw = one(Act::Command(Command::Ordnance));
    let choices = [Command::SelectGatling, Command::SelectSupply, Command::SelectStrike, Command::SelectBoost];
    for select in choices.map(Act::Command).into_iter().chain([Act::Call { piece: 1 }]) {
        let raised = one(select);
        assert!(!raised.can_combine(&throw));
        assert!(!raised.with(Turn::default()).can_combine(&throw));
    }
    let earlier = Turn { acts: std::vec![Act::Command(Command::Follow); ACTS_MOST - 1], ..Turn::default() };
    assert!(earlier.can_combine(&throw));
    let full = earlier.with(throw);
    assert_eq!(full.acts.last(), Some(&Act::Command(Command::Ordnance)));
    assert!(!full.can_combine(&one(Act::Command(Command::Reload))));
}

#[test]
fn bytes_that_are_no_turns_are_refused() {
    let mut draw = mission::maths::Random { state: 9 };
    let mut read = 0;
    for _ in 0..20_000 {
        // As many bytes that begin a turn as any others.
        let mut byte = || if draw.draw() < 0.5 { 1 << (draw.draw() * 8.) as u8 } else { (draw.draw() * 256.) as u8 };
        let bytes: Vec<u8> = (0..24).map(|_| byte()).skip_while(|byte| *byte > 40).collect();
        for (_, turn) in turns(&bytes).unwrap_or_default() {
            read += 1;
            let input = turn.input();
            assert!(input.held.x.abs() <= 4. && input.held.z.abs() <= 4. && input.acts.len() <= ACTS_MOST);
            assert!(input.look.is_none_or(|(yaw, pitch)| yaw.is_finite() && pitch.is_finite()));
        }
    }
    assert!(read > 100, "no bytes were ever read");
    assert!(turns(&[AWAY]).is_none() && turns(&[LOOK, 0, 0, 192, 127, 0, 0, 0, 0]).is_none());
}

#[test]
fn cargo_uses_the_full_word_and_never_repeats_on_a_held_turn() {
    let acts = alloc::vec![Act::Cargo(1), Act::Take { slot: 2 }, Act::Cargo(u32::MAX)];
    let order = Turn::of(&Input { acts: acts.clone(), ..Input::default() });
    let mut bytes = Vec::new();
    Pen::default().write(&mut bytes, 0, Some(&(1, order)));
    let read = turns(&bytes).unwrap();
    assert_eq!(read[0].1.acts, acts);
    assert!(read[0].1.held_on().acts.is_empty());
    assert!(turns(&bytes[..bytes.len() - 1]).is_none());
    assert!(turns(&[ACTS, 1, 4, 0, 0, 0, 0]).is_none());
}
