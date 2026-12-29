//! A Conquest column lends four calls to each commander on deployment. A loan lives only in
//! their mission's Calls. It never equips, upgrades or unlocks anything in the account.

use super::{
    ARTILLERY, BARRAGE, BEAM, Calls, FLAMETHROWER, GATLING, LOBBER, MASTIFF, MEERKAT_AUTOCANNON, MEERKAT_CANNON,
    MEERKAT_LAUNCHER, PACK, PANTHER, PANTHER_SUPPLY, RAILCANNON, STRAFE, WALKING,
};
use crate::operation::Operation;
use crate::refit::other_pack;

impl Calls {
    pub(crate) fn attach(&mut self, operation: &Operation) {
        self.column = match operation {
            Operation::Conquest(fight) => fight.order().map(|order| self.issue(order)),
            _ => None,
        };
    }

    /// The army's motor pool, special weapon, close air support and stand-off fire. The operation
    /// chooses its first choices. Each occupied hardpoint frees that issue for a different payload.
    fn issue(&self, order: u8) -> [u32; 4] {
        let mut row = [0; 4];
        let (hull, gun, air, fire) = match order {
            1 => (PANTHER, FLAMETHROWER, STRAFE, WALKING),
            2 => (MEERKAT_CANNON, LOBBER, ARTILLERY, BARRAGE),
            3 => (MEERKAT_AUTOCANNON, GATLING, STRAFE, BEAM),
            4 => (PANTHER_SUPPLY, PACK, STRAFE, RAILCANNON),
            5 => (MASTIFF, LOBBER, STRAFE, WALKING),
            6 => (MEERKAT_LAUNCHER, FLAMETHROWER, ARTILLERY, BEAM),
            _ => (PANTHER, LOBBER, STRAFE, RAILCANNON),
        };
        for (i, first) in [hull, gun, air, fire].into_iter().enumerate() {
            let spares: &[u32] = match i {
                0 => &[PANTHER, MEERKAT_CANNON, MASTIFF, MEERKAT_AUTOCANNON, PANTHER_SUPPLY],
                1 => &[LOBBER, FLAMETHROWER, GATLING, PACK, BEAM],
                2 => &[STRAFE, ARTILLERY, BARRAGE, WALKING, BEAM, RAILCANNON],
                _ => &[RAILCANNON, WALKING, BEAM, BARRAGE, STRAFE, ARTILLERY],
            };
            for piece in core::iter::once(first).chain(spares.iter().copied()) {
                if !self.brought.contains(&piece)
                    && other_pack(&self.brought, piece).is_none()
                    && !row[..i].contains(&piece)
                {
                    row[i] = piece;
                    break;
                }
            }
        }
        row
    }

    pub(super) fn payloads(&self) -> impl Iterator<Item = u32> {
        self.brought.into_iter().chain(self.column.into_iter().flatten())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ordnance::{ISSUED, PIECES};
    use alloc::vec::Vec;

    #[test]
    fn four_distinct_loans_for_every_personal_rack() {
        for first in 1..=PIECES as u32 {
            for second in 1..first {
                for third in 1..second {
                    for fourth in 1..third {
                        let mut calls = Calls::bringing([first, second, third, fourth], [0; PIECES]);
                        for order in 0..7 {
                            calls.column = Some(calls.issue(order));
                            let mut pieces: Vec<_> = calls.payloads().collect();
                            assert_eq!(pieces[..4], calls.brought);
                            if calls.brought.contains(&crate::support::BOOST) {
                                assert!(!pieces[4..].contains(&PACK));
                            } else if order == 4 && !calls.brought.contains(&PACK) {
                                assert_eq!(pieces[5], PACK);
                            }
                            pieces.sort_unstable();
                            pieces.dedup();
                            assert_eq!(pieces.len(), 8);
                            assert!(pieces[0] > 0 && pieces[7] <= PIECES as u32);
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn loaned_strafe_and_personal_bomb_share_one_aircraft() {
        let mut calls = Calls::bringing(ISSUED, [1; PIECES]);
        assert_eq!(calls.payloads().count(), 4);
        calls.column = Some(calls.issue(5));
        assert_eq!(calls.column, Some([MASTIFF, LOBBER, STRAFE, WALKING]));
        calls.spend(ARTILLERY, 5.);
        assert_eq!(calls.left(ARTILLERY), Some(0));
        assert_eq!(calls.left(STRAFE), Some(3));
        assert_eq!(calls.wait(STRAFE, 5.), 15.);
        assert_eq!(calls.wait(MASTIFF, 5.), 0.);
        for t in [20., 35., 50.] {
            calls.spend(STRAFE, t);
        }
        assert_eq!(calls.wait(ARTILLERY, 50.), 150.);
        assert_eq!(calls.wait(STRAFE, 50.), 150.);
        assert_eq!(calls.brought, ISSUED);
    }
}
