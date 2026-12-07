"""Local failure reporting for unattended daily jobs."""
import json
import subprocess
from datetime import datetime
from pathlib import Path

STAGES = {
    "generating": "资料研究与写作",
    "generated": "正文校验",
    "building": "网站构建",
    "pushing": "GitHub 推送",
    "deploying": "网站部署",
    "verifying": "上线核查",
    "failed": "执行失败",
}


def failure_report(root, day, fallback):
    local = Path(root) / ".local"
    state_path = local / ("publication-" + day + ".json")
    try:
        state = json.loads(state_path.read_text())
    except (OSError, ValueError):
        state = {}
    reason = state.get("reason") or fallback
    stage = state.get("failedStage") or state.get("status", "failed")
    return {
        "day": day,
        "stage": stage,
        "reason": reason,
        "file": state.get("file"),
        "message": f"{day} 每日新知未完成。\n停在：{STAGES.get(stage, stage)}。\n原因：{reason}\n请查看网站任务记录，文章可能尚未上线。",
        "reportedAt": datetime.now().astimezone().isoformat(),
    }


def notify_failure(root, day, fallback, run=subprocess.run):
    report = failure_report(root, day, fallback)
    local = Path(root) / ".local"
    local.mkdir(exist_ok=True)
    path = local / ("failure-alert-" + day + ".json")
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    script = '''
on run argv
    display alert "Jonas 每日新知：任务失败" message (item 1 of argv) as critical buttons {"知道了"} default button 1 giving up after 120
end run
'''
    try:
        result = run(
            ["/usr/bin/osascript", "-e", script, report["message"]],
            capture_output=True, text=True, timeout=135,
        )
        report["alertStatus"] = "displayed" if result.returncode == 0 else "failed"
        report["acknowledged"] = result.returncode == 0 and "gave up:true" not in result.stdout
        if result.returncode:
            report["alertError"] = result.stderr.strip()[:500]
    except (OSError, subprocess.TimeoutExpired) as error:
        report["alertStatus"] = "failed"
        report["alertError"] = str(error)[:500]
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    return report
