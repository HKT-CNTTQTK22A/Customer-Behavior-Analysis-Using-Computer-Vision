import json
from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

STORAGE_CONFIGS = Path(__file__).parent.parent.parent / "storage" / "configs"

router = APIRouter(tags=["roi"])


class ROIItem(BaseModel):
    roi_id: str
    name: str
    x: float
    y: float
    w: float
    h: float


class SaveROIRequest(BaseModel):
    video_id: str
    rois: list[ROIItem]


@router.post("/roi/save")
def save_roi(request: SaveROIRequest):
    STORAGE_CONFIGS.mkdir(parents=True, exist_ok=True)
    config_path = STORAGE_CONFIGS / f"{request.video_id}_roi.json"
    data = {
        "video_id": request.video_id,
        "rois": [r.model_dump() for r in request.rois],
    }
    with open(config_path, "w") as f:
        json.dump(data, f, indent=2)
    return {"success": True, "roi_count": len(request.rois)}


@router.get("/roi/{video_id}")
def get_roi(video_id: str):
    config_path = STORAGE_CONFIGS / f"{video_id}_roi.json"
    if not config_path.exists():
        return {"video_id": video_id, "rois": []}
    with open(config_path) as f:
        return json.load(f)


