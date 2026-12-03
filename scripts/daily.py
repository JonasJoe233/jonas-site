#!/usr/bin/env python3
"""Single-owner local scheduler entry point. No secrets in arguments or logs."""
import fcntl
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent


def main():
    local = ROOT / ".local"
    local.mkdir(exist_ok=True)
    env = os.environ.copy()
    env["PATH"] = str(ROOT / "node_modules/.bin") + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
    with (local / "daily.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("Daily job is already running")
            return
        with (local / "daily.log").open("a") as log:
            result = subprocess.run(
                ["node", str(ROOT / "scripts/daily.mjs"), *sys.argv[1:]],
                cwd=ROOT, env=env, stdout=log, stderr=log, timeout=2400,
            )
        if result.returncode:
            print("Daily job failed; details are in .local/daily.log", file=sys.stderr)
        raise SystemExit(result.returncode)


if __name__ == "__main__":
    main()
