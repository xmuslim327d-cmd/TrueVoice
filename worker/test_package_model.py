import tempfile
import unittest
import zipfile
from pathlib import Path

from package_model import create_model_zip, safe_model_name


class PackageModelTests(unittest.TestCase):
    def test_safe_model_name(self):
        self.assertEqual(safe_model_name("../../My Voice"), "My-Voice")
        self.assertEqual(safe_model_name("///"), "TrueVoice-Model")

    def test_creates_expected_zip_contents(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            checkpoint = root / "trained.pth"
            index = root / "trained.index"
            checkpoint.write_bytes(b"checkpoint-data")
            index.write_bytes(b"index-data")

            archive = create_model_zip(checkpoint, index, "My Voice", root / "out")

            self.assertEqual(archive.name, "My-Voice.zip")
            with zipfile.ZipFile(archive) as bundle:
                self.assertEqual(set(bundle.namelist()), {"model.pth", "model.index", "README.txt"})
                self.assertEqual(bundle.read("model.pth"), b"checkpoint-data")
                self.assertEqual(bundle.read("model.index"), b"index-data")
                self.assertIn("speaker's explicit permission", bundle.read("README.txt").decode())

    def test_rejects_empty_checkpoint(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            checkpoint = root / "empty.pth"
            index = root / "model.index"
            checkpoint.touch()
            index.write_bytes(b"index")
            with self.assertRaises(ValueError):
                create_model_zip(checkpoint, index, "Test", root / "out")


if __name__ == "__main__":
    unittest.main()
