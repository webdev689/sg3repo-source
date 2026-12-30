#!/usr/bin/env python3
"""PreToolUse hook for Bash, in place of rtk's own `rtk hook claude`: runs rtk's rewrite, then fixes three things.
1. A bare assignment whose value ends in a task-runner name (S=/x/task-observer, S="/x/just") became `rtk S=...`,
   which runs "S=..." as a program: the variable is lost and every later $S path is empty.
   `rtk ` before NAME= is removed.
2. Inside ( ) subshells rtk ignores exclude_commands, so `(cd x; git diff)` became `rtk git diff` (condensed).
   `rtk ` before any excluded command is removed, so reads, greps, diffs and tests stay exact everywhere.
3. `graphify update .` rewrites the tracked graphify-out/, so a later pull/rebase/merge stopped on "unstaged
   changes". Each `git pull|rebase|merge` (not --continue/--abort) first restores graphify-out/;
   run `graphify update .` after it.
It also refuses, each refusal saying what to do instead, commands that did harm a rule alone did not stop:
`pkill -f` (its pattern matches the shell that typed it), polling CI with `gh` in a cloud session (a loop, a sleep
or a watch around a read of check runs, runs or jobs, a run id in a variable too; one read passes), `git stash`
while a merge is in progress (the stash drops MERGE_HEAD and the resolved merge becomes plain changes), `--no-verify`
and `git commit -n`, a `git commit` after a check joined by `;` or a new line without `set -e`, a `git push` whose
refusal the rest of the line hides behind exit code 0, a test run piped into head, tail or sort|uniq,
`git reset --hard` over modified tracked files, `git checkout`/`git restore` of a path that holds changes, and a cargo
build whose CARGO_TARGET_DIR lies in another checkout.
Each refusal says nothing in the command ran, so an edit sent beside it is sent again.
Only command positions outside heredoc bodies and quoted strings are touched (a command run in double quotes,
`"$(git pull)"`, still counts). Everything else rtk rewrites (git status, git log, ls ...) passes through."""
import json, os, re, subprocess, sys
try:
    import tomllib
    EXCL = tomllib.load(open(os.path.expanduser('~/.config/rtk/config.toml'), 'rb'))['hooks']['exclude_commands']
except Exception:  # noqa: BLE001 - no config: keep the other fixes
    EXCL = []
raw = sys.stdin.read()
try:
    orig = json.loads(raw)['tool_input']['command']
except (ValueError, KeyError, TypeError):
    sys.exit(0)
# Command position only, so text in strings and messages is left alone; a line's indent and a loop's or a branch's own
# words put a command there too.
AT = r'(^\s*|[;&|({\n]\s*|\b(?:do|then|else|while|until|if)\s+)'


# A heredoc's `<<`, its `-` (strip tabs) and its end word, quoted in parts or not (`<<'EOF'`, `<<\\EOF`, `<<E"O"F`,
# `<<$'EOF'`). A `\r` is part of the word, as bash reads it, so a body typed with CRLF ends at `EOF\r`.
HEREDOC = re.compile(r'''<<(-?)[ \t]*((?:'[^']*'|"[^"]*"|\\.|[^ \t\n|&;()<>'"\\])+)''')
UNQUOTE = re.compile(r'''\$?'([^']*)'|\$?"([^"]*)"|\\(.)''')    # the word as bash reads it: quotes and backslashes gone
# What holds a body back while it is open: a string or a word bash is still reading. Not a subshell's `(`, a `(` in a
# word (`@(a|b)`, `a=(`) or a case, whose lines the same parser reads as commands.
HOLD = {'"', "'", "$'", '`', '$(', 'r(', '<(', '${', '$(('}
# A word that begins or ends a case, or after which a command stands, where a word begins.
KEYWORD = re.compile(r'(case|esac|do|then|else|elif|if|while|until|!|\{)(?=[ \t;&|()<>]|$)')


def pair(text, k, pairs):
    """Where the bracket that text[k] (a `(` or `[`) opens is closed, as bash pairs them: quotes, backticks and
    escapes passed over. None where none closes it. pairs keeps every pairing found, so the brackets within are read
    once."""
    if k not in pairs:
        opening, closing = text[k], ')' if text[k] == '(' else ']'
        opened, j = [], k
        while j < len(text):
            c = text[j]
            if c == '\\':
                j += 1
            elif c == "'":
                j = text.find("'", j + 1)
                if j < 0:
                    break
            elif c in '"`':
                j += 1
                while j < len(text) and text[j] != c:
                    j += 2 if text[j] == '\\' else 1
            elif c == opening:
                opened.append(j)
            elif c == closing and opened:
                pairs[opened.pop()] = j
                if not opened:
                    break
            j += 1
        pairs.update(dict.fromkeys(opened))
    return pairs[k]


def arith_end(text, k, pairs):
    """(end, arithmetic) for the `$((` or `((` whose first `(` is text[k]. bash reads arithmetic where the `)` that
    closes the second `(` has another right after it; else a `$(` (or a `(`) round a subshell (`$((cd x) 2>&1)`), read
    whole to the `)` that closes the first. end is past that `)`, -1 where none closes."""
    first, second = pair(text, k, pairs), pair(text, k + 1, pairs)
    return (-1 if first is None else first + 1), second is not None and first == second + 1


def tick(line):
    """Where an unescaped backtick stands in line, or -1: backticks end at the next one, whatever lies between."""
    i = 0
    while i < len(line):
        if line[i] == '`':
            return i
        i += 2 if line[i] == '\\' else 1
    return -1


def code_lines(cmd, uncommented=False):
    """Yield (line, is_code): heredoc bodies are data (file contents, commit messages), never commands; uncommented,
    a code line comes without its comment. Each line is read once, keeping what is open at its end: a string runs on
    into the next lines (`git commit -m "Title` then `Body"`), and a `$(` or `${` in double quotes is code again,
    with strings of its own. A `<<` opens a body only where it stands in code (not in `grep '<<EOF'`,
    `echo "a <<EOF"`, `${x#<<}`, arithmetic (`$((1<<2))`, `(( x <<= 1 ))`) or a here-string's `<<<`; yes in
    `"$(cat <<EOF`), and the body ends at its word alone on a line (`<<-` strips tabs before it); bodies of two on a
    line follow in turn. A body begins after the first line that ends with no more open than stood round its `<<`
    and does not run on with a `\\`: a string, `$(`, `<(` or backticks begun after it hold it back (`<<EOF; echo "a`
    then `b"`), a subshell's `(` or a case does not, and a `<<` in a `$(` takes the next line though a string round
    the `$(` is still open. Backticks, and a `$((` round a subshell, are read to their end first: a `<<` in them
    takes lines only up to it. A `((` round a subshell is read to its end, then read again: a body that would begin
    at a line end in it begins after the line it ends on, whatever is open there.
    shortcut: a body ended by `EOF)`, an end word split by `\\` and a new line, and a `\\` ending a body line of an
    unquoted word are read as bash 5.2 does not; follow bash there if a command that bites turns up."""
    ends, waiting, stack, regions = [], [], [], []   # regions: where each `$((` or `((` round a subshell ends, in cmd
    caught, due = {}, []   # caught: for each `((` region, what was held when it opened and the bodies it took
    held = pos = arith_to = 0   # held: stack's entries holding a body back; arith_to: where read-ahead arithmetic ends
    most = -1   # at least as much as was held round any `<<` still waiting
    btq, cont, pairs = '', False, {}   # the quote open in backticks; whether the last line ran on with a `\`

    def push(s):
        nonlocal held
        stack.append(s)
        held += s in HOLD

    def pop():
        nonlocal held
        held -= stack.pop() in HOLD

    def skip(end):   # arithmetic to end (in cmd) passed over: where it ends in the line, or the line's end and on
        nonlocal arith_to
        if end <= start + len(line):
            return end - start - 1
        push('$((')
        arith_to = end
        return len(line)

    def subshell(i, round_it):   # the `((` at i: arithmetic passed over, else a subshell in round_it, read whole
        end, arithmetic = arith_end(cmd, start + i, pairs)
        if arithmetic:
            return skip(end)
        if end > 0 and round_it == '(':
            caught[end - 1] = (held + 1, [])
        push('r(' if end > 0 else round_it)
        regions.extend([end - 1] if end > 0 else [])
        push('(')
        return i + 1

    def opened(i):   # a `$((`, `$[`, `${`, `$(` or backticks opened at i, in code, double quotes or `${`: where it ends
        nonlocal btq
        if line.startswith('$((', i):
            return subshell(i + 1, '$(')
        if line.startswith('$[', i):
            end = pair(cmd, start + i + 1, pairs)
            return i if end is None else skip(end + 1)
        for o in ('${', '$('):
            if line.startswith(o, i):
                push(o)
                return i + 1
        if line[i] == '`':
            push('`')
            btq = ''
            return i
        return None

    def bound():   # where a `<<` in code must end at the latest: the `$((` round a subshell it stands in
        return next((end for end in reversed(regions) if end not in caught), None)

    for line in cmd.split('\n'):
        i, cut, start = 0, None, pos
        pos += len(line) + 1
        if ends:
            last = ends[0][2]
            k = tick(line) if last == '`' else last - start if last is not None and last < pos else -1
            if k < 0:
                yield line, False
                word, dash, _ = ends[0]
                if (line.lstrip('\t') if dash else line) == word:
                    ends.pop(0)
                continue
            ends, i = [], k   # the backticks or `$((` the body stands in end on this line: it ends with them
        if not cont:
            ws = cmdpos = not i   # whether a word, and a command, begins here: on a line run on, as before its `\`
        cont = False
        if stack[-1:] == ['$((']:   # arithmetic read ahead runs on
            if arith_to > start + len(line):
                yield line, True
                continue
            i = arith_to - start
            pop()
        while i < len(line):
            top, c, n = (stack[-1] if stack else ''), line[i], len(stack)
            if regions and start + i == regions[-1]:   # a region ends where bash paired its brackets
                while stack and stack[-1] != 'r(':
                    pop()
                if stack:
                    pop()
                end = regions.pop()
                ws, cmdpos = end in caught, False   # a subshell's `)` ends a word, a `$((`'s does not
                due += caught.pop(end, (0, []))[1]   # what it took begins after this line; what waits, waits outside it
                waiting = [(word, dash, min(at, held), last) for word, dash, at, last in waiting if last != end]
            elif top == "'":
                if c == "'":
                    pop()
            elif top == '`':
                if c == '\\':
                    i += 1
                elif c == '`':
                    pop()
                    waiting = [held_back for held_back in waiting if held_back[3] != '`']   # its `<<`s take no line
                    ws = False
                elif btq:
                    btq = '' if c == btq else btq
                elif c in '\'"':
                    btq = c
                elif line.startswith('<<', i):
                    i, most = heredoc(line, i, waiting, held, '`'), max(most, held)
            elif top in ('"', "$'", '${') and c == '\\':
                i += 1
            elif top == "$'":
                if c == "'":
                    pop()
            elif top in ('"', '${'):   # in both, `$((`, `$(`, `${` and backticks open again; in `${`, strings too
                if c == '}' and top == '${' or c == '"' and top == '"':
                    pop()
                    ws = False
                elif top == '${' and c in '\'"{':
                    push('${' if c == '{' else c)
                elif top == '${' and line.startswith("$'", i):
                    push("$'")
                    i += 1
                elif c in '$`' and (j := opened(i)) is not None:
                    i = j
                    ws = cmdpos = len(stack) > n and stack[-1] in ('$(', '(')   # a command begins in a `$(`
            else:   # code
                m = KEYWORD.match(line, i) if ws else None
                if m and m.group(1) == 'esac' and top == 'case':
                    pop()
                elif m and m.group(1) == 'case' and cmdpos:
                    push('case')
                if m:
                    cmdpos, ws, i = m.group(1) not in ('case', 'esac'), False, m.end() - 1
                elif c == '\\' and i == len(line) - 1:
                    cont = True   # the line runs on into the next
                elif c == '\\':
                    i += 1
                    ws = cmdpos = False
                elif c == '#' and ws and regions and regions[-1] < pos:
                    i = regions[-1] - start - 1   # bash paired the brackets of a `$((` round a subshell through it
                elif c == '#' and ws:
                    cut = i
                    break
                elif line.startswith(('<(', '>('), i):
                    push('<(')
                    i += 1
                    ws = cmdpos = True
                elif line.startswith('((', i):
                    i = subshell(i, '(')
                    ws = cmdpos = len(stack) > n
                elif c in '$`' and (j := opened(i)) is not None:
                    i = j
                    ws = cmdpos = len(stack) > n and stack[-1] in ('$(', '(')   # a command begins in a `$(`
                elif line.startswith(("$'", '$"'), i):
                    push(line[i:i + 2].replace('$"', '"'))
                    i += 1
                    ws = cmdpos = False
                elif c in '\'"':
                    push(c)
                    ws = cmdpos = False
                elif c == '(':
                    inword = i > 0 and line[i - 1] not in ' \t;&|($<>='   # `@(a|b)`, `^(a)`: a word's own
                    push('w(' if inword else '(')
                    ws = cmdpos = not inword
                elif c == ')':
                    if top in ('(', '$(', '<(', 'w('):
                        pop()
                    ws = top in ('(', 'case', '')   # a subshell's or a case pattern's `)` ends a word; `$(`'s does not
                    cmdpos = top == 'case'
                elif line.startswith('<<', i):
                    i, most = heredoc(line, i, waiting, held, bound()), max(most, held)
                    ws = cmdpos = False
                else:
                    ws = c in ' \t;&|<>'
                    cmdpos = c in ';&|' or c in ' \t' and cmdpos
            i += 1
        yield (line[:cut] if uncommented and cut is not None else line), True
        if cont:
            continue
        inner = caught.get(regions[-1]) if regions else None   # a `((` round a subshell, open at this line's end
        ends, kept, due = due, [], []
        if inner or held <= most:   # else none waiting can begin yet
            for word, dash, at, last in waiting:
                if inner and last != '`' and inner[0] - 1 <= at and held <= max(at, inner[0]):
                    inner[1].append((word, dash, last))   # bash reads the `((` again: the body waits for its end
                elif held <= at:
                    ends.append((word, dash, last))
                else:
                    kept.append((word, dash, at, last))
            waiting = kept
            most = max([-1] + [held_back[2] for held_back in waiting])


def heredoc(line, i, waiting, held, last):
    """A `<<` at line[i]: its word, held back until no more than `held` things are open, ending by `last` at the latest
    (None, or backticks, or where in the command a `$((` round a subshell ends), noted in waiting. A here-string's
    `<<<` takes no word: the third `<` is passed over."""
    m = HEREDOC.match(line, i)
    if m:
        word = UNQUOTE.sub(lambda q: ''.join(g or '' for g in q.groups()), m.group(2))
        waiting.append((word, m.group(1) == '-', held, last))
    return i + 1


def refusal(code, cwd):
    if re.search(AT + r'pkill\b[^;&|\n]*?(\s-\w*f|\s--full\b|\$\(\s*pgrep\b)', code):
        return ('`pkill -f` (or `pkill -P $(pgrep -f ...)`) matches the shell that typed it too. Stop a process by its '
                'pid: TaskStop for a background task, `bash $KIT_DIR/workers/stop-worker.sh <name>` for a worker, '
                'or `kill <pid>` after reading the pid with `pgrep -f <pattern>`.')
    # one read of a pull request's checks or a run's state passes (the owner's yes); a read in a loop, a sleep or a
    # watch is polling, judged over the whole command since a loop spans lines
    read = AT + CI_READ + r'[^;&|\n]*'     # the read with its own words, where a -w or --watch of its own sits
    hit = re.search(read, code)
    if os.environ.get('CLAUDE_CODE_REMOTE') == 'true' and (re.search(AT + r'gh\s+run\s+watch\b', code) or hit and (
            re.search(r'\s(--watch|-w)\b', hit.group(0)) or re.search(AT + r'(sleep|watch)\b', BARE) or any(
                re.search(read, loop.group(0))
                for loop in re.finditer(AT + r'(while|until|for)\b.*?\bdone\b', BARE, re.S)))):
        return ('Do not poll CI with gh in a cloud session: one read of a pull request\'s checks or a run\'s state is '
                'fine, a loop, a sleep or a watch around it is not. To wait, subscribe to the pull request\'s activity '
                'and end the turn (a check run wakes you).')
    # shortcut: `cd <dir> && git stash` is judged in the session's folder, not <dir>; follow the cd if that bites.
    for m in re.finditer(AT + r'git\s+(?:-C\s+(\S+)\s+)?stash\b(?!\s+(list|show)\b)', code):
        d = os.path.join(folder(code[:m.start()], cwd), os.path.expanduser(m.group(2) or ''))
        r = subprocess.run(['git', '-C', d, 'rev-parse', '--git-path', 'MERGE_HEAD'], capture_output=True, text=True)
        if r.returncode == 0 and os.path.exists(os.path.join(d, r.stdout.strip())):
            return ('A merge is in progress (MERGE_HEAD exists): `git stash` would drop it and turn the resolved merge '
                    'into plain changes. Commit the merge first, or copy a file aside and back, or work in another '
                    'worktree.')
    if re.search(AT + r'git\b[^;&|\n]*\s--no-verify\b|git\s+-c\s+core\.hooksPath=', code) or re.search(
            AT + r'git\s+(?:-C\s+\S+\s+)?commit\b[^;&|\n]*\s-[a-zA-Z]*n[a-zA-Z]*(\s|$)', code):
        return ('`--no-verify` (or `git commit -n`, or another core.hooksPath) skips the hooks, which are the checks. '
                'Fix what the hook named and '
                'run the same command without it; a refused commit leaves its files staged (`git reset -q` first).')
    for seg in re.split(r'&&|\|\||;', code):
        pipes = [p.lstrip('&') for p in seg.split('|')]      # `|&` pipes stderr too
        listing = re.search(r'\s--list\b|nextest\s+list\b', pipes[0])
        kept = any(re.match(r'\s*tee\b', p) for p in pipes[1:])      # the whole output is in the file tee writes
        cut = any(re.match(r'\s*(head|tail)\b', p) for p in pipes[1:]) or re.search(r'\|\s*sort\b[^|]*\|\s*uniq\b', seg)
        if re.search(TEST_RUN, pipes[0]) and cut and not listing and not kept:
            return ('A test run piped into head, tail or sort|uniq hides failures (and its exit code). Write it to a '
                    'file (`> /tmp/t.log 2>&1`), then grep it: `grep -n -E "FAILED|panicked|^error" /tmp/t.log`.')
    git_overwrite = r'git\s+(?:-C\s+(\S+)\s+)?(reset\s[^;&|\n]*--hard|checkout\b|restore\b)([^;&|\n]*)'
    for m in re.finditer(AT + git_overwrite, code):
        d = os.path.join(folder(code[:m.start()], cwd), os.path.expanduser(m.group(2) or ''))
        if m.group(3).startswith('reset'):
            if git_out(d, 'diff', '--name-only', '--diff-filter=d', 'HEAD', '--', '.', NOT_GRAPH):
                return ('`git reset --hard` with tracked files modified throws that work away. Commit it first (a work '
                        'commit you drop later), or copy the files to the scratchpad and back; to push part of a '
                        'branch, use a worktree of its own.')
            continue
        lost = overwritten(d, m.group(3).split()[0], m.group(4).split())
        if lost:
            return (f'`git {m.group(3).split()[0]}` would overwrite {", ".join(lost)}, which differ from HEAD: that '
                    'work is lost. Copy it to the scratchpad first (`cp <path> <scratchpad>/`) and back after, or '
                    'commit it.')
    return None


CI_READ = (r'gh\s+(pr\s+checks|api\s+\S*(check-runs|actions/(runs|jobs)(/(\d+|\$\{?\w+\}?))?(/jobs)?)'
           r'(?![\w/]))')
NOT_GRAPH = ':!graphify-out'                # graphify update . rewrites it every session: never work to keep
TEST_RUN = r'(^|\s)(cargo\s+(\+\S+\s+)?(test|nextest)\b(?!-)|cargo\s+xtask\s+check\b)'


# A quoted string (`$'it\\'s'` too), a character escaped outside one (`don\\'t` opens no string), or a comment, which the
# callers pass over: a `#` where a word begins, after a `(` only where that begins no word (`@(#|x)` is one).
QUOTED = (r'\$\'(?:[^\'\\]|\\.)*\'|\\.|(?<![^\s;&|(])(?<![^\s;&|($<>=]\()#[^\n]*|"(?:[^"\\]|\\.)*"|'
          r'\'[^\']*\'')


def unquoted(code):
    """The command with each quoted string of several words emptied (over several lines too), so a message's words are
    never read as options or commands; a quoted single word (a path, a URL) keeps its text. Comments go too."""
    def plain(m):
        if m.group(0)[0] in '\\#':   # a comment is found here, with the strings, so a `'#'` begins none
            return '' if m.group(0)[0] == '#' else m.group(0)
        inner = m.group(0)[2 if m.group(0)[0] == '$' else 1:-1]
        if re.fullmatch(r'[^\s;&|<>()`-][^\s;&|<>()`]*', inner):
            return inner
        # A command run inside double quotes (`"$(gh api ...)"`) still runs: keep it, read as the command around it is.
        runs = re.findall(r'\$\((?:[^()]|\([^()]*\))*\)|`[^`]*`', inner) if m.group(0)[0] == '"' else []
        return ' '.join(unquoted(run) for run in runs) or '""'
    return re.sub(QUOTED, plain, code)


def folder(before, cwd):
    """The folder a command runs in: the session's, moved by each `cd <dir>` typed before it (earlier lines too).
    shortcut: a `cd` inside a subshell or a branch not taken counts as well; track scopes if that bites."""
    for m in re.finditer(AT + r'cd\s+([^\s;&|)]+)', PRIOR + before):
        to = os.path.join(cwd, os.path.expanduser(m.group(2)))
        cwd = to if os.path.isdir(to) else cwd        # a cd that fails leaves the folder as it was
    return cwd


def git_out(d, *a):
    r = subprocess.run(['git', '-C', d, *a], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ''


def overwritten(d, verb, args):
    """The paths `git checkout|restore <args>` would overwrite that hold changes: for a checkout from a revision,
    changes against HEAD; else (from the index) changes in the work tree. A branch switch names no path."""
    opts_with_value = {'-b', '-B', '--orphan', '-s', '--source', '--conflict', '--pathspec-from-file'}
    words, skip = [], False
    for w in args:
        if skip:
            skip = False
        elif w in opts_with_value:
            skip = True
            if w in ('-s', '--source'):
                words.append(('--source', ''))
        elif w.startswith('-') and w != '--':
            if w.startswith('--source='):
                words.append(('--source', ''))
            elif w in ('--ours', '--theirs'):
                return []                  # one side of a conflict, mid-merge: nothing in the work tree to keep
            elif verb == 'restore' and w in ('--staged', '-S'):
                return []                  # unstages only, unless --worktree too (shortcut: --staged --worktree passes)
        else:
            words.append(('word', w))
    plain = [w for k, w in words if k == 'word']
    from_rev = any(k == '--source' for k, _ in words)
    if '--' in plain:
        at = plain.index('--')
        from_rev, paths = from_rev or at > 0, plain[at + 1:]
    elif verb == 'checkout':
        paths = [w for w in plain[1:] if os.path.exists(os.path.join(d, w))]
        if plain and os.path.exists(os.path.join(d, plain[0])) and not git_out(d, 'rev-parse', '-q', '--verify',
                                                                                   plain[0] + '^{commit}'):
            paths = plain                  # `git checkout <path>`: from the index
        else:
            from_rev = from_rev or bool(paths)
    else:
        paths = plain
    if not paths:
        return []
    against = ['HEAD'] if from_rev else []
    return git_out(d, 'diff', '--name-only', '--diff-filter=d', *against, '--', *paths, NOT_GRAPH).split()


PUSH = AT + r'(?:!\s*)?(?:\w+=\S*\s+|timeout\s+\S+\s+)*git\s+(?:-[Cc]\s+\S+\s+)*push\b'


def push_hidden(bare, stops):
    """Whether a `git push` in bare can be refused and the command still end with exit code 0: its code goes to a pipe,
    or to what a `;`, a new line, `||` or `&` sets after it. An `exit` of its own further on, other than 0, keeps it."""
    m = re.search(PUSH, bare)
    if not m:
        return False
    after = re.sub(r'^(?:[<>]&|&>|[^;&|\n])*', '', bare[m.end():])           # past the push's own words and redirects
    after = re.sub(r'(\s*[;\n]\s*(fi|esac|\}))*\s*$', '', after)              # what only closes a branch sets no code
    if re.search(r'\b(exit|return)\b(?!\s+0\b)', after):
        return False
    if re.match(r'\|(?!\|)', after):
        return not re.search(r'(^|[;\n&]\s*)set\s+-\w*o\s+pipefail', bare)
    return not stops and bool(re.search(r'\|\||(?<![<>&])&(?![&>])|[;\n]\s*\S', after))


CHECK = AT + r'(!\s*)?(cargo\s+(xtask|test|nextest|clippy|check|fmt\s[^;&|\n]*--check)|pytest)\b'


def whole_refusal(whole, cwd):
    """Refusals judged over the whole command: what an earlier line set or joined reaches a later one."""
    bare = re.sub(r'(&&|\|\||\||\\)[ \t]*\n', r'\1 ', unquoted(whole))   # a line ending in && or \\ goes on
    stops = re.search(r'(^|[;\n&|(]\s*)set\s+(-\w*e|-o\s+errexit)', bare)
    if push_hidden(bare, stops):
        return ('A `git push` piped, or followed by `;`, `||` or a new line, ends with exit code 0 even when the push is '
                'refused, so a refused push reads as done. Push on its own, or `git push ... > <file> 2>&1 && git '
                'ls-remote origin <branch>`, or end the command with `exit` and the push\'s own code.')
    if not stops:
        checked = False
        for st in re.split(r'[;\n]', bare):
            commit = re.search(r'(^|&&|\|\||\bdo\b)\s*git\s+(-C\s+\S+\s+)?commit\b', st)
            gated = re.match(r'\s*then\b', st) or (commit and re.search(CHECK, st[:commit.start()]) and '&&' in st)
            if checked and commit and not gated:
                return ('A `git commit` after a check joined by `;` or a new line runs even when the check fails. Join '
                        'them with `&&` (`cargo xtask repo && git commit ...`), or start the command with `set -e`.')
            checked = (checked or bool(re.search(CHECK, st))) and not re.search(r'(\|\||\bthen)\s*(exit|return)\b', st)
    if re.search(r'(^|[\s;&|(])cargo\s+(\S+\s+)*?(build|test|check|clippy|run|xtask|nextest|bench|doc)\b', bare):
        own = git_out(cwd, 'rev-parse', '--show-toplevel')
        for m in re.finditer(r'(?:^|[\s;&|(])(?:export\s+)?CARGO_TARGET_DIR=(\S+)|--target-dir[= ](\S+)', whole):
            path = os.path.join(cwd, os.path.expandvars(os.path.expanduser((m.group(1) or m.group(2)).strip('\'"'))))
            while not os.path.isdir(path) and os.path.dirname(path) != path:
                path = os.path.dirname(path)
            top = git_out(path, 'rev-parse', '--show-toplevel')
            if top and top != own:
                return (f'The build folder {m.group(1) or m.group(2)} lies inside another checkout ({top}): two '
                        'checkouts building into one target/ overwrite each other\'s binaries. Leave CARGO_TARGET_DIR '
                        'unset; each worktree builds into its own target/.')
    return None


_cwd = (json.loads(raw).get('cwd') or os.getcwd())
WHOLE = '\n'.join(line for line, code in code_lines(orig, uncommented=True) if code)
BARE = unquoted(WHOLE)
_why = whole_refusal(WHOLE, _cwd)
PRIOR = ''
for _line in BARE.split('\n'):
    _why = _why or refusal(_line, _cwd)
    PRIOR += _line + '\n'
    if _why:
        print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PreToolUse', 'permissionDecision': 'deny',
                                                 'permissionDecisionReason': 'kit Bash guard: Nothing in this command '
                                                 'ran, edits in it included. ' + _why}}))
        sys.exit(0)
try:
    out = subprocess.run(['rtk', 'hook', 'claude'], input=raw, capture_output=True, text=True, timeout=20).stdout.strip()
    o = json.loads(out) if out else None
    cmd = o['hookSpecificOutput']['updatedInput']['command'] if o else orig
except (OSError, subprocess.TimeoutExpired, ValueError, KeyError, TypeError):
    o, cmd = None, orig                # rtk missing, hung or odd output: no compaction, the other fixes still apply
alts = '|'.join(re.escape(e) for e in sorted(EXCL, key=len, reverse=True))
STRIP = re.compile(AT + r'rtk (?=[A-Za-z_][A-Za-z0-9_]*=' + (r'|(?:' + alts + r')(?:[\s;|&)]|$))' if alts else ')'))
PULL = re.compile(AT + r'(rtk )?git ((?:-C \S+ )?)(pull|rebase|merge)\b(?! --(?:continue|abort|skip|quit))')


def quoted_spans(code):
    """Where the line's quoted strings lie, less the commands run inside double quotes (`"$(git pull)"` still runs)."""
    spans = []
    for m in re.finditer(QUOTED, code):
        if m.group(0)[0] in '\\#':
            continue
        start = m.start()
        runs = re.finditer(r'\$\((?:[^()]|\([^()]*\))*\)|`[^`]*`', m.group(0)) if m.group(0)[0] == '"' else ()
        for run in runs:
            spans.append((start, m.start() + run.start()))
            start = m.start() + run.end()
        spans.append((start, m.end()))
    return spans


def outside_quotes(pattern, replacement, code):
    """pattern.sub at the commands that stand outside quotes: `echo "then git pull"` is a message's words."""
    spans = quoted_spans(code)
    return pattern.sub(lambda m: m.group(0) if any(a <= m.end(1) < b for a, b in spans) else m.expand(replacement), code)


def fix(code):
    code = outside_quotes(STRIP, r'\1', code)
    return outside_quotes(PULL, r'\1{ git \3checkout -q -- graphify-out 2>/dev/null; true; } && \2git \3\4', code)


# The command lines are fixed as one, as WHOLE reads them, so a string quoted over several lines (a commit's message,
# one round a heredoc) stays words; each line then goes back in its place, heredoc bodies as typed.
pairs = list(code_lines(cmd))
fixed = iter(fix('\n'.join(line for line, code in pairs if code)).split('\n'))
cmd = '\n'.join(next(fixed) if code else line for line, code in pairs)
if cmd == orig:
    sys.exit(0)                        # no output: run the command as typed
if o is None:
    o = {'hookSpecificOutput': {'hookEventName': 'PreToolUse', 'permissionDecisionReason': 'kit Bash guard',
                                'updatedInput': dict(json.loads(raw)['tool_input'])}}
o['hookSpecificOutput']['updatedInput']['command'] = cmd
print(json.dumps(o))
