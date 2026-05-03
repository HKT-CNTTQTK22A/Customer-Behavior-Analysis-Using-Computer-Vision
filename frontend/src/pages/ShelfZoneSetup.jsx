import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Grid3x3, Trash2, ArrowRight, Save, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { getThumbnailUrl, saveRoi, getRoi } from "../lib/api";
import { useSession } from "../context/SessionContext";

const ROI_COLORS = ["#00d4ff", "#00e676", "#ffab00", "#c77dff", "#ff6b6b", "#00d4aa"];

let roiIdCounter = 1;

export default function ShelfZoneSetup() {
  const navigate = useNavigate();
  const { videoId } = useSession();
  const canvasRef = useRef(null);
  const [rois, setRois] = useState([]);
  const [drawing, setDrawing] = useState(false);
  const [startPt, setStartPt] = useState(null);
  const [currentRect, setCurrentRect] = useState(null);
  const [imgSize, setImgSize] = useState({ w: 1, h: 1 });
  const [saveStatus, setSaveStatus] = useState("idle");
  const [editingId, setEditingId] = useState(null);
  const thumbnailUrl = videoId ? getThumbnailUrl(videoId) : null;

  useEffect(() => {
    if (!videoId) return;
    getRoi(videoId).then((r) => {
      if (r.data.rois?.length) setRois(r.data.rois);
    }).catch(() => {});
  }, [videoId]);

  useEffect(() => {
    drawCanvas();
  }, [rois, currentRect]);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const drawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    rois.forEach((roi, i) => {
      const color = ROI_COLORS[i % ROI_COLORS.length];
      const x = roi.x * canvas.width;
      const y = roi.y * canvas.height;
      const w = roi.w * canvas.width;
      const h = roi.h * canvas.height;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = color + "22";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = color;
      ctx.font = "bold 12px 'DM Sans', sans-serif";
      ctx.fillText(roi.name, x + 4, y + 16);
    });

    if (currentRect) {
      const color = ROI_COLORS[rois.length % ROI_COLORS.length];
      const x = currentRect.x * canvas.width;
      const y = currentRect.y * canvas.height;
      const w = currentRect.w * canvas.width;
      const h = currentRect.h * canvas.height;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
      ctx.fillStyle = color + "15";
      ctx.fillRect(x, y, w, h);
    }
  };

  const onMouseDown = (e) => {
    const pos = getPos(e);
    setDrawing(true);
    setStartPt(pos);
    setCurrentRect(null);
  };

  const onMouseMove = (e) => {
    if (!drawing || !startPt) return;
    const pos = getPos(e);
    setCurrentRect({
      x: Math.min(startPt.x, pos.x),
      y: Math.min(startPt.y, pos.y),
      w: Math.abs(pos.x - startPt.x),
      h: Math.abs(pos.y - startPt.y),
    });
  };

  const onMouseUp = () => {
    if (!currentRect || currentRect.w < 0.01 || currentRect.h < 0.01) {
      setDrawing(false);
      setCurrentRect(null);
      return;
    }
    const newRoi = {
      roi_id: `roi_${roiIdCounter++}`,
      name: `Zone ${String.fromCharCode(64 + rois.length + 1)}`,
      ...currentRect,
    };
    setRois((prev) => [...prev, newRoi]);
    setDrawing(false);
    setCurrentRect(null);
    setStartPt(null);
  };

  const deleteRoi = (roi_id) => setRois((prev) => prev.filter((r) => r.roi_id !== roi_id));
  const updateName = (roi_id, name) => setRois((prev) => prev.map((r) => r.roi_id === roi_id ? { ...r, name } : r));

  const handleSave = async () => {
    if (!videoId) return;
    setSaveStatus("saving");
    try {
      await saveRoi(videoId, rois);
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch {
      setSaveStatus("error");
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-bold text-2xl text-white">Shelf Zone Setup</h1>
          <p className="text-[#8892a4] text-sm mt-1">Draw regions of interest (ROI) on the video frame.</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleSave}
            disabled={!videoId || rois.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-[#141820] border border-[#1e2530] hover:border-[#00d4ff40] disabled:opacity-40 text-sm text-white rounded-lg transition-all"
          >
            {saveStatus === "saving" ? <Loader2 size={14} className="animate-spin text-[#4a5568]" />
              : saveStatus === "saved" ? <><CheckCircle size={14} className="text-[#00e676]" /> Saved</>
              : saveStatus === "error" ? <><AlertCircle size={14} className="text-[#ff3d71]" /> Error</>
              : <><Save size={14} /> Save Zones</>}
          </button>
          <button
            onClick={async () => { await handleSave(); navigate("/run-analysis"); }}
            disabled={!videoId || rois.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-[#00d4ff] hover:bg-[#00b8db] disabled:opacity-40 text-[#0a0c10] font-bold text-sm rounded-lg transition-all"
          >
            Continue <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {!videoId && (
        <div className="bg-[#ff3d7110] border border-[#ff3d7130] rounded-xl p-4 text-sm text-[#ff3d71]">
          No video selected. Go back and upload a video first.
        </div>
      )}

      <div className="grid grid-cols-3 gap-5">
        {/* Canvas */}
        <div className="col-span-2 bg-[#141820] border border-[#1e2530] rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#1e2530]">
            <Grid3x3 size={13} className="text-[#4a5568]" />
            <span className="text-xs font-mono text-[#4a5568]">CLICK & DRAG TO DRAW ZONE</span>
          </div>
          <div className="relative">
            {thumbnailUrl && (
              <img
                src={thumbnailUrl}
                alt="frame"
                className="w-full block"
                onLoad={(e) => setImgSize({ w: e.target.naturalWidth, h: e.target.naturalHeight })}
              />
            )}
            {!thumbnailUrl && (
              <div className="w-full h-48 flex items-center justify-center text-[#4a5568] text-sm">
                Upload a video first
              </div>
            )}
            <canvas
              ref={canvasRef}
              width={800}
              height={450}
              className="absolute inset-0 w-full h-full cursor-crosshair"
              onMouseDown={onMouseDown}
              onMouseMove={onMouseMove}
              onMouseUp={onMouseUp}
              onMouseLeave={onMouseUp}
            />
          </div>
        </div>

        {/* ROI list */}
        <div className="bg-[#141820] border border-[#1e2530] rounded-xl flex flex-col">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1e2530]">
            <span className="text-xs font-mono text-[#4a5568] uppercase tracking-wider">Zones ({rois.length})</span>
            <span className="text-xs text-[#4a5568]">Draw on canvas</span>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {rois.length === 0 && (
              <p className="text-xs text-[#4a5568] text-center py-8">No zones yet.<br/>Draw on the canvas to add.</p>
            )}
            {rois.map((roi, i) => {
              const color = ROI_COLORS[i % ROI_COLORS.length];
              return (
                <div key={roi.roi_id} className="bg-[#0f1318] border border-[#1e2530] rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: color }} />
                    {editingId === roi.roi_id ? (
                      <input
                        autoFocus
                        value={roi.name}
                        onChange={(e) => updateName(roi.roi_id, e.target.value)}
                        onBlur={() => setEditingId(null)}
                        className="flex-1 bg-[#1e2530] text-white text-xs px-2 py-1 rounded outline-none"
                      />
                    ) : (
                      <span
                        className="flex-1 text-xs font-medium text-white cursor-pointer hover:text-[#00d4ff]"
                        onClick={() => setEditingId(roi.roi_id)}
                      >
                        {roi.name}
                      </span>
                    )}
                    <button onClick={() => deleteRoi(roi.roi_id)}>
                      <Trash2 size={13} className="text-[#ff3d71] hover:text-red-400" />
                    </button>
                  </div>
                  <div className="text-[10px] font-mono text-[#4a5568] space-y-0.5">
                    <div>x:{roi.x.toFixed(3)} y:{roi.y.toFixed(3)}</div>
                    <div>w:{roi.w.toFixed(3)} h:{roi.h.toFixed(3)}</div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="px-3 pb-3">
            <p className="text-[10px] text-[#4a5568] text-center">
              Coords are normalized [0, 1]
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
