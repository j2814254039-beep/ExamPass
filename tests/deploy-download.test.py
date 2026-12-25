import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
from unittest.mock import patch
import unittest
import zipfile

path = Path(__file__).resolve().parents[1] / "scripts/deploy-download.py"
spec = importlib.util.spec_from_file_location("deploy", path)
deploy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(deploy)


def package(path, version, bad_hash=False, extra=None):
    files = {f"ExamPass-{version}-android.apk": b"apk",
             f"ExamPass-{version}-windows-x64.exe": b"exe"}
    page = "".join(f'<a href="./{name}"></a><code>{hashlib.sha256(data).hexdigest()}  {name}</code>'
                   for name, data in files.items())
    if bad_hash:
        files[next(iter(files))] = b"tampered"
    files.update({"index.html": page, "count.js": "", "version.json": json.dumps({"version": version})})
    if extra:
        files[extra] = b"bad"
    with zipfile.ZipFile(path, "w") as z:
        for name, data in files.items():
            z.writestr(name, data)


class TestDeploy(unittest.TestCase):
    def test_publish_preserves_data_and_rejects_bad_packages(self):
        with tempfile.TemporaryDirectory() as d:
            base = Path(d)
            live = base / "ExamPass"
            live.mkdir()
            old = live / "ExamPass-0.5.0-android.apk"
            old.write_bytes(b"old apk")
            (live / "index.html").write_text("old")
            (live / "version.json").write_text('{"version":"0.5.0"}')
            (live / "downloads.txt").write_text("123\n")
            archive = base / "release.zip"
            package(archive, "0.5.2")
            deploy.publish(archive, live, deploy.digest(archive))
            self.assertEqual(json.loads((live / "version.json").read_text())["version"], "0.5.2")
            self.assertEqual((live / "downloads.txt").read_text(), "123\n")
            self.assertEqual(old.read_bytes(), b"old apk")
            self.assertEqual((live / "ExamPass-0.5.2-android.apk").read_bytes(), b"apk")
            state = {p.name: p.read_bytes() for p in live.iterdir()}
            for version, bad_hash, extra in [
                ("0.5.1", False, None),
                ("0.5.3", True, None),
                ("0.5.3", False, "../escape"),
                ("0.5.3", False, "downloads.txt"),
            ]:
                package(archive, version, bad_hash, extra)
                with self.assertRaises(ValueError):
                    deploy.publish(archive, live)
                self.assertEqual({p.name: p.read_bytes() for p in live.iterdir()}, state)
            with self.assertRaises(ValueError):
                deploy.publish(archive, live, "0" * 64)
            self.assertEqual({p.name: p.read_bytes() for p in live.iterdir()}, state)

    def test_upload_reuses_one_authenticated_connection(self):
        calls = []
        def fake_run(args, **kwargs):
            calls.append(args)
            return SimpleNamespace(stdout="/tmp/exampass-upload.ABCDE12345\n")
        with tempfile.TemporaryDirectory() as d:
            archive = Path(d) / "release.zip"
            archive.write_bytes(b"test")
            with patch.object(deploy, "run", side_effect=fake_run):
                deploy.upload(archive, "ubuntu@server", "/home/ubuntu/ExamPass")
        self.assertEqual(len(calls), 7)
        self.assertIn("-M", calls[0])
        self.assertNotIn("BatchMode=yes", calls[0])
        socket = next(option for option in calls[0] if option.startswith("ControlPath="))
        for args in calls[1:]:
            self.assertIn(socket, args)
            self.assertIn("BatchMode=yes", args)
        self.assertEqual([args[0] for args in calls].count("scp"), 2)
        self.assertIn("-O", calls[-1])
        self.assertIn("exit", calls[-1])


if __name__ == "__main__":
    unittest.main()
