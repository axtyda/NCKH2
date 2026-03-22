import unittest
from unittest.mock import patch

import numpy as np

import app


class DummyValues:
    def __init__(self, rows):
        self._rows = rows

    def tolist(self):
        return list(self._rows)


class DummyFrame:
    def __init__(self, rows):
        self.values = DummyValues(rows)


class DummyPandasResult:
    def __init__(self, rows):
        self.xyxy = [DummyFrame(rows)]


class DummyDetectorResult:
    def __init__(self, rows):
        self._rows = rows

    def pandas(self):
        return DummyPandasResult(self._rows)


class DummyDetector:
    def __init__(self, rows):
        self.rows = rows

    def __call__(self, frame, size=960):
        return DummyDetectorResult(self.rows)


class AlprHelperTests(unittest.TestCase):
    def test_resolve_model_variant_accepts_known_values(self):
        self.assertEqual(app.resolve_model_variant("nano"), "nano")
        self.assertEqual(app.resolve_model_variant("FULL"), "full")

    def test_resolve_model_variant_rejects_unknown_value(self):
        with self.assertRaises(ValueError):
            app.resolve_model_variant("xl")

    def test_normalize_plate_text_accepts_compact_vn_plate(self):
        self.assertEqual(app.normalize_plate_text("51a12345"), "51A-12345")
        self.assertEqual(app.normalize_plate_text("29ld12345"), "29LD-12345")

    def test_normalize_plate_text_repairs_common_ocr_confusions(self):
        self.assertEqual(app.normalize_plate_text("51A12S45"), "51A-12545")
        self.assertEqual(app.normalize_plate_text("51012345"), "51D-12345")

    def test_detect_plate_candidates_deduplicates_and_prefers_best_confidence(self):
        frame = np.full((400, 600, 3), 255, dtype=np.uint8)
        detector = DummyDetector(
            [
                [100, 100, 280, 180, 0.61, 0, "plate"],
                [95, 95, 285, 185, 0.88, 0, "plate"],
            ]
        )

        with patch("app.read_plate_candidates", return_value=["51A-12345"]):
            results = app.detect_plate_candidates(frame, detector, object())

        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["plate"], "51A-12345")
        self.assertAlmostEqual(results[0]["confidence"], 0.88)
        self.assertEqual(len(results[0]["bbox"]), 4)

    def test_read_plate_candidates_returns_fast_path_result_without_exhaustive_fallback(self):
        crop = np.full((80, 220, 3), 255, dtype=np.uint8)
        with patch("app.create_crop_variants", return_value=[crop, crop, crop, crop, crop]), \
             patch("app.try_read_and_normalize_plate", side_effect=["51A-12345", None, None, None, None]) as mocked_read:
            results = app.read_plate_candidates(object(), crop)

        self.assertEqual(results, ["51A-12345"])
        self.assertEqual(mocked_read.call_count, 5)

    def test_detect_plate_candidates_encodes_crop_only_for_top_result(self):
        frame = np.full((400, 600, 3), 255, dtype=np.uint8)
        detector = DummyDetector(
            [
                [90, 95, 285, 185, 0.88, 0, "plate"],
                [300, 100, 470, 180, 0.79, 0, "plate"],
            ]
        )

        with patch("app.read_plate_candidates", side_effect=[["51A-12345"], ["30F-67890"]]):
            results = app.detect_plate_candidates(frame, detector, object())

        self.assertEqual(len(results), 2)
        self.assertTrue(results[0]["crop_image"].startswith("data:image/jpeg;base64,"))
        self.assertIsNone(results[1]["crop_image"])


if __name__ == "__main__":
    unittest.main()
