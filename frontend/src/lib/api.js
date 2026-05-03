import axios from "axios";

const api = axios.create({ baseURL: "/api" });

export const getHealth = () => api.get("/health");
export const getModelStatus = () => api.get("/model/status");
export const predictAction = (features) => api.post("/model/predict", { features });

export const uploadVideo = (file, onProgress) => {
  const form = new FormData();
  form.append("file", file);
  return api.post("/videos/upload", form, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e) => onProgress && onProgress(Math.round((e.loaded * 100) / e.total)),
  });
};
export const getMetadata = (videoId) => api.get(`/videos/${videoId}/metadata`);
export const getThumbnailUrl = (videoId) => `/api/videos/${videoId}/thumbnail`;

export const saveRoi = (videoId, rois) => api.post("/roi/save", { video_id: videoId, rois });
export const getRoi = (videoId) => api.get(`/roi/${videoId}`);

export const startAnalysis = (videoId, processEveryN = 2) =>
  api.post("/analysis/start", { video_id: videoId, process_every_n: processEveryN });
export const getAnalysisStatus = (runId) => api.get(`/analysis/${runId}/status`);
export const getAnalysisLogs = (runId) => api.get(`/analysis/${runId}/logs`);

export const getResults = (runId) => api.get(`/results/${runId}`);
export const getEvents = (runId) => api.get(`/results/${runId}/events`);
export const getAnalytics = (runId) => api.get(`/results/${runId}/analytics`);
export const getAnnotatedVideoUrl = (runId) => `/api/results/${runId}/annotated-video`;
export const getSnapshotUrl = (runId, filename) => `/api/results/${runId}/snapshots/${filename}`;
export const exportCsvUrl = (runId) => `/api/results/${runId}/export-csv`;
export const exportJsonUrl = (runId) => `/api/results/${runId}/export-json`;
