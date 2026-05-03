from pathlib import Path
from typing import Optional

import numpy as np

LOCAL_MODEL_DIR = Path(__file__).parent.parent.parent / "models"


COCO_LEFT_WRIST = 9
COCO_RIGHT_WRIST = 10
KEYPOINT_CONF_THRESHOLD = 0.3

COCO_SKELETON = [
    (0, 1), (0, 2), (1, 3), (2, 4),
    (5, 6), (5, 7), (7, 9), (6, 8), (8, 10),
    (5, 11), (6, 12), (11, 12),
    (11, 13), (13, 15), (12, 14), (14, 16),
]


def _iou(boxA, boxB) -> float:
    xA = max(boxA[0], boxB[0])
    yA = max(boxA[1], boxB[1])
    xB = min(boxA[2], boxB[2])
    yB = min(boxA[3], boxB[3])
    interW = max(0, xB - xA)
    interH = max(0, yB - yA)
    interArea = interW * interH
    if interArea == 0:
        return 0.0
    areaA = (boxA[2] - boxA[0]) * (boxA[3] - boxA[1])
    areaB = (boxB[2] - boxB[0]) * (boxB[3] - boxB[1])
    return interArea / float(areaA + areaB - interArea)


class PoseService:
    def __init__(self):
        self._model = None
        self._next_track_id = 1
        self._tracks: dict[int, list[float]] = {}

    def load(self):
        import torch
        from ultralytics import YOLO

        # PyTorch >= 2.6 changed weights_only default to True, which blocks
        # ultralytics custom classes. Patch torch.load to keep weights_only=False
        # unless the caller explicitly sets it.
        _orig_load = torch.load
        def _patched_load(*args, **kwargs):
            kwargs.setdefault("weights_only", False)
            return _orig_load(*args, **kwargs)
        torch.load = _patched_load

        local_path = LOCAL_MODEL_DIR / "yolov8n-pose.pt"
        model_path = str(local_path) if local_path.exists() else "yolov8n-pose.pt"
        try:
            self._model = YOLO(model_path)
            print(f"[PoseService] YOLOv8n-pose loaded from {model_path}")
        except Exception as exc:
            raise RuntimeError(
                f"Cannot load YOLOv8n-pose: {exc}. "
                "Download yolov8n-pose.pt manually from https://github.com/ultralytics/assets/releases "
                f"and place it in {LOCAL_MODEL_DIR}"
            ) from exc
        finally:
            torch.load = _orig_load

    def _assign_track_ids(self, detections: list[dict]) -> list[dict]:
        if not self._tracks:
            for det in detections:
                det["track_id"] = self._next_track_id
                self._tracks[self._next_track_id] = det["bbox"]
                self._next_track_id += 1
            return detections

        new_tracks: dict[int, list[float]] = {}
        assigned_ids: set[int] = set()

        for det in detections:
            best_id = None
            best_iou = 0.3
            for tid, prev_box in self._tracks.items():
                if tid in assigned_ids:
                    continue
                score = _iou(det["bbox"], prev_box)
                if score > best_iou:
                    best_iou = score
                    best_id = tid
            if best_id is None:
                best_id = self._next_track_id
                self._next_track_id += 1
            det["track_id"] = best_id
            new_tracks[best_id] = det["bbox"]
            assigned_ids.add(best_id)

        self._tracks = new_tracks
        return detections

    def detect_poses(self, frame_bgr: np.ndarray) -> list[dict]:
        if self._model is None:
            self.load()

        h, w = frame_bgr.shape[:2]
        results = self._model(frame_bgr, verbose=False)

        detections = []
        for r in results:
            if r.keypoints is None or r.boxes is None:
                continue
            for i in range(len(r.boxes)):
                box = r.boxes[i].xyxy[0].cpu().numpy().tolist()
                kps = r.keypoints[i].data[0].cpu().numpy()

                lw = kps[COCO_LEFT_WRIST]
                rw = kps[COCO_RIGHT_WRIST]

                lw_conf = float(lw[2]) if lw.shape[0] > 2 else 1.0
                rw_conf = float(rw[2]) if rw.shape[0] > 2 else 1.0

                lw_x = float(lw[0]) / w if lw_conf >= KEYPOINT_CONF_THRESHOLD else None
                lw_y = float(lw[1]) / h if lw_conf >= KEYPOINT_CONF_THRESHOLD else None
                rw_x = float(rw[0]) / w if rw_conf >= KEYPOINT_CONF_THRESHOLD else None
                rw_y = float(rw[1]) / h if rw_conf >= KEYPOINT_CONF_THRESHOLD else None

                detections.append({
                    "track_id": -1,
                    "bbox": box,
                    "left_wrist": {"x": lw_x, "y": lw_y, "conf": lw_conf, "px": float(lw[0]), "py": float(lw[1])},
                    "right_wrist": {"x": rw_x, "y": rw_y, "conf": rw_conf, "px": float(rw[0]), "py": float(rw[1])},
                    "keypoints_raw": kps.tolist(),
                    "frame_w": w,
                    "frame_h": h,
                })

        return self._assign_track_ids(detections)

    def reset(self):
        self._tracks.clear()
        self._next_track_id = 1
