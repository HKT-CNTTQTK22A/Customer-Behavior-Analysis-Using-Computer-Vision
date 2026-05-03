import json
import uuid
from pathlib import Path

import cv2
from fastapi import APIRouter, HTTPException, UploadFile, File
from fastapi.responses import Response

STORAGE_UPLOADS = Path(__file__).parent.parent.parent / "storage" / "uploads"
DATA_DIR = Path(__file__).parent.parent.parent / "data"
VIDEOS_JSON = DATA_DIR / "videos.json"
ALLOWED_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv"}
MAX_FILE_SIZE = 500 * 1024 * 1024

router = APIRouter(tags=["videos"])


def _load_videos() -> list:
    if not VIDEOS_JSON.exists():
        return []
    with open(VIDEOS_JSON) as f:
        return json.load(f)


def _save_videos(videos: list):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with open(VIDEOS_JSON, "w") as f:
        json.dump(videos, f, indent=2)


@router.post("/videos/upload")
async def upload_video(file: UploadFile = File(...)):
    suffix = Path(file.filename).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"File type '{suffix}' not allowed. Allowed: {ALLOWED_EXTENSIONS}")

    video_id = str(uuid.uuid4())
    safe_name = f"{video_id}{suffix}"
    save_path = STORAGE_UPLOADS / safe_name

    STORAGE_UPLOADS.mkdir(parents=True, exist_ok=True)
    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File too large (max 500MB)")

    with open(save_path, "wb") as f:
        f.write(content)

    cap = cv2.VideoCapture(str(save_path))
    if not cap.isOpened():
        save_path.unlink(missing_ok=True)
        raise HTTPException(status_code=422, detail="Cannot read video file — it may be corrupt")

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    duration = round(frame_count / fps, 2) if fps > 0 else 0
    cap.release()

    from datetime import datetime, timezone
    meta = {
        "video_id": video_id,
        "filename": file.filename,
        "safe_name": safe_name,
        "path": str(save_path),
        "duration": duration,
        "fps": round(fps, 2),
        "width": width,
        "height": height,
        "frame_count": frame_count,
        "file_size": len(content),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    videos = _load_videos()
    videos.append(meta)
    _save_videos(videos)

    return meta


@router.get("/videos/{video_id}/metadata")
def get_metadata(video_id: str):
    videos = _load_videos()
    for v in videos:
        if v["video_id"] == video_id:
            return v
    raise HTTPException(status_code=404, detail="Video not found")


@router.get("/videos/{video_id}/thumbnail")
def get_thumbnail(video_id: str):
    videos = _load_videos()
    meta = next((v for v in videos if v["video_id"] == video_id), None)
    if meta is None:
        raise HTTPException(status_code=404, detail="Video not found")

    video_path = meta["path"]
    cap = cv2.VideoCapture(video_path)
    ret, frame = cap.read()
    cap.release()

    if not ret:
        raise HTTPException(status_code=500, detail="Cannot read first frame")

    _, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return Response(content=buf.tobytes(), media_type="image/jpeg")
