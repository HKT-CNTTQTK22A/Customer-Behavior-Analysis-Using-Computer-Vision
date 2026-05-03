# Customer Behavior Analysis Using Computer Vision

Phân tích hành vi khách hàng trong cửa hàng bán lẻ sử dụng **YOLOv8-pose** skeleton tracking và mô hình **Action Recognition** (XGBoost/sklearn `.pkl`).

---

## Pipeline

```
Upload Video → Setup Shelf Zones (ROI) → Run Analysis → View Results → Analytics
     │                  │                      │               │            │
  mp4/avi           Draw boxes             YOLOv8-pose    Annotated     Charts
  upload            on frame               + ML model      video        & export
```

## Hành vi nhận diện (6 classes)

| ID | Label | Mô tả |
|----|-------|-------|
| 0 | Reach to Shelf | Khách đưa tay về phía kệ |
| 1 | Hand in Shelf | Tay đang chạm/lấy hàng |
| 2 | Retract from Shelf | Rút tay khỏi kệ |
| 3 | Inspect Product | Xem xét sản phẩm |
| 4 | Inspect Shelf | Nhìn xem xét kệ hàng |
| 5 | Other/Unknown | Hành vi không xác định |

---

## Cài đặt & Chạy

### Yêu cầu
- Python 3.10+
- Node.js 18+
- (Tùy chọn) CUDA GPU để YOLO chạy nhanh hơn

### Backend

```bash
cd backend

# Tạo virtual environment
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # Linux/Mac

# Cài dependencies
pip install -r requirements.txt

# Chạy server
uvicorn app.main:app --reload --port 8000
```

> Model `action_recognition_model.pkl` phải nằm tại `backend/models/action_recognition_model.pkl`

### Frontend

```bash
cd frontend
npm install
npm run dev
# Mở http://localhost:5173
```

---

## Cấu trúc thư mục

```
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app
│   │   ├── routers/             # API endpoints
│   │   └── services/            # ML services
│   ├── models/
│   │   └── action_recognition_model.pkl
│   ├── storage/
│   │   ├── uploads/             # Uploaded videos
│   │   ├── results/             # Analysis results per run_id
│   │   ├── configs/             # ROI configs per video_id
│   │   └── exports/             # CSV/JSON exports
│   └── requirements.txt
├── frontend/
│   └── src/pages/               # Home, Upload, ShelfZones, RunAnalysis, Results, Analytics
└── README.md
```

---

## Demo End-to-End

1. Mở `http://localhost:5173`
2. **Upload Video** → chọn file `.mp4` của cửa hàng
3. **Shelf Zones** → vẽ vùng kệ (ROI) trên frame đầu tiên → Save
4. **Run Analysis** → chọn tốc độ xử lý → Start
5. Đợi pipeline hoàn thành (thanh tiến trình + logs)
6. **Results** → xem annotated video + event log, filter + Export CSV
7. **Analytics** → biểu đồ hành vi, zone interactions, timeline, Export JSON

---

## Ghi chú kỹ thuật

- **Feature vector** (13 cột, thứ tự cố định):  
  `lw_x, lw_y, rw_x, rw_y, v_lw_x, v_lw_y, v_rw_x, v_rw_y, hand_dist, a_lw_x, a_lw_y, a_rw_x, a_rw_y`
- **Smoothing**: Window voting 15 frames để giảm nhiễu dự đoán
- **YOLO model**: `yolov8n-pose.pt` (tự download khi chạy lần đầu)
- **Xử lý bất đồng bộ**: FastAPI `BackgroundTasks` — frontend poll status mỗi 2s
- **Bảo mật**: file upload dùng UUID, không dùng tên file gốc

## Hạn chế
- Demo chỉ hỗ trợ 1 camera góc cố định
- Tracking dùng IoU đơn giản (không phải ByteTrack)
- Chưa hỗ trợ real-time streaming
