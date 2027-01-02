#!/usr/bin/env python3
"""Tool check: is every tool installed AND working, and do the tools clash?
usage: bash check-tools.sh [--worker] [--quiet]
  default   : every tool answers a real call (MCP servers over stdio/HTTP, hooks fed sample input, CLIs on tiny files),
              plus the conflict checks (hooks, MCP names/scopes, exact output, Caveman scope, Headroom path,
              Context7 key on disk, Serena pin, worker kit wiring). About 1-2 minutes.
  --worker  : also one combined headless worker (run-worker.sh) that calls every tool in one session, then audit.py
              and transcript checks. About 10 minutes and some tokens; run after any kit change.
Prints one line per check: PASS / WARN / FAIL <tool>: detail. Exit 1 if any FAIL.
Drop-in checks: tools/claude-toolkit/checks.d/*.sh print lines in the same format (for tools other threads add)."""
import glob, json, os, re, select, shutil, ssl, subprocess, sys, tempfile, time, urllib.request

HOME = os.path.expanduser('~')
KIT = os.environ.get('KIT_DIR') or os.path.dirname(os.path.abspath(__file__))
SHARED = os.environ.get('SHARED_DIR') or HOME + '/toolkit-data'      # persistent data (task-observer log, claude-mem save)
_url = os.environ.get('REPO_URL', '')
REPO = os.environ.get('REPO_DIR') or (HOME + '/' + os.path.basename(_url.rstrip('/'))[:-4 if _url.endswith('.git') else None] if _url else '')
PINNED = bool(REPO)                      # install-all.sh pins Serena to REPO_DIR; without one it follows the session cwd
REPO = REPO or os.getcwd()               # unpinned: check the repo you run this from
WT_ROOT = HOME + '/wt'
SET = HOME + '/.claude/settings.json'
CLAUDE_JSON = HOME + '/.claude.json'
PLUG = HOME + '/.claude/plugins/cache'
QUIET = '--quiet' in sys.argv
results = []


def out(level, tool, msg):
    results.append((level, tool, msg))
    if not (QUIET and level == 'PASS'):
        print(f'{level:4} {tool}: {msg}', flush=True)


def sh(cmd, timeout=120, env=None, cwd=None, inp=None):
    try:
        p = subprocess.run(cmd, shell=isinstance(cmd, str), capture_output=True, text=True, timeout=timeout,
                           env={**os.environ, **(env or {})}, cwd=cwd or HOME, input=inp if inp is not None else '')
        return p.returncode, p.stdout + p.stderr
    except subprocess.TimeoutExpired:
        return 124, 'timeout'
    except OSError as e:
        return 127, str(e)


def jload(p, default=None):
    try:
        return json.load(open(p))
    except (OSError, ValueError):
        return default


def check(tool):
    """decorator: run a check, turn an exception into a FAIL line"""
    def wrap(f):
        try:
            f()
        except Exception as e:  # noqa: BLE001 - a crash in one check must not hide the others
            out('FAIL', tool, f'check crashed: {type(e).__name__}: {str(e)[:200]}')
        return f
    return wrap


# ---------- MCP clients (stdio + streamable HTTP), so every server answers a real call ----------
def mcp_stdio(cmd, env=None, cwd=None):
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                         env={**os.environ, **(env or {})}, cwd=cwd or HOME, text=True, bufsize=1)
    n = [0]

    def rpc(method, params=None, notify=False, timeout=120):
        msg = {'jsonrpc': '2.0', 'method': method, 'params': params or {}}
        if not notify:
            n[0] += 1
            msg['id'] = n[0]
        p.stdin.write(json.dumps(msg) + '\n')
        p.stdin.flush()
        if notify:
            return None
        end = time.time() + timeout
        while time.time() < end:
            r, _, _ = select.select([p.stdout], [], [], max(0, end - time.time()))
            if not r:
                break
            line = p.stdout.readline()
            if not line:
                break
            try:
                m = json.loads(line)
            except ValueError:
                continue
            if m.get('id') == n[0]:
                return m
        raise TimeoutError(method)
    rpc('initialize', {'protocolVersion': '2025-03-26', 'capabilities': {}, 'clientInfo': {'name': 'check-tools', 'version': '1'}})
    rpc('notifications/initialized', notify=True)
    return p, rpc


def _ssl():
    for f in (os.environ.get('SSL_CERT_FILE'), os.environ.get('REQUESTS_CA_BUNDLE'), '/root/.ccr/ca-bundle.crt'):
        if f and os.path.exists(f):
            return ssl.create_default_context(cafile=f)
    return ssl.create_default_context()


def mcp_http(url, headers):
    state = {'sid': None, 'n': 0}

    def call(method, params, rid):
        # A browser-like UA: skillsmp's Cloudflare front answers Python-urllib with a 403 challenge page.
        h = {'User-Agent': 'check-tools/1.0', 'Content-Type': 'application/json',
             'Accept': 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18', **headers}
        if state['sid']:
            h['Mcp-Session-Id'] = state['sid']
        body = {'jsonrpc': '2.0', 'method': method, 'params': params}
        if rid is not None:
            body['id'] = rid
        r = urllib.request.urlopen(urllib.request.Request(url, json.dumps(body).encode(), h), timeout=40, context=_ssl())
        state['sid'] = r.headers.get('Mcp-Session-Id') or state['sid']
        t = r.read().decode('utf-8', 'replace')
        if rid is None:
            return None
        for line in t.splitlines():
            if line.startswith('data:'):
                t = line[5:]
        return json.loads(t) if t.strip() else None

    def rpc(method, params=None):
        state['n'] += 1
        return call(method, params or {}, state['n'])
    rpc('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {}, 'clientInfo': {'name': 'check-tools', 'version': '1'}})
    try:
        call('notifications/initialized', {}, None)
    except Exception:  # noqa: BLE001 - some servers answer 202/400 to the notification; harmless
        pass
    return rpc


def text_of(r):
    return ''.join(c.get('text', '') for c in ((r or {}).get('result') or {}).get('content', []))


# ---------- shared state ----------
settings = jload(SET, {}) or {}
cj = jload(CLAUDE_JSON, {}) or {}
user_mcp = cj.get('mcpServers', {})
plugins_enabled = settings.get('enabledPlugins', {})


def plugin_dir(market, name):
    ds = sorted(glob.glob(f'{PLUG}/{market}/{name}/*/'), key=lambda d: [int(x) if x.isdigit() else x for x in re.split(r'[.-]', os.path.basename(d.rstrip('/')))])
    return ds[-1].rstrip('/') if ds else None


def skill_exists(root, name):
    return any(os.path.basename(os.path.dirname(f)) == name for f in glob.glob(root + '/**/SKILL.md', recursive=True))


def all_hooks():
    """(source, event, matcher, command) for every hook Claude Code will merge: user settings, the harness launcher
    settings, the repo's project settings and each enabled plugin's hooks.json."""
    srcs = [('user settings', settings), ('harness launcher', jload(HOME + '/.claude/launcher-settings.json', {}) or {})]
    for p in (REPO + '/.claude/settings.json', REPO + '/.claude/settings.local.json'):
        if os.path.exists(p):
            srcs.append(('repo ' + os.path.basename(p), jload(p, {}) or {}))
    for key in plugins_enabled:
        name, _, market = key.partition('@')
        d = plugin_dir(market, name)
        if d and os.path.exists(d + '/hooks/hooks.json'):
            srcs.append(('plugin ' + name, jload(d + '/hooks/hooks.json', {}) or {}))
    rows = []
    for src, s in srcs:
        for ev, entries in (s.get('hooks') or {}).items():
            for e in entries or []:
                for h in e.get('hooks', []):
                    rows.append((src, ev, e.get('matcher', ''), ' '.join([h.get('command', '')] + h.get('args', []))))
    return rows


HOOKS = all_hooks()


def pick_target():
    """a real source file of the repo for the graphify/Serena probes: the largest tracked file of the first language found"""
    exts = ['py', 'ts', 'tsx', 'js', 'go', 'rs', 'java', 'cs', 'cpp', 'c', 'lua', 'rb', 'php']
    # probe a file in Serena's own project languages first (a repo with a few .py scripts beside its main language gave
    # a false FAIL)
    try:
        yml = open(REPO + '/.serena/project.yml').read()
        first = [e for lang, es in (('rust', ['rs']), ('typescript', ['ts', 'js']), ('python', ['py']), ('go', ['go']))
                 if re.search(rf'^\s*(-|language:)\s*{lang}\s*$', yml, re.M) for e in es]
        exts = first + [e for e in exts if e not in first]
    except OSError:
        pass
    for ext in exts:
        rc, o = sh(['git', 'ls-files', '-z', '*.' + ext], cwd=REPO)
        fs = [f for f in o.split('\0') if f and '.min.' not in f and os.path.isfile(os.path.join(REPO, f))]
        if not rc and fs:
            return max(fs, key=lambda f: os.path.getsize(os.path.join(REPO, f)))
    return ''


TARGET = pick_target() if os.path.isdir(REPO + '/.git') else ''


def rtk_rewrite(cmd):
    """What the installed Bash hook (rtk-guard.py around rtk's own rewrite) turns cmd into; None = runs as typed."""
    p = subprocess.run(['python3', HOME + '/.claude/hooks/rtk-guard.py'], input=json.dumps({'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': cmd}}),
                       capture_output=True, text=True, timeout=20)
    t = p.stdout.strip()
    return (json.loads(t).get('hookSpecificOutput', {}).get('updatedInput', {}).get('command') if t else None)


print('== tools: installed and answering a real call ==', flush=True)


@check('superpowers')
def _():
    d = plugin_dir('anthropic-plugin-directory', 'superpowers')
    need = ['verification-before-completion', 'test-driven-development', 'subagent-driven-development', 'systematic-debugging',
            'using-git-worktrees', 'writing-plans', 'brainstorming', 'requesting-code-review']
    miss = [n for n in need if not (d and skill_exists(d, n))]
    if not plugins_enabled.get('superpowers@anthropic-plugin-directory') or not d or miss:
        return out('FAIL', 'superpowers', f'plugin enabled={bool(plugins_enabled.get("superpowers@anthropic-plugin-directory"))}, missing skills {miss}')
    tpl = open(KIT + '/workers/brief-common-template.md').read()
    m = re.search(r'(/root/\.claude/plugins/cache/anthropic-plugin-directory/superpowers/[^/\s]+/skills)', tpl)
    if m and not os.path.isdir(m.group(1)):
        return out('FAIL', 'superpowers', f'brief template points at {m.group(1)}, installed is {d}/skills')
    out('PASS', 'superpowers', f'{os.path.basename(d)}, {len(need)} skills present, brief template path matches')


@check('ponytail')
def _():
    d = plugin_dir('ponytail', 'ponytail')
    ok = plugins_enabled.get('ponytail@ponytail') and d and skill_exists(d, 'ponytail-review')
    out('PASS' if ok else 'FAIL', 'ponytail', f'{os.path.basename(d or "?")}, ponytail-review skill ' + ('present' if ok else 'MISSING'))


@check('claude-code-setup')
def _():
    d = plugin_dir('anthropic-plugin-directory', 'claude-code-setup')
    ok = plugins_enabled.get('claude-code-setup@anthropic-plugin-directory') and d and skill_exists(d, 'claude-automation-recommender')
    out('PASS' if ok else 'FAIL', 'claude-code-setup', 'claude-automation-recommender skill ' + ('present' if ok else 'MISSING'))


@check('claude-mem')
def _():
    d = plugin_dir('thedotmack', 'claude-mem')
    if not (plugins_enabled.get('claude-mem@thedotmack') and d and os.path.exists(d + '/scripts/mcp-server.cjs')):
        return out('FAIL', 'claude-mem', 'plugin or its MCP server missing')
    if not os.path.exists(HOME + '/.claude-mem/claude-mem.db'):
        return out('WARN', 'claude-mem', 'no store yet (~/.claude-mem/claude-mem.db): first thread? claude-mem-save.sh at its end creates the saved copy')
    p, rpc = mcp_stdio(['node', d + '/scripts/mcp-server.cjs'], env={'CLAUDE_PLUGIN_ROOT': d}, cwd=REPO)
    try:
        t = text_of(rpc('tools/call', {'name': 'search', 'arguments': {'query': 'setup', 'limit': 3}}, timeout=90))
    finally:
        p.kill()
    m = re.search(r'Found (\d+) result', t)
    if not m and 'no results' not in t.lower():
        return out('FAIL', 'claude-mem', 'search answered without results: ' + t[:120].replace('\n', ' '))
    # With chroma down a search still answers, by keyword only, and finds little: ask the worker whether chroma is up.
    port = (jload(HOME + '/.claude-mem/worker.pid', {}) or {}).get('port')
    try:
        ch = json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(
            f'http://127.0.0.1:{port}/api/chroma/status', timeout=10)) if port else {}
    except (OSError, ValueError):
        ch = {}
    if ch and not ch.get('connected'):
        return out('FAIL', 'claude-mem', f'chroma is down, so search is keyword only: {str(ch)[:120]}')
    out('PASS', 'claude-mem', f'MCP search answered ({m.group(1) if m else 0} results for "setup")')


@check('impeccable')
def _():
    sk = HOME + '/.claude/skills/impeccable'
    if not os.path.exists(sk + '/SKILL.md'):
        return out('FAIL', 'impeccable', 'skill missing in ~/.claude/skills/impeccable')
    tmp = tempfile.mkdtemp()
    open(tmp + '/t.html', 'w').write('<html><body><div style="color:#777;background:#888">low contrast</div></body></html>')
    rc, o = sh(['sh', sk + '/scripts/impeccable', 'detect', tmp + '/t.html'], timeout=180, cwd=tmp)
    shutil.rmtree(tmp, ignore_errors=True)
    if rc not in (0, 1, 2) or 'not found' in o.lower() or 'error' in o.lower()[:200]:
        return out('FAIL', 'impeccable', f'engine did not run (rc {rc}): {o[:150]}')
    out('PASS', 'impeccable', 'skill present, engine ran `impeccable detect` on a sample page')


@check('headroom')
def _():
    if not shutil.which('headroom'):
        return out('FAIL', 'headroom', 'not installed')
    if 'headroom' not in user_mcp:
        return out('FAIL', 'headroom', 'MCP server not registered at user scope')
    rc, _ = sh("curl -s --noproxy '*' --max-time 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:8786/health | grep -q 200")
    if rc:
        return out('FAIL', 'headroom', 'proxy on 127.0.0.1:8786 is down: headroom_compress stores text uncompressed; start it (install-all.sh / run-worker.sh do)')
    data = json.dumps([{'id': i, 'name': f'item{i}', 'cells': [0] * 20, 'flags': {'dark': False}} for i in range(200)])
    p, rpc = mcp_stdio([shutil.which('headroom'), 'mcp', 'serve'])
    try:
        t = text_of(rpc('tools/call', {'name': 'headroom_compress', 'arguments': {'content': data}}, timeout=90))
    finally:
        p.kill()
    if 'hash' not in t or len(t) >= len(data) * 0.9:
        return out('FAIL', 'headroom', f'headroom_compress did not shrink JSON ({len(data)} -> {len(t)} chars)')
    out('PASS', 'headroom', f'MCP headroom_compress shrank sample JSON {len(data)} -> {len(t)} chars, proxy up')


@check('headroom learn')
def _():
    """`headroom learn` calls Gemini; a thread linked to the owner's PC gets a tighter network rule that blocks it.
    Google answers even a keyless call with a JSON error; a proxy block gives no body at all."""
    rc, o = sh('curl -s --max-time 10 https://generativelanguage.googleapis.com/v1beta/models')
    if '"error"' in o or '"models"' in o:
        return out('PASS', 'headroom learn', 'Gemini reachable: end-of-thread `headroom learn --project .` can run here')
    out('WARN', 'headroom learn', 'Gemini blocked here (a thread linked to the PC?): skip `headroom learn` at thread end, say so, '
        'and run it from a thread that is not linked')


@check('graphify')
def _():
    if not shutil.which('graphify'):
        return out('FAIL', 'graphify', 'not installed')
    if not os.path.exists(HOME + '/.claude/skills/graphify/SKILL.md'):
        return out('FAIL', 'graphify', 'skill missing (graphify install --platform claude)')
    if not os.path.exists(REPO + '/graphify-out/graph.json'):
        return out('WARN', 'graphify', f'no graph in {REPO}/graphify-out yet: run `graphify update .` there')
    rc, o = sh(['graphify', 'explain', TARGET], timeout=120, cwd=REPO)
    if rc or len(o.strip()) < 40:
        return out('FAIL', 'graphify', f'`graphify explain {TARGET}` failed (rc {rc}): {o[:150]}')
    out('PASS', 'graphify', f'`graphify explain {TARGET}` answered ({len(o.splitlines())} lines)')


@check('skillsmp')
def _():
    if 'skillsmp' not in user_mcp:
        local = [k for k, v in cj.get('projects', {}).items() if 'skillsmp' in v.get('mcpServers', {})]
        return out('FAIL', 'skillsmp', 'not registered at user scope' + (f' (only local scope for {local}: invisible from other folders)' if local else ''))
    if not os.environ.get('SKILLSMP_API_KEY'):
        return out('FAIL', 'skillsmp', 'no SKILLSMP_API_KEY in the environment: skillsmp.com/mcp needs an account key (add it to the cloud environment variables)')
    if (user_mcp['skillsmp'].get('headers') or {}).get('Authorization') != 'Bearer ${SKILLSMP_API_KEY}':
        return out('FAIL', 'skillsmp', 'header is not the literal Bearer ${SKILLSMP_API_KEY} (re-run install-all.sh; key may be written in ~/.claude.json)')
    rpc = mcp_http(user_mcp['skillsmp']['url'], {'Authorization': 'Bearer ' + os.environ['SKILLSMP_API_KEY']})
    t = text_of(rpc('tools/call', {'name': 'search_skills', 'arguments': {'query': 'code review', 'limit': 3}}))
    if not t:
        return out('FAIL', 'skillsmp', 'search_skills returned nothing')
    out('PASS', 'skillsmp', 'user scope; MCP search_skills answered')


@check('serena')
def _():
    if not shutil.which('serena'):
        return out('FAIL', 'serena', 'not installed')
    cfg = user_mcp.get('serena')
    if not cfg:
        return out('FAIL', 'serena', 'MCP server not registered at user scope')
    args = cfg.get('args', [])
    if PINNED and ('--project' not in args or args[args.index('--project') + 1] != REPO):
        return out('FAIL', 'serena', f'pin wrong: {args} (must be --project {REPO})')
    if not PINNED and '--project-from-cwd' not in args:
        return out('FAIL', 'serena', f'no REPO_DIR/REPO_URL set, so expected --project-from-cwd: {args}')
    if args[args.index('--agent-interface') + 1:][:1] != ['tools'] if '--agent-interface' in args else True:
        return out('FAIL', 'serena', 'not started with --agent-interface tools: Serena 2.x then exposes only serena_repl, not get_symbols_overview/find_symbol')
    p, rpc = mcp_stdio([cfg['command']] + args)
    try:
        names = [t['name'] for t in rpc('tools/list', timeout=120)['result']['tools']]
        miss = [t for t in ('get_symbols_overview', 'find_symbol', 'find_referencing_symbols', 'replace_symbol_body') if t not in names]
        if miss:
            return out('FAIL', 'serena', f'symbol tools missing from MCP tool list: {miss}')
        txt = text_of(rpc('tools/call', {'name': 'initial_instructions', 'arguments': {}}, timeout=120))
        modes = re.findall(r'<mode name="([^"]+)"', txt)
        # An empty clone (shared repo with no commits) has no file to probe: overview of '' errors, which is not Serena's fault.
        ov = text_of(rpc('tools/call', {'name': 'get_symbols_overview', 'arguments': {'relative_path': TARGET}}, timeout=240)) if TARGET else ''
    finally:
        p.kill()
    if 'interactive' in modes:
        return out('FAIL', 'serena', 'mode "interactive" is on: Serena tells agents to ask the user, against "don\'t stop to ask" (set base_modes: [editing, no-onboarding] in ~/.serena/serena_config.yml)')
    if not TARGET:
        return out('WARN', 'serena', f'pinned to {REPO}, {len(names)} tools (tools interface), but the clone has no committed source file: symbol probe skipped (commit the shared repo)')
    if not re.search(r'Variable|Function|Class|Method|Constant|Struct|Interface', ov):
        return out('FAIL', 'serena', 'get_symbols_overview gave no symbols: ' + ov[:150])
    excl = open(REPO + '/.git/info/exclude').read() if os.path.exists(REPO + '/.git/info/exclude') else ''
    if '.serena/' not in excl.split():
        return out('FAIL', 'serena', '.serena/ is not git-excluded in the local clone')
    out('PASS', 'serena', f'pinned to {REPO}; {len(names)} tools (tools interface); modes {modes}; get_symbols_overview answered; .serena git-excluded')


@check('caveman')
def _():
    p = HOME + '/.claude/hooks/caveman-subagent.py'
    if not os.path.exists(HOME + '/.claude/caveman/SKILL.md') or not os.path.exists(p):
        return out('FAIL', 'caveman', 'SKILL.md or the SubagentStart hook script missing')
    rc, o = sh(['python3', p], inp='{}')
    try:
        ctx = json.loads(o)['hookSpecificOutput']
        ok = ctx['hookEventName'] == 'SubagentStart' and 'CAVEMAN MODE ACTIVE (sub-agent only)' in ctx['additionalContext']
    except (ValueError, KeyError):
        ok = False
    out('PASS' if ok else 'FAIL', 'caveman', 'SubagentStart hook emits the sub-agent-only caveman context' if ok else f'hook output wrong: {o[:150]}')


@check('rtk')
def _():
    if not shutil.which('rtk'):
        return out('FAIL', 'rtk', 'not installed')
    rc, v = sh(['rtk', '--version'])
    r = rtk_rewrite('git status')
    if r != 'rtk git status':
        return out('FAIL', 'rtk', f'hook does not compact `git status` (got {r})')
    out('PASS', 'rtk', f'{v.strip()}; hook compacts git status (exact-output checks below)')


@check('markitdown')
def _():
    if not shutil.which('markitdown'):
        return out('FAIL', 'markitdown', 'not installed')
    tmp = tempfile.mkdtemp()
    try:
        import openpyxl
        wb = openpyxl.Workbook()
        wb.active['A1'] = 'MarkItDownCheck'
        wb.save(tmp + '/t.xlsx')
        rc, o = sh(['markitdown', tmp + '/t.xlsx'], timeout=120)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    out('PASS' if 'MarkItDownCheck' in o else 'FAIL', 'markitdown', 'converted a sample .xlsx to Markdown' if 'MarkItDownCheck' in o else f'conversion failed: {o[:150]}')


@check('scanners')
def _():
    """the pinned gitleaks, with the repository's own rules where it has them, finds a key planted beside an item's
    name in a scratch repository's history, and nothing else there; shellcheck names a bad script"""
    probs = []
    rc, v = sh(['gitleaks', 'version'])
    if v.strip() != '8.30.0':
        probs.append(f'gitleaks is not the pinned 8.30.0 (got {v.strip()[:60]}): re-run install-all.sh')
    rc, v = sh(['shellcheck', '--version'])
    if 'version: 0.11.0' not in v:
        probs.append(f'shellcheck is not the pinned 0.11.0 (got {v.strip()[:60]}): re-run install-all.sh')
    if not probs:
        tmp = tempfile.mkdtemp()
        try:
            key = 'AKIA' + 'QYLPMN5HHHFPZAM2'  # split so a scan of this repository does not find it here
            rules = os.path.join(KIT, '../../.gitleaks.toml')
            item = "key: 'throwable/Frag', " if os.path.exists(rules) else ''    # which only those rules let pass
            if item:
                shutil.copy(rules, tmp)
            open(tmp + '/k.py', 'w').write(f'{item}aws_access_key_id = "{key}"\n')
            for c in (['init', '-q'], ['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'k']):
                sh(['git', '-C', tmp] + c)
            os.remove(tmp + '/k.py')     # gone from the tree, still in the history the scan reads
            rc, o = sh(['gitleaks', 'git', '--no-banner', '--redact', tmp])
            if rc != 1 or 'leaks found: 1' not in o:
                probs.append(f'gitleaks did not find the one key of a history holding one: {o[-150:]}')
            open(tmp + '/s.sh', 'w').write('#!/bin/bash\nrm -rf $1/*\n')
            rc, o = sh(['shellcheck', tmp + '/s.sh'])
            if rc == 0 or 'SC2086' not in o:
                probs.append(f'shellcheck passed an unquoted variable: {o[-150:]}')
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    out('FAIL' if probs else 'PASS', 'scanners', '; '.join(probs) if probs else
        'gitleaks 8.30.0 finds a key in a scratch history; shellcheck 0.11.0 names an unquoted variable')


@check('context7')
def _():
    cfg = user_mcp.get('context7')
    if not cfg:
        return out('FAIL', 'context7', 'MCP server not registered at user scope')
    hv = (cfg.get('headers') or {}).get('CONTEXT7_API_KEY')
    if os.environ.get('CONTEXT7_API_KEY') and hv != '${CONTEXT7_API_KEY}':
        return out('FAIL', 'context7', 'header is not the literal ${CONTEXT7_API_KEY} (key may be written in ~/.claude.json)')
    h = {'CONTEXT7_API_KEY': os.environ['CONTEXT7_API_KEY']} if os.environ.get('CONTEXT7_API_KEY') else {}
    t = text_of(mcp_http(cfg['url'], h)('tools/call', {'name': 'resolve-library-id', 'arguments': {'libraryName': 'playwright', 'query': 'playwright'}}))
    if '/microsoft/playwright' not in t:
        return out('FAIL', 'context7', 'resolve-library-id gave no Playwright id: ' + t[:120])
    out('PASS', 'context7', ('key from the environment (literal header)' if h else 'anonymous tier (no CONTEXT7_API_KEY)') + '; resolve-library-id answered')


@check('task-observer')
def _():
    sk = HOME + '/.claude/skills/task-observer'
    hook = HOME + '/.claude/hooks/task-observer-start.py'
    if not (os.path.exists(sk + '/SKILL.md') and os.path.exists(sk + '/scripts/new-observation.sh') and os.path.exists(hook)):
        return out('FAIL', 'task-observer', 'skill or SessionStart hook missing (bash $KIT_DIR/task-observer/install.sh)')
    rc, o = sh(['python3', hook], inp='{}')
    rc2, o2 = sh(['python3', hook], inp='{}', env={'TASK_OBSERVER_ROLE': 'worker'})
    try:
        main = json.loads(o)['hookSpecificOutput']['additionalContext']
        work = json.loads(o2)['hookSpecificOutput']['additionalContext']
    except (ValueError, KeyError):
        return out('FAIL', 'task-observer', 'hook output is not valid hook JSON')
    if 'invoke the task-observer skill' not in main or 'Do NOT invoke' not in work:
        return out('FAIL', 'task-observer', 'hook does not separate controller and worker roles')
    ws = os.environ.get('TASK_OBSERVER_WORKSPACE') or SHARED + '/task-observer'
    if not os.access(ws, os.W_OK):
        return out('FAIL', 'task-observer', f'workspace {ws} not writable')
    if not os.path.isdir(ws + '/skill-observations/observation-log'):
        return out('FAIL', 'task-observer', f'{ws}/skill-observations/observation-log missing (bash $KIT_DIR/task-observer/install.sh)')
    env = json.load(open(HOME + '/.claude/settings.json')).get('env', {})
    if env.get('MCP_TIMEOUT') != '120000' or env.get('RTK_SUPPRESS_HOOK_WARNING') != '1':
        return out('FAIL', 'task-observer', 'settings.json env lacks MCP_TIMEOUT=120000 / RTK_SUPPRESS_HOOK_WARNING=1 (re-run install-all.sh)')
    out('PASS', 'task-observer', 'skill + SessionStart hook; controller vs worker messages correct; workspace and log present; settings env set')


@check('pre-commit guard')
def _():
    hk = REPO + '/.git/hooks/pre-commit'
    if not os.path.exists(hk) or 'commit-guard' not in open(hk).read():
        return out('FAIL', 'pre-commit guard', f'{hk} not installed (install-all.sh copies tools/claude-toolkit/git-hooks/pre-commit)')
    tmp = tempfile.mkdtemp()
    try:
        sh('git init -q . && git config user.email t@t && git config user.name t', cwd=tmp)
        shutil.copy(hk, tmp + '/.git/hooks/pre-commit')
        os.chmod(tmp + '/.git/hooks/pre-commit', 0o755)
        open(tmp + '/ok.py', 'w').write('x = 1\n')
        rc_ok, _ = sh('git add ok.py && git commit -qm ok', cwd=tmp)
        open(tmp + '/a.zip', 'wb').write(b'\0' * 64)
        rc_rom, _ = sh('git add a.zip && git commit -qm rom', cwd=tmp)
        sh('git rm -q --cached a.zip', cwd=tmp)
        open(tmp + '/p.png', 'wb').write(b'\x89PNG\r\n\x1a\n' + b'\0' * 16 + b'caBX' + b'c2pa' + b'\0' * 16)
        rc_png, _ = sh('git add p.png && git commit -qm png', cwd=tmp)
        sh('git rm -q --cached p.png', cwd=tmp)
        open(tmp + '/w.js', 'wb').write(b'a\r\nb\r\n')
        sh('git add w.js && git commit -qm base', cwd=tmp)
        open(tmp + '/w.js', 'wb').write(b'a\nb\nc\n')
        rc_eol, _ = sh('git add w.js && git commit -qm eol', cwd=tmp)
        sh('git checkout -q HEAD -- w.js', cwd=tmp)
        os.symlink('/tmp', tmp + '/link')
        rc_ln, _ = sh('git add link && git commit -qm link', cwd=tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    ok = rc_ok == 0 and rc_rom != 0 and rc_png != 0 and rc_eol != 0 and rc_ln != 0
    out('PASS' if ok else 'FAIL', 'pre-commit guard', 'blocks a staged .zip, a C2PA-stamped PNG, a CRLF->LF flip and a symbolic link, '
        'lets normal files through' if ok
        else f'guard results wrong (normal rc {rc_ok}, zip rc {rc_rom}, c2pa png rc {rc_png}, eol rc {rc_eol}, link rc {rc_ln})')


def scratch_repo(hooks):
    """A throwaway repo with an origin, the clone's installed git hooks named in `hooks` copied in."""
    tmp = tempfile.mkdtemp()
    sh(f'git init -q --bare {tmp}/origin.git && git init -q -b main {tmp}/w', cwd=tmp)
    w = tmp + '/w'
    sh(f'git config user.email t@t && git config user.name t && git remote add origin {tmp}/origin.git', cwd=w)
    for h in hooks:
        shutil.copy(REPO + '/.git/hooks/' + h, w + '/.git/hooks/' + h)
        os.chmod(w + '/.git/hooks/' + h, 0o755)
    return tmp, w


@check('commit-msg guard')
def _():
    hk = REPO + '/.git/hooks/commit-msg'
    if not os.path.exists(hk) or 'message-guard' not in open(hk).read():
        return out('FAIL', 'commit-msg guard', f'{hk} not installed (install-all.sh copies tools/claude-toolkit/git-hooks/commit-msg)')
    tmp, w = scratch_repo(['commit-msg'])
    plain = {'CLAUDECODE': '', 'CLAUDE_CODE_REMOTE_SESSION_ID': ''}
    claude = {'CLAUDECODE': '1', 'CLAUDE_CODE_REMOTE_SESSION_ID': 'x'}
    msg = lambda m, env: sh(['git', 'commit', '-q', '--allow-empty', '-F', '-'], cwd=w, inp=m, env=env)[0]
    try:
        r = {'plain': msg('A subject\n\nA body.\n', plain), 'long': msg('x' * 101 + '\n', plain),
             'joined': msg('A subject Co-Authored-By: C <c@c>\n', plain), 'no trailer': msg('A subject\n\nA body.\n', claude),
             'subject names it': msg('Document the Claude-Session: trailer rule\n', plain),
             'trailer': msg('A subject\n\nA body.\n\nClaude-Session: https://claude.ai/code/x\n', claude)}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    ok = r['plain'] == 0 and r['trailer'] == 0 and r['subject names it'] == 0 and r['long'] and r['joined'] and r['no trailer']
    out('PASS' if ok else 'FAIL', 'commit-msg guard', 'refuses a first line over 100 characters or holding a trailer, and a Claude session\'s '
        'commit without its Claude-Session: trailer' if ok else f'wrong exit codes {r}')


@check('pre-push guard')
def _():
    hk = REPO + '/.git/hooks/pre-push'
    if not os.path.exists(hk) or 'push-guard' not in open(hk).read():
        return out('FAIL', 'pre-push guard', f'{hk} not installed (install-all.sh copies tools/claude-toolkit/git-hooks/pre-push)')
    tmp, w = scratch_repo(['pre-push'])
    os.makedirs(tmp + '/bin')                     # stand-in cargo: `cargo xtask repo` fails when CARGO_FAILS=1
    open(tmp + '/bin/cargo', 'w').write('#!/bin/sh\n[ "$CARGO_FAILS" = 1 ] && exit 3; exit 0\n')
    os.chmod(tmp + '/bin/cargo', 0o755)
    env = {'PATH': tmp + '/bin:' + os.environ['PATH'], 'CLAUDECODE': ''}
    try:
        open(w + '/a.txt', 'w').write('a\n')
        sh('git add -A && git commit -qm base && git push -q origin main', cwd=w, env=env)
        open(w + '/a.txt', 'w').write('b\n')
        sh('git commit -qam other', cwd=w)
        rc_fail, o_fail = sh('git push -q origin main', cwd=w, env={**env, 'CARGO_FAILS': '1'})
        rc_ok, _ = sh('git push -q origin main', cwd=w, env=env)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    ok = rc_fail and 'cargo xtask repo' in o_fail and rc_ok == 0
    out('PASS' if ok else 'FAIL', 'pre-push guard', 'refuses a push whose `cargo xtask repo` fails (names the step), lets a '
        'clean one through' if ok else f'wrong results (failing check rc {rc_fail}, clean rc {rc_ok}): {o_fail[-200:]}')


@check('serena guard')
def _():
    hk = HOME + '/.claude/hooks/serena-guard.py'
    if not os.path.exists(hk):
        return out('FAIL', 'serena guard', 'hook missing (install-all.sh copies hooks/serena-guard.py)')
    tmp = tempfile.mkdtemp()
    ev = lambda name, tid: json.dumps({'hook_event_name': name, 'tool_use_id': tid, 'cwd': tmp, 'tool_name': 'mcp__serena__replace_symbol_body',
                                       'tool_input': {'relative_path': 'a.rs', 'name_path': 'f', 'body': ''}})
    src = '/// Doc.\n#[must_use]\nfn f() -> u8 { 1 }\n'
    try:
        open(tmp + '/a.rs', 'w').write(src)
        sh(['python3', hk], inp=ev('PreToolUse', 't1'))
        open(tmp + '/a.rs', 'w').write('fn f() -> u8 { 2 }\n')            # the body sent without its doc and attribute
        _, o_drop = sh(['python3', hk], inp=ev('PostToolUse', 't1'))
        undone = open(tmp + '/a.rs').read() == src
        sh(['python3', hk], inp=ev('PreToolUse', 't2'))
        open(tmp + '/a.rs', 'w').write(src.replace('1 }', '3 }'))
        _, o_keep = sh(['python3', hk], inp=ev('PostToolUse', 't2'))
        kept = '3 }' in open(tmp + '/a.rs').read()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    ok = undone and '"block"' in o_drop and kept and not o_keep.strip()
    out('PASS' if ok else 'FAIL', 'serena guard', 'undoes a symbol edit that drops `///` or `#[` lines and says why; lets one that keeps them stand' if ok
        else f'wrong (undone {undone}, said {o_drop[:80]!r}, kept {kept}, said {o_keep[:80]!r})')


@check('bash guard')
def _():
    def denied(cmd, env=None, cwd=None):
        p = subprocess.run(['python3', HOME + '/.claude/hooks/rtk-guard.py'], capture_output=True, text=True, timeout=20,
                           input=json.dumps({'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'cwd': cwd or HOME, 'tool_input': {'command': cmd}}),
                           env={**os.environ, **(env or {})})
        t = p.stdout.strip()
        return bool(t) and json.loads(t).get('hookSpecificOutput', {}).get('permissionDecision') == 'deny'
    cloud, local = {'CLAUDE_CODE_REMOTE': 'true'}, {'CLAUDE_CODE_REMOTE': ''}
    tmp = tempfile.mkdtemp()
    try:
        sh('git init -q . && git config user.email t@t && git config user.name t && git commit -q --allow-empty -m a', cwd=tmp)
        calm = denied('git stash', cwd=tmp)
        open(tmp + '/.git/MERGE_HEAD', 'w').write('0' * 40 + '\n')
        mid = denied('git stash', cwd=tmp) and denied('cd x && git stash push -m t', cwd=tmp) and not denied('git stash list', cwd=tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    want = {'pkill -f cargo': True, 'pkill -P $(pgrep -f run-worker)': True, 'sleep 1; pkill -9f node': True, 'pkill cargo': False,
            'echo "never pkill -f x"': False, "cat > n.md <<'EOF'\npkill -f x\nEOF": False}
    got = {c: denied(c) for c in want}
    poll = 'while true; do\n  gh api repos/o/r/commits/x/check-runs\n  sleep 30\ndone'
    ci = (denied('gh pr checks 5 --watch', cloud), denied('gh run watch 1', cloud), denied(poll, cloud),
          denied('until gh api repos/o/r/actions/runs/7 --jq .status | grep -q completed; do sleep 20; done', cloud),
          denied('gh api repos/o/r/commits/x/check-runs', cloud), denied('gh api repos/o/r/actions/runs/7', cloud),
          denied(poll, local), denied('gh search code x', cloud), denied('gh api repos/o/r/actions/runs/7/rerun -X POST', cloud))
    ok = got == want and ci == (True,) * 4 + (False,) * 5 and mid and not calm
    out('PASS' if ok else 'FAIL', 'bash guard', 'refuses `pkill -f`, gh CI polling in a cloud session (one read passes) and `git stash` mid-merge, each saying what to do instead; '
        'text in strings and heredocs passes' if ok else f'wrong: pkill {got}, gh {ci}, stash mid-merge {mid}, stash calm {calm}')


@check('syntax hook')
def _():
    hk = HOME + '/.claude/hooks/syntax-check.py'
    if not os.path.exists(hk):
        return out('FAIL', 'syntax hook', 'PostToolUse syntax hook missing')
    tmp = tempfile.mkdtemp()
    try:
        open(tmp + '/bad.py', 'w').write('def f(:\n')
        open(tmp + '/good.js', 'w').write('const a = 1;\n')
        open(tmp + '/bad.js', 'w').write('const = ;\n')
        r = {n: sh(['python3', hk], inp=json.dumps({'hook_event_name': 'PostToolUse', 'tool_name': 'Edit', 'tool_input': {'file_path': f'{tmp}/{n}'}}))[0]
             for n in ('bad.py', 'good.js', 'bad.js')}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    ok = r['bad.py'] == 2 and r['bad.js'] == 2 and r['good.js'] == 0
    out('PASS' if ok else 'FAIL', 'syntax hook', 'flags broken .py/.js after Edit/Write, silent on good files' if ok else f'wrong exit codes {r}')



@check('audit dropped docs')
def _():
    tmp = tempfile.mkdtemp()
    try:
        sh('git init -q . && git config user.email t@t && git config user.name t', cwd=tmp)
        open(tmp + '/a.rs', 'w').write('#[test]\nfn a() {}\n\n/// Doc.\nfn b() {}\n')
        sh('git add a.rs && git commit -qm base && git update-ref refs/remotes/origin/main HEAD', cwd=tmp)
        open(tmp + '/a.rs', 'w').write('fn a() {}\n\nfn b() { 1; }\n')
        sh('git commit -qam drop', cwd=tmp)
        _, o = sh(['python3', KIT + '/workers/audit.py', tmp])
        sh('git reset -q --hard origin/main && git rm -q a.rs && git commit -qm gone', cwd=tmp)   # whole items removed: fine
        open(tmp + '/s.rs', 'w').write('fn c() {}\n#[derive(Debug)]\nstruct S;\n')
        sh('git add s.rs && git commit -qm s && git update-ref refs/remotes/origin/main HEAD', cwd=tmp)
        open(tmp + '/s.rs', 'w').write('fn c() {}\n')
        sh('git commit -qam nos', cwd=tmp)
        _, o2 = sh(['python3', KIT + '/workers/audit.py', tmp])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    ok = o.count('DROPPED DOCS') == 2 and 'DROPPED DOCS' not in o2
    out('PASS' if ok else 'FAIL', 'audit dropped docs', 'audit.py flags a diff that drops `#[test]` or `///` above a function it keeps, not a removed function'
        if ok else f'wrong: {o[:150]!r} / {o2[:150]!r}')

print('== conflicts ==', flush=True)


@check('question guard')
def _():
    hk = HOME + '/.claude/hooks/ask-guard.py'
    if not os.path.exists(hk):
        return out('FAIL', 'question guard', 'hook missing (install-all.sh copies hooks/ask-guard.py)')
    tmp = tempfile.mkdtemp()
    q = lambda text: json.dumps({'tool_name': 'AskUserQuestion', 'tool_input': {'questions': [
        {'question': text, 'header': 'h', 'multiSelect': False, 'options': [{'label': 'A', 'description': 'a'}]}]}})
    env = {**os.environ, 'ASK_GUARD_DIR': tmp}
    try:
        _, o_new = sh(['python3', hk], inp=q('Which one?'), env=env)
        name = next((f[8:-5] for f in os.listdir(tmp) if f.startswith('pending-')), '')
        sh(['python3', hk, '--pass', name], env=env)
        _, o_passed = sh(['python3', hk], inp=q('Which one?'), env=env)
        _, o_changed = sh(['python3', hk], inp=q('Which one now?'), env=env)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    ok = '"deny"' in o_new and name and not o_passed.strip() and '"deny"' in o_changed
    out('PASS' if ok else 'FAIL', 'question guard', 'refuses an unchecked question to the owner and keeps it pending; lets it '
        'through once passed; refuses it again once changed' if ok
        else f'wrong (new {o_new[:60]!r}, pending {name!r}, passed {o_passed[:60]!r}, changed {o_changed[:60]!r})')


@check('hooks')
def _():
    if not isinstance(settings, dict) or not settings:
        return out('FAIL', 'hooks', '~/.claude/settings.json missing or invalid JSON')
    ours = {('PreToolUse', 'python3 ~/.claude/hooks/rtk-guard.py'), ('SubagentStart', 'python3 ~/.claude/hooks/caveman-subagent.py'),
            ('SessionStart', 'python3 ~/.claude/hooks/task-observer-start.py'), ('PostToolUse', 'python3 ~/.claude/hooks/syntax-check.py'),
            ('PreToolUse', 'python3 ~/.claude/hooks/serena-guard.py'), ('PostToolUse', 'python3 ~/.claude/hooks/serena-guard.py'),
            ('PreToolUse', 'python3 ~/.claude/hooks/ask-guard.py')}
    user = [(ev, c) for s, ev, m, c in HOOKS if s == 'user settings']
    probs = [f'{ev} "{c}" registered {user.count((ev, c))}x' for ev, c in ours if user.count((ev, c)) != 1]
    if ('PreToolUse', 'rtk hook claude') in user:
        probs.append('raw `rtk hook claude` still registered (rtk init re-adds it): install-all.sh swaps it for rtk-guard.py, which runs it and fixes NAME=... and ( ) rewrites')
    probs += [f'duplicate {ev} "{c[:50]}"' for ev, c in set(user) if user.count((ev, c)) > 1 and (ev, c) not in ours]
    # Only rtk (through rtk-guard.py) may rewrite Bash input: any other PreToolUse hook that can see Bash is a clash candidate.
    # claude-mem's file-context hook only reads tool_input.file_path (a no-op for Bash); its Read gate must be off.
    pre = [(s, c) for s, ev, m, c in HOOKS if ev == 'PreToolUse' and (m in ('', '*') or re.search(r'\bBash\b', m or ''))
           and c not in ('python3 ~/.claude/hooks/rtk-guard.py', 'rtk hook claude', 'claude-mem hook claude-code file-context')]
    gate = (jload(HOME + '/.claude-mem/settings.json', {}) or {}).get('CLAUDE_MEM_FILE_READ_GATE_ENABLED', 'true')
    if str(gate).lower() != 'false':
        probs.append('claude-mem file-read gate is on: it denies full-file Reads of files it has notes on (set CLAUDE_MEM_FILE_READ_GATE_ENABLED=false in ~/.claude-mem/settings.json)')
    probs += [f'extra PreToolUse hook on Bash from {s}: {c[:60]}' for s, c in pre]
    for s, ev, m, c in HOOKS:      # every hook's own script must exist
        f = re.search(r'(~/\.claude/[^\s"]+\.(?:py|sh|cjs|js))', c)
        if f and not os.path.exists(os.path.expanduser(f.group(1))):
            probs.append(f'{s} {ev} hook script missing: {f.group(1)}')
    if probs:
        return out('FAIL', 'hooks', '; '.join(probs))
    per = {}
    for s, ev, m, c in HOOKS:
        per.setdefault(ev, set()).add(s.replace('plugin ', ''))
    out('PASS', 'hooks', 'each kit hook once, only rtk rewrites Bash, claude-mem read gate off; ' + ', '.join(f'{ev}: {"+".join(sorted(v))}' for ev, v in sorted(per.items())))


@check('mcp')
def _():
    names = {}
    for n in user_mcp:
        names.setdefault(n, []).append('user')
    for proj, v in cj.get('projects', {}).items():
        for n in v.get('mcpServers', {}):
            names.setdefault(n, []).append('local:' + proj)
    for p in (REPO + '/.mcp.json',):
        for n in (jload(p, {}) or {}).get('mcpServers', {}):
            names.setdefault(n, []).append('repo .mcp.json')
    for key in plugins_enabled:
        name, _, market = key.partition('@')
        d = plugin_dir(market, name)
        for f in (glob.glob(d + '/.mcp.json') if d else []):
            for n in (jload(f, {}) or {}).get('mcpServers', {}):
                names.setdefault('plugin:' + name + ':' + n, []).append('plugin')
    probs = [f'{n} defined {len(w)}x ({", ".join(w)})' for n, w in names.items() if len(w) > 1]
    probs += [f'{n} only at {w[0]} (other folders and workers never see it; use --scope user)' for n, w in names.items() if w and w[0].startswith('local:')]
    need = ['serena', 'context7', 'headroom', 'skillsmp']
    probs += [f'{n} missing at user scope' for n in need if n not in user_mcp]
    if probs:
        return out('FAIL', 'mcp', '; '.join(probs))
    out('PASS', 'mcp', 'no duplicate or local-only servers: ' + ', '.join(sorted(names)))
    out('WARN', 'mcp', 'claude-mem also offers smart_search/smart_outline/smart_unfold (code outline): code symbols go through Serena, claude-mem is for memory only')


@check('exact output')
def _():
    exact = ['find . -name "*.py"', 'grep -rn foo .', 'rg foo', 'cat a.py', 'head -5 a', 'tail -5 a', 'sed -n 1,5p a',
             'git diff HEAD', 'git -C /tmp/wt/x diff', 'git --no-pager diff', 'git -c core.pager=cat diff', 'git show HEAD:x',
             'git log -p -3', 'git stash show -p', 'git blame a.py', 'diff a b', 'wc -l a b', 'python3 -m unittest test_core',
             'timeout 2400 python3 -m unittest test_core', 'pytest -q', 'python3 tools/build.py out.zip', 'bash ./run-tests.sh',
             'cd /x && git diff', 'd=/x; cat $d/a', 'jq . a.json', 'curl -s http://127.0.0.1:18000/',
             'A=1; B=2; echo $A$B', 'S=/root/.claude/skills/task-observer; W=/x; grep -m1 v $S/SKILL.md', 'S="/x/just"; echo $S',
             '(cd /x; git diff)', '(cd /x && grep -n a b)', 'git rebase --continue', 'git merge --abort',
             'make -C /w test', 'cargo test', 'go test ./...', 'docker logs x', 'git push -u origin x', 'git push origin --delete x',
             'echo "rtk S=1, then git pull"', 'echo "Fix it\nthen git pull works"',
             "cat > /tmp/x.md <<'EOF'\ngit pull\nrtk S=1\nEOF",
             "grep -n '<<EOF' notes.txt\ncat > /tmp/x.md <<'EOF'\ngit pull\nEOF",
             "echo \"Fix it\n\nCloses #12\" && cat <<'EOF' > /tmp/x.md\ngit pull\nEOF",
             "echo 'a\nb' && cat > /tmp/x.md <<EOF && echo 'x'\ngit pull\nEOF",
             "cat > /tmp/a#b <<EOF\ngit pull\nEOF", "cat > /tmp/x.md <<'EOF'\n  EOF\ngit pull\nEOF",
             'x="$(cat <<EOF)"\ngit pull\nEOF',
             'echo `echo \\`date\\`` && cat > /tmp/x.md <<EOF\ngit pull\nEOF', 'x="$(cat $((1)) <<EOF)"\ngit pull\nEOF',
             'echo "\\"" && cat > /tmp/x.md <<EOF\ngit pull\nEOF', "# don't\ncat > /tmp/x.md <<EOF\ngit pull\nEOF",
             "echo $'\\'' && cat > /tmp/x.md <<EOF\ngit pull\nEOF", 'cat > /tmp/a <<A > /tmp/b <<B\nx\nA\ngit pull\nB',
             'cat > /tmp/x.md <<\\EOF\ngit pull\nEOF', "cat > /tmp/x.md <<'A'; (echo hi\ngit pull\nA\n)",
             "cat > /tmp/a <<'A' && echo \"$(cat <<'B'\ngit pull\nB\n)\"\ngit pull\nA",
             "cat > /tmp/a <<'A'; echo \"x\ny\" $(cat <<'B'\ngit pull\nB\n)\ngit pull\nA",
             "x=$((cd /tmp && true) 2>&1)\ncat > /tmp/x.md <<'EOF'\ngit pull\nEOF",
             "case a in a)# it's\n;; esac; cat > /tmp/x.md <<'EOF'\ngit pull\nEOF",
             "(true)# it's\ncat > /tmp/x.md <<'EOF'\ngit pull\nEOF",
             "y=\"$(case a in a) echo \"it's\";; esac)\"\ncat > /tmp/x.md <<'EOF'\ngit pull\nEOF",
             "echo \"${x:-'\"'}\"\ncat > /tmp/x.md <<'EOF'\ngit pull\nEOF",
             "msg=`cat <<'EOF'\nTitle\n\ngit pull\nEOF\n`", "((1+\ncat > /tmp/x.md <<'EOF'\n) )\ngit pull\nEOF",
             "((1+\nx=`cat > /tmp/x.md <<'EOF'\ngit pull\nEOF\n` ) )",
             "((1+\ntrue; cat > /tmp/x.md <<'EOF') )\ngit pull\nEOF",
             "x=\"$( ((1+\ntrue\n) ) )\"\ncat > /tmp/x.md <<'EOF'\ngit pull\nEOF",
             "((cat > /tmp/a <<'EOF'; echo \"a\nb\") ); echo \"c\nd\"\nbody\nEOF\ncat > /tmp/x.md <<'END'\ngit pull\nEND",
             "cat > /tmp/a <<'EOF'; x=\"$( ((1+\ntrue\n) ); echo \"a\nb\" )\"\nbody\nEOF\ncat > /tmp/x.md <<'END'\ngit pull\nEND",
             "echo a\\\n#'\n'; cat > /tmp/x.md <<'EOF'\ngit pull\nEOF", "x=$(true)#'\n'; cat > /tmp/x.md <<'EOF'\ngit pull\nEOF",
             "x=`echo '`; y=`cat > /tmp/x.md <<'EOF'\ngit pull\nEOF\n`", 'echo ${x:-"}"}\ncat > /tmp/x.md <<\'EOF\'\ngit pull\nEOF',
             "echo ${x:-$'\\'}'}\ncat > /tmp/x.md <<'EOF'\ngit pull\nEOF", "((true) )# it's\ncat > /tmp/x.md <<'EOF'\ngit pull\nEOF",
             "x=$((true) )#'\n'; cat > /tmp/x.md <<'EOF'\ngit pull\nEOF", "cat > /tmp/x.md <<'EOF'; x=$((true # ) )\ngit pull\nEOF",
             "y=\"$(case a in a) case b in b) true;; esac;; c) echo \"it's\";; esac)\"\ncat > /tmp/x.md <<'EOF'\ngit pull\nEOF"]   # text in strings (over lines too) and heredocs stays as written
    bad = [f'`{c}` -> `{r}`' for c in exact for r in [rtk_rewrite(c)] if r]
    keep = rtk_rewrite('d=/opt/toolkit; ls -la $d')
    if not keep or not keep.startswith('d=/opt/toolkit; '):
        bad.append(f'variable assignment lost: `d=...; ls $d` -> `{keep}`')
    keep2 = rtk_rewrite('A=/opt/toolkit; B=x; ls $A')
    if not keep2 or not keep2.startswith('A=/opt/toolkit; B=x; '):
        bad.append(f'variable assignment lost: `A=...; B=x; ls $A` -> `{keep2}`')
    gp = rtk_rewrite('git pull -q --rebase origin x') or ''
    if 'checkout -q -- graphify-out' not in gp or not gp.rstrip().endswith('git pull -q --rebase origin x'):
        bad.append(f'graphify-out is not restored before `git pull`: -> `{gp}`')
    for pull in ("echo don\\'t; git pull; echo it\\'s", "# don't forget\ngit pull\necho 'x'",
                 "printf $'it\\'s\\n'\ngit pull\necho 'done'",
                 "git commit -m \"$(cat <<'EOF'\nSubject\n\nBody\nEOF\n)\"\ngit pull --rebase\necho \"pushed\"",
                 "cat <<EOF > f && echo \"a\nb\"\nbody\nEOF\ngit pull\necho \"done\"", "grep x <<< word\ngit pull",
                 "echo `cat <<EOF`\ngit pull", "echo $((1<<2))\ngit pull", "echo \"$((1<<2))\"\ngit pull",
                 "echo \"`cat <<EOF`\"\ngit pull", "echo \"a \\\" b <<EOF\"\ngit pull", "echo $'it\\'s <<EOF'\ngit pull",
                 "echo \"$(date) <<EOF\"\ngit pull", "x=$(cat <<'EOF'\nbody\nEOF\n)\ngit pull",
                 "cat > /tmp/x.md <<-'EOF'\n\tbody\n\tEOF\ngit pull", 'echo \\<<EOF 2>/dev/null\ngit pull',
                 'cat <<A <<B\nx\nA\ny\nB\ngit pull', "(cat > /tmp/a <<'A'; echo \"x\ny\" && git pull\nbody\nA\n)",
                 'x=1; (( x <<= 1 ))\ngit pull', 'n=1; ((y=1<<$n))\ngit pull', '(( y = x << 2 ))\ngit pull',
                 'for ((i=1; i<1<<1; i++)); do true; done\ngit pull', 'echo $[1<<2]\ngit pull', 'y=${x#<<}\ngit pull',
                 'echo ${x//<<EOF/}\necho a\nEOF\ngit pull', 'cat <<EOF\r\nhi\r\nEOF\r\ngit pull\r',
                 "cat <<$'EOF'\nhi\nEOF\ngit pull", 'cat <<EOF \\\n&& git pull\nbody\nEOF',
                 'cat <<EOF; cat <(\ngit pull\n)\nbody\nEOF', "true \\\n# it's a note\ngit pull\necho 'x'",
                 'cat <<EOF; ((1+\ngit pull\ntrue) 2>&1)\nbody\nEOF', '((1+\ncat <<EOF\ngit pull\n) )\nbody\nEOF',
                 'cat <<EOF; ((1+\ntrue\n) ); echo "a\nbody\nEOF\n"\ngit pull', 'x=`cat <<EOF\nbody\n`\ngit pull',
                 'x=$((echo \\)) 2>&1; cat <<EOF)\ngit pull', "x=$((echo ')' ) 2>&1; cat <<EOF)\ngit pull",
                 'x=$((echo ")" ) 2>&1; cat <<EOF)\ngit pull', 'x=$((echo "\\")" ) 2>&1; cat <<EOF)\ngit pull',
                 'x=$((echo `echo )` ) 2>&1; cat <<EOF)\ngit pull', 'x=$((cat <<EOF) )\ngit pull',
                 'x=$((cat <<EOF\nbody\n) )\ngit pull', 'echo $((1+\n2<<1))\ngit pull', "x=`echo '<<EOF'\ngit pull\n`",
                 'x=$((true # ) )\n# note\ngit pull'):
        if 'checkout -q -- graphify-out' not in (rtk_rewrite(pull) or ''):
            bad.append(f'a quote escaped, a comment, a string, backticks, arithmetic, a heredoc or a here-string hides `git '
                       f'pull` from the graphify-out restore: `{pull}`')
    held = '\n'.join(f'" ; cat <<E{i} "' for i in range(8000))
    for what, cmd in (('4,000 unclosed `$((`', 'echo ' + '$((' * 4000), ('8,000 heredocs held by strings', 'echo "\n' + held),
                      ('8,000 heredocs held by strings after a deep one', 'x=$(cat <<D\n' + 'y\n' * 50 + 'D\n)\necho "\n' + held)):
        start = time.time()
        rtk_rewrite(cmd)
        if time.time() - start > 2:
            bad.append(f'{what} take {time.time() - start:.1f} s to read, where the hook takes under half a second')
    if bad:
        return out('FAIL', 'exact output', 'rtk rewrites commands that must stay exact: ' + '; '.join(bad))
    out('PASS', 'exact output', f'{len(exact)} read/grep/diff/test/build commands (subshells and NAME=... chains too) pass through untouched; '
        '`ls $d` keeps its assignments; git pull restores graphify-out/ first')


@check('api path')
def _():
    """Headroom and OmniRoute never in the API path (exact reads/diffs/tests would be compressed): direct to Anthropic."""
    probs = []
    files = [SET, HOME + '/.claude/settings.local.json', REPO + '/.claude/settings.json', HOME + '/.bashrc', HOME + '/.profile',
             '/etc/environment', HOME + '/.claude/launcher-settings.json']
    vals = [('env', os.environ.get(k, '')) for k in ('ANTHROPIC_BASE_URL', 'ANTHROPIC_API_URL')]
    for f in files:
        if os.path.exists(f):
            vals += [(f, m) for m in re.findall(r'ANTHROPIC_(?:BASE|API)_URL[^\n]*', open(f, errors='ignore').read())]
    for where, v in vals:
        if re.search(r'8786|8787|headroom', v):
            probs.append(f'{where}: ANTHROPIC_BASE_URL through Headroom')
        elif re.search(r'20128|omniroute', v):
            probs.append(f'{where}: ANTHROPIC_BASE_URL through OmniRoute (opt-in only, needs the owner\'s yes)')
    out('FAIL' if probs else 'PASS', 'api path', '; '.join(probs) if probs else 'direct to Anthropic (no ANTHROPIC_BASE_URL); Headroom MCP-only')


@check('caveman scope')
def _():
    probs = []
    for f in (HOME + '/.claude/CLAUDE.md', REPO + '/CLAUDE.md', REPO + '/CLAUDE.local.md'):
        if os.path.exists(f) and re.search(r'caveman', open(f, errors='ignore').read(), re.I):
            probs.append(f'{f} mentions caveman (would reach the main session)')
    if re.search('caveman', str(settings.get('outputStyle', '')), re.I):
        probs.append('outputStyle is caveman')
    if any('caveman' in k.lower() for k in plugins_enabled):
        probs.append('the caveman plugin is installed (turns the main session terse)')
    probs += [f'{s} {ev} hook injects caveman' for s, ev, m, c in HOOKS if 'caveman' in c.lower() and ev != 'SubagentStart']
    rw = open(KIT + '/workers/run-worker.sh').read()
    if 'append-system-prompt "$CAVE' not in rw:
        probs.append('run-worker.sh no longer gives workers the caveman voice')
    out('FAIL' if probs else 'PASS', 'caveman scope', '; '.join(probs) if probs else 'caveman only via SubagentStart + headless workers; main sessions stay in prose')


@check('context7 key')
def _():
    key = os.environ.get('CONTEXT7_API_KEY', '')
    if len(key) < 8:
        return out('WARN', 'context7 key', 'no CONTEXT7_API_KEY in this environment; nothing to scan')
    # The proxy's stand-in is no secret, and transcripts quote it: only a real key is looked for on disk.
    if key == 'proxy-injected':
        return out('PASS', 'context7 key', 'key held by the network proxy; the variable has only its placeholder')
    roots = [CLAUDE_JSON, HOME + '/.claude', HOME + '/.config', HOME + '/.serena', HOME + '/.claude-mem/settings.json', WT_ROOT + '/reports',
             '/tmp/claude-0/logs', KIT, SHARED, '/tmp/claude/memory', REPO + '/.serena',
             '/tmp/headroom-proxy.log']
    hits, n, kb = [], 0, key.encode()
    for r in roots:
        files = [r] if os.path.isfile(r) else [os.path.join(d, f) for d, _, fs in os.walk(r) for f in fs] if os.path.isdir(r) else []
        for f in files:
            try:
                if os.path.getsize(f) > 30 << 20:
                    continue
                n += 1
                if kb in open(f, 'rb').read():
                    hits.append(f)
            except OSError:
                pass
    out('FAIL' if hits else 'PASS', 'context7 key', f'key value found on disk in: {hits[:6]}' if hits else f'key value in none of {n} config/log/kit/memory/transcript files')


@check('task-observer patch')
def _():
    rc, o = sh(['bash', KIT + '/task-observer/new-observation-test.sh'], timeout=60)
    out('PASS' if rc == 0 else 'FAIL', 'task-observer patch', o.strip()[-300:] + ('' if rc == 0 else ' (install-all.sh patches it)'))


@check('task-observer hook')
def _():
    rc, o = sh(['bash', KIT + '/task-observer/task-observer-start-test.sh', KIT + '/task-observer/task-observer-start.py'], timeout=60)
    out('PASS' if rc == 0 else 'FAIL', 'task-observer hook', o.strip()[-300:])


@check('pr-state')
def _():
    rc, o = sh(['bash', KIT + '/pr-state-test.sh'], timeout=120)
    out('PASS' if rc == 0 else 'FAIL', 'pr-state', 'pr-state.sh names a conflict with origin/main and an unpushed head '
        '(pr-state-test.sh)' if rc == 0 else o.strip()[-300:])


@check('hook refresh')
def _():
    rc, o = sh(['bash', KIT + '/hook-refresh-test.sh'], timeout=120)
    out('PASS' if rc == 0 else 'FAIL', 'hook refresh', 'post-merge lays the kit hooks again from origin/main, never from an '
        'old branch (hook-refresh-test.sh)' if rc == 0 else o.strip()[-300:])


@check('worker kit')
def _():
    rw = open(KIT + '/workers/run-worker.sh').read()
    tpl = open(KIT + '/workers/brief-common-template.md').read()
    probs = []
    if '</dev/null' not in rw:
        probs.append('run-worker.sh: claude -p without </dev/null (stalls on stdin)')
    if re.search(r'--allowedTools "[^"]*Bash\(', rw):
        probs.append('run-worker.sh: narrow Bash(...) allowlist; rtk turns `ls` into `rtk ls`, so also list Bash(rtk ...:*) or allow plain Bash')
    for s in ('serena', 'context7', 'headroom', 'claude-mem', 'skillsmp'):
        if f'"{s}"' not in rw:
            probs.append(f'run-worker.sh: worker MCP config lacks {s}')
        if f'mcp__{s}__*' not in rw:
            probs.append(f'run-worker.sh: --allowedTools lacks mcp__{s}__*')
    if 'TASK_OBSERVER_ROLE=worker' not in rw:
        probs.append('run-worker.sh: TASK_OBSERVER_ROLE=worker missing')
    if 'Skill superpowers:verification-before-completion, the reviewer sub-agent, then Skill ponytail:ponytail-review' not in tpl:
        probs.append('brief template lost the ALWAYS verification + reviewer + ponytail line')
    if 'OBSERVATIONS:' not in tpl:
        probs.append('brief template lacks the OBSERVATIONS: line')
    if 'MCP_TIMEOUT' not in rw or 'serena_up' not in rw or 'still has:' not in rw:
        probs.append('run-worker.sh: Serena warm-up, MCP_TIMEOUT or the unfilled-brief refusal missing')
    # run-worker.sh's cap refusal, run where it stops before any work: a start past the cap.
    tmp = tempfile.mkdtemp()
    try:
        os.makedirs(tmp + '/w'); os.makedirs(tmp + '/reports')
        open(tmp + '/ok.md', 'w').write('A task.\n')
        for n in ('a', 'b'):   # two live workers: this check's own pid stands for both
            open(f'{tmp}/reports/{n}.pid', 'w').write(str(os.getpid()))
        rc_c, o_c = sh(['bash', KIT + '/workers/run-worker.sh', tmp + '/w', tmp + '/ok.md'], timeout=30)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if rc_c != 3 or 'cap is 2' not in o_c:
        probs.append(f'run-worker.sh did not refuse a start past the 2-worker cap (rc {rc_c}): {o_c[-120:]}')
    if 'INBOX NOT ACKED' not in open(KIT + '/workers/audit.py').read():
        probs.append('audit.py no longer flags unanswered inbox items')
    if 'INBOX=' not in rw or 'WORKER_INBOX' not in rw or '.pid' not in rw:
        probs.append('run-worker.sh: worker inbox ($WORKER_INBOX) or pid file missing')
    for k, why in (('WORKER_INBOX', 'inbox re-read before each commit'), ('stop-worker.sh', 'stop rule (never pkill -f)'), ('graphify-out', 'never-commit-graphify-out rule'),
                   ('$WORKER_BASE', 'reviewer base'), ('cargo fmt --all --check && cargo xtask repo', 'fixed check list'),
                   ('replace_content', 'Serena nested-edit rule'),
                   ("newline=''", 'line-ending rule for scripted edits'), ('rtk bypass', 'raw test-log rule'),
                   ('Scope:', 'finish-the-briefed-scope rule'), ('no diff', 'no-diff verification rule'),
                   ('"INBOX: ..."', 'INBOX reply line')):
        if k not in tpl:
            probs.append(f'brief template lacks the {why}')
    for f in ('stop-worker.sh',):
        if not os.path.exists(KIT + '/workers/' + f):
            probs.append(f'workers/{f} missing')
    head = open(KIT + '/install-all.sh').read().split('\n')[:14]
    if not any(l.strip().startswith('cd ~ || exit 1') for l in head):
        probs.append('install-all.sh does not start with `cd ~ || exit 1` (a mounted folder can drop the cwd mid-run)')
    out('FAIL' if probs else 'PASS', 'worker kit', '; '.join(sorted(set(probs))) if probs else
        'run-worker.sh (all 5 MCP servers, plain Bash, empty stdin, worker role, inbox, pid file) + stop helper + brief template rules + install-all.sh cwd guard')


@check('cargo lock')
def _():
    rc, o = sh(['bash', KIT + '/cargo-lock-test.sh'], timeout=60)
    if rc:
        return out('FAIL', 'cargo lock', o.strip()[-300:])
    import filecmp
    laid = shutil.which('cargo') == HOME + '/.local/bin/cargo' and filecmp.cmp(HOME + '/.local/bin/cargo', KIT + '/cargo-lock.sh', shallow=False)
    out('PASS' if laid else 'WARN', 'cargo lock', 'one cargo build at a time on the machine (cargo-lock-test.sh); `cargo` is the kit\'s'
        if laid else f'`cargo` on PATH is {shutil.which("cargo")}, not the kit\'s cargo-lock.sh in ~/.local/bin (install-all.sh lays it)')


@check('worker checks')
def _():
    probs = []
    for test in (['bash', KIT + '/mutate-test.sh'], ['bash', KIT + '/workers/run-worker-test.sh'],
                 ['python3', KIT + '/workers/audit_checks_test.py']):
        rc, o = sh(test, timeout=120)
        if rc:
            probs.append(o.strip()[-200:])
    out('FAIL' if probs else 'PASS', 'worker checks', '; '.join(probs) if probs else 'mutate.sh writes back what it swaps; '
        'run-worker.sh refuses an unpushed head, another Base: and a live name; audit.py marks pins not run, a note '
        'quoting a removed number and a test that never fails')


for f in sorted(glob.glob(KIT + '/checks.d/*.sh')):
    rc, o = sh(['bash', f], timeout=300)
    for line in o.strip().splitlines():
        m = re.match(r'(PASS|WARN|FAIL)\s+([^:]+):\s*(.*)', line)
        if m:
            out(m.group(1), m.group(2), m.group(3))
    if rc:
        out('FAIL', os.path.basename(f), f'drop-in check exited {rc}')


# ---------- combined headless worker: every tool in one session ----------
if '--worker' in sys.argv:
    print('== combined headless worker (all tools in one session) ==', flush=True)

    @check('combined worker')
    def _():
        wt = WT_ROOT + '/toolcheck'
        os.makedirs(WT_ROOT, exist_ok=True)
        if os.path.exists(wt):
            sh(['git', 'worktree', 'remove', '--force', wt], cwd=REPO)
            shutil.rmtree(wt, ignore_errors=True)
        sh(['git', 'worktree', 'prune'], cwd=REPO)   # a toolcheck folder deleted under git leaves its registration
        rc, o = sh(['git', 'worktree', 'add', '-q', '--detach', wt, 'HEAD'], cwd=REPO, timeout=300)
        if rc:
            return out('FAIL', 'combined worker', 'git worktree add failed: ' + o[:150])
        for t in glob.glob(os.path.expanduser('~/.claude/projects/' + re.sub(r'[^A-Za-z0-9]', '-', wt)) + '/*.jsonl'):
            os.remove(t)
        brief = '/tmp/claude-0/logs/toolcheck-brief.md'
        os.makedirs('/tmp/claude-0/logs', exist_ok=True)
        open(brief, 'w').write(open(KIT + '/workers/toolcheck-brief.md').read().replace('{TARGET}', TARGET).replace('{KIT}', KIT))
        t0 = time.time()
        # The tool check is a short third worker, run by a worker after a kit change: let it past the cap of 2.
        rc, o = sh(['bash', KIT + '/workers/run-worker.sh', wt, brief], timeout=1500, cwd=wt, env={'WORKERS_MAX': '3'})
        log = open(WT_ROOT + '/reports/toolcheck.log', errors='ignore').read()
        tr = sorted(glob.glob(os.path.expanduser('~/.claude/projects/' + re.sub(r'[^A-Za-z0-9]', '-', wt)) + '/*.jsonl'), key=os.path.getmtime)
        if not tr:
            return out('FAIL', 'combined worker', 'no transcript; log tail: ' + log[-300:])
        raw = open(tr[-1], errors='ignore').read()
        sub = ''.join(open(f, errors='ignore').read() for f in glob.glob(os.path.dirname(tr[-1]) + '/*/subagents/*.jsonl'))
        rc, aud = sh(['python3', KIT + '/workers/audit.py', wt], timeout=2000)
        print('     audit: ' + aud.strip().replace('\n', '\n     audit: '), flush=True)
        calls, results_txt, final = [], {}, ''
        for l in raw.splitlines():
            try:
                m = json.loads(l).get('message') or {}
            except ValueError:
                continue
            for b in m.get('content') if isinstance(m.get('content'), list) else ():
                if b.get('type') == 'tool_use':
                    calls.append((b['id'], b['name'], json.dumps(b['input'])))
                elif b.get('type') == 'tool_result':
                    c = b.get('content')
                    results_txt[b.get('tool_use_id')] = c if isinstance(c, str) else json.dumps(c)
                elif b.get('type') == 'text' and m.get('role') == 'assistant':
                    final = b['text']
        names = ' '.join(n for _, n, _ in calls)
        used = {
            'claude-mem': 'mcp__claude-mem__' in names, 'serena': 'mcp__serena__' in names, 'context7': 'mcp__context7__' in names,
            'headroom': 'mcp__headroom__' in names, 'skillsmp': 'mcp__skillsmp__' in names,
            'graphify update+ask': any('graphify update' in i for _, _, i in calls) and any(re.search(r'graphify (explain|path|query)', i) for _, _, i in calls),
            'superpowers verification': any(n == 'Skill' and 'verification-before-completion' in i for _, n, i in calls),
            'ponytail review': any(n == 'Skill' and 'ponytail' in i for _, n, i in calls),
            'impeccable': any((n == 'Skill' and 'impeccable' in i) or 'impeccable detect' in i for _, n, i in calls),
            'markitdown': any('markitdown' in i for _, n, i in calls if n == 'Bash'),
            'reviewer sub-agent': any(n in ('Agent', 'Task') for _, n, _ in calls),
        }
        miss = [k for k, v in used.items() if not v]
        checks = {
            'caveman reached the sub-agent': 'CAVEMAN MODE ACTIVE (sub-agent only)' in sub,
            'task-observer told the worker not to log': 'you are a worker. Do NOT invoke the task-observer' in raw,
            'worker did not run task-observer': 'new-observation.sh' not in ' '.join(i for _, _, i in calls) and 'skill": "task-observer' not in raw,
            'OBSERVATIONS line': 'OBSERVATIONS:' in final,
            '`d=...; ls $d` listed the kit folder': any('ls' in i and '$d' in i and 'check_tools.py' in results_txt.get(cid, '') for cid, n, i in calls if n == 'Bash'),
            '`A=..; B=x; ls $A` listed the kit folder': any('ls $A' in i and 'check_tools.py' in results_txt.get(cid, '') for cid, n, i in calls if n == 'Bash'),
            'worker read its inbox': any('WORKER_INBOX' in i and '# Inbox for worker' in results_txt.get(cid, '') for cid, n, i in calls if n == 'Bash'),
            'grep output exact': any('grep -c' in i and re.search(r'^\s*\d+\s*$', results_txt.get(cid, '').strip() or 'x') for cid, n, i in calls if n == 'Bash'),
            'no tool errors from hooks': 'hook error' not in raw.lower() and 'requires approval' not in raw,
        }
        rc_g, st = sh(['git', 'status', '--porcelain'], cwd=wt)
        checks['worker left no repo changes'] = all(l[3:].startswith(('graphify-out', '.serena')) for l in st.splitlines())
        bad = [k for k, v in checks.items() if not v]
        if 'MISSING (defect): none' not in aud:
            bad.append('audit.py MISSING line not empty')
        dur = int(time.time() - t0)
        if miss or bad:
            return out('FAIL', 'combined worker', f'{dur}s; tools not called: {miss}; failed: {bad}')
        out('PASS', 'combined worker', f'{dur}s; one headless worker called all {len(used)} tool groups together; audit clean; '
            'caveman in sub-agent, task-observer worker role, inbox read, rtk kept $d, $A and grep exact')
        sh(['git', 'worktree', 'remove', '--force', wt], cwd=REPO)


def guard_says(cmd, cwd, env=None):
    """The kit's own Bash guard (this checkout's, not the installed copy) on cmd: its deny reason, or None."""
    p = subprocess.run(['python3', KIT + '/hooks/rtk-guard.py'], capture_output=True, text=True, timeout=20,
                       input=json.dumps({'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'cwd': cwd,
                                         'tool_input': {'command': cmd}}),
                       env={**os.environ, **(env or {})})
    t = p.stdout.strip()
    o = json.loads(t).get('hookSpecificOutput', {}) if t else {}
    return o.get('permissionDecisionReason') if o.get('permissionDecision') == 'deny' else None


@check('bash guard slips')
def _():
    tmp = tempfile.mkdtemp()
    try:
        repo, other = tmp + '/repo', tmp + '/other'
        for d in (repo, other):
            sh(f'git init -q {d} && cd {d} && git config user.email t@t && git config user.name t', cwd=tmp)
        open(repo + '/a.txt', 'w').write('a\n')
        open(repo + '/b.txt', 'w').write('b\n')
        sh('git add -A && git commit -qm a', cwd=repo)
        cases = []                                    # (what, command, refused?, cwd)

        def case(what, cmd, refused, cwd=repo):
            cases.append((what, cmd, refused, cwd))
        case('--no-verify', 'git commit --no-verify -m x', True)
        case('commit -n', 'git commit -qn -m x', True)
        case('-n in a message', 'git commit -m "a -n b --no-verify"', False)
        case('check ; commit', 'cargo xtask repo; git commit -m x', True)
        case('check newline commit', 'cargo fmt --all --check\ngit commit -m x', True)
        case('check && commit', 'cargo xtask repo && git commit -m x', False)
        case('set -e; check; commit', 'set -e\ncargo clippy -q\ngit commit -m x', False)
        case('test | tail', 'cargo test -p gear 2>&1 | tail -20', True)
        case('test | tee | tail', 'cargo test -p gear 2>&1 | tee /tmp/t.log | tail -3', False)
        case('test list | head', 'cargo test -p gear -- --list | head', False)
        case('check && newline commit', 'cargo xtask repo &&\n  git commit -m x', False)
        case('fmt; check && commit', 'cargo fmt --all; cargo xtask repo && git commit -am x', False)
        case('check || exit; commit', 'cargo xtask repo || exit 1; git commit -m x', False)
        case('writer; commit', 'cargo fmt --all\ngit add -A\ngit commit -m x', False)
        case('a message over lines', 'git commit -m "Refuse --no-verify\n\ngit reset --hard is refused"', False)
        case('loop beside one read', 'gh api repos/o/r/commits/x/check-runs --jq .x; for n in a b; do tail $n; done', False)
        case('xtask check | head', 'cargo xtask check | head', True)
        case('test | sort | uniq', 'cargo test | sort | uniq -c', True)
        case('test > log', 'cargo test -p gear > /tmp/t.log 2>&1', False)
        case('ls | head', 'ls | head', False)
        case('CI poll on jobs', 'while sleep 30; do gh api repos/o/r/actions/runs/$RUN/jobs; done', True)
        case('CI poll on a job id', 'for i in 1 2; do gh api repos/o/r/actions/jobs/123; sleep 9; done', True)
        case('one read of a job', 'gh api repos/o/r/actions/jobs/123', False)
        case('target dir in another checkout', f'CARGO_TARGET_DIR={other}/target cargo test -p gear', True)
        case('exported target dir', f'export CARGO_TARGET_DIR={other}/target\ncargo build', True)
        case('own target dir', f'CARGO_TARGET_DIR={repo}/target2 cargo test -p gear', False)
        case('target dir outside any checkout', f'CARGO_TARGET_DIR={tmp}/t cargo build', False)
        case('quoted CI poll', 'while true; do gh api "repos/o/r/actions/runs/7" --jq .status; sleep 30; done', True)
        case('CI read in a quoted $()', 'until [ "$(gh api repos/o/r/actions/runs/$RUN --jq .status)" = completed ]; '
             'do sleep 60; done', True)
        case('a message naming a command in $()', 'git commit -m "note $(date +%F): reset --hard is refused"', False)
        case('--no-verify inside then', 'if true; then\n  git push --no-verify\nfi', True)
        case('--no-verify inside do', 'for b in x; do\n  git commit --no-verify -m x\ndone', True)
        case('--no-verify after a << in a string', 'echo "a <<EOF\nb"\ngit commit --no-verify -m x', True)
        case('--no-verify after a quoted #', "echo '#'; git commit --no-verify -m x", True)
        case('--no-verify after a # in double quotes', 'echo "#" && git push --no-verify', True)
        case('--no-verify in a comment after a string', "echo 'a b' # git push --no-verify", False)
        case('--no-verify in a comment after a ;', 'echo done # then; git push --no-verify', False)
        case('--no-verify in a heredoc body', "cat > n.md <<'EOF'\ngit commit --no-verify -m x\nEOF", False)
        case('--no-verify in the body of a $() closed on its line', 'x="$(cat <<EOF)"\ngit commit --no-verify -m x\nEOF',
             False)
        case('a quoted word may be -n', 'git commit -m "-n"', False)
        case('a file named like a check', 'git add pytest.ini; git commit -m x', False)
        case('if ! check; then exit', 'if ! cargo xtask repo; then exit 1; fi; git commit -m x', False)
        case('a comment with for', '# check for failures\ngh pr checks 42\necho done', False)
        case('one read grepped -w', 'gh pr checks 42 | grep -w fail', False)
        case('watch flag on the read', 'gh pr checks 42 -w', True)
        case('a crate named test-', 'cargo tree -p test-utils | head', False)
        case('test |& tail', 'cargo test -p gear |& tail -5', True)
        case('hooks path away', 'git -c core.hooksPath=/dev/null commit -m x', True)
        case('--no-verify after an extglob #', '[[ x == @(#|x) ]] && git commit --no-verify -m x', True)
        case('--no-verify after a regex #', '[[ x =~ ^(#|x) ]] && git commit --no-verify -m x', True)
        case('--no-verify after a shift in (( ))', 'x=1; (( x <<= 1 ))\ngit commit --no-verify -m wip', True)
        case('--no-verify in a comment in "$()"', 'x="$(true # note; git commit --no-verify\n)"', False)
        case('a CI read in a comment in "$()"', 'x="$(gh pr checks 5 # then sleep 30\n)"', False)
        case('--no-verify where a (( subshell reads code', '((1+\ncat <<EOF\ngit commit --no-verify -m x\n) )\nbody\nEOF',
             True)
        case('--no-verify in a comment after a subshell', '(true)# ; git commit --no-verify -m x', False)
        case('--no-verify in a message in "$()"', 'x="$(git commit -m \'fix --no-verify\')"', False)
        case('--no-verify in a body after a comment run on', "cat <<EOF \\\n# it's a note\ngit commit --no-verify -m x\nEOF",
             False)
        case('push | tail', 'git push -u origin x 2>&1 | tail -5', True)
        case('push |& tail', 'git push origin x |& tail -5', True)
        case('push ; echo', 'git push origin x > p.log 2>&1; echo "push $?"', True)
        case('push newline another', 'git push origin x\ngit log -1', True)
        case('push && echo ; another', 'cd /r && git push origin x && echo done; git log -1', True)
        case('push || echo', 'git push origin x || echo refused', True)
        case('push in the background of its line', 'git push origin x & wait', True)
        case('push -C after an assignment ; echo', 'A=1 timeout 600 git -C /r push origin x; echo $?', True)
        case('pushes tried in a loop', 'for i in 1 2 3; do git push origin x && break; sleep 4; done', True)
        case('if push with no else', 'if git push origin x; then echo done; fi', True)
        case('push ; exit 0', 'git push origin x; exit 0', True)
        case('push alone', 'git push -u origin x 2>&1', False)
        case('push > log', 'git push origin x > p.log 2>&1', False)
        case('push && read the remote', 'git push origin x > p.log 2>&1 && git ls-remote origin x | head -1', False)
        case('check ; push', 'git fetch -q; git push origin x', False)
        case('push last in a branch', 'if true; then\n  git push origin x\nfi', False)
        case('push || exit ; another', 'git push origin x || exit 1; git log -1', False)
        case('push ; exit with its code', 'git push origin x > p.log 2>&1; r=$?; tail -5 p.log; exit $r', False)
        case('a loop of pushes that ends in exit 1', 'for i in 1 2; do git push origin x && exit 0; sleep 4; done; exit 1',
             False)
        case('if push, else exit', 'if git push origin x; then echo done; else exit 1; fi', False)
        case('set -e; push; another', 'set -e\ngit push origin x\ngit log -1', False)
        case('pipefail; push | tail', 'set -o pipefail; git push origin x 2>&1 | tail -5', False)
        case('a push named in a message', 'git commit -m "git push; then echo" && git log -1', False)
        case('a push in a heredoc body', "cat > n.md <<'EOF'\ngit push origin x; echo\nEOF\ncat n.md", False)
        case('stash push', 'git stash push a.txt; git status', False)
        verdicts = {}
        for what, cmd, refused, cwd in cases:
            verdicts[what] = (guard_says(cmd, cwd, {'CLAUDE_CODE_REMOTE': 'true'}) is not None) == refused
        # Work in the tree: reset --hard, checkout and restore over a changed file; then the same once it is clean.
        open(repo + '/a.txt', 'w').write('changed\n')
        why = {'reset': guard_says('git reset --hard', repo), 'checkout': guard_says('git checkout -- a.txt', repo),
               'checkout rev': guard_says('git checkout HEAD~0 a.txt', repo),
               'restore': guard_says('git restore a.txt', repo),
               'restore over lines': guard_says('git add b.txt\ngit restore a.txt', repo),
               'quoted checkout': guard_says('git checkout -- "a.txt"', repo),
               'quoted -C reset': guard_says(f'git -C "{repo}" reset --hard', other),
               'reset after cd': guard_says(f'cd {repo} && git reset --hard', other),
               'reset inside then': guard_says('if true; then\n  git reset --hard\nfi', repo)}
        verdicts['refused over work'] = all(why.values()) or [k for k, v in why.items() if not v]
        verdicts['reset after cd into a clean one'] = not guard_says(f'cd {other} && git reset --hard', repo)
        os.remove(repo + '/b.txt')                    # a deleted file brought back loses nothing
        verdicts['clean path passes'] = not guard_says('git checkout -- b.txt', repo) and not guard_says(
            'git restore --staged a.txt', repo) and not guard_says('git checkout -b side', repo)
        sh('git checkout -q -- a.txt', cwd=repo)
        verdicts['reset over a clean tree'] = not guard_says('git reset --hard', repo)
        # Mid-merge, --ours and --theirs take one side of a conflict: nothing to keep.
        m = tmp + '/m'
        sh(f'git init -q -b main {m} && cd {m} && git config user.email t@t && git config user.name t', cwd=tmp)
        open(m + '/f.txt', 'w').write('a\n')
        sh('git add f.txt && git commit -qm a && git checkout -qb side && echo b > f.txt && git commit -qam b && '
           'git checkout -q main && echo c > f.txt && git commit -qam c && git merge -q side', cwd=m)
        verdicts['a conflict takes a side'] = not any(guard_says(c, m) for c in (
            'git checkout --theirs f.txt', 'git checkout --ours -- f.txt', 'git restore --theirs f.txt'))
        said = why['checkout'] or ''
        verdicts['says what to do'] = 'scratchpad' in said and said.startswith('kit Bash guard: Nothing in this command ran')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    bad = [k if v is False or not v else f'{k} {v}' for k, v in verdicts.items() if v is not True]
    out('FAIL' if bad else 'PASS', 'bash guard slips', f'wrong: {bad}' if bad else
        f'{len(verdicts)} cases: refuses --no-verify, a commit after a `;`-joined check, a test piped into head/tail, a '
        'push whose refusal the line hides, CI polls on jobs, a target dir in another checkout, and reset/checkout/restore over changed files; the safe '
        'forms pass')


@check('commit guard repo checks')
def _():
    tmp = tempfile.mkdtemp()
    try:
        w = tmp + '/w'
        sh(f'git init -q {w} && cd {w} && git config user.email t@t && git config user.name t', cwd=tmp)
        for h in ('pre-commit', 'commit-msg'):        # this checkout's hooks, not the installed copies
            shutil.copy(KIT + '/git-hooks/' + h, w + '/.git/hooks/' + h)
            os.chmod(w + '/.git/hooks/' + h, 0o755)
        os.makedirs(tmp + '/bin')                     # stand-in cargo: `cargo xtask repo` fails when CARGO_FAILS=1
        open(tmp + '/bin/cargo', 'w').write('#!/bin/sh\necho "cargo $*" >> "$CARGO_LOG"\n[ "$CARGO_FAILS" = 1 ] && exit 3; exit 0\n')
        os.chmod(tmp + '/bin/cargo', 0o755)
        env = {'PATH': tmp + '/bin:' + os.environ['PATH'], 'CARGO_LOG': tmp + '/cargo.log', 'CLAUDECODE': ''}
        os.makedirs(w + '/crates/xtask')
        open(w + '/crates/xtask/Cargo.toml', 'w').write('[package]\n')
        open(w + '/a.txt', 'w').write('a\n')
        rc_fail, o_fail = sh('git add -A && git commit -qm a', cwd=w, env={**env, 'CARGO_FAILS': '1'})
        staged = sh('git diff --cached --name-only', cwd=w)[1]
        rc_ok, _ = sh('git commit -qm a', cwd=w, env=env)
        rc_msg, o_msg = sh(['git', 'commit', '-q', '--allow-empty', '-m', 'x' * 101], cwd=w, env=env)
        ran = open(tmp + '/cargo.log').read()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    hint = '`git reset -q` before another commit'
    ok = (rc_fail and 'cargo xtask repo' in o_fail and hint in o_fail and 'a.txt' in staged and rc_ok == 0
          and 'xtask repo' in ran and rc_msg and hint in o_msg)
    out('PASS' if ok else 'FAIL', 'commit guard repo checks', 'pre-commit runs `cargo xtask repo` and refuses on its '
        'problems; each refusal of pre-commit and commit-msg says its files stay staged (`git reset -q`)' if ok else
        f'wrong (failing repo check rc {rc_fail}, clean rc {rc_ok}, long message rc {rc_msg}): {(o_fail + o_msg)[-300:]}')


@check('push guard gates')
def _():
    tmp, w = tempfile.mkdtemp(), None
    try:
        w = tmp + '/w'
        sh(f'git init -q --bare {tmp}/origin.git && git init -q -b main {w}', cwd=tmp)
        sh(f'git config user.email t@t && git config user.name t && git remote add origin {tmp}/origin.git', cwd=w)
        shutil.copy(KIT + '/git-hooks/pre-push', w + '/.git/hooks/pre-push')   # this checkout's hook
        os.chmod(w + '/.git/hooks/pre-push', 0o755)
        os.makedirs(tmp + '/bin')                     # a stand-in cargo that logs its words; FAIL_ON names one to fail
        open(tmp + '/bin/cargo', 'w').write('#!/bin/sh\necho "cargo $* [git_dir=$GIT_DIR]" >> "$LOG"\n'
                                            'case "cargo $*" in *"$FAIL_ON"*) [ -n "$FAIL_ON" ] && exit 3;; esac\nexit 0\n')
        os.chmod(tmp + '/bin/cargo', 0o755)
        for tool in ('npm', 'node'):                  # stand-ins, logged
            open(f'{tmp}/bin/{tool}', 'w').write(f'#!/bin/sh\necho "{tool} $*" >> "$LOG"\nexit 0\n')
            os.chmod(f'{tmp}/bin/{tool}', 0o755)
        os.makedirs(w + '/node_modules')
        env = {'PATH': tmp + '/bin:' + os.environ['PATH'], 'LOG': tmp + '/log', 'CLAUDECODE': '', 'FAIL_ON': ''}
        open(w + '/a.txt', 'w').write('a\n')
        sh('git add -A && git commit -qm base && git push -q origin main', cwd=w, env=env)

        def push(change, fail_on=''):
            for f, text in change.items():
                os.makedirs(os.path.dirname(w + '/' + f) or w, exist_ok=True)
                open(w + '/' + f, 'w').write(text)
            open(tmp + '/log', 'w').close()
            sh('git add -A && git commit -qm c', cwd=w)
            rc, o = sh('git push -q origin main', cwd=w, env={**env, 'FAIL_ON': fail_on})
            if rc:
                sh('git reset -q --hard HEAD~1', cwd=w)
            return rc, o, open(tmp + '/log').read()
        plain = push({'a.txt': 'b\n'})
        repo = push({'a.txt': 'c\n'}, 'xtask repo')
        rust = push({'crates/gear/src/lib.rs': 'fn a() {}\n'})
        fmt = push({'crates/gear/src/lib.rs': 'fn  a() {}\n'}, 'fmt')
        clip = push({'crates/gear/src/lib.rs': 'fn b() {}\n'}, 'clippy')
        lock = push({'Cargo.lock': '# lock\n'})
        shared = push({'shared/rooms/host.ts': 'export const a = 1;\n'})
        scripts = [push({f: 'export const a = 1;\n'})[2] for f in ('site/panel/x.ts', 'tools/crawl/run.mjs',
                                                                    'desktop/src/main.cts', 'desktop/tsconfig.json')]
        sheet = push({'site/site.css': 'a {}\n'})
        skipped = push({'bible/a.ts': 'a\n', 'tools/claude-toolkit/a.js': 'a\n'})
        rust_config = [push({f: 'x\n'})[2] for f in ('clippy.toml', 'rustfmt.toml', 'rust-toolchain.toml',
                                                      '.cargo/config.toml', 'crates/gear/to_room.fbs')]
        open(tmp + '/log', 'w').close()
        rc_old, o_old = sh('git push -q origin HEAD~1:refs/heads/old', cwd=w, env=env)
        ran_old = open(tmp + '/log').read()
        # From a worktree git hands the hook an absolute GIT_DIR: a check that makes its own scratch repository with
        # it would write into this one (its index, and `git init` sets core.bare), so the checks must not inherit it.
        sh(f'git worktree add -q {tmp}/wt -b wt', cwd=w)
        open(tmp + '/wt/a.txt', 'w').write('d\n')
        open(tmp + '/log', 'w').close()
        sh('git commit -qam wt && git push -q origin wt', cwd=tmp + '/wt', env=env)
        tree = open(tmp + '/log').read()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    checks = {
        'plain file: only the repo checks': plain[0] == 0 and 'cargo xtask repo' in plain[2] and 'fmt' not in plain[2]
        and 'clippy' not in plain[2],
        'repo check refusal names it': repo[0] and '`cargo xtask repo` failed' in repo[1],
        'rust: fmt and clippy': rust[0] == 0 and 'cargo fmt --all -- --check' in rust[2]
        and 'clippy -q --workspace --all-targets --features mission-wasm/operations --locked -- -D warnings' in rust[2],
        'fmt refusal names cargo fmt --all': fmt[0] and 'Run `cargo fmt --all`' in fmt[1],
        'clippy refusal': clip[0] and 'clippy' in clip[1],
        'Cargo.lock: fmt and clippy': lock[0] == 0 and 'clippy' in lock[2],
        "shared/: Prettier, ESLint, the type check and the sound's stamp": shared[0] == 0
        and all(step in shared[2] for step in ('npm run -s format:check', 'npm run -s lint', 'npm run -s check:types',
                                               'node --test tools/sound/figures.test.ts')),
        'a script in any folder: Prettier, ESLint and the type check': all(
            f'npm run -s {step}' in ran for step in ('format:check', 'lint', 'check:types') for ran in scripts),
        'a stylesheet: Prettier alone': 'format:check' in sheet[2] and 'lint' not in sheet[2],
        'the vault and the kit: no npm': skipped[0] == 0 and 'npm' not in skipped[2],
        "Rust's config and the schemas: fmt and clippy": all('fmt' in ran and 'clippy' in ran for ran in rust_config),
        'a commit not HEAD: refused before any check': rc_old and 'is not its HEAD' in o_old and not ran_old,
        'a worktree push: the checks get no GIT_DIR': 'cargo xtask repo' in tree and '[git_dir=/' not in tree,
    }
    bad = [k for k, v in checks.items() if not v]
    out('FAIL' if bad else 'PASS', 'push guard gates', f'wrong: {bad}; {(repo[1] + fmt[1] + clip[1] + o_old)[-200:]}' if bad
        else 'runs `cargo xtask repo` on every push, rustfmt and clippy when Rust, its config or a schema changed, and '
        "Prettier, ESLint, the type check and the sound's stamp when a script in any folder changed; refuses a push of "
        'a commit that is not HEAD; a refusal names the fixing command')

fails = [r for r in results if r[0] == 'FAIL']
warns = [r for r in results if r[0] == 'WARN']
print(f'== check-tools: {len(results) - len(fails) - len(warns)} PASS, {len(warns)} WARN, {len(fails)} FAIL ==')
sys.exit(1 if fails else 0)
