import pickle
import numpy as np
from pathlib import Path

MODEL_PATH = Path(__file__).parent.parent.parent / "models" / "action_recognition_model.pkl"

CLASS_LABELS = {
    0: "Reach to Shelf",
    1: "Hand in Shelf",
    2: "Retract from Shelf",
    3: "Inspect Product",
    4: "Inspect Shelf",
    5: "Other/Unknown",
}


class ModelService:
    def __init__(self):
        self._model = None

    def load(self):
        try:
            with open(MODEL_PATH, "rb") as f:
                self._model = pickle.load(f)
            print(f"[ModelService] Model loaded from {MODEL_PATH}")
        except Exception as e:
            print(f"[ModelService] Failed to load model: {e}")
            self._model = None

    def is_loaded(self) -> bool:
        return self._model is not None

    def predict(self, features: np.ndarray) -> dict:
        if self._model is None:
            raise RuntimeError("Model not loaded")
        if features.shape != (1, 13):
            raise ValueError(f"Expected shape (1, 13), got {features.shape}")

        features = np.nan_to_num(features, nan=0.0, posinf=0.0, neginf=0.0)

        class_id = int(self._model.predict(features)[0])
        label = CLASS_LABELS.get(class_id, "Unknown")

        probabilities = {}
        if hasattr(self._model, "predict_proba"):
            probs = self._model.predict_proba(features)[0]
            probabilities = {CLASS_LABELS[i]: float(round(p, 4)) for i, p in enumerate(probs)}
            confidence = float(round(probs[class_id], 4))
        else:
            confidence = 1.0

        return {
            "class_id": class_id,
            "label": label,
            "confidence": confidence,
            "probabilities": probabilities,
        }


model_service = ModelService()
