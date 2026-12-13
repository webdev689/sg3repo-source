#!/usr/bin/env python3
"""Tool audit of a headless worker: which tools it really called (from its transcript), not what it says.
usage: python3 audit.py <worktree dir> ...   (reads ~/.claude/projects/<dir with / -> ->/*.jsonl, newest)"""
import collections, glob, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audit_checks import (base_of, changed, decision_edits, inbox_items, never_fails, note_quotes, pins_not_run,
                          unshown_findings)
for wt in sys.argv[1:]:
    d = os.path.expanduser('~/.claude/projects/' + re.sub(r'[^A-Za-z0-9]', '-', os.path.abspath(wt)))
    fs = sorted(glob.glob(d + '/*.jsonl'), key=os.path.getmtime)
    # The worker's own change: from the fork commit run-worker.sh wrote, or main's newest merge into the branch.
    base = base_of(wt)
    print(f'  BASE: {base[:12]} (the worker\'s diff is {base[:12]}...HEAD)')
    # Serena's replace_symbol_body takes a symbol's doc comment and attributes with it: a hunk that drops `///` or `#[`
    # lines but keeps its item (every `fn`, `struct` ... it removes comes back) is a slip until the report says
    # otherwise.
    diff = subprocess.run(['git', '-C', wt, '-c', 'core.quotePath=false', 'diff', '-U0', f'{base}...HEAD'], capture_output=True, text=True).stdout
    hunks, f = [], ''
    for l in diff.splitlines():
        if l.startswith('+++ '):
            f = l[6:] if l.startswith('+++ b/') else ''
        elif l.startswith('@@'):
            hunks.append((f, []))
        elif hunks and l[:1] in ('+', '-') and not l.startswith('--- '):
            hunks[-1][1].append(l)
    fns = lambda h, sign: set(re.findall(r'\b(?:fn|function|struct|enum|impl|trait|mod|class|interface|const|static|type)\s+(\w+)', '\n'.join(l for l in h if l[0] == sign)))
    for f, h in hunks:
        gone = [l for l in h if re.match(r'-\s*(///|#\[)', l)]
        if f and len(gone) > sum(1 for l in h if re.match(r'\+\s*(///|#\[)', l)) and not fns(h, '-') - fns(h, '+'):
            print(f'  DROPPED DOCS (check) {os.path.basename(wt.rstrip("/"))}: {f}: ' + '; '.join(l[1:].strip()[:40] for l in gone[:3]))
    if not fs: print(wt, 'no transcript'); continue
    c = collections.Counter(); first3_ok = None; cmds = []
    for l in open(fs[-1]):
        try: m = json.loads(l).get('message') or {}
        except ValueError: continue
        for b in m.get('content') if isinstance(m.get('content'), list) else ():
            if b.get('type') != 'tool_use': continue
            n = b['name']; cmd = b['input'].get('command', '') if n == 'Bash' else ''
            cmds.append(cmd)
            if n.startswith('mcp__'): c[n.split('__')[1]] += 1
            elif n == 'Skill': c['skill:' + str(b['input'].get('skill') or b['input'].get('command'))] += 1
            elif n in ('Agent', 'Task'): c['sub-agent'] += 1
            for t in ('graphify query', 'graphify explain', 'graphify path', 'graphify update', 'rtk bypass'):
                if t in cmd: c[t] += 1
            if 'new-observation.sh' in cmd or (n == 'Skill' and 'task-observer' in str(b['input'].get('skill'))):
                c['task-observer (worker must not)'] += 1
            if n == 'Bash' and re.match(r'\s*(cd [^;&]+&&\s*)?(grep|rg|sed -n|cat) ', cmd): c['bash read/grep'] += 1
            if n in ('Edit', 'Write') or (n.startswith('mcp__serena__') and re.search(r'replace|insert', json.dumps(b['input']))):
                c['edit/write'] += 1
                if first3_ok is None:
                    first3_ok = bool(c['claude-mem'] and c['graphify update'] and (c['graphify explain'] + c['graphify path'] + c['graphify query']) and c['serena'])
    print(os.path.basename(wt.rstrip('/')), dict(sorted(c.items())))
    # Verdict (every tool used; non-use is a defect unless the report says "not needed, because ...").
    ask = c['graphify explain'] + c['graphify path'] + c['graphify query']
    need = {'claude-mem search': c['claude-mem'], 'graphify update': c['graphify update'], 'graphify explain/path/query': ask,
            'serena': c['serena'], 'ponytail skill': sum(v for k, v in c.items() if k.startswith('skill:') and 'ponytail' in k),
            'verification skill': sum(v for k, v in c.items() if k.startswith('skill:') and 'verification' in k),
            'reviewer sub-agent': c['sub-agent']}
    missing = [k for k, v in need.items() if not v]
    optional = [k for k in ('headroom', 'context7', 'skillsmp') if not c[k]]
    print('  MISSING (defect):', ', '.join(missing) or 'none', '| unused, needs a "not needed, because" line:', ', '.join(optional) or 'none')
    print('  FIRST3 before first edit:', 'ok' if first3_ok or first3_ok is None and all(list(need.values())[:4]) else 'NO (claude-mem, graphify update+ask and serena must come before any Edit/Write)')
    # task-observer: workers report OBSERVATIONS: lines, only the controller logs them.
    last_text, all_text = '', ''
    for l in open(fs[-1]):
        try: m = json.loads(l).get('message') or {}
        except ValueError: continue
        if m.get('role') == 'assistant' and isinstance(m.get('content'), list):
            t = ''.join(b.get('text', '') for b in m['content'] if b.get('type') == 'text')
            if t: last_text = t; all_text += t
    # A finish spread over several turns, or a line kept only in the report, still counts.
    w = os.path.abspath(wt.rstrip('/'))
    report = os.path.join(os.path.dirname(w), 'reports', os.path.basename(w) + '.md')
    if 'OBSERVATIONS:' not in all_text + (open(report).read() if os.path.exists(report) else ''):
        print('  MISSING (defect): OBSERVATIONS: line in final reply')
    # late owner changes: each inbox item must be answered in the final reply
    inbox = os.path.join(os.path.dirname(w), 'reports', 'inbox-' + os.path.basename(w) + '.md')
    lines = open(inbox).read().splitlines() if os.path.exists(inbox) else []
    heads = inbox_items(lines)
    low = last_text.lower()
    miss = [h for h in heads if 'INBOX:' not in last_text or h.lower()[:40] not in low]
    if miss: print(f'  INBOX NOT ACKED: {len(miss)} of {len(heads)} inbox item(s) not named in the final reply: ' + '; '.join(m[:50] for m in miss))
    if c['task-observer (worker must not)']: print('  DEFECT: worker used task-observer (controller logs, workers report)')
    # The branch is the deliverable: a run that ends with its edits uncommitted has handed back nothing.
    dirty = [l for l in subprocess.run(['git', '-C', wt, 'status', '--porcelain'], capture_output=True, text=True).stdout.splitlines() if 'graphify-out/' not in l]
    if dirty: print(f'  UNCOMMITTED (defect): {len(dirty)} file(s) changed and not committed in the worktree')
    # The pins the change reaches, notes quoting a number the diff removed, edits to the owner's decisions, findings
    # that say not how they were shown, and new tests that pass on the base's code (audit_checks.py says how each is
    # read).
    files = changed(wt, base)
    for line in (pins_not_run(wt, files, cmds) + note_quotes(wt, diff, files) + decision_edits(files)
                 + unshown_findings(report)):
        print('  ' + line)
    for line in never_fails(wt, base, diff, files, dirty, report):
        print('  ' + line)
