import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Home, Upload, Grid3x3, Play, BarChart2,
  Cpu, ChevronRight
} from "lucide-react";
import { useSession } from "../context/SessionContext";

const NAV = [
  { to: "/", label: "Home", icon: Home, exact: true },
  { to: "/upload", label: "Upload Video", icon: Upload },
  { to: "/shelf-zones", label: "Shelf Zones", icon: Grid3x3 },
  { to: "/run-analysis", label: "Run Analysis", icon: Play },
  { to: "/results", label: "Results", icon: BarChart2 },
];

export default function Layout() {
  const location = useLocation();
  const { videoId, runId } = useSession();

  return (
    <div className="flex h-screen bg-[#0a0c10] overflow-hidden font-body">
      {/* Sidebar */}
      <aside className="w-60 flex-shrink-0 flex flex-col bg-[#0f1318] border-r border-[#1e2530]">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-[#1e2530]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#00d4ff22] border border-[#00d4ff44] flex items-center justify-center">
              <Cpu size={16} className="text-[#00d4ff]" />
            </div>
            <div>
              <p className="font-display font-bold text-sm text-white leading-none">RetailVision</p>
              <p className="text-[10px] text-[#4a5568] mt-0.5 font-mono">Behavior Analysis</p>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {NAV.map(({ to, label, icon: Icon, exact }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 group ${
                  isActive
                    ? "bg-[#00d4ff15] text-[#00d4ff] border border-[#00d4ff30]"
                    : "text-[#8892a4] hover:text-white hover:bg-[#ffffff08]"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={16} className={isActive ? "text-[#00d4ff]" : "group-hover:text-white"} />
                  <span className="font-medium">{label}</span>
                  {isActive && <ChevronRight size={12} className="ml-auto text-[#00d4ff]" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Session info */}
        <div className="px-4 py-3 border-t border-[#1e2530] space-y-1">
          <p className="text-[10px] text-[#4a5568] uppercase tracking-widest font-mono">Session</p>
          <div className="text-[11px] font-mono space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[#4a5568]">VIDEO</span>
              <span className="text-[#00d4ff] truncate">{videoId ? videoId.slice(0, 8) + "..." : "—"}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[#4a5568]">RUN</span>
              <span className="text-[#00e676] truncate">{runId ? runId.slice(0, 8) + "..." : "—"}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Topbar */}
        <header className="h-12 flex items-center px-6 bg-[#0f1318] border-b border-[#1e2530] flex-shrink-0">
          <div className="flex items-center gap-2 text-sm text-[#4a5568]">
            {location.pathname.split("/").filter(Boolean).map((seg, i, arr) => (
              <span key={seg} className="flex items-center gap-2">
                {i > 0 && <ChevronRight size={12} />}
                <span className={i === arr.length - 1 ? "text-white capitalize" : "capitalize"}>
                  {seg.replace(/-/g, " ")}
                </span>
              </span>
            ))}
            {location.pathname === "/" && <span className="text-white">Home</span>}
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
