//! JSON as the page and the saves carry it, read as `JSON.parse` reads it and written as `JSON.stringify` writes it,
//! by hand: the profile, the inputs and the run's state. A writer writes into a sink, either text or a fingerprint,
//! so the state is laid out once for both.

use alloc::string::String;
use alloc::vec::Vec;
use core::fmt::Write as _;

/// A JSON value as `JSON.parse` makes it. An object keeps every key in order; a key given twice reads as its last.
#[derive(Clone, Debug, PartialEq)]
pub enum Value {
    Null,
    Bool(bool),
    Number(f64),
    Text(String),
    Array(Vec<Value>),
    Object(Vec<(String, Value)>),
}

impl Value {
    /// The value under `key` of an object; none for any other value or a key it lacks.
    #[must_use]
    pub fn get(&self, key: &str) -> Option<&Self> {
        match self {
            Self::Object(pairs) => pairs.iter().rev().find(|(name, _)| name == key).map(|(_, value)| value),
            _ => None,
        }
    }

    /// The number this is, if it is one.
    #[must_use]
    pub fn number(&self) -> Option<f64> {
        if let Self::Number(number) = self { Some(*number) } else { None }
    }

    /// The text this is, if it is some.
    #[must_use]
    pub fn text(&self) -> Option<&str> {
        if let Self::Text(text) = self { Some(text) } else { None }
    }
}

/// How deep arrays and objects may nest before the text is refused: far past anything the game writes.
const DEEPEST: usize = 64;

/// The value `text` holds, or `None` if it is not JSON. A lone surrogate escape reads as U+FFFD, which a Rust string
/// can hold; nothing the game reads accepts either.
#[must_use]
pub fn parse(text: &str) -> Option<Value> {
    let mut reader = Reader { bytes: text.as_bytes(), at: 0 };
    let value = reader.value(0)?;
    reader.space();
    (reader.at == reader.bytes.len()).then_some(value)
}

struct Reader<'text> {
    bytes: &'text [u8],
    at: usize,
}

impl Reader<'_> {
    fn space(&mut self) {
        while self.bytes.get(self.at).is_some_and(|byte| matches!(byte, b' ' | b'\t' | b'\n' | b'\r')) {
            self.at += 1;
        }
    }

    fn eat(&mut self, word: &[u8]) -> bool {
        let found = self.bytes.get(self.at..self.at + word.len()) == Some(word);
        if found {
            self.at += word.len();
        }
        found
    }

    fn value(&mut self, depth: usize) -> Option<Value> {
        self.space();
        match *self.bytes.get(self.at)? {
            b'n' => self.eat(b"null").then_some(Value::Null),
            b't' => self.eat(b"true").then_some(Value::Bool(true)),
            b'f' => self.eat(b"false").then_some(Value::Bool(false)),
            b'"' => self.string().map(Value::Text),
            b'[' if depth < DEEPEST => {
                self.at += 1;
                let mut items = Vec::new();
                self.space();
                if !self.eat(b"]") {
                    loop {
                        items.push(self.value(depth + 1)?);
                        self.space();
                        if self.eat(b"]") {
                            break;
                        }
                        self.eat(b",").then_some(())?;
                    }
                }
                Some(Value::Array(items))
            }
            b'{' if depth < DEEPEST => {
                self.at += 1;
                let mut pairs = Vec::new();
                self.space();
                if !self.eat(b"}") {
                    loop {
                        self.space();
                        let key = self.string()?;
                        self.space();
                        self.eat(b":").then_some(())?;
                        pairs.push((key, self.value(depth + 1)?));
                        self.space();
                        if self.eat(b"}") {
                            break;
                        }
                        self.eat(b",").then_some(())?;
                    }
                }
                Some(Value::Object(pairs))
            }
            b'-' | b'0'..=b'9' => self.number().map(Value::Number),
            _ => None,
        }
    }

    fn digits(&mut self) -> usize {
        let from = self.at;
        while self.bytes.get(self.at).is_some_and(u8::is_ascii_digit) {
            self.at += 1;
        }
        self.at - from
    }

    /// A number in JSON's grammar, read to the nearest double as `JSON.parse` reads it.
    fn number(&mut self) -> Option<f64> {
        let from = self.at;
        self.eat(b"-");
        let whole = self.at;
        if self.digits() == 0 || (self.bytes[whole] == b'0' && self.at - whole > 1) {
            return None;
        }
        if self.eat(b".") && self.digits() == 0 {
            return None;
        }
        if self.eat(b"e") || self.eat(b"E") {
            let _ = self.eat(b"+") || self.eat(b"-");
            if self.digits() == 0 {
                return None;
            }
        }
        core::str::from_utf8(&self.bytes[from..self.at]).ok()?.parse().ok()
    }

    fn hex4(&mut self) -> Option<u32> {
        let digits = core::str::from_utf8(self.bytes.get(self.at..self.at + 4)?).ok()?;
        self.at += 4;
        u32::from_str_radix(digits, 16).ok().filter(|_| digits.bytes().all(|byte| byte.is_ascii_hexdigit()))
    }

    fn string(&mut self) -> Option<String> {
        self.eat(b"\"").then_some(())?;
        let mut text = String::new();
        loop {
            let run = self.at;
            while self.bytes.get(self.at).is_some_and(|byte| *byte != b'"' && *byte != b'\\' && *byte >= 0x20) {
                self.at += 1;
            }
            text.push_str(core::str::from_utf8(&self.bytes[run..self.at]).ok()?);
            match *self.bytes.get(self.at)? {
                b'"' => {
                    self.at += 1;
                    return Some(text);
                }
                b'\\' => {
                    self.at += 1;
                    let escape = *self.bytes.get(self.at)?;
                    self.at += 1;
                    let unit = match escape {
                        b'"' => u32::from('"'),
                        b'\\' => u32::from('\\'),
                        b'/' => u32::from('/'),
                        b'b' => 8,
                        b'f' => 12,
                        b'n' => 10,
                        b'r' => 13,
                        b't' => 9,
                        b'u' => self.unit()?,
                        _ => return None,
                    };
                    text.push(char::from_u32(unit).unwrap_or(char::REPLACEMENT_CHARACTER));
                }
                _ => return None,
            }
        }
    }

    /// A `\u` escape's code point, joined with a low surrogate's escape after a high one.
    fn unit(&mut self) -> Option<u32> {
        let high = self.hex4()?;
        if (0xd800..0xdc00).contains(&high) && self.bytes.get(self.at..self.at + 2) == Some(b"\\u") {
            let back = self.at;
            self.at += 2;
            let low = self.hex4()?;
            if (0xdc00..0xe000).contains(&low) {
                return Some(0x10000 + ((high - 0xd800) << 10) + (low - 0xdc00));
            }
            self.at = back;
        }
        Some(high)
    }
}

/// Where a writer's output goes: text, or a fingerprint of it.
pub trait Sink {
    /// Punctuation and text, as written.
    fn raw(&mut self, text: &str);
    /// A number.
    fn number(&mut self, value: f64);
    /// Whether it is a fingerprint, which takes what a page has no use for too.
    fn prints(&self) -> bool {
        false
    }
    /// A field's name, after a comma where something came before it.
    fn key(&mut self, comma: bool, key: &str) {
        self.raw(if comma { ",\"" } else { "\"" });
        self.raw(key);
        self.raw("\":");
    }
}

/// JSON text. A number is written as Rust writes it, the shortest decimal that reads back to its bits, a zero's
/// sign kept; one that is not finite as `null`, as `JSON.stringify` writes it.
#[derive(Debug, Default)]
pub struct Text(pub String);

impl Sink for Text {
    fn raw(&mut self, text: &str) {
        self.0.push_str(text);
    }

    // A state holds a thousand of these: the room for all of it is looked for once.
    fn key(&mut self, comma: bool, key: &str) {
        self.0.reserve(key.len() + 4);
        self.0.push_str(if comma { ",\"" } else { "\"" });
        self.0.push_str(key);
        self.0.push_str("\":");
    }

    fn number(&mut self, value: f64) {
        #[allow(clippy::cast_possible_truncation, reason = "one that is not whole, or too large, is told by the bits")]
        let whole = value as i64;
        #[allow(clippy::cast_precision_loss, reason = "under 2^53, where every whole number is a double")]
        let exact = whole.unsigned_abs() < 1 << 53 && (whole as f64).to_bits() == value.to_bits();
        if exact {
            // Most are whole, and those need no search for the fewest digits.
            self.whole(whole);
        } else if value.is_finite() {
            let _ = write!(self.0, "{value}");
        } else {
            self.0.push_str("null");
        }
    }
}

impl Text {
    /// A whole number by its digits.
    fn whole(&mut self, value: i64) {
        let mut digits = [0; 20];
        let (mut at, mut left) = (digits.len(), value.unsigned_abs());
        loop {
            at -= 1;
            digits[at] = b'0' + (left % 10) as u8;
            left /= 10;
            if left == 0 {
                break;
            }
        }
        if value < 0 {
            at -= 1;
            digits[at] = b'-';
        }
        self.0.push_str(core::str::from_utf8(&digits[at..]).unwrap_or_default());
    }
}

/// FNV-1a over what would be written, each number by its eight little-endian bytes rather than its digits, and over
/// what the text leaves out (`Writer::unseen`): two states with the same fingerprint are the same, to the bit of every
/// number.
#[derive(Debug)]
pub struct Fingerprint(pub u64);

impl Default for Fingerprint {
    fn default() -> Self {
        Self(0xcbf2_9ce4_8422_2325)
    }
}

impl Fingerprint {
    fn bytes(&mut self, bytes: &[u8]) {
        for byte in bytes {
            self.0 = (self.0 ^ u64::from(*byte)).wrapping_mul(0x0100_0000_01b3);
        }
    }
}

impl Sink for Fingerprint {
    fn raw(&mut self, text: &str) {
        self.bytes(text.as_bytes());
    }

    fn number(&mut self, value: f64) {
        self.bytes(&value.to_bits().to_le_bytes());
    }

    fn prints(&self) -> bool {
        true
    }
}

/// Whether a string is written as it is, with no escape in it.
fn plain(text: &str) -> bool {
    text.bytes().all(|byte| byte >= 0x20 && byte != b'"' && byte != b'\\')
}

/// Writes JSON into a sink. Each value takes its key, or `""` for an item of an array.
pub struct Writer<'sink> {
    sink: &'sink mut dyn Sink,
    fresh: bool,
}

impl core::fmt::Debug for Writer<'_> {
    fn fmt(&self, out: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        out.debug_struct("Writer").field("fresh", &self.fresh).finish_non_exhaustive()
    }
}

// The state's many fields share one function for each of these in the WebAssembly modules, in place of a copy each.
impl<'sink> Writer<'sink> {
    /// A writer at the start of `sink`.
    pub fn new(sink: &'sink mut dyn Sink) -> Self {
        Self { sink, fresh: true }
    }

    /// The comma and the key before a value. Every key but `named`'s is the rules' own, and needs no escape.
    fn lead(&mut self, key: &str) {
        debug_assert!(plain(key), "{key} needs an escape");
        let comma = !core::mem::replace(&mut self.fresh, false);
        if !key.is_empty() {
            self.sink.key(comma, key);
        } else if comma {
            self.sink.raw(",");
        }
    }

    /// The key of an object that was read, whatever is in it, before its value, which takes none.
    fn named(&mut self, key: &str) {
        self.text("", key);
        self.sink.raw(":");
        self.fresh = true;
    }

    /// What no page reads, which `write` writes into a fingerprint and no text has.
    pub fn unseen(&mut self, write: impl FnOnce(&mut Self)) {
        if self.sink.prints() {
            write(self);
        }
    }

    // In WebAssembly share the writers for brackets and numbers across the many fields of the state.
    /// Opens an object (`{`) or an array (`[`).
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub fn open(&mut self, key: &str, bracket: &str) {
        self.lead(key);
        self.sink.raw(bracket);
        self.fresh = true;
    }

    /// Closes what `open` opened, with `}` or `]`.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub fn close(&mut self, bracket: &str) {
        self.sink.raw(bracket);
        self.fresh = false;
    }

    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub fn number(&mut self, key: &str, value: f64) {
        self.lead(key);
        self.sink.number(value);
    }

    pub fn whole(&mut self, key: &str, value: u32) {
        self.number(key, f64::from(value));
    }

    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub fn text(&mut self, key: &str, value: &str) {
        self.lead(key);
        self.quoted(value);
    }

    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub fn flag(&mut self, key: &str, value: bool) {
        self.lead(key);
        self.sink.raw(if value { "true" } else { "false" });
    }

    /// Some numbers in a row.
    pub fn list(&mut self, key: &str, values: &[f64]) {
        self.open(key, "[");
        for &value in values {
            self.number("", value);
        }
        self.close("]");
    }

    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub fn null(&mut self, key: &str) {
        self.lead(key);
        self.sink.raw("null");
    }

    /// A value `parse` read, whole.
    pub fn value(&mut self, key: &str, value: &Value) {
        match value {
            Value::Null => self.null(key),
            Value::Bool(flag) => self.flag(key, *flag),
            Value::Number(number) => self.number(key, *number),
            Value::Text(text) => self.text(key, text),
            Value::Array(items) => {
                self.open(key, "[");
                for item in items {
                    self.value("", item);
                }
                self.close("]");
            }
            Value::Object(pairs) => {
                self.open(key, "{");
                for (name, item) in pairs {
                    self.named(name);
                    self.value("", item);
                }
                self.close("}");
            }
        }
    }

    /// A string as `JSON.stringify` escapes it: quotes, backslashes and control characters.
    fn quoted(&mut self, text: &str) {
        self.sink.raw("\"");
        if plain(text) {
            self.sink.raw(text);
            return self.sink.raw("\"");
        }
        let mut run = 0;
        for (at, ch) in text.char_indices() {
            let escape = match ch {
                '"' => "\\\"",
                '\\' => "\\\\",
                '\u{8}' => "\\b",
                '\u{c}' => "\\f",
                '\n' => "\\n",
                '\r' => "\\r",
                '\t' => "\\t",
                _ if u32::from(ch) < 0x20 => "",
                _ => continue,
            };
            self.sink.raw(&text[run..at]);
            if escape.is_empty() {
                let mut code = String::new();
                let _ = write!(code, "\\u{:04x}", u32::from(ch));
                self.sink.raw(&code);
            } else {
                self.sink.raw(escape);
            }
            run = at + ch.len_utf8();
        }
        self.sink.raw(&text[run..]);
        self.sink.raw("\"");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use alloc::borrow::ToOwned;
    use alloc::vec;

    #[test]
    fn json_reads_as_json_parse_reads_it() {
        let read = parse(r#" {"a": [1, -0.5e1, true, null], "b": "x\"\u00e9\ud83d\ude00", "a": 2} "#).unwrap();
        assert_eq!(read.get("a"), Some(&Value::Number(2.0)));
        assert_eq!(read.get("b").and_then(Value::text), Some("x\"é😀"));
        assert_eq!(
            parse("[1,-0.5e1,true,null]"),
            Some(Value::Array(vec![Value::Number(1.0), Value::Number(-5.0), Value::Bool(true), Value::Null]))
        );
        assert_eq!(parse(r#""\ud800""#), Some(Value::Text("\u{fffd}".to_owned())));
        for bad in ["", "01", "1.", "[1,]", "{\"a\"}", "\"\u{1}\"", "nul", "1 2", "+1", "\"\\x\""] {
            assert_eq!(parse(bad), None, "{bad}");
        }
        assert_eq!(parse(&"[".repeat(100)), None);
    }

    #[test]
    fn text_is_written_as_json_stringify_writes_it() {
        let mut text = Text::default();
        let mut writer = Writer::new(&mut text);
        writer.open("", "{");
        writer.text("a", "q\"\\\n\u{1}’");
        writer.number("b", 0.1);
        writer.number("c", f64::NAN);
        writer.open("d", "[");
        writer.whole("", 3);
        writer.flag("", false);
        writer.null("");
        writer.close("]");
        writer.close("}");
        assert_eq!(text.0, r#"{"a":"q\"\\\n\u0001’","b":0.1,"c":null,"d":[3,false,null]}"#);
    }

    #[test]
    fn a_number_is_written_as_rust_writes_it() {
        let two = f64::from(1_u32 << 31) * f64::from(1_u32 << 22);
        let edges = [0., -0., 1., -1., 10., -100., 0.1, 1e21, f64::MAX, f64::MIN_POSITIVE, 5e-324, i64::MAX as f64];
        let about = [two - 1., two, two + 2., -two, -two + 1., two * 2., i64::MIN as f64];
        let mut bits = 0x9e37_79b9_7f4a_7c15_u64;
        let seeded = core::iter::repeat_with(|| {
            bits ^= bits << 13;
            bits ^= bits >> 7;
            bits ^= bits << 17;
            // Any number at all, whole ones of every length, and thousandths.
            let whole = (bits as i64 >> (bits % 53)) as f64;
            [f64::from_bits(bits), whole, whole / 1000.]
        });
        for value in edges.into_iter().chain(about).chain(seeded.take(20_000).flatten()) {
            let mut text = Text::default();
            text.number(value);
            assert_eq!(text.0, if value.is_finite() { format!("{value}") } else { "null".to_owned() });
        }
    }

    #[test]
    fn a_name_that_was_read_is_escaped_again() {
        let read = r#"{"a\"\\\n":{"":1,"b":[2]},"c":null}"#;
        let mut text = Text::default();
        Writer::new(&mut text).value("", &parse(read).unwrap());
        assert_eq!(text.0, read);
    }

    #[test]
    fn a_fingerprint_is_over_the_text_but_for_the_numbers() {
        let mut print = Fingerprint::default();
        let mut writer = Writer::new(&mut print);
        writer.open("", "{");
        writer.text("a", "b");
        writer.number("c", 1.5);
        writer.close("}");
        let mut bytes = Fingerprint::default();
        bytes.raw(r#"{"a":"b","c":"#);
        bytes.bytes(&1.5_f64.to_le_bytes());
        bytes.raw("}");
        assert_eq!(print.0, bytes.0);
    }

    #[test]
    fn a_fingerprint_tells_a_zeros_sign() {
        let print = |value: f64| {
            let mut sink = Fingerprint::default();
            Writer::new(&mut sink).number("", value);
            sink.0
        };
        assert_ne!(print(0.0), print(-0.0));
    }
}
