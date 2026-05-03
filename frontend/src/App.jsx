import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { SessionProvider } from "./context/SessionContext";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import UploadPreview from "./pages/UploadPreview";
import ShelfZoneSetup from "./pages/ShelfZoneSetup";
import RunAnalysis from "./pages/RunAnalysis";
import Results from "./pages/Results";

export default function App() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="upload" element={<UploadPreview />} />
            <Route path="shelf-zones" element={<ShelfZoneSetup />} />
            <Route path="run-analysis" element={<RunAnalysis />} />
            <Route path="results" element={<Results />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </SessionProvider>
  );
}
