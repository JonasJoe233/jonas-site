#!/usr/bin/env python3
"""Single-owner local scheduler entry point. No secrets in arguments or logs."""
import fcntl
import os
from pathlib import Path
import subprocess
import sys
from datetime import datetime
from zoneinfo import ZoneInfo
from daily_health import notify_failure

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
        reason = None
        try:
            with (local / "daily.log").open("a") as log:
                result = subprocess.run(
                    ["node", str(ROOT / "scripts/daily.mjs"), *sys.argv[1:]],
                    cwd=ROOT, env=env, stdout=log, stderr=log, timeout=2400,
                )
            code = result.returncode
            if code:
                reason = f"执行器退出码 {code}"
        except (OSError, subprocess.TimeoutExpired) as error:
            code = 1
            reason = str(error)
        if reason:
            print("Daily job failed: " + reason, file=sys.stderr)
            day = datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat()
            report = notify_failure(ROOT, day, reason)
            print("Failure alert: " + report["alertStatus"], file=sys.stderr)
        raise SystemExit(code)


if __name__ == "__main__":
    main()
