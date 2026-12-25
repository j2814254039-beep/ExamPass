#!/usr/bin/env python3
"""Deploy the signed ExamPass download-page ZIP, locally or over existing SSH."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import tempfile
import zipfile

DEFAULT_DIR = "/home/ubuntu/ExamPass"
ROOT = Path(__file__).resolve().parent.parent


def digest(path):
    with Path(path).open("rb") as f:
        h = hashlib.sha256()
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def version_tuple(version):
    if not isinstance(version, str) or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Invalid release version")
    return tuple(map(int, version.split(".")))


def publish(archive, directory, expected_sha=None):
    directory = Path(directory)
    if not directory.is_dir():
        raise ValueError(f"Existing download directory required: {directory}")
    if expected_sha and digest(archive) != expected_sha:
        raise ValueError("Uploaded ZIP SHA-256 mismatch")
    with zipfile.ZipFile(archive) as z:
        names = z.namelist()
        if len(names) != len(set(names)) or "version.json" not in names or "index.html" not in names:
            raise ValueError("Invalid or duplicate archive entries")
        version = json.loads(z.read("version.json"))["version"]
        requested = version_tuple(version)
        if (directory / "version.json").exists():
            installed = version_tuple(json.loads((directory / "version.json").read_text())["version"])
            if requested < installed:
                raise ValueError("Refusing to publish an older version")
        apk = f"ExamPass-{version}-android.apk"
        exe = f"ExamPass-{version}-windows-x64.exe"
        index = z.read("index.html").decode("utf-8")
        ordered = [apk, exe]
        if "count.js" in names:
            ordered.append("count.js")
        elif 'src="./count.js"' in index:
            raise ValueError("Missing count.js required by index.html")
        ordered += ["index.html", "version.json"]
        if set(names) != set(ordered):
            raise ValueError("Archive has unexpected or missing files")
        # Copy only explicitly allowed files, not arbitrary ZIP paths.
        with tempfile.TemporaryDirectory(prefix=".exampass-release-", dir=directory) as staging:
            stage = Path(staging)
            for name in ordered:
                with z.open(name) as source, (stage / name).open("wb") as output:
                    shutil.copyfileobj(source, output)
                (stage / name).chmod(0o644)
            for package in (apk, exe):
                sha = digest(stage / package)
                if (f'href="./{package}"' not in index
                        or f"{sha}  {package}" not in index):
                    raise ValueError(f"Invalid link or SHA-256 for {package}")
            # Installers first; publish metadata last, after all links work.
            # Retain earlier versioned packages and downloads.txt.
            for name in ordered:
                os.replace(stage / name, directory / name)
    print(f"ExamPass {version} deployed to {directory}")


def run(args, **kwargs):
    return subprocess.run(args, check=True, text=True, **kwargs)


def upload(archive, host, directory):
    if not re.fullmatch(r"(?:[A-Za-z0-9_.-]+@)?[A-Za-z0-9][A-Za-z0-9_.-]*", host):
        raise ValueError("Use an SSH host alias or user@IPv4/hostname")
    if not Path(directory).is_absolute():
        raise ValueError("Remote directory must be absolute")
    checksum = digest(archive)
    # A short-lived OpenSSH master authenticates once. All subsequent
    # operations use its private socket; BatchMode avoids password re-prompts
    # if the master connection is lost. No password is stored.
    with tempfile.TemporaryDirectory(prefix="exampass-ssh-") as control:
        socket = str(Path(control) / "ctl")
        run(["ssh", "-M", "-N", "-f", "-o", "ControlPersist=no", "-o",
             f"ControlPath={socket}", host])
        opts = ["-o", f"ControlPath={socket}", "-o", "ControlMaster=no",
                "-o", "BatchMode=yes"]
        ssh = ["ssh", *opts, host]
        scp = ["scp", *opts]
        try:
            staging = run([*ssh, "mktemp -d /tmp/exampass-upload.XXXXXXXXXX"],
                          capture_output=True).stdout.strip()
            if not re.fullmatch(r"/tmp/exampass-upload\.[A-Za-z0-9]{10}", staging):
                raise ValueError("Unexpected remote staging directory")
            try:
                run([*scp, str(Path(archive).resolve()), f"{host}:{staging}/release.zip"])
                run([*scp, str(Path(__file__).resolve()), f"{host}:{staging}/deploy.py"])
                command = shlex.join(["python3", f"{staging}/deploy.py", f"{staging}/release.zip",
                                      "--dir", directory, "--sha256", checksum])
                run([*ssh, command])
            finally:
                # Only remove our own temporary files, never the live directory.
                command = shlex.join(["rm", "-f", f"{staging}/release.zip", f"{staging}/deploy.py"])
                command += " && " + shlex.join(["rmdir", staging])
                try:
                    run([*ssh, command])
                except subprocess.CalledProcessError:
                    print(f"Temporary upload directory may need cleanup: {staging}")
        finally:
            try:
                run(["ssh", *opts, "-O", "exit", host], stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL)
            except subprocess.CalledProcessError:
                pass  # The master may already have disconnected.


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", nargs="?", help="Existing download-page ZIP (default: current release)")
    parser.add_argument("--host", help="SSH alias or ubuntu@server-ip; omit to deploy on this machine")
    parser.add_argument("--dir", default=DEFAULT_DIR, help="Existing Nginx download directory")
    parser.add_argument("--build", action="store_true", help="Run npm run release before deploying")
    parser.add_argument("--sha256", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.build:
        if args.archive:
            parser.error("--build uses the newly built version; do not pass an archive")
        run(["npm", "run", "release"], cwd=ROOT)
    archive = Path(args.archive) if args.archive else (
        ROOT / "release" / f"ExamPass-{json.loads((ROOT / 'package.json').read_text())['version']}-download-page.zip"
    )
    if not archive.is_file():
        parser.error(f"Download-page ZIP not found: {archive}")
    try:
        if args.host:
            upload(archive, args.host, args.dir)
        else:
            publish(archive, args.dir, args.sha256)
    except (ValueError, KeyError, OSError, zipfile.BadZipFile, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Deployment failed: {error}\n")


if __name__ == "__main__":
    main()
