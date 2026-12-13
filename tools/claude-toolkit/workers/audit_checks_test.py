"""audit_checks.py on a scratch repository with a worker's worktree: the diff starts at the worker's own base, a changed
crate names its tests until the transcript ran them, a note on the changed code quoting a removed number is named, and a
new test that passes on the base's code is NEVER FAILS while one that fails there is not, with the worktree back as it
was. Exits non-zero naming what failed; check_tools.py runs it. usage: python3 audit_checks_test.py"""
import atexit, os, shutil, subprocess, sys, tempfile, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import audit_checks as a

T = tempfile.mkdtemp(); wt = os.path.join(T, 'wt', 'w1'); atexit.register(shutil.rmtree, T, True)


def sh(*cmd, cwd=None):
    return subprocess.run(cmd, cwd=cwd or wt, check=True, capture_output=True, text=True).stdout


def write(path, text):
    os.makedirs(os.path.dirname(os.path.join(wt, path)), exist_ok=True)
    open(os.path.join(wt, path), 'w').write(text)


def fail(why):
    sys.exit('audit_checks_test: ' + why)


def crate(name):
    write(f'crates/{name}/Cargo.toml', f'[package]\nname = "{name}"\nversion = "0.1.0"\nedition = "2021"\n')


os.makedirs(wt); sh('git', 'init', '-q', '-b', 'main')
sh('git', 'config', 'user.email', 'test@example.invalid'); sh('git', 'config', 'user.name', 'test')
write('Cargo.toml', '[workspace]\nmembers = ["crates/*"]\nresolver = "2"\n')
write('.gitignore', '/target/\nCargo.lock\n')
crate('gear')
write('crates/gear/src/lib.rs', 'pub const SPEED: u32 = 42;\n\npub fn sum(a: u32, b: u32) -> u32 {\n    a - b\n}\n')
write('crates/gear/src/old.rs', 'pub const OLD: u32 = 1;\n')
crate('lone')
write('crates/lone/src/lib.rs', '')
write('bible/note.md', '# Note\n\nThe ship sails at 42 knots (`crates/gear/src/lib.rs`).\nAnother 42 unrelated.\n')
write('bible/other.md', '# Other\n\nIt holds 42 too.\n')
write('bible/04-Decisions/Within 45° of Square.md', '# Within 45° of Square\n')
sh('git', 'add', '-A'); sh('git', 'commit', '-qm', 'base'); base = sh('git', 'rev-parse', 'HEAD').strip()
os.makedirs(os.path.join(T, 'wt', 'reports')); open(os.path.join(T, 'wt', 'reports', 'w1.base'), 'w').write(base + '\n')
time.sleep(1.1)  # the change's commit is a second newer than anything before it
write('crates/gear/src/lib.rs', 'pub const SPEED: u32 = 50;\n\npub fn sum(a: u32, b: u32) -> u32 {\n    a + b\n}\n')
write('crates/gear/tests/sum.rs', '#[test]\nfn adds_two_numbers() {\n    assert_eq!(gear::sum(2, 2), 4);\n}\n\n'
      '#[test]\nfn always_holds() {\n    assert_eq!(gear::sum(0, 0), 0);\n}\n')
os.remove(os.path.join(wt, 'crates/gear/src/old.rs'))
write('bible/04-Decisions/Within 45° of Square.md', '# Within 45° of Square\n\nChanged.\n')
sh('git', 'add', '-A'); sh('git', 'commit', '-qm', 'change')

if a.base_of(wt) != base: fail('the base is not the fork commit run-worker.sh wrote')
files = a.changed(wt, base); diff = sh('git', 'diff', '-U0', f'{base}...HEAD')
pins = '\n'.join(a.pins_not_run(wt, files, []))
if '-p gear' not in pins: fail(f'no pin "-p gear" in: {pins}')
if '-p lone' in pins: fail('a crate nobody changed was named')
if '-p gear' not in '\n'.join(a.pins_not_run(wt, files, ['cargo test -p gear --lib'])): fail('--lib alone passed')
if a.pins_not_run(wt, files, ['cargo test -q -p gear']): fail('pins run were named')

quotes = a.note_quotes(wt, diff, files)
if quotes != [l for l in quotes if 'bible/note.md' in l] or not any('NOTE QUOTES 42: bible/note.md:3' in l for l in quotes):
    fail('the note on the changed code quoting the removed 42 was not named, alone: ' + str(quotes))

report = os.path.join(T, 'wt', 'reports', 'w1.md'); open(report, 'w').write('A report.\n')
before = sh('git', 'status', '--porcelain')
said = a.never_fails(wt, base, diff, files, [])
if len(said) != 1 or 'always_holds' not in said[0] or 'adds_two_numbers' in said[0]:
    fail('only the test that passes on the base\'s code is NEVER FAILS: ' + str(said))
if (sh('git', 'status', '--porcelain') != before or 'a + b' not in open(os.path.join(wt, 'crates/gear/src/lib.rs')).read()
        or os.path.exists(os.path.join(wt, 'crates/gear/src/old.rs'))):
    fail('the worktree did not come back as it was')
open(report, 'w').write('- always_holds and\n  the like: Not needed, because it guards future merges\n')
if a.never_fails(wt, base, diff, files, [], report): fail('a test the report excuses was still marked')
if a.never_fails(wt, base, diff, files, ['?? x']) != ['NEVER FAILS not checked: the worktree has uncommitted files']:
    fail('a dirty worktree was reverted')
if not any('Within 45° of Square' in l for l in a.decision_edits(files)):
    fail('a decision note whose name git quotes was not named: ' + str(files))
if len(a.decision_edits(['bible/04-Decisions/X.md', 'bible/05-Procedures/Y.md'])) != 1:
    fail('an edit to a decision was not named alone')
open(report, 'w').write('- P0 a.rs:3 crash. reproduced: cargo test -p a crash\n- P1 b.rs:9 wrong sum\n'
                        '- P1 c.rs:1 maybe slow, unchecked\n- P2 d.rs:2 naming\n'
                        '- audit.py prints FINDING UNSHOWN for a P0 or P1 finding with neither mark.\n')
said = a.unshown_findings(report)
if len(said) != 1 or 'b.rs:9' not in said[0]: fail('only the P1 with no "reproduced:" or "unchecked" is marked: ' + str(said))
for inbox, items in (('## Stop the stair\nwhy\n## Redo the rock', ['Stop the stair', 'Redo the rock']),
                     ('Stop the stair work now.\n- also redo the rock', ['Stop the stair work now.', 'also redo the rock']),
                     ('- one bullet\n  wrapped\nunindented wrap\n* two\n  wrapped', ['one bullet', 'two']),
                     ('# Inbox\nA paragraph\nwrapped on.\n\nAnother.', ['A paragraph', 'Another.'])):
    if a.inbox_items(inbox.splitlines()) != items:
        fail(f'the inbox items of {inbox!r} are {items}, not {a.inbox_items(inbox.splitlines())}')
open(os.path.join(T, 'wt', 'reports', 'w1.pid'), 'w').write(str(os.getpid()))
if 'still running' not in ''.join(a.never_fails(wt, base, diff, files, [])):
    fail('a running worker\'s worktree was reverted')
print('audit_checks_test: ok')
