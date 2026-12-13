#!/usr/bin/env python3
"""PreToolUse hook for AskUserQuestion. A question to the owner goes out only once a read-only check has passed it:
every fact its text and options state checked against the code and the notes, and the owner's own words searched for
the answer ("Verify before claiming" in CLAUDE.md). An unchecked question is refused and kept as pending under its
hash; `python3 ~/.claude/hooks/ask-guard.py --pass <hash>` marks it checked, and the same question then goes through.
A question changed after its check has another hash, so it is checked again."""
import hashlib, json, os, sys

HOME = os.path.expanduser(os.environ.get('ASK_GUARD_DIR', '~/.claude/questions-checked'))


def key(tool_input):
    """The hash of what the owner reads: each question with its options' labels and descriptions, in order."""
    parts = []
    for q in tool_input.get('questions') or []:
        parts.append(q.get('question', ''))
        for o in q.get('options') or []:
            parts += [o.get('label', ''), o.get('description', '')]
    return hashlib.sha256('\n'.join(' '.join(p.split()) for p in parts).encode()).hexdigest()[:16]


def main():
    if sys.argv[1:2] == ['--pass']:
        name = (sys.argv[2:3] or [''])[0]
        pending = os.path.join(HOME, f'pending-{name}.json')
        if not name or not os.path.exists(pending):
            sys.exit(f'ask-guard: no pending question {name!r} in {HOME}')
        os.replace(pending, os.path.join(HOME, f'passed-{name}.json'))
        print(f'ask-guard: question {name} passed; ask it again unchanged')
        return
    try:
        ev = json.load(sys.stdin)
        tool_input = ev['tool_input']
    except (ValueError, KeyError, TypeError):
        return
    if tool_input.get('answers'):                # the harness's own call carrying the owner's answers
        return
    name = key(tool_input)
    if os.path.exists(os.path.join(HOME, f'passed-{name}.json')):
        return
    os.makedirs(HOME, exist_ok=True)
    with open(os.path.join(HOME, f'pending-{name}.json'), 'w') as f:
        json.dump(tool_input, f, indent=1)
    print(json.dumps({'hookSpecificOutput': {
        'hookEventName': 'PreToolUse', 'permissionDecision': 'deny', 'permissionDecisionReason': (
            f'kit question guard: this question is not checked yet. Hand it, as kept in {HOME}/pending-{name}.json, '
            'to a read-only sub-agent that checks every fact the question and its options state against the code and '
            'the notes, lists every case of the same kind the code holds, and looks in the owner\'s own words for an '
            'answer already given. Fix the question or call a fact "unchecked" in it, then run '
            f'`python3 ~/.claude/hooks/ask-guard.py --pass {name}` and ask it again unchanged (a changed question is '
            'checked again).')}}))


if __name__ == '__main__':
    main()
