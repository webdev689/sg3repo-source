//! The room's regional survey, shared by field orders and interiors. Empty tails predate the survey.
use crate::whole::Reader;

pub(crate) const POWER: u8 = 1;
pub(crate) const ENGINEERS: u8 = 2;
pub(crate) const INFESTED: u8 = 4;
pub(crate) const INTEL: u8 = 8;
pub(crate) const CROSSING: u8 = 16;

pub(crate) fn read(from: &mut Reader<'_>) -> Option<u8> {
    if from.0.is_empty() {
        return Some(0);
    }
    if from.whole()? != 0x4146_5452 {
        return None;
    }
    let flags = u8::try_from(from.whole()?).ok()?;
    (flags & !(POWER | ENGINEERS | INFESTED | INTEL | CROSSING) == 0).then_some(flags)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn regional_orders_accept_old_maps_and_reject_unknown_conditions() {
        assert_eq!(read(&mut Reader(&[])), Some(0));
        let mut bytes = 0x4146_5452_i32.to_le_bytes().to_vec();
        assert_eq!(read(&mut Reader(&bytes)), None);
        bytes.extend_from_slice(&31_i32.to_le_bytes());
        assert_eq!(read(&mut Reader(&bytes)), Some(31));
        bytes[4] = 32;
        assert_eq!(read(&mut Reader(&bytes)), None);
        bytes[4] = 0;
        bytes[0] = 0;
        assert_eq!(read(&mut Reader(&bytes)), None);
    }
}
