import { createContext, useContext, useState } from "react";

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [videoId, setVideoId] = useState(null);
  const [runId, setRunId] = useState(null);
  const [videoMeta, setVideoMeta] = useState(null);

  return (
    <SessionContext.Provider value={{ videoId, setVideoId, runId, setRunId, videoMeta, setVideoMeta }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
