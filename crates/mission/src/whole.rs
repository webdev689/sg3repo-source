//! Reading what a mission is handed as little-endian whole numbers, one after another, so that the page and the
//! room's host hand over the same mission to the bit.

pub(crate) struct Reader<'a>(pub(crate) &'a [u8]);

impl<'a> Reader<'a> {
    pub(crate) fn bytes(&mut self, count: usize) -> Option<&'a [u8]> {
        let (taken, rest) = self.0.split_at_checked(count)?;
        self.0 = rest;
        Some(taken)
    }
    pub(crate) fn whole(&mut self) -> Option<i32> {
        Some(i32::from_le_bytes(self.bytes(4)?.try_into().ok()?))
    }
    /// A count between two limits.
    pub(crate) fn count(&mut self, least: u16, most: u16) -> Option<u16> {
        u16::try_from(self.whole()?).ok().filter(|count| (least..=most).contains(count))
    }
    /// A length in millimetres.
    pub(crate) fn metres(&mut self) -> Option<f64> {
        Some(f64::from(self.whole()?) * 0.001)
    }
    /// An angle in millionths of a radian.
    pub(crate) fn turn(&mut self) -> Option<f64> {
        Some(f64::from(self.whole()?) * 0.000_001)
    }
}
