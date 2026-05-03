import numpy as np


class FeatureExtractor:
    """
    Extracts 13 features per frame per tracked person.
    Feature order: [lw_x, lw_y, rw_x, rw_y, v_lw_x, v_lw_y, v_rw_x, v_rw_y,
                    hand_dist, a_lw_x, a_lw_y, a_rw_x, a_rw_y]
    """

    def __init__(self):
        self.history: dict[int, dict] = {}

    def extract(self, track_id: int, lw_x: float, lw_y: float, rw_x: float, rw_y: float) -> np.ndarray:
        current_p = [lw_x, lw_y, rw_x, rw_y]
        prev = self.history.get(track_id, {"prev_p": current_p, "prev_v": [0.0, 0.0, 0.0, 0.0]})

        v = np.array(current_p) - np.array(prev["prev_p"])
        a = v - np.array(prev["prev_v"])

        hand_dist = float(np.sqrt((lw_x - rw_x) ** 2 + (lw_y - rw_y) ** 2))

        features = list(current_p) + list(v) + [hand_dist] + list(a)

        self.history[track_id] = {"prev_p": current_p, "prev_v": v.tolist()}

        arr = np.array(features, dtype=float)
        arr = np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0)
        return arr.reshape(1, 13)

    def reset(self, track_id: int):
        self.history.pop(track_id, None)

    def reset_all(self):
        self.history.clear()
