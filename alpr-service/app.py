"""
ALPR (Automatic License Plate Recognition) Service
FastAPI server that wraps the YOLOv5-based Vietnamese license plate detection & OCR.
"""

import os
import sys
import base64
import time
import re
from contextlib import asynccontextmanager

import cv2
import numpy as np
import torch
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional

# Add the current directory to path so function/* is importable
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import function.utils_rotate as utils_rotate
import function.helper as helper

# ---------------------------------------------------------------------------
# PyTorch 2.6+ compatibility patch for YOLOv5 models
# ---------------------------------------------------------------------------
_original_load = torch.load
def _patched_load(*args, **kwargs):
    kwargs['weights_only'] = False
    return _original_load(*args, **kwargs)
torch.load = _patched_load

# ---------------------------------------------------------------------------
# FastAPI lifespan (replaces deprecated on_event)
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(application: FastAPI):
    """Pre-load models at startup for faster first request."""
    try:
        get_models(DEFAULT_MODEL_VARIANT)
    except Exception as e:
        print(f"Warning: Could not pre-load models: {e}")
    yield


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------
app = FastAPI(title="ALPR Service", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Model loading (lazy singleton)
# ---------------------------------------------------------------------------
_models = {}
MODEL_VARIANTS = {
    "nano": {
        "detect": "LP_detector_nano_61.pt",
        "ocr": "LP_ocr_nano_62.pt",
    },
    "full": {
        "detect": "LP_detector.pt",
        "ocr": "LP_ocr.pt",
    },
}
DEFAULT_MODEL_VARIANT = "nano"
DETECTION_SIZE = 960
FRAME_VARIANT_RATIOS = (1.0, 0.82, 0.66)
MAX_DETECTIONS_PER_VARIANT = 6
MIN_CROP_EDGE = 20
VN_PLATE_COMPACT_RE = re.compile(r"^\d{2}[A-Z]{1,2}\d{4,5}$")
FAST_OCR_ATTEMPTS = (
    (0, None),
    (1, None),
    (0, (0, 0)),
    (1, (1, 0)),
    (2, None),
)
EXHAUSTIVE_DESKEW_ATTEMPTS = (
    (0, 0),
    (0, 1),
    (1, 0),
    (1, 1),
)


def resolve_model_variant(model_variant: Optional[str]) -> str:
    normalized = str(model_variant or DEFAULT_MODEL_VARIANT).strip().lower()
    if normalized not in MODEL_VARIANTS:
        allowed = ", ".join(sorted(MODEL_VARIANTS))
        raise ValueError(f"Unsupported model variant '{model_variant}'. Use one of: {allowed}")
    return normalized


def get_models(model_variant: str = DEFAULT_MODEL_VARIANT):
    """Load YOLOv5 models once and cache."""
    variant = resolve_model_variant(model_variant)
    detect_key = f"{variant}_lp_detect"
    ocr_key = f"{variant}_lp_ocr"

    if detect_key not in _models:
        base_dir = os.path.dirname(os.path.abspath(__file__))
        yolov5_path = os.path.join(base_dir, "yolov5")

        if not os.path.isdir(yolov5_path):
            raise RuntimeError(
                f"YOLOv5 folder not found at {yolov5_path}. "
                "Please run setup to download YOLOv5."
            )

        variant_paths = MODEL_VARIANTS[variant]
        detect_model_path = os.path.join(base_dir, "model", variant_paths["detect"])
        ocr_model_path = os.path.join(base_dir, "model", variant_paths["ocr"])

        print(f"Loading {variant} LP detection model from {detect_model_path} ...")
        _models[detect_key] = torch.hub.load(
            yolov5_path,
            "custom",
            path=detect_model_path,
            force_reload=False,
            source="local",
        )
        _models[detect_key].conf = 0.20
        _models[detect_key].iou = 0.45
        _models[detect_key].agnostic = True

        print(f"Loading {variant} LP OCR model from {ocr_model_path} ...")
        _models[ocr_key] = torch.hub.load(
            yolov5_path,
            "custom",
            path=ocr_model_path,
            force_reload=False,
            source="local",
        )
        _models[ocr_key].conf = 0.60
        print(f"{variant} models loaded successfully!")

    return _models[detect_key], _models[ocr_key]


# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------
class DetectRequest(BaseModel):
    image: str  # base64-encoded image (JPEG/PNG)
    model: str = DEFAULT_MODEL_VARIANT
    include_crop_image: bool = True


class PlateResult(BaseModel):
    plate: str
    confidence: float
    bbox: list  # [x1, y1, x2, y2]
    crop_image: Optional[str] = None  # base64-encoded cropped plate image


class DetectResponse(BaseModel):
    plates: List[PlateResult]
    processing_time_ms: float
    model: str


def resize_if_needed(frame: np.ndarray, max_edge: int = 1600) -> np.ndarray:
    height, width = frame.shape[:2]
    longest_edge = max(height, width)
    if longest_edge <= max_edge:
        return frame

    scale = max_edge / float(longest_edge)
    new_size = (max(1, int(width * scale)), max(1, int(height * scale)))
    return cv2.resize(frame, new_size, interpolation=cv2.INTER_AREA)


def generate_frame_variants(frame: np.ndarray):
    height, width = frame.shape[:2]
    for ratio in FRAME_VARIANT_RATIOS:
        crop_width = width if ratio >= 0.999 else max(1, int(width * ratio))
        crop_height = height if ratio >= 0.999 else max(1, int(height * ratio))
        offset_x = max(0, (width - crop_width) // 2)
        offset_y = max(0, (height - crop_height) // 2)
        cropped = frame[offset_y:offset_y + crop_height, offset_x:offset_x + crop_width]
        yield {
            "frame": cropped,
            "offset_x": offset_x,
            "offset_y": offset_y,
            "label": f"center_crop_{ratio:.2f}",
        }


def expand_bbox(x1: int, y1: int, x2: int, y2: int, width: int, height: int, padding_ratio: float = 0.14):
    box_width = max(1, x2 - x1)
    box_height = max(1, y2 - y1)
    pad_x = max(2, int(box_width * padding_ratio))
    pad_y = max(2, int(box_height * padding_ratio))

    return (
        max(0, x1 - pad_x),
        max(0, y1 - pad_y),
        min(width, x2 + pad_x),
        min(height, y2 + pad_y),
    )


def upscale_crop(crop: np.ndarray, min_width: int = 240) -> np.ndarray:
    height, width = crop.shape[:2]
    if min(height, width) <= 0:
        return crop
    if width >= min_width:
        return crop

    scale = min_width / float(width)
    new_size = (max(1, int(width * scale)), max(1, int(height * scale)))
    return cv2.resize(crop, new_size, interpolation=cv2.INTER_CUBIC)


def create_crop_variants(crop: np.ndarray):
    base = upscale_crop(crop)
    gray = cv2.cvtColor(base, cv2.COLOR_BGR2GRAY)
    threshold = cv2.adaptiveThreshold(
        gray,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31,
        7,
    )
    denoised = cv2.bilateralFilter(base, 7, 35, 35)

    return [
        base,
        utils_rotate.changeContrast(base),
        denoised,
        cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR),
        cv2.cvtColor(threshold, cv2.COLOR_GRAY2BGR),
    ]


def try_read_and_normalize_plate(yolo_license_plate, variant_img: np.ndarray, deskew_options=None) -> Optional[str]:
    if deskew_options is not None:
        variant_img = utils_rotate.deskew(variant_img, deskew_options[0], deskew_options[1])
    lp_text = helper.read_plate(yolo_license_plate, variant_img)
    return normalize_plate_text(lp_text)


def normalize_plate_text(raw_plate: str) -> Optional[str]:
    if not raw_plate:
        return None

    compact = re.sub(r"[^A-Za-z0-9]", "", raw_plate).upper()
    if len(compact) < 7 or len(compact) > 9:
        return None
    if len(compact) < 4:
        return None

    province = compact[:2]
    if not province.isdigit():
        return None

    for suffix_len in (5, 4):
        if len(compact) <= 2 + suffix_len:
            continue

        series = compact[2:-suffix_len]
        if len(series) < 1 or len(series) > 2:
            continue

        normalized_series = []
        valid_series = True
        for ch in series:
            if ch.isdigit():
                mapped = {"0": "D", "1": "I", "2": "Z", "5": "S", "8": "B"}.get(ch)
                if not mapped:
                    valid_series = False
                    break
                normalized_series.append(mapped)
            elif ch.isalpha():
                normalized_series.append(ch)
            else:
                valid_series = False
                break

        if not valid_series:
            continue

        serial = list(compact[-suffix_len:])
        valid_serial = True
        for idx, ch in enumerate(serial):
            if ch.isalpha():
                mapped = {"O": "0", "Q": "0", "D": "0", "I": "1", "L": "1", "Z": "2", "S": "5", "B": "8"}.get(ch)
                if not mapped:
                    valid_serial = False
                    break
                serial[idx] = mapped
            elif not ch.isdigit():
                valid_serial = False
                break

        if not valid_serial:
            continue

        normalized = f"{province}{''.join(normalized_series)}-{''.join(serial)}"
        if VN_PLATE_COMPACT_RE.match(normalized.replace("-", "")):
            return normalized

    return None


def looks_like_vn_plate(plate: str) -> bool:
    return bool(plate and VN_PLATE_COMPACT_RE.match(plate.replace("-", "")))


def score_plate_candidate(normalized_plate: str, det_conf: float, crop_shape) -> float:
    height, width = crop_shape[:2]
    area_score = min(1.0, (height * width) / 160000.0)
    format_bonus = 0.25 if looks_like_vn_plate(normalized_plate) else 0.0
    return float(det_conf) + format_bonus + area_score * 0.1


def encode_crop_image(crop_img: np.ndarray) -> Optional[str]:
    if crop_img is None or crop_img.size == 0:
        return None

    success, buffer = cv2.imencode(".jpg", crop_img)
    if not success:
        return None

    crop_b64 = base64.b64encode(buffer).decode("utf-8")
    return f"data:image/jpeg;base64,{crop_b64}"


def read_plate_candidates(yolo_license_plate, crop_img: np.ndarray):
    candidates = []
    seen = set()
    crop_variants = create_crop_variants(crop_img)

    # Fast path: try a handful of cheap OCR passes before falling back to the exhaustive sweep.
    for variant_index, deskew_options in FAST_OCR_ATTEMPTS:
        if variant_index >= len(crop_variants):
            continue
        normalized = try_read_and_normalize_plate(
            yolo_license_plate,
            crop_variants[variant_index],
            deskew_options=deskew_options,
        )
        if normalized and normalized not in seen:
            seen.add(normalized)
            candidates.append(normalized)

    if candidates:
        return candidates

    for variant in crop_variants:
        for change_contrast, center_threshold in EXHAUSTIVE_DESKEW_ATTEMPTS:
            normalized = try_read_and_normalize_plate(
                yolo_license_plate,
                variant,
                deskew_options=(change_contrast, center_threshold),
            )
            if normalized and normalized not in seen:
                seen.add(normalized)
                candidates.append(normalized)

    return candidates


def detect_plate_candidates(frame: np.ndarray, yolo_lp_detect, yolo_license_plate, include_crop_image: bool = True):
    frame_height, frame_width = frame.shape[:2]
    best_by_plate = {}

    for variant in generate_frame_variants(frame):
        plates_result = yolo_lp_detect(variant["frame"], size=DETECTION_SIZE)
        list_plates = sorted(
            plates_result.pandas().xyxy[0].values.tolist(),
            key=lambda plate: float(plate[4]),
            reverse=True,
        )

        if not list_plates:
            continue

        for plate in list_plates[:MAX_DETECTIONS_PER_VARIANT]:
            raw_x1, raw_y1, raw_x2, raw_y2 = map(int, plate[:4])
            det_conf = float(plate[4])

            local_width = variant["frame"].shape[1]
            local_height = variant["frame"].shape[0]
            x1, y1, x2, y2 = expand_bbox(raw_x1, raw_y1, raw_x2, raw_y2, local_width, local_height)

            original_x1 = x1 + variant["offset_x"]
            original_y1 = y1 + variant["offset_y"]
            original_x2 = x2 + variant["offset_x"]
            original_y2 = y2 + variant["offset_y"]

            original_x1 = max(0, min(original_x1, frame_width))
            original_y1 = max(0, min(original_y1, frame_height))
            original_x2 = max(0, min(original_x2, frame_width))
            original_y2 = max(0, min(original_y2, frame_height))

            crop_img = frame[original_y1:original_y2, original_x1:original_x2]
            if crop_img.size == 0 or min(crop_img.shape[:2]) < MIN_CROP_EDGE:
                continue

            for normalized_plate in read_plate_candidates(yolo_license_plate, crop_img):
                score = score_plate_candidate(normalized_plate, det_conf, crop_img.shape)
                existing = best_by_plate.get(normalized_plate)
                if existing and existing["score"] >= score:
                    continue

                best_by_plate[normalized_plate] = {
                    "plate": normalized_plate,
                    "confidence": det_conf,
                    "bbox": [original_x1, original_y1, original_x2, original_y2],
                    "_crop_img": crop_img.copy(),
                    "score": score,
                }

    ordered = sorted(best_by_plate.values(), key=lambda item: (item["score"], item["confidence"]), reverse=True)
    for idx, item in enumerate(ordered):
        crop_img = item.pop("_crop_img", None)
        item["crop_image"] = encode_crop_image(crop_img) if include_crop_image and idx == 0 else None
    return ordered


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@app.get("/health")
async def health():
    return {"status": "ok", "service": "alpr"}


@app.post("/detect", response_model=DetectResponse)
async def detect_plate(req: DetectRequest):
    """
    Detect and read license plates from a base64-encoded image.
    Returns list of detected plates with their text, confidence, bounding box,
    and cropped plate image.
    """
    start_time = time.time()
    try:
        model_variant = resolve_model_variant(req.model)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    try:
        yolo_lp_detect, yolo_license_plate = get_models(model_variant)
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))

    # Decode base64 image
    try:
        # Handle data URL prefix (e.g. "data:image/jpeg;base64,...")
        image_data = req.image
        if "," in image_data:
            image_data = image_data.split(",", 1)[1]

        img_bytes = base64.b64decode(image_data)
        nparr = np.frombuffer(img_bytes, np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

        if frame is None:
            raise ValueError("Could not decode image")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image data: {str(e)}")

    frame = resize_if_needed(frame)
    candidates = detect_plate_candidates(
        frame,
        yolo_lp_detect,
        yolo_license_plate,
        include_crop_image=req.include_crop_image,
    )
    results = [
        PlateResult(
            plate=item["plate"],
            confidence=item["confidence"],
            bbox=item["bbox"],
            crop_image=item["crop_image"],
        )
        for item in candidates
    ]

    processing_time = (time.time() - start_time) * 1000

    return DetectResponse(
        plates=results,
        processing_time_ms=round(processing_time, 2),
        model=model_variant,
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=False)
