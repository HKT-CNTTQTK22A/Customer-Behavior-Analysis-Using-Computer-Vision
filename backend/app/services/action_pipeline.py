import json
import traceback
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Optional

import cv2
import numpy as np

from app.services.feature_extractor import FeatureExtractor
from app.services.model_service import model_service
from app.services.pose_service import PoseService

STORAGE_RESULTS = Path(__file__).parent.parent.parent / "storage" / "results"
WINDOW_SIZE = 15
CONFIDENCE_THRESHOLD = 0.5
OTHER_UNKNOWN_CLASS_ID = 5


def _log_entry(level: str, message: str) -> dict:
    return {"timestamp": datetime.now(timezone.utc).isoformat(), "level": level, "message": message}


def _point_in_roi(x: float, y: float, roi: dict) -> bool:
    return (roi["x"] <= x <= roi["x"] + roi["w"]) and (roi["y"] <= y <= roi["y"] + roi["h"])


class ActionPipeline:
    def __init__(self, video_id: str, run_id: str, roi_list: list[dict], process_every_n: int = 2):
        self.video_id = video_id
        self.run_id = run_id
        self.roi_list = roi_list
        self.process_every_n = max(1, process_every_n)
        self.result_dir = STORAGE_RESULTS / run_id
        self.result_dir.mkdir(parents=True, exist_ok=True)
        self.logs: list[dict] = []
        self.tracks_per_frame: dict[int, list[dict]] = {}

    def _log(self, message: str, level: str = "INFO"):
        entry = _log_entry(level, message)
        self.logs.append(entry)
        self._flush_logs()
        print(f"[Pipeline:{self.run_id}] [{level}] {message}")

    def _flush_logs(self):
        with open(self.result_dir / "run_logs.json", "w") as f:
            json.dump(self.logs, f, indent=2)

    def _update_meta(self, status: str, progress: float, current_frame: int, total_frames: int,
                     fps_proc: float = 0.0, message: str = "", error: str = ""):
        meta = {
            "run_id": self.run_id,
            "video_id": self.video_id,
            "status": status,
            "progress": round(progress, 3),
            "current_frame": current_frame,
            "total_frames": total_frames,
            "fps_processing": round(fps_proc, 2),
            "message": message,
            "error": error,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        with open(self.result_dir / "run_meta.json", "w") as f:
            json.dump(meta, f, indent=2)

    def _get_roi_for_point(self, x: Optional[float], y: Optional[float]) -> Optional[str]:
        if x is None or y is None:
            return None
        for roi in self.roi_list:
            if _point_in_roi(x, y, roi):
                return roi.get("name", roi.get("roi_id", "Unknown Zone"))
        return None

    def process_video(self, video_path: str, progress_callback: Optional[Callable] = None):
        import time as _time
        try:
            self._update_meta("running", 0.0, 0, 0, message="Loading video")
            self._log("Loading video")

            cap = cv2.VideoCapture(video_path)
            if not cap.isOpened():
                raise RuntimeError(f"Cannot open video: {video_path}")

            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
            frame_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            frame_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            self._log(f"Video: {total_frames} frames, {fps:.1f} fps, {frame_w}x{frame_h}")
            self._update_meta("running", 0.01, 0, total_frames, message="Loading YOLOv8-pose")

            pose_svc = PoseService()
            pose_svc.load()
            self._log("YOLOv8-pose loaded")

            extractor = FeatureExtractor()
            raw_predictions: dict[int, list] = {}
            events: list[dict] = []
            frame_idx = 0
            t_start = _time.time()

            self._log("Extracting skeleton and classifying actions")
            self._update_meta("running", 0.05, 0, total_frames, message="Extracting skeleton")

            while True:
                ret, frame = cap.read()
                if not ret:
                    break

                if frame_idx % self.process_every_n == 0:
                    detections = pose_svc.detect_poses(frame)
                    self.tracks_per_frame[frame_idx] = detections

                    for det in detections:
                        tid = det["track_id"]
                        lw = det["left_wrist"]
                        rw = det["right_wrist"]

                        if lw["x"] is None or rw["x"] is None:
                            continue

                        features = extractor.extract(tid, lw["x"], lw["y"], rw["x"], rw["y"])
                        pred = model_service.predict(features)

                        if tid not in raw_predictions:
                            raw_predictions[tid] = []
                        raw_predictions[tid].append({
                            "frame": frame_idx,
                            "class_id": pred["class_id"],
                            "label": pred["label"],
                            "confidence": pred["confidence"],
                            "lw_x": lw["x"],
                            "lw_y": lw["y"],
                            "rw_x": rw["x"],
                            "rw_y": rw["y"],
                        })

                    elapsed = _time.time() - t_start
                    fps_proc = frame_idx / elapsed if elapsed > 0 else 0
                    progress = frame_idx / total_frames if total_frames > 0 else 0
                    self._update_meta("running", progress, frame_idx, total_frames,
                                      fps_proc=fps_proc, message="Running classifier")

                frame_idx += 1

            cap.release()
            self._log(f"Processing done — {frame_idx} frames, {len(raw_predictions)} tracks")
            self._update_meta("running", 0.9, frame_idx, total_frames, message="Generating events")

            events = self._build_events(raw_predictions, fps)
            self._log(f"Generated {len(events)} events")

            events_path = self.result_dir / "events.json"
            with open(events_path, "w") as f:
                json.dump(events, f, indent=2)

            tracks_path = self.result_dir / "tracks_per_frame.json"
            serializable_tracks = {str(k): v for k, v in self.tracks_per_frame.items()}
            with open(tracks_path, "w") as f:
                json.dump(serializable_tracks, f)

            meta_extra = {
                "total_tracks": len(raw_predictions),
                "total_events": len(events),
                "fps": fps,
                "frame_w": frame_w,
                "frame_h": frame_h,
                "roi_list": self.roi_list,
                "video_path": video_path,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            with open(self.result_dir / "run_extra.json", "w") as f:
                json.dump(meta_extra, f, indent=2)

            self._update_meta("running", 0.92, frame_idx, total_frames, message="Rendering annotated video")
            self._log("Rendering annotated video")

            try:
                from app.services.video_renderer import render_annotated_video
                out_path = str(self.result_dir / "annotated_video.mp4")
                render_annotated_video(
                    video_path=video_path,
                    events=events,
                    tracks_per_frame=self.tracks_per_frame,
                    rois=self.roi_list,
                    output_path=out_path,
                    process_every_n=self.process_every_n,
                )
                self._log("Annotated video saved")
            except Exception as e:
                self._log(f"Video render warning: {e}", "WARN")

            self._update_meta("completed", 1.0, frame_idx, total_frames, message="Completed")
            self._log("Analysis completed")

        except Exception as e:
            tb = traceback.format_exc()
            self._log(f"Pipeline error: {e}", "ERROR")
            self._update_meta("failed", 0.0, 0, 0, error=tb, message=str(e))

    def _build_events(self, raw_predictions: dict, fps: float) -> list[dict]:
        events = []
        for tid, preds_deque in raw_predictions.items():
            preds = list(preds_deque)
            if not preds:
                continue
            preds.sort(key=lambda x: x["frame"])

            smoothed = self._smooth_labels(preds)

            i = 0
            while i < len(smoothed):
                p = smoothed[i]
                if p["class_id"] == OTHER_UNKNOWN_CLASS_ID:
                    i += 1
                    continue
                j = i
                while j < len(smoothed) and smoothed[j]["label"] == p["label"] and smoothed[j]["class_id"] != OTHER_UNKNOWN_CLASS_ID:
                    j += 1

                segment = smoothed[i:j]
                avg_conf = float(np.mean([s["confidence"] for s in segment]))
                if avg_conf < CONFIDENCE_THRESHOLD:
                    i = j
                    continue

                frame_start = segment[0]["frame"]
                frame_end = segment[-1]["frame"]
                start_time = round(frame_start / fps, 3)
                end_time = round(frame_end / fps, 3)
                duration = round(end_time - start_time, 3)

                lw_x = segment[len(segment) // 2].get("lw_x")
                lw_y = segment[len(segment) // 2].get("lw_y")
                roi_name = self._get_roi_for_point(lw_x, lw_y)

                events.append({
                    "event_id": str(uuid.uuid4()),
                    "video_id": self.video_id,
                    "run_id": self.run_id,
                    "track_id": tid,
                    "label": p["label"],
                    "class_id": p["class_id"],
                    "confidence": round(avg_conf, 4),
                    "start_time": start_time,
                    "end_time": end_time,
                    "duration": duration,
                    "frame_start": frame_start,
                    "frame_end": frame_end,
                    "roi_name": roi_name,
                    "snapshot_path": None,
                })
                i = j

        events.sort(key=lambda e: e["start_time"])
        return events

    def _smooth_labels(self, preds: list[dict]) -> list[dict]:
        smoothed = []
        for i, p in enumerate(preds):
            start = max(0, i - WINDOW_SIZE // 2)
            end = min(len(preds), i + WINDOW_SIZE // 2 + 1)
            window = [x["label"] for x in preds[start:end]]
            majority = Counter(window).most_common(1)[0][0]
            smoothed.append({**p, "label": majority,
                              "class_id": next((x["class_id"] for x in preds[start:end] if x["label"] == majority), p["class_id"])})
        return smoothed
