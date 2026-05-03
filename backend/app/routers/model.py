from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, field_validator
import numpy as np

from app.services.model_service import model_service

router = APIRouter(tags=["model"])


class PredictRequest(BaseModel):
    features: list[float]

    @field_validator("features")
    @classmethod
    def validate_features(cls, v):
        if len(v) != 13:
            raise ValueError(f"Expected exactly 13 features, got {len(v)}")
        return v


@router.post("/model/predict")
def predict(request: PredictRequest):
    if not model_service.is_loaded():
        raise HTTPException(status_code=503, detail="Model not loaded")
    try:
        arr = np.array(request.features, dtype=float).reshape(1, 13)
        result = model_service.predict(arr)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
