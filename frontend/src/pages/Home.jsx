import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getHealth, getModelStatus } from "../lib/api";
import { Cpu, Upload, Grid3x3, Play, BarChart2, CheckCircle, XCircle, Loader2, ArrowRight } from "lucide-react";

const STEPS = [
  { icon: Upload,   label: "1. Upload Video",  desc: "MP4 / AVI",         to: "/upload" },
  { icon: Grid3x3,  label: "2. Shelf Zones",   desc: "Vẽ vùng kệ (ROI)", to: "/shelf-zones" },
  { icon: Play,     label: "3. Run Analysis",  desc: "YOLOv8 + ML model", to: "/run-analysis" },
  { icon: BarChart2,label: "4. Results",       desc: "Video + event log",  to: "/results" },
];

export default function Home() {
  const navigate = useNavigate();
  const [backendOk, setBackendOk] = useState(null);
  const [modelStatus, setModelStatus] = useState(null);

  useEffect(() => {
    getHealth().then(() => setBackendOk(true)).catch(() => setBackendOk(false));
    getModelStatus().then((r) => setModelStatus(r.data)).catch(() => setModelStatus(null));
  }, []);

  return (
    <div className="max-w-3xl mx-auto space-y-6">

      {/* Title */}
      <div>
        <h1 className="font-display font-bold text-2xl text-white">Customer Behavior Analysis</h1>
        <p className="text-[#8892a4] text-sm mt-1">
          YOLOv8-pose skeleton tracking + ML action recognition · Retail store demo
        </p>
      </div>

      {/* Status row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-[#141820] border border-[#1e2530] rounded-xl px-4 py-3 flex items-center gap-3">
          <Cpu size={15} className="text-[#4a5568] flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-[#4a5568] font-mono uppercase tracking-wider">Backend</p>
            {backendOk === null
              ? <p className="text-sm text-[#4a5568] flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Checking...</p>
              : backendOk
              ? <p className="text-sm text-[#00e676] flex items-center gap-1"><CheckCircle size={13} /> Online</p>
              : <p className="text-sm text-[#ff3d71] flex items-center gap-1"><XCircle size={13} /> Offline</p>}
          </div>
        </div>

        <div className="bg-[#141820] border border-[#1e2530] rounded-xl px-4 py-3 flex items-center gap-3">
          <Cpu size={15} className="text-[#4a5568] flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-[#4a5568] font-mono uppercase tracking-wider">AI Model</p>
            {!modelStatus
              ? <p className="text-sm text-[#4a5568] flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Loading...</p>
              : modelStatus.loaded
              ? <p className="text-sm text-[#00e676] flex items-center gap-1"><CheckCircle size={13} /> {modelStatus.num_classes} classes · {modelStatus.num_features} features</p>
              : <p className="text-sm text-[#ff3d71] flex items-center gap-1"><XCircle size={13} /> Not loaded</p>}
          </div>
        </div>
      </div>

      {/* Pipeline */}
      <div>
        <p className="text-xs font-mono text-[#4a5568] uppercase tracking-wider mb-3">Pipeline</p>
        <div className="grid grid-cols-4 gap-3">
          {STEPS.map((step) => (
            <button
              key={step.to}
              onClick={() => navigate(step.to)}
              className="bg-[#141820] border border-[#1e2530] hover:border-[#00d4ff40] hover:bg-[#141820ee] rounded-xl p-4 text-left transition-all group"
            >
              <step.icon size={16} className="text-[#00d4ff] mb-3" />
              <p className="text-sm font-semibold text-white leading-tight">{step.label}</p>
              <p className="text-xs text-[#4a5568] mt-1">{step.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Start button */}
      <button
        onClick={() => navigate("/upload")}
        className="flex items-center gap-2 px-5 py-2.5 bg-[#00d4ff] hover:bg-[#00b8db] text-[#0a0c10] font-bold text-sm rounded-lg transition-all"
      >
        Bắt đầu <ArrowRight size={14} />
      </button>
    </div>
  );
}
