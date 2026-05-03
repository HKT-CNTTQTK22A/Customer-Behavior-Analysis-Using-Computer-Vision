# Customer Behavior Analysis — Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a full-stack demo (FastAPI backend + React frontend) for analyzing retail customer behavior via YOLOv8-pose skeleton tracking and a pre-trained action recognition model.

**Architecture:** FastAPI backend runs video processing in BackgroundTasks, stores results as JSON files. React/Vite frontend provides a 6-page UI: Upload → ROI Setup → Run Analysis → Results → Analytics. All ML runs server-side.

**Tech Stack:** Python 3.10+, FastAPI, YOLOv8-pose (ultralytics), scikit-learn/XGBoost pkl model, OpenCV, React 18, Vite, TailwindCSS, shadcn/ui, Recharts, axios

---

## File Map

```
Customer-Behavior-Analysis-Using-Computer-Vision/
├── backend/
│   ├── app/
│   │   ├── main.py                        # FastAPI app, CORS, startup
│   │   ├── routers/
│   │   │   ├── health.py                  # GET /api/health, GET /api/model/status
│   │   │   ├── model.py                   # POST /api/model/predict
│   │   │   ├── videos.py                  # POST /api/videos/upload, GET metadata
│   │   │   ├── roi.py                     # POST /api/roi/save, GET /api/roi/{video_id}
│   │   │   ├── analysis.py               # POST /api/analysis/start, GET status/logs
│   │   │   └── results.py                # GET results, events, analytics, export
│   │   └── services/
│   │       ├── model_service.py           # Singleton pkl loader + predict
│   │       ├── feature_extractor.py       # 13-feature extractor (position+velocity+accel+dist)
│   │       ├── pose_service.py            # YOLOv8-pose wrapper
│   │       ├── action_pipeline.py         # Full pipeline: pose→features→classify→events
│   │       └── video_renderer.py          # Draw skeleton + labels + ROI onto video
│   ├── models/
│   │   └── action_recognition_model.pkl   # (copy from root)
│   ├── storage/
│   │   ├── uploads/                       # Raw uploaded videos
│   │   ├── results/                       # Per run_id: annotated video + snapshots + events.json
│   │   ├── configs/                       # ROI configs per video_id
│   │   └── exports/                       # CSV/JSON exports
│   ├── data/
│   │   └── videos.json                    # Video metadata registry
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── main.jsx
│   │   ├── App.jsx                        # Router setup, 6 routes
│   │   ├── lib/
│   │   │   └── api.js                     # axios instance + all API calls
│   │   ├── components/
│   │   │   └── Layout.jsx                 # Sidebar + Topbar shell
│   │   └── pages/
│   │       ├── Home.jsx                   # Pipeline overview + backend/model status
│   │       ├── UploadPreview.jsx          # File picker + upload + video preview
│   │       ├── ShelfZoneSetup.jsx         # Canvas-based ROI editor
│   │       ├── RunAnalysis.jsx            # Start analysis + progress + logs
│   │       ├── Results.jsx                # Annotated video + event log + filters
│   │       └── Analytics.jsx             # Stats cards + charts + export
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── index.html
├── .gitignore
└── README.md
```

---

## Phase 1 — Project Structure + Backend Foundation

### Task 1: Scaffold directories & copy model

- [ ] Create folder `backend/app/routers/`
- [ ] Create folder `backend/app/services/`
- [ ] Create folder `backend/models/`
- [ ] Create folders `backend/storage/uploads/`, `backend/storage/results/`, `backend/storage/configs/`, `backend/storage/exports/`
- [ ] Create folder `backend/data/`
- [ ] Copy `action_recognition_model.pkl` → `backend/models/action_recognition_model.pkl`

### Task 2: requirements.txt

Create `backend/requirements.txt`:
```
fastapi==0.111.0
uvicorn[standard]==0.29.0
python-multipart==0.0.9
ultralytics==8.2.0
opencv-python==4.9.0.80
numpy==1.26.4
pandas==2.2.2
scikit-learn==1.4.2
xgboost==2.0.3
joblib==1.4.2
aiofiles==23.2.1
```

### Task 3: main.py — FastAPI app skeleton

Create `backend/app/main.py` with:
- FastAPI app instance
- CORS middleware (`allow_origins=["*"]` for demo simplicity)
- Include all routers under `/api` prefix
- Startup event: load model singleton

### Task 4: health.py router

Create `backend/app/routers/health.py`:
- `GET /api/health` → `{"status": "ok"}`
- `GET /api/model/status` → `{"loaded": true/false, "classes": [...], "features": [...]}`

### Task 5: model_service.py — singleton model loader

Create `backend/app/services/model_service.py`:
- Load pkl once at app startup
- `predict(features_array)` → `{class_id, label, confidence, probabilities}`
- Class mapping: 0→"Reach to Shelf", 1→"Hand in Shelf", 2→"Retract from Shelf", 3→"Inspect Product", 4→"Inspect Shelf", 5→"Other/Unknown"
- Validate input is shape `(1, 13)`

### Task 5b: model.py router — predict endpoint

Create `backend/app/routers/model.py`:
- `POST /api/model/predict` — accepts `{features: [13 floats]}`, calls `model_service.predict()`, returns `{class_id, label, confidence, probabilities}`
- Validate exactly 13 features, return 422 with clear message if wrong

---

## Phase 2 — Core ML Services

### Task 6: feature_extractor.py

Create `backend/app/services/feature_extractor.py`:
- `FeatureExtractor` class with `self.history = {}`
- `extract(track_id, lw_x, lw_y, rw_x, rw_y)` → `np.array shape (1,13)`
- Feature order: `[lw_x, lw_y, rw_x, rw_y, v_lw_x, v_lw_y, v_rw_x, v_rw_y, hand_dist, a_lw_x, a_lw_y, a_rw_x, a_rw_y]`
- No NaN/Inf; first frame velocity/accel = 0
- `reset(track_id)` and `reset_all()`

### Task 7: pose_service.py

Create `backend/app/services/pose_service.py`:
- Lazy-load `yolov8n-pose.pt` once
- `detect_poses(frame_bgr)` → list of `{track_id, bbox, left_wrist, right_wrist, confidence}`
- Normalize wrist coords to [0,1] by frame w/h
- Simple IoU-based tracking across frames (tracker state stored per instance)
- Return empty list if no detections

### Task 8: action_pipeline.py

Create `backend/app/services/action_pipeline.py`:
- `ActionPipeline(video_id, run_id, roi_list, process_every_n=2)` class
- `process_video(video_path, progress_callback)` → runs full pipeline
- Skip frames via `process_every_n` for performance (default=2)
- Window voting smoothing: 15-frame sliding window, majority label
- Event generation: merge consecutive same-label frames into events
- ROI check: if wrist normalized coords inside ROI bbox → attach roi_name
- Save `events.json`, `run_meta.json`, `run_logs.json` to `storage/results/{run_id}/`
- Log format: `[{"timestamp": "ISO", "level": "INFO", "message": "..."}]`
- Error handling: if no person detected → save empty events, status=completed
- Error handling: if YOLO fails → status=failed with traceback in run_meta.error

---

## Phase 3 — Backend APIs

### Task 9: videos.py router

Create `backend/app/routers/videos.py`:
- `POST /api/videos/upload` — multipart form, save to `storage/uploads/{uuid}.{ext}`, extract OpenCV metadata, append to `data/videos.json` (create file if not exists, init as `[]`)
- `GET /api/videos/{video_id}/metadata` — return stored metadata
- `GET /api/videos/{video_id}/thumbnail` — return first frame as JPEG (for ROI canvas)
- File extension whitelist: `.mp4`, `.avi`, `.mov`, `.mkv` — return 400 otherwise
- UUID filename (never use original name as path)

### Task 10: roi.py router

Create `backend/app/routers/roi.py`:
- `POST /api/roi/save` — body `{video_id, rois: [{roi_id, name, x, y, w, h}]}` in normalized coords, save to `storage/configs/{video_id}_roi.json`
- `GET /api/roi/{video_id}` — load and return ROI config

### Task 11: analysis.py router

Create `backend/app/routers/analysis.py`:
- `POST /api/analysis/start` — body `{video_id, roi_config_id?, process_every_n?: int = 2}`, create `run_id`, enqueue in `BackgroundTasks`, return `{run_id}` immediately
- `GET /api/analysis/{run_id}/status` — read `run_meta.json`: `{run_id, status, progress, current_frame, total_frames, fps_processing, message, error}`
- `GET /api/analysis/{run_id}/logs` — read `run_logs.json`: list of `{timestamp, level, message}`

### Task 12: results.py router

Create `backend/app/routers/results.py`:
- `GET /api/results/{run_id}` — summary + annotated_video_url + created_at
- `GET /api/results/{run_id}/events` — list of events from `events.json`
- `GET /api/results/{run_id}/analytics` — computed stats: total customers, total interactions, action distribution, roi interaction count, timeline (bins 10s), avg dwell time
- `GET /api/results/{run_id}/annotated-video` — FileResponse for mp4
- `GET /api/results/{run_id}/snapshots/{filename}` — FileResponse for snapshot PNG (for event thumbnails in frontend)
- `GET /api/results/{run_id}/export-csv` — StreamingResponse CSV
- `GET /api/results/{run_id}/export-json` — StreamingResponse JSON

---

## Phase 4 — Video Renderer

### Task 13: video_renderer.py

Create `backend/app/services/video_renderer.py`:
- `render_annotated_video(video_path, events, tracks_per_frame, rois, output_path)`
- Draw: skeleton connections (COCO keypoints), wrist circles, bounding box, action label + confidence, ROI rectangles with names
- Write to `storage/results/{run_id}/annotated_video.mp4` using OpenCV VideoWriter
- Save snapshot PNG for each event start frame

---

## Phase 5 — Frontend

### Task 14: Vite + React project setup

In `frontend/`:
- `package.json` with deps: react, react-dom, react-router-dom, axios, recharts, lucide-react
- Tailwind + PostCSS config
- `vite.config.js` with proxy `/api` → `http://localhost:8000`
- `index.html`, `src/main.jsx`

### Task 15: API service layer

Create `frontend/src/lib/api.js`:
- axios instance with `baseURL = /api`
- Named exports for every endpoint: `uploadVideo`, `getMetadata`, `getThumbnail`, `saveRoi`, `getRoi`, `startAnalysis`, `getStatus`, `getLogs`, `getResults`, `getEvents`, `getAnalytics`, `exportCsv`, `exportJson`, `getModelStatus`

### Task 16: Layout.jsx — Sidebar + Topbar

Create `frontend/src/components/Layout.jsx`:
- Dark sidebar with nav links: Home, Upload, Shelf Zones, Run Analysis, Results, Analytics
- Topbar with project title
- Active route highlighting via `useLocation`
- Persistent `currentSession` state (video_id, run_id) via React Context

### Task 16b: SessionContext.jsx

Create `frontend/src/context/SessionContext.jsx`:
- `SessionContext` with `{videoId, setVideoId, runId, setRunId, videoMeta, setVideoMeta}`
- `useSession()` hook for convenient access

### Task 17: App.jsx — Router

Create `frontend/src/App.jsx`:
- `BrowserRouter` + `Routes` for all 6 pages
- `SessionContext` provider wrapping entire app
- Pass video_id/run_id between pages via context

### Task 18: Home.jsx

Industrial-dark aesthetic, grid layout:
- Hero: title + description of the system
- Pipeline stepper: Upload → Shelf Zones → Run Analysis → Results → Analytics
- Status cards: Backend status (calls `/api/health`), Model status (calls `/api/model/status`)
- "Start Analysis" button → navigate to `/upload`

### Task 19: UploadPreview.jsx

- Drag-and-drop file zone + browse button
- Upload progress bar (axios `onUploadProgress`)
- Video `<video controls>` preview after upload
- Metadata display: resolution, FPS, duration, frame count
- "Continue to ROI Setup" button → navigate to `/shelf-zones` with `video_id`

### Task 20: ShelfZoneSetup.jsx

- Canvas overlaid on thumbnail image (first frame)
- Draw rectangles by click-drag
- Each ROI: editable name, delete button, color-coded
- ROI list sidebar
- Normalize to [0,1] before saving
- Save to backend + "Continue to Run Analysis"

### Task 21: RunAnalysis.jsx

- Summary card: video name, ROI count
- "Start Analysis" button → POST `/api/analysis/start`
- Poll `/api/analysis/{run_id}/status` every 2s
- Progress bar (animated, shows % + current/total frames)
- Live logs panel (auto-scroll)
- Status badges: Waiting / Running / Completed / Failed
- On complete: "View Results" + "Open Analytics" buttons

### Task 22: Results.jsx

- Left: `<video>` player for annotated video
- Right: Event log table (time, track, label, confidence, zone, duration, snapshot thumbnail)
- Filter bar: label dropdown, zone dropdown, min confidence slider
- Click event row → seek video to `start_time`
- "Export CSV" button

### Task 23: Analytics.jsx

- Top stats cards: Total Customers, Total Interactions, Most Active Zone, Avg Dwell Time
- PieChart: action distribution (Recharts)
- BarChart: interactions per ROI zone
- LineChart: activity timeline (events per 10s bin)
- Toggle: show/hide "Other/Unknown" class
- "Export JSON Report" button

---

## Phase 6 — README & .gitignore

### Task 24: .gitignore

```
.venv/
__pycache__/
*.pyc
backend/storage/uploads/
backend/storage/results/
backend/storage/exports/
*.mp4
*.avi
*.mov
*.mkv
.env
node_modules/
frontend/dist/
```

### Task 25: README.md

- Project overview + pipeline diagram (ASCII)
- Backend setup: Python env, pip install, copy model, run uvicorn
- Frontend setup: npm install, npm run dev
- End-to-end demo walkthrough
- Class labels explanation
- Hardware notes (CPU vs GPU YOLO)
- Known limitations
