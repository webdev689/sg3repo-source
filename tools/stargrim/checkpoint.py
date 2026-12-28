"""Compare a reviewed release plan with a commit, staged art and source packs, then recheck a fetched copy."""

import argparse
import csv
from io import StringIO
import json
from pathlib import Path
import re
import subprocess
import sys

if __package__:
    from . import art, intake
else:
    import art
    import intake

ART = "client/src/platform/art.ts"
GUNS = "client/src/platform/gunArt.ts"
PACKS = "tools/stargrim/packs.tsv"
DELIVERY = "tools/stargrim/delivery.tsv"
LISTS = {"files", "remove", "requires", "art", "packs"}
OUTPUTS = {"target", "dist", "generated", "desktop/out", "graphify-out", ".serena", ".claude/worktrees"}


def git(*args):
    return subprocess.check_output(["git", *args]).decode("utf-8").rstrip("\n")


def paths(*args):
    return set(filter(None, git(*args).split("\0")))


def check_workspace():
    dirty = git("status", "--porcelain=v1", "--untracked-files=all", "--ignore-submodules=none")
    if dirty:
        raise ValueError("Review local changes and untracked files before packaging\n" + dirty)
    ignored = paths("ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory")
    for item in sorted(ignored):
        name = item.rstrip("/")
        print("Ignored locally:", name, file=sys.stderr)
        if name not in OUTPUTS and Path(name).name not in {"node_modules", "__pycache__", ".wrangler"}:
            raise ValueError("Review this ignored path in a separate clean checkout: " + name)


def plan_fields(plan):
    if not isinstance(plan, dict) or set(plan) != LISTS | {"id", "base"}:
        raise ValueError("Plan requires id, base, files, remove, requires, art and packs")
    if not isinstance(plan["id"], str) or not plan["id"].strip():
        raise ValueError("Give the approved milestone a stable ID")
    if not re.fullmatch(r"[0-9a-f]{40}", str(plan["base"])):
        raise ValueError("Pin the full reviewed base SHA")
    for key in LISTS:
        items = plan[key]
        if not isinstance(items, list) or any(not isinstance(p, str) or not p for p in items):
            raise ValueError("Expected a list of names for " + key)
        if len(set(items)) != len(items):
            raise ValueError("Repeated entry in " + key)
    if set(plan["files"]) & set(plan["remove"]):
        raise ValueError("A required path cannot also be removed")


def sources(plan, head):
    base = plan["base"]
    git("merge-base", "--is-ancestor", base, head)
    changes = paths("diff", "--name-only", "--no-renames", "-z", base, head)
    files, removed = set(plan["files"]), set(plan["remove"])
    if not changes:
        raise ValueError("No changes since the recorded base")
    unplanned = changes - files - removed
    if unplanned:
        raise ValueError("Changes outside the plan: " + repr(sorted(unplanned)))
    tracked = paths("ls-tree", "-r", "--name-only", "-z", head)
    missing = (files | set(plan["requires"])) - tracked
    if missing:
        raise ValueError("Required files missing from the commit: " + repr(sorted(missing)))
    if files - changes:
        raise ValueError("Planned edits absent from the diff: " + repr(sorted(files - changes)))
    if removed != changes - tracked:
        raise ValueError("Planned removals differ from committed removals")
    return sorted(changes)


def read_at(revision, path):
    return git("show", revision + ":" + path)


def records(revision, path, key):
    rows = list(csv.DictReader(StringIO(read_at(revision, path)), delimiter="\t"))
    data = {row[key]: row for row in rows}
    if len(rows) != len(data):
        raise ValueError("Duplicate " + key + " in " + path)
    return data


def artwork(plan, head, stage):
    def table(ref):
        # A base from before the guns had recordings has no table of them.
        guns = read_at(ref, GUNS) if git("ls-tree", "--name-only", ref, GUNS) else ""
        return {row[0]: row for row in art.table(read_at(ref, ART) + "\n" + guns)}

    before, after = table(plan["base"]), table(head)
    names = set(plan["art"]) | {key for key in after if before.get(key) != after[key]}
    if names - after.keys():
        raise ValueError("Missing art keys: " + repr(sorted(names - after.keys())))
    selected = [after[key] for key in sorted(names)]
    if selected and stage is None:
        raise ValueError("Provide --stage for the declared and changed art")
    if selected:
        missing = art.check(selected, stage)
        if missing:
            raise ValueError("Missing or incorrect staged art: " + repr(missing))
    return {name: {"file": source, "sha256": sha, "bytes": size} for name, source, sha, size in selected}


def packages(plan, head, cache):
    base = plan["base"]
    before, after = (records(ref, PACKS, "key") for ref in (base, head))
    old, volumes = (records(ref, DELIVERY, "volume") for ref in (base, head))
    required = set(plan["packs"]) | {key for key in after if before.get(key) != after[key]}
    if required - after.keys():
        raise ValueError("Missing pack keys: " + repr(sorted(required - after.keys())))
    check = {}
    for key in sorted(required):
        row = after[key]
        volume = row["volume"]
        if volume not in volumes:
            raise ValueError("Missing delivery volume for " + key)
        if row["file"] == volumes[volume]["file"]:
            if any(row[field] != volumes[volume][field] for field in ("sha256", "bytes")):
                raise ValueError("Conflicting delivery hash or size for " + key)
        check["pack/" + key] = row
    for key, row in volumes.items():
        if old.get(key) != row:
            check["volume/" + key] = row
    if check and cache is None:
        raise ValueError("Provide --cache for declared or changed packs and changed delivery files")
    result = {}
    for key, row in check.items():
        name = row["file"]
        if intake.safe_name(name).name != name:
            raise ValueError("Expected a single filename: " + name)
        intake.check_file(cache / name, row)
        result[key] = {k: row[k] for k in ("file", "bytes", "sha256")}
    return result


def snapshot(plan, stage=None, cache=None):
    plan_fields(plan)
    check_workspace()
    head = git("rev-parse", "HEAD")
    changed = sources(plan, head)
    return {
        "plan": plan,
        "head": head,
        "tree": git("rev-parse", head + "^{tree}"),
        "changed": changed,
        "art": artwork(plan, head, stage),
        "packs": packages(plan, head, cache),
    }


def verify(receipt, stage=None, cache=None, remote=None):
    actual = snapshot(receipt["plan"], stage, cache)
    if actual != receipt:
        raise ValueError("The checked-out head, tree or assets differ from the saved checkpoint")
    if remote:
        ref = "refs/heads/" + remote
        git("check-ref-format", ref)
        if git("ls-remote", "--exit-code", "origin", ref) != actual["head"] + "\t" + ref:
            raise ValueError("The origin branch is not at the checkpoint commit")
    return actual


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["record", "verify"])
    parser.add_argument("input", type=Path, help="Plan for record, saved receipt for verify")
    parser.add_argument("--out", type=Path, help="New private receipt outside the checkout")
    parser.add_argument("--remote", help="Also verify the named branch on origin")
    parser.add_argument("--cache", type=Path, help="Directory of unpacked source packs and delivery files")
    parser.add_argument("--stage", type=Path, help="Root of staged game art")
    args = parser.parse_args()
    if git("rev-parse", "--show-prefix"):
        parser.error("Run from the checkout root")
    data = json.loads(args.input.read_text(encoding="utf-8"))
    if args.action == "record":
        if not args.out or args.remote or args.out.resolve().is_relative_to(Path.cwd()):
            parser.error("Record with --out outside the checkout, then use --remote with verify")
        result = snapshot(data, args.stage, args.cache)
        with args.out.open("x", encoding="utf-8") as output:
            json.dump(result, output, indent=2, sort_keys=True)
            output.write("\n")
    else:
        if args.out:
            parser.error("Verify reads the original receipt without replacing it")
        result = verify(data, args.stage, args.cache, args.remote)
    print(args.action, result["plan"]["id"], result["head"], len(result["changed"]), "changed paths")
    if args.remote:
        print("Verified origin branch", args.remote)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f"Checkpoint failed: {error}")
