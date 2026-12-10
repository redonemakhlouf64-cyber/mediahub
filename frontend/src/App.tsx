import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { Dashboard } from "./pages/Dashboard";
import { ToolsCatalog } from "./pages/ToolsCatalog";
import { ToolPage } from "./pages/ToolPage";
import { Downloader } from "./pages/Downloader";
import { Queue } from "./pages/Queue";
import { HistoryPage } from "./pages/HistoryPage";
import { Favorites } from "./pages/Favorites";
import { Projects } from "./pages/Projects";
import { SettingsPage } from "./pages/SettingsPage";
import { HelpPage } from "./pages/HelpPage";
import { VideoEditor } from "./pages/studios/VideoEditor";
import { ImageStudio } from "./pages/studios/ImageStudio";
import { AudioStudio } from "./pages/studios/AudioStudio";
import { DesignStudio } from "./pages/studios/DesignStudio";
import { SubtitleStudio } from "./pages/studios/SubtitleStudio";
import { AiWorkspace } from "./pages/studios/AiWorkspace";

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/tools" element={<ToolsCatalog />} />
          <Route path="/tools/:toolId" element={<ToolPage />} />
          <Route path="/downloader" element={<Downloader />} />
          <Route path="/queue" element={<Queue />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/help" element={<HelpPage />} />

          <Route path="/video-editor" element={<VideoEditor />} />
          <Route path="/image-studio" element={<ImageStudio />} />
          <Route path="/audio-studio" element={<AudioStudio />} />
          <Route path="/design-studio" element={<DesignStudio />} />
          <Route path="/subtitle-studio" element={<SubtitleStudio />} />
          <Route path="/background-studio" element={<ToolPage fixedToolId="background-studio" />} />

          <Route path="/ai/:area" element={<AiWorkspace />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
