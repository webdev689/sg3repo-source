//! The armory and the room share a fixed table. The issued pattern, grade and + select a stroke.
//! No serial, mastery or player-supplied damage reaches this table.
use super::Move;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) enum Melee {
    #[default]
    Honorblade,
    Shiv,
    Cleaver,
    Estoc,
}

impl Melee {
    const ALL: [Self; 4] = [Self::Honorblade, Self::Shiv, Self::Cleaver, Self::Estoc];

    pub(crate) const fn name(self) -> &'static str {
        match self {
            Self::Honorblade => "honorblade",
            Self::Shiv => "shiv",
            Self::Cleaver => "cleaver",
            Self::Estoc => "estoc",
        }
    }

    pub(crate) fn read(id: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|item| item.name() == id)
    }

    pub(super) fn damage(self, cut: Move, tier: u32, plus: u32) -> f64 {
        let scale = POWER[tier as usize] + STEP * plus;
        let base = self.stroke(cut).damage as u32;
        f64::from((base * scale + 50) / 100)
    }

    pub(super) fn stroke(self, cut: Move) -> &'static Stroke {
        &STROKES[self as usize][cut as usize]
    }
}

#[derive(Clone, Copy)]
pub(super) struct Stroke {
    pub ms: f64,
    pub damage: f64,
    pub reach: f64,
}

// Compile the numeric triples once, as with the hit rig in casualty/targets.rs.
// Match the keys as well as the dimensions so reordering a row can never silently swap two moves.
const TABLE: &[u8] = include_bytes!("../../../../shared/crew/meleeStats.ts");
struct Rows(usize);
impl Rows {
    const fn space(&mut self) {
        while TABLE[self.0].is_ascii_whitespace() {
            self.0 += 1;
        }
    }

    const fn expect(&mut self, word: &str) {
        self.space();
        let mut i = 0;
        while i < word.len() {
            assert!(TABLE[self.0] == word.as_bytes()[i], "unexpected melee table key or delimiter");
            self.0 += 1;
            i += 1;
        }
    }

    const fn whole(&mut self) -> u16 {
        self.space();
        assert!(TABLE[self.0].is_ascii_digit());
        let mut n = 0;
        while TABLE[self.0].is_ascii_digit() {
            n = n * 10 + (TABLE[self.0] - b'0') as u16;
            self.0 += 1;
        }
        n
    }

    const fn stroke(&mut self, cut: Move) -> Stroke {
        self.expect(cut.clip().0);
        self.expect(":");
        self.expect("[");
        let ms = self.whole();
        self.expect(",");
        let damage = self.whole();
        self.expect(",");
        let mut reach = self.whole() * 10;
        if TABLE[self.0] == b'.' {
            self.0 += 1;
            assert!(TABLE[self.0].is_ascii_digit());
            reach += (TABLE[self.0] - b'0') as u16;
            self.0 += 1;
        }
        self.expect("]");
        self.expect(",");
        let attacks = !matches!(cut, Move::Draw | Move::Sheathe);
        assert!(ms > 0 && (damage > 0) == attacks && (reach > 0) == attacks);
        Stroke { ms: ms as f64, damage: damage as f64, reach: reach as f64 / 10. }
    }
}

type Strokes = [[Stroke; Move::ALL.len()]; Melee::ALL.len()];
static STROKES: Strokes = DATA.0;
const POWER: [u32; 5] = DATA.1;
/// What each + adds, in hundredths of the base damage.
const STEP: u32 = DATA.2;
const DATA: (Strokes, [u32; 5], u32) = {
    let mut rows = Rows(0);
    while TABLE[rows.0] != b'=' {
        rows.0 += 1;
    }
    rows.expect("=");
    rows.expect("{");
    let mut data = [[Stroke { ms: 0., damage: 0., reach: 0. }; Move::ALL.len()]; Melee::ALL.len()];
    let mut i = 0;
    while i < Melee::ALL.len() {
        let weapon = Melee::ALL[i];
        rows.expect(weapon.name());
        rows.expect(":");
        rows.expect("{");
        let mut j = 0;
        while j < Move::ALL.len() {
            let cut = Move::ALL[j];
            data[weapon as usize][cut as usize] = rows.stroke(cut);
            j += 1;
        }
        rows.expect("}");
        rows.expect(",");
        i += 1;
    }
    rows.expect("}");
    while TABLE[rows.0] != b'=' {
        rows.0 += 1;
    }
    rows.expect("=");
    rows.expect("[");
    let mut scale = [0; 5];
    let mut grade = 0;
    while grade < 5 {
        if grade > 0 {
            rows.expect(",");
        }
        scale[grade] = rows.whole() as u32;
        assert!(scale[grade] >= 100 && scale[grade] <= 200 && (grade == 0 || scale[grade] > scale[grade - 1]));
        grade += 1;
    }
    rows.expect("]");
    while TABLE[rows.0] != b'=' {
        rows.0 += 1;
    }
    rows.expect("=");
    let step = rows.whole() as u32;
    assert!(step > 0 && step <= 10);
    (data, scale, step)
};

#[cfg(test)]
mod grades {
    use super::*;
    #[test]
    fn each_blade_has_five_grades_and_ten_steps_for_all_seven_strikes() {
        for blade in Melee::ALL {
            for cut in Move::ALL {
                let base = blade.stroke(cut).damage;
                assert_eq!(blade.damage(cut, 0, 0), base);
                for grade in 0..=4 {
                    if base == 0. {
                        assert_eq!(blade.damage(cut, grade, 10), 0.);
                        continue;
                    }
                    assert!(grade == 0 || blade.damage(cut, grade, 0) > blade.damage(cut, grade - 1, 0));
                    assert!(blade.damage(cut, grade, 10) >= blade.damage(cut, grade, 0) + (base * 0.3).floor());
                }
            }
        }
        assert_eq!(Melee::Cleaver.damage(Move::Heavy, 4, 0), 163.);
        assert_eq!(Melee::Cleaver.damage(Move::Heavy, 4, 10), 198.);
    }
}
