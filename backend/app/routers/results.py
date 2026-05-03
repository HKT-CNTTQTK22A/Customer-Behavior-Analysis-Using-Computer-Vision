import csv
import io
import json
from collections import defaultdict
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, StreamingResponse

STORAGE_RESULTS = Path(__file__).parent.parent.parent / "storage" / "results"

router = APIRouter(tags=["results"])


def _load_events(run_id: str) -> list:
    p = STORAGE_RESULTS / run_id / "events.json"
    if not p.exists():
        return []
    with open(p) as f:
        return json.load(f)


def _load_meta(run_id: str) -> dict:
    p = STORAGE_RESULTS / run_id / "run_meta.json"
    if not p.exists():
        raise HTTPException(status_code=404, detail="Run not found")
    with open(p) as f:
        return json.load(f)


def _load_extra(run_id: str) -> dict:
    p = STORAGE_RESULTS / run_id / "run_extra.json"
    if not p.exists():
        return {}
    with open(p) as f:
        return json.load(f)


@router.get("/results/{run_id}")
def get_results(run_id: str):
    meta = _load_meta(run_id)
    extra = _load_extra(run_id)
    events = _load_events(run_id)

    return {
        "run_id": run_id,
        "video_id": meta.get("video_id"),
        "status": meta.get("status"),
        "total_events": len(events),
        "total_tracks": extra.get("total_tracks", 0),
        "fps": extra.get("fps"),
        "frame_w": extra.get("frame_w"),
        "frame_h": extra.get("frame_h"),
        "annotated_video_url": f"/api/results/{run_id}/annotated-video",
        "created_at": extra.get("created_at"),
    }


@router.get("/results/{run_id}/events")
def get_events(run_id: str):
    _load_meta(run_id)
    return _load_events(run_id)


@router.get("/results/{run_id}/analytics")
def get_analytics(run_id: str):
    _load_meta(run_id)
    events = _load_events(run_id)
    extra = _load_extra(run_id)
    fps = extra.get("fps", 30.0)

    non_unknown = [e for e in events if e["label"] != "Other/Unknown"]

    action_dist: dict[str, int] = defaultdict(int)
    roi_dist: dict[str, int] = defaultdict(int)
    track_ids: set = set()
    total_duration = 0.0
    timeline_bins: dict[int, int] = defaultdict(int)

    for ev in non_unknown:
        action_dist[ev["label"]] += 1
        track_ids.add(ev["track_id"])
        total_duration += ev.get("duration", 0)
        roi_name = ev.get("roi_name") or "Outside Shelf"
        roi_dist[roi_name] += 1
        bin_key = int(ev["start_time"] // 10)
        timeline_bins[bin_key] += 1

    avg_dwell = round(total_duration / len(non_unknown), 2) if non_unknown else 0

    most_active_zone = max(roi_dist, key=roi_dist.get) if roi_dist else "N/A"

    sorted_bins = sorted(timeline_bins.items())
    timeline = [{"time_bin": k * 10, "count": v} for k, v in sorted_bins]

    return {
        "total_customers": len(track_ids),
        "total_interactions": len(non_unknown),
        "total_events_including_unknown": len(events),
        "avg_dwell_time": avg_dwell,
        "most_active_zone": most_active_zone,
        "action_distribution": dict(action_dist),
        "roi_interaction_count": dict(roi_dist),
        "timeline": timeline,
    }


@router.get("/results/{run_id}/annotated-video")
def get_annotated_video(run_id: str):
    video_path = STORAGE_RESULTS / run_id / "annotated_video.mp4"
    if not video_path.exists():
        raise HTTPException(status_code=404, detail="Annotated video not ready yet")
    return FileResponse(str(video_path), media_type="video/mp4",
                        headers={"Accept-Ranges": "bytes"})


@router.get("/results/{run_id}/snapshots/{filename}")
def get_snapshot(run_id: str, filename: str):
    snap_path = STORAGE_RESULTS / run_id / "snapshots" / filename
    if not snap_path.exists():
        raise HTTPException(status_code=404, detail="Snapshot not found")
    return FileResponse(str(snap_path), media_type="image/jpeg")


@router.get("/results/{run_id}/export-csv")
def export_csv(run_id: str):
    _load_meta(run_id)
    events = _load_events(run_id)

    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=[
        "event_id", "track_id", "label", "confidence",
        "start_time", "end_time", "duration",
        "frame_start", "frame_end", "roi_name",
    ])
    writer.writeheader()
    for ev in events:
        writer.writerow({k: ev.get(k, "") for k in writer.fieldnames})

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=events_{run_id[:8]}.csv"},
    )


@router.get("/results/{run_id}/export-json")
def export_json(run_id: str):
    meta = _load_meta(run_id)
    extra = _load_extra(run_id)
    events = _load_events(run_id)

    payload = json.dumps({
        "run_id": run_id,
        "summary": {**meta, **extra},
        "events": events,
        "roi_config": extra.get("roi_list", []),
        "model_info": {
            "classes": ["Reach to Shelf", "Hand in Shelf", "Retract from Shelf",
                        "Inspect Product", "Inspect Shelf", "Other/Unknown"],
            "features": ["lw_x", "lw_y", "rw_x", "rw_y", "v_lw_x", "v_lw_y",
                         "v_rw_x", "v_rw_y", "hand_dist", "a_lw_x", "a_lw_y", "a_rw_x", "a_rw_y"],
        },
    }, indent=2)

    return StreamingResponse(
        iter([payload]),
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename=report_{run_id[:8]}.json"},
    )
