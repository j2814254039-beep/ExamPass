import concurrent.futures
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen


class CounterTest(unittest.TestCase):
    def test_persistence_concurrency_and_invalid_requests(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "index.html").write_text("test")
            (root / "downloads.txt").write_text("42\n")
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", 0))
                port = sock.getsockname()[1]
            url = f"http://127.0.0.1:{port}/count"
            env = dict(os.environ, EXAMPASS_DOWNLOAD_DIR=directory, EXAMPASS_COUNTER_PORT=str(port))
            script = Path(__file__).with_name("counter.py")
            def request(post=False, header=True):
                headers = {"X-ExamPass-Download": "1"} if post and header else {}
                with urlopen(Request(url, method="POST" if post else "GET", headers=headers), timeout=10) as response:
                    self.assertEqual(response.headers["Cache-Control"], "no-store")
                    return int(response.read())
            def start():
                process = subprocess.Popen([sys.executable, str(script)], env=env)
                for _ in range(100):
                    try:
                        request()
                        return process
                    except OSError:
                        time.sleep(.05)
                process.terminate()
                process.wait()
                self.fail("server did not start")
            process = start()
            try:
                self.assertEqual(request(), 42)
                with self.assertRaises(HTTPError) as error:
                    request(True, False)
                self.assertEqual(error.exception.code, 403)
                with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
                    results = list(pool.map(lambda _: request(True), range(100)))
                self.assertEqual(sorted(results), list(range(43, 143)))
                self.assertEqual(request(), 142)
                self.assertEqual((root / "downloads.txt").read_text(), "142\n")
            finally:
                process.terminate()
                process.wait()
            process = start()
            try:
                self.assertEqual(request(), 142)
                (root / "downloads.txt").write_text("broken")
                with self.assertRaises(HTTPError) as error:
                    request(True)
                self.assertEqual(error.exception.code, 503)
                self.assertEqual((root / "downloads.txt").read_text(), "broken")
            finally:
                process.terminate()
                process.wait()


if __name__ == "__main__":
    unittest.main()
