import traceback
import base64
import cv2
import numpy as np
import sys
from app import app, get_models

try:
    print("Loading models...")
    d, o = get_models()
    print("Models loaded. Decoding image...")
    # 1x1 image
    img = b'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    img_bytes = base64.b64decode(img)
    nparr = np.frombuffer(img_bytes, np.uint8)
    frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    print("Frame shape:", frame.shape)
    print("Running detection...")
    result = d(frame, size=640)
    print("Detection finished!")
except Exception as e:
    print("ERROR CAUGHT:")
    traceback.print_exc()
