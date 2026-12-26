#!/usr/bin/env python3
"""Install one @reboot entry in the current user's crontab."""

import shlex
import shutil
import subprocess
import sys
from pathlib import Path

MARKER = "# uniden-scanner-start"


def main():
    project = Path(__file__).resolve().parent.parent
    docker = shutil.which("docker")
    if not docker:
        sys.exit("Docker is not on PATH. Install Docker and the Compose plugin first.")
    if "%" in str(project):
        sys.exit("Cron treats % specially. Move this repository to a path without %.")
    subprocess.run([docker, "compose", "version"], check=True, stdout=subprocess.DEVNULL)
    subprocess.run([docker, "info"], check=True, stdout=subprocess.DEVNULL)
    if not (project / ".env").is_file():
        sys.exit("Create the repository .env file with SCANNER_HOST first.")

    result = subprocess.run(["crontab", "-l"], capture_output=True, text=True)
    if result.returncode and "no crontab for" not in result.stderr.lower():
        sys.exit(result.stderr.strip() or "Could not read crontab")
    existing = result.stdout if result.returncode == 0 else ""
    lines = [line for line in existing.splitlines() if not line.endswith(MARKER)]
    boot_script = shlex.quote(str(project / "scripts" / "start-on-boot.sh"))
    docker_bin = shlex.quote(docker)
    log_file = shlex.quote(str(project / "boot.log"))
    lines.append(f"@reboot DOCKER_BIN={docker_bin} {boot_script} >> {log_file} 2>&1 {MARKER}")
    subprocess.run(["crontab", "-"], input="\n".join(lines) + "\n", text=True, check=True)
    print(f"Installed {MARKER} in the current user's crontab.")


if __name__ == "__main__":
    main()
