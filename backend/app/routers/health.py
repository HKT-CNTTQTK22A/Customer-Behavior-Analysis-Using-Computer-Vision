from fastapi import APIRouter
from app.services.model_service import model_service

router = APIRouter(tags=["health"])

FEATURE_NAMES = [
    "lw_x", "lw_y", "rw_x", "rw_y",
    "v_lw_x", "v_lw_y", "v_rw_x", "v_rw_y",
    "hand_dist",
    "a_lw_x", "a_lw_y", "a_rw_x", "a_rw_y",
]

CLASS_LABELS = [
    "Reach to Shelf",
    "Hand in Shelf",
    "Retract from Shelf",
    "Inspect Product",
    "Inspect Shelf",
    "Other/Unknown",
]


@router.get("/health")
def health_check():
    return {"status": "ok"}


@router.get("/model/status")
def model_status():
    return {
        "loaded": model_service.is_loaded(),
        "classes": CLASS_LABELS,
        "features": FEATURE_NAMES,
        "num_features": len(FEATURE_NAMES),
        "num_classes": len(CLASS_LABELS),
    }
