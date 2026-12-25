#!/usr/bin/env python3
"""Optional, dependency-free counter for the ExamPass download page."""
import fcntl
import os
import re
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(os.environ.get("EXAMPASS_DOWNLOAD_DIR", "/var/www/exampass"))
COUNTER = ROOT / "downloads.txt"
LOCK = ROOT / ".downloads.lock"
PORT = int(os.environ.get("EXAMPASS_COUNTER_PORT", "8765"))


def count(increment=False):
    with LOCK.open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            raw = COUNTER.read_text(encoding="ascii").strip()
        except FileNotFoundError:
            raw = "0"
        if not re.fullmatch(r"[0-9]{1,18}", raw):
            raise ValueError("Invalid downloads.txt")
        value = int(raw) + int(increment)
        if value >= 10**18:
            raise ValueError("Counter overflow")
        if increment or not COUNTER.exists():
            fd, name = tempfile.mkstemp(prefix=".downloads-", dir=ROOT)
            try:
                with os.fdopen(fd, "w", encoding="ascii") as out:
                    os.fchmod(out.fileno(), 0o644)
                    out.write(f"{value}\n")
                    out.flush()
                    os.fsync(out.fileno())
                os.replace(name, COUNTER)
            finally:
                if os.path.exists(name):
                    os.unlink(name)
        return value


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # No visitor/IP logging in the counter.

    def reply(self, status, body):
        data = (str(body) + "\n").encode("ascii")
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def handle_count(self, increment):
        if self.path != "/count":
            return self.reply(404, "Not found")
        if increment and (self.headers.get("X-ExamPass-Download") != "1"
                          or self.headers.get("Content-Length", "0") != "0"
                          or self.headers.get("Transfer-Encoding")):
            return self.reply(403, "Forbidden")
        try:
            value = count(increment)
        except (OSError, ValueError):
            return self.reply(503, "Counter unavailable")
        self.reply(200, value)

    def do_GET(self):
        self.handle_count(False)

    def do_POST(self):
        self.handle_count(True)


if __name__ == "__main__":
    if not (ROOT / "index.html").is_file():
        raise SystemExit("EXAMPASS_DOWNLOAD_DIR must contain index.html")
    count()
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
