import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Upload, FileVideo, CheckCircle, Loader2, AlertCircle, ArrowRight, Film } from "lucide-react";
import { uploadVideo } from "../lib/api";
import { useSession } from "../context/SessionContext";

export default function UploadPreview() {
  const navigate = useNavigate();
  const { setVideoId, setVideoMeta } = useSession();
  const fileRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("idle"); // idle | uploading | done | error
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");

  const handleFile = (f) => {
    if (!f) return;
    const ext = f.name.split(".").pop().toLowerCase();
    if (!["mp4", "avi", "mov", "mkv"].includes(ext)) {
      setError("Only .mp4, .avi, .mov, .mkv files are supported.");
      return;
    }
    setFile(f);
    setError("");
    setPreviewUrl(URL.createObjectURL(f));
    doUpload(f);
  };

  const doUpload = async (f) => {
    setStatus("uploading");
    setProgress(0);
    try {
      const res = await uploadVideo(f, setProgress);
      const data = res.data;
      setMeta(data);
      setVideoId(data.video_id);
      setVideoMeta(data);
      setStatus("done");
    } catch (e) {
      setError(e.response?.data?.detail || e.message || "Upload failed");
      setStatus("error");
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  };

  const formatDuration = (s) => {
    const m = Math.floor(s / 60);
    const sec = Math.round(s % 60);
    return `${m}m ${sec}s`;
  };

  const formatSize = (bytes) => {
    if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${(bytes / 1024).toFixed(0)} KB`;
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-white">Upload Video</h1>
        <p className="text-[#8892a4] text-sm mt-1">Upload a retail store recording for analysis.</p>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => status === "idle" && fileRef.current?.click()}
        className={`relative border-2 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center cursor-pointer transition-all ${
          dragging
            ? "border-[#00d4ff] bg-[#00d4ff08]"
            : status === "done"
            ? "border-[#00e676] bg-[#00e67608]"
            : status === "error"
            ? "border-[#ff3d71] bg-[#ff3d7108]"
            : "border-[#1e2530] bg-[#141820] hover:border-[#00d4ff44]"
        }`}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".mp4,.avi,.mov,.mkv"
          className="hidden"
          onChange={(e) => handleFile(e.target.files[0])}
        />
        {status === "idle" && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-[#1e2530] flex items-center justify-center mb-4">
              <FileVideo size={28} className="text-[#00d4ff]" />
            </div>
            <p className="font-display font-semibold text-white mb-1">Drop your video here</p>
            <p className="text-[#4a5568] text-sm">or click to browse · MP4, AVI, MOV, MKV · max 500MB</p>
          </>
        )}
        {status === "uploading" && (
          <>
            <Loader2 size={32} className="text-[#00d4ff] animate-spin mb-3" />
            <p className="font-semibold text-white">{file?.name}</p>
            <p className="text-[#4a5568] text-sm mt-1">Uploading... {progress}%</p>
            <div className="w-64 h-1.5 bg-[#1e2530] rounded-full mt-3 overflow-hidden">
              <div
                className="h-full bg-[#00d4ff] rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </>
        )}
        {status === "done" && (
          <>
            <CheckCircle size={32} className="text-[#00e676] mb-3" />
            <p className="font-semibold text-white">{file?.name}</p>
            <p className="text-[#00e676] text-sm mt-1">Upload complete</p>
          </>
        )}
        {status === "error" && (
          <>
            <AlertCircle size={32} className="text-[#ff3d71] mb-3" />
            <p className="font-semibold text-[#ff3d71]">Upload failed</p>
            <p className="text-sm text-[#4a5568] mt-1 text-center max-w-xs">{error}</p>
            <button
              onClick={(e) => { e.stopPropagation(); setStatus("idle"); setError(""); setFile(null); }}
              className="mt-3 text-xs text-[#00d4ff] underline"
            >
              Try again
            </button>
          </>
        )}
      </div>

      {/* Video preview + metadata */}
      {status === "done" && meta && (
        <div className="grid grid-cols-2 gap-5">
          {/* Preview */}
          <div className="bg-[#141820] border border-[#1e2530] rounded-xl overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#1e2530]">
              <Film size={13} className="text-[#4a5568]" />
              <span className="text-xs font-mono text-[#4a5568]">PREVIEW</span>
            </div>
            <video
              src={previewUrl}
              controls
              className="w-full max-h-48 object-contain bg-black"
            />
          </div>

          {/* Metadata */}
          <div className="bg-[#141820] border border-[#1e2530] rounded-xl p-4">
            <p className="text-xs font-mono text-[#4a5568] uppercase tracking-wider mb-3">Video Metadata</p>
            <div className="space-y-2.5">
              {[
                ["Filename", meta.filename],
                ["Resolution", `${meta.width} × ${meta.height}`],
                ["FPS", meta.fps],
                ["Duration", formatDuration(meta.duration)],
                ["Frames", meta.frame_count?.toLocaleString()],
                ["File size", formatSize(meta.file_size)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between items-center">
                  <span className="text-xs text-[#4a5568]">{k}</span>
                  <span className="text-xs font-mono text-white">{v}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t border-[#1e2530]">
              <p className="text-[10px] font-mono text-[#4a5568]">ID: {meta.video_id?.slice(0, 16)}...</p>
            </div>
          </div>
        </div>
      )}

      {/* CTA */}
      {status === "done" && (
        <button
          onClick={() => navigate("/shelf-zones")}
          className="w-full flex items-center justify-center gap-2 py-3 bg-[#00d4ff] hover:bg-[#00b8db] text-[#0a0c10] font-display font-bold rounded-xl transition-all glow-cyan"
        >
          Continue to ROI Setup <ArrowRight size={16} />
        </button>
      )}
    </div>
  );
}
