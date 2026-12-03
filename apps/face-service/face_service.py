# Face service — microservice nhận diện khuôn mặt (InsightFace ArcFace, CPU).
# Stateless: nhận ảnh JPEG/PNG (base64) -> trả embedding 512-d đã L2-normalize.
# Matching, DB, nghiệp vụ vẫn ở API Node (apps/api).
#
# Chạy: python apps/face-service/face_service.py  (bind 127.0.0.1:4010)

import base64
import os
import threading
import time
import sys

import numpy as np
from flask import Flask, jsonify, request

# Windows console (cp1252) không in được tiếng Việt trong print -> ép UTF-8
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

HOST = "127.0.0.1"
PORT = int(os.environ.get("FACE_SERVICE_PORT", "4010"))
DET_SIZE = (480, 480)
MAX_INPUT_SIDE = 480  # giữ ảnh <= det_size -> inference nhanh, khớp cấu hình repo tham khảo

app = Flask("danguy-face-service")

_APP = None  # FaceAnalysis hoặc False (nạp thất bại)
_LOCK = threading.Lock()
_READY = False
_LOAD_ERROR = ""


def _get_app():
    """Nạp InsightFace một lần (lock chống nhiều thread nạp song song)."""
    global _APP, _READY, _LOAD_ERROR
    with _LOCK:
        if _APP is not None:
            return _APP
        try:
            from insightface.app import FaceAnalysis
            t0 = time.time()
            analysis = FaceAnalysis(name="buffalo_l", providers=["CPUExecutionProvider"])
            analysis.prepare(ctx_id=0, det_size=DET_SIZE)
            # Warmup: 1 inference dummy để ONNX allocate buffer, request thật chỉ ~0.3s
            dummy = np.full((DET_SIZE[0], DET_SIZE[1], 3), 127, dtype=np.uint8)
            try:
                analysis.get(dummy)
            except Exception:
                pass
            _APP = analysis
            print(f"[face-service] InsightFace buffalo_l ready in {time.time() - t0:.1f}s")
        except Exception as e:  # không im lặng: /health báo ready=false kèm lỗi
            _LOAD_ERROR = str(e)
            _APP = False
            print(f"[face-service] InsightFace FAILED: {e}")
        _READY = _APP is not False
        return _APP


def _decode_image(payload):
    """Payload: {image: 'data:image/jpeg;base64,...'} hoặc base64 trần -> BGR ndarray."""
    if not payload or not isinstance(payload, str):
        return None
    raw = payload.split(",", 1)[1] if payload.startswith("data:") else payload
    try:
        data = base64.b64decode(raw, validate=False)
    except Exception:
        return None
    import cv2

    buf = np.frombuffer(data, dtype=np.uint8)
    img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    if img is None:
        return None
    h, w = img.shape[:2]
    if max(h, w) > MAX_INPUT_SIDE:
        scale = MAX_INPUT_SIDE / float(max(h, w))
        img = cv2.resize(img, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
    return img


def _extract(img):
    """Trả (embedding 512-d L2-normalized, det_score). None nếu không có mặt."""
    from insightface.utils import face_align

    faces = _get_app().get(img)
    if len(faces) == 0:
        return None
    best = max(faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]))
    emb = best.normed_embedding
    if emb is None:
        # fallback: căn chỉnh + recognition model như repo tham khảo
        aligned = face_align.norm_crop(img, landmark=best.kps, image_size=112)
        rec = _get_app().models.get("recognition")
        if rec is None:
            return None
        emb = rec.get_feat(aligned).flatten()
        n = float(np.linalg.norm(emb))
        if n > 0:
            emb = emb / n
    return emb, float(best.det_score)


@app.get("/health")
def health():
    model = _get_app()
    return jsonify(ok=True, model="buffalo_l", ready=_READY, error=_LOAD_ERROR if _APP is False else None)


def _significant_faces(faces, img):
    """Lọc danh sách mặt 'đáng kể' để đếm người thật.

    Detector buffalo_l ở độ phân giải thấp thường phát:
      - 2 bounding box chồng nhau cho CÙNG một khuôn mặt (NMS không gộp hết)
      - các 'mặt' rất nhỏ trong nền (ảnh poster, người ngồi xa)
    -> Chỉ đếm những mặt có diện tích >= 40% diện tích mặt lớn nhất
       và det_score >= 0.30 (mặt thật luôn chiếm phần lớn khung hình
       vì UI dẫn hướng đưa mặt vào ô quét).
    """
    if len(faces) <= 1:
        return list(faces)
    areas = [(f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]) for f in faces]
    max_area = max(areas)
    if max_area <= 0:
        return list(faces)
    significant = [
        f for f, a in zip(faces, areas)
        if f.det_score >= 0.30 and a >= 0.40 * max_area
    ]
    return significant or list(faces)


@app.post("/embed")
def embed():
    body = request.get_json(silent=True) or {}
    img = _decode_image(body.get("image"))
    if img is None:
        return jsonify(error="BAD_IMAGE", message="Ảnh không hợp lệ (cần JPEG/PNG base64)."), 400
    if not _get_app():
        return jsonify(error="SERVICE_NOT_READY", message=f"Chưa nạp được model: {_LOAD_ERROR}"), 503
    try:
        faces = _get_app().get(img)
    except Exception as e:
        print(f"[face-service] inference error: {e}")
        return jsonify(error="INFERENCE_FAILED", message=str(e)), 500
    if len(faces) == 0:
        return jsonify(error="NO_FACE", message="Không phát hiện khuôn mặt trong khung hình."), 422
    significant = _significant_faces(faces, img)
    if len(faces) > 1:
        # Log mọi ca "nhiều hộp" để chẩn đoán (phản chiếu / hộp chồng / người thật).
        # flush=True: log chạy bằng `python face_service.py` (không qua pipe) sẽ
        # được buffer, flush giúp ghi ra file ngay khi dùng start-app.ps1.
        areas_all = [round((f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1])) for f in faces]
        scores_all = [round(f.det_score, 2) for f in faces]
        if len(significant) > 1:
            print(f"[face-service] BLOCKED TOO_MANY_FACES: {len(faces)} boxes, "
                  f"{len(significant)} significant | scores={scores_all} areas={areas_all}", flush=True)
            return jsonify(error="TOO_MANY_FACES", message="Thấy nhiều người trong khung. Hãy đưa một người vào ô quét."), 422
        print(f"[face-service] lenient: {len(faces)} boxes -> 1 significant, "
              f"scores={scores_all} areas={areas_all} (lấy mặt chính, bỏ mặt nền)", flush=True)
    result = _extract(img)
    if result is None:
        return jsonify(error="NO_FACE", message="Không trích được đặc trưng khuôn mặt."), 422
    emb, det_score = result
    return jsonify(embedding=emb.tolist(), detScore=round(det_score, 3))


if __name__ == "__main__":
    print(f"[face-service] starting on {HOST}:{PORT} (lần đầu có thể tải model buffalo_l ~30MB)...")
    app.run(host=HOST, port=PORT, threaded=True)
