import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel

STORAGE_RESULTS = Path(__file__).parent.parent.parent / "storage" / "results"
STORAGE_CONFIGS = Path(__file__).parent.parent.parent / "storage" / "configs"
DATA_DIR = Path(__file__).parent.parent.parent / "data"

router = APIRouter(tags=["analysis"])


class StartAnalysisRequest(BaseModel):
    video_id: str
    roi_config_id: Optional[str] = None
    process_every_n: int = 2


def _load_videos() -> list:
    p = DATA_DIR / "videos.json"
    if not p.exists():
        return []
    with open(p) as f:
        return json.load(f)


def _run_pipeline(video_id: str, run_id: str, video_path: str, roi_list: list, process_every_n: int):
    from app.services.action_pipeline import ActionPipeline
    pipeline = ActionPipeline(video_id=video_id, run_id=run_id, roi_list=roi_list, process_every_n=process_every_n)
    pipeline.process_video(video_path)


@router.post("/analysis/start")
def start_analysis(request: StartAnalysisRequest, background_tasks: BackgroundTasks):
    videos = _load_videos()
    meta = next((v for v in videos if v["video_id"] == request.video_id), None)
    if meta is None:
        raise HTTPException(status_code=404, detail="Video not found")

    roi_list = []
    config_path = STORAGE_CONFIGS / f"{request.video_id}_roi.json"
    if config_path.exists():
        with open(config_path) as f:
            roi_data = json.load(f)
            roi_list = roi_data.get("rois", [])

    run_id = str(uuid.uuid4())
    result_dir = STORAGE_RESULTS / run_id
    result_dir.mkdir(parents=True, exist_ok=True)

    initial_meta = {
        "run_id": run_id,
        "video_id": request.video_id,
        "status": "pending",
        "progress": 0.0,
        "current_frame": 0,
        "total_frames": meta.get("frame_count", 0),
        "fps_processing": 0.0,
        "message": "Queued",
        "error": "",
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    with open(result_dir / "run_meta.json", "w") as f:
        json.dump(initial_meta, f, indent=2)

    background_tasks.add_task(
        _run_pipeline,
        video_id=request.video_id,
        run_id=run_id,
        video_path=meta["path"],
        roi_list=roi_list,
        process_every_n=request.process_every_n,
    )

    return {"run_id": run_id}


@router.get("/analysis/{run_id}/status")
def get_status(run_id: str):
    meta_path = STORAGE_RESULTS / run_id / "run_meta.json"
    if not meta_path.exists():
        raise HTTPException(status_code=404, detail="Run not found")
    with open(meta_path) as f:
        return json.load(f)


@router.get("/analysis/{run_id}/logs")
def get_logs(run_id: str):
    logs_path = STORAGE_RESULTS / run_id / "run_logs.json"
    if not logs_path.exists():
        return []
    with open(logs_path) as f:
        return json.load(f)
