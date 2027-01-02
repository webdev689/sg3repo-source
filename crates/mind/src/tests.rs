//! Toy worlds. None of them tells the mind what to feel: each only lets things happen to it.

use crate::*;
use alloc::vec;
use alloc::vec::Vec;

struct Dice(u64);

impl Dice {
    fn next(&mut self) -> f64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 11) as f64 / (1_u64 << 53) as f64
    }
}

fn mean(all: &[f64]) -> f64 {
    all.iter().sum::<f64>() / all.len() as f64
}

/// How often someone stood beside it, and how often it must find them gone before it half stops expecting them.
fn absences(known: usize) -> (usize, f64) {
    let mut mind = Mind::default();
    for _ in 0..known {
        mind.see(&PLAIN, &[20], 1, &[0., 0., 1.]);
    }
    let missed = mind.clone().learn(&PLAIN, 0, &[20], 1, &[0.; KINDS]).turn;
    let mut times = 0;
    while mind.expect(&PLAIN, &[20], 1).worth[KIN] > 0.5 {
        mind.see(&PLAIN, &[20], 1, &[0.; KINDS]);
        times += 1;
    }
    (times, missed)
}

#[test]
fn surprise_falls_as_a_world_becomes_known_and_leaps_when_it_changes() {
    let (mut mind, mut dice) = (Mind::default(), Dice(7));
    // What comes is never quite the same twice.
    let mut days = |harm: f64, gain: f64| -> Vec<f64> {
        let mut day = || {
            let chance = (dice.next() - 0.5) * 0.3;
            mind.learn(&PLAIN, 0, &[1, 2], 1, &[harm + chance, gain - chance, 0.]).size
        };
        (0..30).map(|_| day()).collect()
    };
    let (new, known, changed) = (days(0.1, 0.8), days(0.1, 0.8), days(0.8, 0.1));
    assert!(new[0] > 2. * mean(&known) && changed[0] > 3. * mean(&known), "{new:?} {known:?} {changed:?}");
    assert!(mean(&changed[10..]) < changed[0] / 3., "{changed:?}");
}

#[test]
fn what_is_always_wild_stops_surprising_it() {
    let (mut mind, mut dice) = (Mind::default(), Dice(3));
    let mut day = |mind: &mut Mind| {
        let harm = if dice.next() < 0.3 { 1.5 } else { 0. };
        mind.learn(&PLAIN, 0, &[1], 1, &[harm, 0., 0.]).size
    };
    let first: Vec<f64> = (0..20).map(|_| day(&mut mind)).collect();
    let later: Vec<f64> = (0..400).map(|_| day(&mut mind)).collect();
    let harm = mind.expect(&PLAIN, &[1], 1).worth[HARM];
    assert!(mean(&later[300..]) < mean(&first), "{} {}", mean(&later[300..]), mean(&first));
    assert!((0.25..0.7).contains(&harm), "it comes to expect the run of it: {harm}");
}

/// A corridor: five steps to a trap. Nothing hurts until the end.
#[test]
fn it_comes_to_fear_a_bad_end_sooner_and_sooner() {
    let mut mind = Mind::default();
    let fear = |mind: &Mind, step: u16| mind.expect(&PLAIN, &[10 + step], 1).worth[HARM];
    let mut before = [0.; 5];
    for walk in 0..60 {
        for step in 0..5_u16 {
            let (harm, next) = if step == 4 { (1., 0.) } else { (0., fear(&mind, step + 1)) };
            mind.learn(&PLAIN, 0, &[10 + step], 1, &[harm + PLAIN.sight * next, 0., 0.]);
        }
        if walk == 1 {
            before = core::array::from_fn(|step| fear(&mind, step as u16));
        }
    }
    let after: [f64; 5] = core::array::from_fn(|step| fear(&mind, step as u16));
    assert!(after[3] > before[3] + 0.2 && after[2] > 0.25, "{before:?} {after:?}");
    assert!(after.windows(2).all(|pair| pair[0] < pair[1]), "nearer is worse: {after:?}");
}

#[test]
fn it_tries_the_unknown_when_calm_and_keeps_to_what_it_knows_when_afraid() {
    let mut mind = Mind::default();
    for _ in 0..30 {
        mind.learn(&PLAIN, 0, &[1], 1, &[0., 0.05, 0.]);
        mind.learn(&PLAIN, 0, &[2], 1, &[0.9, 0.9, 0.]);
        mind.learn(&PLAIN, 0, &[2], 2, &[0.95, 0.9, 0.]);
    }
    let free = |may: &[u16]| may.iter().map(|&act| (act, 0.)).collect::<Vec<_>>();
    let act = |cues: &[u16], may: &[u16]| mind.choose(&PLAIN, cues, &free(may)).map(|choice| choice.act);
    assert_eq!(act(&[1], &[1, 3]), Some(3), "calm: the thing it has never done");
    assert_eq!(act(&[2], &[1, 2]), Some(1), "afraid: the lesser harm");
    assert_eq!(mind.choose(&PLAIN, &[1], &[]), None);
}

/// Something pays only when two things are so at once, or neither. No single cue says so.
#[test]
fn it_makes_an_idea_of_two_things_that_matter_only_together() {
    let (mut mind, mut dice) = (Mind::default(), Dice(11));
    let mut late = vec![];
    for turn in 0..900 {
        let (one, two) = (dice.next() < 0.5, dice.next() < 0.5);
        let mut cues = vec![if one { 1 } else { 2 }, if two { 3 } else { 4 }];
        cues.extend((5..9).filter(|_| dice.next() < 0.5));
        let good = if one == two { 0.8 } else { -0.8 };
        if turn >= 750 {
            late.push((mind.expect(&PLAIN, &cues, 1).worth[GAIN] - good).abs());
        }
        mind.learn(&PLAIN, 0, &cues, 1, &[0., good, 0.]);
    }
    assert!(mean(&late) < 0.3, "{} {:?}", mean(&late), mind.ideas());
    assert!(mind.ideas().iter().any(|idea| [[1, 3], [2, 4], [1, 4], [2, 3]].contains(&idea.pair)));
}

/// Three things at once: an idea is half of the next.
#[test]
fn it_builds_ideas_on_ideas() {
    let (mut mind, mut dice) = (Mind::default(), Dice(5));
    let mut late = vec![];
    for turn in 0..2500 {
        let cues: Vec<u16> = (1..5).filter(|_| dice.next() < 0.6).collect();
        let good = if [1, 2, 3].iter().all(|cue| cues.contains(cue)) { 1. } else { 0. };
        if turn >= 2200 {
            late.push((mind.expect(&PLAIN, &cues, 1).worth[GAIN] - good).abs());
        }
        mind.learn(&PLAIN, 0, &cues, 1, &[0., good, 0.]);
    }
    assert!(mind.ideas().iter().any(|idea| idea.pair[1] >= IDEAS), "{:?}", mind.ideas());
    assert!(mean(&late) < 0.12, "{}", mean(&late));
}

/// Cue 20 is a friend, and act 1 is their coming when it is down.
#[test]
fn a_friend_who_fails_it_once_is_a_greater_blow_than_a_stranger() {
    let fail = |times: usize| {
        let mut mind = Mind::default();
        for _ in 0..times {
            mind.learn(&PLAIN, 0, &[20, 3], 1, &[0., 0., 1.]);
        }
        mind.learn(&PLAIN, 0, &[20, 3], 1, &[0., 0., -1.])
    };
    let (stranger, known, friend) = (fail(0), fail(3), fail(40));
    assert!(friend.size > known.size && known.size > stranger.size, "{stranger:?} {known:?} {friend:?}");
    assert!(friend.turn < stranger.turn, "{stranger:?} {friend:?}");
}

/// Two it has known for long: one always came when it was down, and the other now and then. Both fail it today.
#[test]
fn trust_that_was_never_broken_breaks_at_once_and_has_to_be_won_back() {
    let (mut mind, mut dice) = (Mind::default(), Dice(13));
    let (true_one, other) = (20_u16, 21_u16);
    let trust = |mind: &Mind, who: u16| mind.expect(&PLAIN, &[who], 1);
    let day = |mind: &mut Mind, who: u16, comes: bool| {
        mind.learn(&PLAIN, 0, &[who], 1, &[0., f64::from(u8::from(comes)), 0.]);
    };
    for _ in 0..40 {
        day(&mut mind, true_one, true);
        day(&mut mind, other, dice.next() < 0.5);
        mind.rest(&PLAIN);
    }
    let (sure, never) = (trust(&mind, true_one), trust(&mind, other));
    assert!(sure.worth[GAIN] > 0.95 && (0.3..0.7).contains(&never.worth[GAIN]), "{sure:?} {never:?}");
    assert!(sure.usual < 0.03 && never.usual > 0.1, "it can read one of them, and never the other: {sure:?} {never:?}");
    let nights = |mind: &mut Mind| (0..3).for_each(|_| mind.rest(&PLAIN));
    let (mut left, mut shrugs) = (mind.clone(), mind.clone());
    day(&mut left, true_one, false);
    let at_once = trust(&left, true_one);
    assert!(at_once.worth[GAIN] < 0.5 && at_once.usual > 0.1, "it no longer knows what to make of them: {at_once:?}");
    nights(&mut left);
    day(&mut shrugs, other, false);
    nights(&mut shrugs);
    let lost = [sure.worth[GAIN] - trust(&left, true_one).worth[GAIN], {
        never.worth[GAIN] - trust(&shrugs, other).worth[GAIN]
    }];
    assert!(lost[0] > 0.3 && lost[0] > 4. * lost[1], "what it lost in each: {lost:?}");
    let mut again = 0;
    while trust(&left, true_one).worth[GAIN] < 0.9 {
        day(&mut left, true_one, true);
        again += 1;
    }
    assert!((8..40).contains(&again), "and won back with {again} times more");
}

#[test]
fn what_it_was_sure_of_goes_soft_with_the_nights_and_what_it_expects_stays() {
    let mut mind = Mind::default();
    for _ in 0..20_000 {
        mind.see(&PLAIN, &[1], 1, &[0., 0.2, 0.]);
    }
    let sure = mind.expect(&PLAIN, &[1], 1);
    (0..300).for_each(|_| mind.rest(&PLAIN));
    let soft = mind.expect(&PLAIN, &[1], 1);
    assert!(soft.doubt > 5. * sure.doubt && soft.doubt < 0.0021, "{sure:?} {soft:?}");
    assert_eq!(soft.worth, sure.worth);
}

/// Nobody tells it that they are gone.
#[test]
fn it_goes_on_expecting_someone_who_is_gone_and_longer_the_longer_it_knew_them() {
    let (brief, long) = (absences(3), absences(200));
    assert!(long.0 >= brief.0 + 3, "{brief:?} {long:?}");
    assert!(long.1 < brief.1 && brief.1 < 0., "and it is the sadder for it: {brief:?} {long:?}");
}

#[test]
fn a_nights_rest_makes_it_surer_of_what_shook_it_for_three_nights() {
    let mut mind = Mind::default();
    mind.learn(&PLAIN, 7, &[1], 2, &[1., 0., 0.]);
    let mut doubts = vec![mind.expect(&PLAIN, &[1], 2).doubt];
    let mut harms = vec![mind.expect(&PLAIN, &[1], 2).worth[HARM]];
    for _ in 0..5 {
        mind.rest(&PLAIN);
        let guess = mind.expect(&PLAIN, &[1], 2);
        doubts.push(guess.doubt);
        harms.push(guess.worth[HARM]);
    }
    assert!(harms[1] > harms[0] && harms[3] > harms[2] && doubts[3] < doubts[0], "{harms:?} {doubts:?}");
    assert_eq!(harms[3], harms[5], "then it only remembers");
    assert_eq!((mind.scenes()[0].when, mind.scenes()[0].nights), (7, 5));
}

#[test]
fn an_apprentice_gets_the_lesson_and_not_the_memory() {
    let (mut teacher, mut dice) = (Mind::default(), Dice(11));
    for _ in 0..900 {
        let (one, two) = (dice.next() < 0.5, dice.next() < 0.5);
        let cues = [if one { 1 } else { 2 }, if two { 3 } else { 4 }];
        teacher.learn(&PLAIN, 0, &cues, 1, &[0., if one == two { 0.8 } else { -0.8 }, 0.]);
    }
    let mut student = Mind::default();
    teacher.teach(&mut student, &PLAIN, 0.8);
    let (told, lived) = (student.expect(&PLAIN, &[1, 3], 1), teacher.expect(&PLAIN, &[1, 3], 1));
    assert!(told.worth[GAIN] > 0.3 && told.worth[GAIN] < lived.worth[GAIN] + 0.01, "{told:?} {lived:?}");
    assert!(told.doubt > lived.doubt, "told is not lived");
    assert!(student.expect(&PLAIN, &[1, 4], 1).worth[GAIN] < -0.3, "the invention passes on whole");
    assert!(student.scenes().is_empty() && !student.ideas().is_empty());
    let twice = student.clone();
    teacher.teach(&mut student, &PLAIN, 0.);
    assert_eq!(student.links(), twice.links(), "and nothing from one it does not trust");
}

#[test]
fn it_says_why() {
    let mut mind = Mind::default();
    for _ in 0..40 {
        mind.learn(&PLAIN, 0, &[1], 1, &[0., 0.1, 0.]);
        mind.learn(&PLAIN, 0, &[1, 2], 1, &[0.9, 0.1, 0.]);
        mind.learn(&PLAIN, 0, &[1, 2], 2, &[0., 0.1, 0.]);
    }
    let choice = mind.choose(&PLAIN, &[1, 2], &[(1, 0.), (2, 0.)]).expect("it may do something");
    assert_eq!((choice.act, choice.over.map(|(act, _)| act)), (2, Some(1)));
    let why = mind.why(&PLAIN, &[1, 2], 2, Some(1));
    assert_eq!(why[0].0, 2, "what made the other bad: {why:?}");
}

/// Everything a busy life leaves, written down and read back.
fn lived() -> Mind {
    let (mut mind, mut dice) = (Mind::default(), Dice(21));
    for when in 0..4000 {
        let cues: Vec<u16> = (1..90).filter(|_| dice.next() < 0.1).collect();
        let act = 1 + (dice.next() * 9.) as u16;
        let came = core::array::from_fn(|_| dice.next() * 2. - 1.);
        mind.learn(&PLAIN, when, &cues, act, &came);
    }
    mind
}

#[test]
fn a_mind_has_its_bounds_and_is_written_down_and_read_back_whole() {
    let mind = lived();
    assert!(mind.links().len() <= MOST_LINKS && mind.scenes().len() <= MOST_SCENES && mind.ideas().len() <= MOST_IDEAS);
    let text = mind.write();
    assert!(text.len() < 16_000, "{}", text.len());
    let read = Mind::read(&text).expect("what it wrote it can read");
    assert_eq!(read.write(), text, "to the letter");
    assert_eq!(read.links().len(), mind.links().len());
    assert!(text.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'.' || byte == b'-'));
    for end in [0, 1, 2, text.len() / 2, text.len() - 1] {
        assert_eq!(Mind::read(&text[..end]), None, "half a mind is none: {end}");
    }
    assert_eq!(Mind::read(&(text + "1.")), None);
    let lessons = Mind::read(&mind.write_lessons()).expect("its lessons alone");
    assert!(lessons.scenes().is_empty() && lessons.links().len() == mind.links().len());
}

/// Whatever it is fed: one act and endless cues, endless acts, a scene too full to keep whole, and one pair for ever.
#[test]
fn no_life_makes_a_mind_that_cannot_be_read_back() {
    let (mut one, mut many, mut same, mut dice) = (Mind::default(), Mind::default(), Mind::default(), Dice(4));
    for turn in 0..1500_u16 {
        let came = [dice.next(), dice.next(), 0.];
        let crowd: Vec<u16> = (1..46).map(|n| (turn.wrapping_mul(7) + n * 31) % 3000 + 1).collect();
        one.learn(&PLAIN, 0, &crowd, 1, &came);
        many.learn(&PLAIN, 0, &[turn % 9 + 1], turn % 600 + 1, &came);
    }
    for _ in 0..30_000 {
        same.learn(&PLAIN, 0, &[1, 2], 1, &[dice.next(), 0., 0.]);
    }
    for mind in [&one, &many, &same] {
        assert!(mind.links().len() <= MOST_LINKS, "{}", mind.links().len());
        let read = Mind::read(&mind.write()).expect("what it wrote it can read");
        assert_eq!(read.write(), mind.write());
    }
}

#[test]
fn a_nature_is_written_down_and_read_back_and_an_unsound_one_is_none() {
    assert_eq!(Nature::read(&PLAIN.write()), Some(PLAIN));
    for unsound in [
        Nature { needs: [1., 1., 1.], ..PLAIN },
        Nature { open: 0., ..PLAIN },
        Nature { sight: 1., ..PLAIN },
        Nature { wonder: -1., ..PLAIN },
    ] {
        assert_eq!(Nature::read(&unsound.write()), None, "{unsound:?}");
    }
}

#[test]
fn it_forgets_a_person_whole() {
    let mut mind = lived();
    mind.learn(&PLAIN, 9999, &[20, 21], 3, &[5., 0., 0.]);
    mind.forget(20);
    let clean = |mind: &Mind, cue: u16| {
        !mind.links().iter().any(|link| link.cue == cue)
            && !mind.ideas().iter().any(|idea| idea.pair.contains(&cue))
            && !mind.scenes().iter().any(|scene| scene.cues.contains(&cue))
    };
    assert!(clean(&mind, 20) && !clean(&mind, 21));
    assert!(Mind::read(&mind.write()).is_some(), "what is left is a whole mind");
}

#[test]
fn a_person_stands_for_a_seat_and_back_again() {
    let mind = lived();
    let mut away = mind.clone();
    away.rename(|cue| if cue == 30 { Some(95) } else { Some(cue) });
    assert!(!away.links().iter().any(|link| link.cue == 30) && Mind::read(&away.write()).is_some());
    let (here, there) = (mind.expect(&PLAIN, &[30, 7], 4), away.expect(&PLAIN, &[95, 7], 4));
    assert!((here.worth[HARM] - there.worth[HARM]).abs() < 1e-12);
    away.rename(|cue| if cue == 95 { None } else { Some(cue) });
    assert!(!away.links().iter().any(|link| link.cue == 95), "and whoever has no seat is left behind");
}

/// What a person is called at home: that they are about, and that they lie there.
const fn called(person: u16) -> [u16; 2] {
    [PEOPLE + person * 3, PEOPLE + person * 3 + 2]
}

#[test]
fn it_goes_with_whom_it_knows_there_and_comes_home_to_everybody() {
    let mut mind = Mind::default();
    let ([ada, ada_down], [bo, _]) = (called(7), called(9000));
    for _ in 0..40 {
        mind.learn(&PLAIN, 5, &[3, ada], 2, &[0., 0.5, 0.]);
        mind.learn(&PLAIN, 6, &[3, bo], 2, &[0.5, 0., 0.]);
        mind.learn(&PLAIN, 7, &[ada_down], 8, &[0., 0., 1.]);
    }
    let before = mind.clone();
    let party = Party { seats: [None, None, Some(7), Some(12)], gone: [None; MISSED] };
    let sent = mind.sent(&party);
    assert!(sent.scenes().is_empty() && sent.links().iter().all(|link| link.cue < PEOPLE), "only seats: {sent:?}");
    assert_eq!(sent.expect(&PLAIN, &[3, WHO + 2], 2).worth, mind.expect(&PLAIN, &[3, ada], 2).worth);
    assert!(sent.knows(LIES + 2) && !sent.knows(WHO + 3));
    // Nothing happened there, so nothing is different at home.
    mind.bring(sent.clone(), &PLAIN, 90, &party);
    assert_eq!(mind.write_lessons(), before.write_lessons());
    assert_eq!(mind.scenes().len(), before.scenes().len());

    let mut away = Mind::read(&sent.write()).expect("what it was sent with");
    for _ in 0..40 {
        away.learn(&PLAIN, 3, &[3, WHO + 2], 2, &[1., 0., 0.]);
        away.learn(&PLAIN, 4, &[WHO + 3], 32, &[0., 1., 0.]);
    }
    mind.bring(away, &PLAIN, 90, &party);
    let harm = |mind: &Mind, who: u16| mind.expect(&PLAIN, &[3, who], 2).worth[HARM];
    assert!(harm(&mind, ada) > harm(&before, ada) + 0.5, "whom it went with");
    assert!(mind.knows(called(12)[0]), "and whom it met there");
    let of_bo = |mind: &Mind| mind.links().iter().find(|link| link.cue == bo).copied();
    assert_eq!(of_bo(&mind), of_bo(&before), "and whoever was not there");
    assert!(mind.scenes().iter().any(|scene| scene.when == 90 && scene.cues.contains(&ada)));
    assert!(mind.scenes().iter().any(|scene| scene.when == 6 && scene.cues.contains(&bo)));
    assert!(Mind::read(&mind.write()).is_some());
}

/// Whatever a life left, and whoever it goes with, what comes home can be written down, and what stayed is still there.
#[test]
fn nothing_it_holds_of_who_stayed_behind_is_lost_while_there_is_room() {
    let mut dice = Dice(33);
    for _ in 0..20 {
        let mut mind = Mind::default();
        for when in 0..900 {
            let mut cues: Vec<u16> = (1..12).filter(|_| dice.next() < 0.2).collect();
            cues.push(called((dice.next() * 5.) as u16)[0]);
            let came = core::array::from_fn(|_| dice.next() * 2. - 1. + f64::from(u8::from(cues.len() > 3)));
            mind.learn(&PLAIN, when, &cues, 1 + (dice.next() * 4.) as u16, &came);
        }
        let party = Party { seats: [Some(0), None, Some(3), None], gone: [Some(1), None] };
        let mut away = mind.sent(&party);
        for when in 0..200 {
            let cues = [1 + (dice.next() * 10.) as u16, WHO + 2 * (dice.next() * 2.) as u16];
            away.learn(&PLAIN, when, &cues, 1 + (dice.next() * 4.) as u16, &[dice.next(), dice.next(), 0.]);
        }
        let before = mind.clone();
        mind.bring(Mind::read(&away.write()).expect("a whole mind"), &PLAIN, 1000, &party);
        for person in [1, 2, 4] {
            let [who, _] = called(person);
            for act in 1..5 {
                let says = |mind: &Mind| {
                    mind.links().iter().find(|link| (link.act, link.cue) == (act, who)).map(|link| link.worth)
                };
                assert_eq!(says(&mind), says(&before), "{person} {act}");
            }
        }
        assert_eq!(Mind::read(&mind.write()).expect("a whole mind").write(), mind.write());
    }
}
