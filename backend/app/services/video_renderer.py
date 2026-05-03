from pathlib import Path

import cv2
import numpy as np

COCO_SKELETON = [
    (0, 1), (0, 2), (1, 3), (2, 4),
    (5, 6), (5, 7), (7, 9), (6, 8), (8, 10),
    (5, 11), (6, 12), (11, 12),
    (11, 13), (13, 15), (12, 14), (14, 16),
]

ACTION_COLORS = {
    "Reach to Shelf":     (0, 200, 255),
    "Hand in Shelf":      (0, 255, 100),
    "Retract from Shelf": (255, 180, 0),
    "Inspect Product":    (200, 0, 255),
    "Inspect Shelf":      (0, 160, 255),
    "Other/Unknown":      (150, 150, 150),
}

ROI_COLORS = [
    (0, 200, 255), (100, 255, 100), (255, 180, 0),
    (200, 100, 255), (255, 80, 80), (80, 255, 200),
]


def _build_frame_event_map(events: list[dict]) -> dict[int, dict[int, dict]]:
    """Precompute {frame_idx: {track_id: event}} for O(1) per-frame lookup."""
    mapping: dict[int, dict[int, dict]] = {}
    for ev in events:
        for fi in range(ev["frame_start"], ev["frame_end"] + 1):
            if fi not in mapping:
                mapping[fi] = {}
            tid = ev["track_id"]
            if tid not in mapping[fi]:
                mapping[fi][tid] = ev
    return mapping


def render_annotated_video(
    video_path: str,
    events: list[dict],
    tracks_per_frame: dict[int, list[dict]],
    rois: list[dict],
    output_path: str,
    process_every_n: int = 2,
):
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError(f"Cannot open video: {video_path}")

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    # Try H.264 (avc1) first — required for browser inline playback.
    # Fall back to mp4v if H.264 encoder is unavailable on this system.
    out = cv2.VideoWriter(output_path, cv2.VideoWriter_fourcc(*"avc1"), fps, (w, h))
    if not out.isOpened():
        out = cv2.VideoWriter(output_path, cv2.VideoWriter_fourcc(*"mp4v"), fps, (w, h))
    if not out.isOpened():
        cap.release()
        raise RuntimeError(f"Cannot create VideoWriter for {output_path}")

    snapshot_dir = Path(output_path).parent / "snapshots"
    snapshot_dir.mkdir(exist_ok=True)
    snapped_events: set[str] = set()

    frame_event_map = _build_frame_event_map(events)
    last_detections: list[dict] = []
    frame_idx = 0

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        if frame_idx in tracks_per_frame:
            last_detections = tracks_per_frame[frame_idx]

        active_labels = frame_event_map.get(frame_idx, {})

        for det in last_detections:
            tid = det["track_id"]
            bbox = det["bbox"]
            kps = det.get("keypoints_raw", [])
            fw = det.get("frame_w", w)
            fh = det.get("frame_h", h)

            ev = active_labels.get(tid)
            color = ACTION_COLORS.get(ev["label"] if ev else "Other/Unknown", (150, 150, 150))

            x1, y1, x2, y2 = int(bbox[0]), int(bbox[1]), int(bbox[2]), int(bbox[3])
            cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)

            if ev:
                label_text = f"#{tid} {ev['label']} {int(ev['confidence'] * 100)}%"
                cv2.rectangle(frame, (x1, y1 - 22), (x1 + len(label_text) * 10, y1), color, -1)
                cv2.putText(frame, label_text, (x1 + 2, y1 - 5),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 0, 0), 1, cv2.LINE_AA)

            if kps:
                kps_arr = np.array(kps)
                for kp in kps_arr:
                    px, py = int(kp[0]), int(kp[1])
                    if 0 < px < fw and 0 < py < fh:
                        cv2.circle(frame, (px, py), 3, (255, 255, 255), -1)
                for a, b in COCO_SKELETON:
                    if a < len(kps_arr) and b < len(kps_arr):
                        pa = (int(kps_arr[a][0]), int(kps_arr[a][1]))
                        pb = (int(kps_arr[b][0]), int(kps_arr[b][1]))
                        if 0 < pa[0] < fw and 0 < pa[1] < fh and 0 < pb[0] < fw and 0 < pb[1] < fh:
                            cv2.line(frame, pa, pb, color, 1)

            if ev and ev["event_id"] not in snapped_events and frame_idx == ev["frame_start"]:
                snap_path = snapshot_dir / f"{ev['event_id']}.jpg"
                cv2.imwrite(str(snap_path), frame)
                snapped_events.add(ev["event_id"])

        for idx, roi in enumerate(rois):
            rx = int(roi["x"] * w)
            ry = int(roi["y"] * h)
            rw = int(roi["w"] * w)
            rh = int(roi["h"] * h)
            rc = ROI_COLORS[idx % len(ROI_COLORS)]
            cv2.rectangle(frame, (rx, ry), (rx + rw, ry + rh), rc, 2)
            cv2.putText(frame, roi.get("name", f"Zone {idx+1}"),
                        (rx + 4, ry + 18), cv2.FONT_HERSHEY_SIMPLEX, 0.55, rc, 1, cv2.LINE_AA)

        out.write(frame)
        frame_idx += 1

    cap.release()
    out.release()
