import type { ComponentType } from "react";
import { registerAvRunners } from "./runners";
import { AudioConverter } from "./components/AudioConverter";
import { AudioCompressor } from "./components/AudioCompressor";
import { WaveformViewer } from "./components/WaveformViewer";
import { ContactSheet } from "./components/ContactSheet";
import { SceneDetector } from "./components/SceneDetector";
import { VideoScreenshots } from "./components/VideoScreenshots";
import { SmartRenamer } from "./components/SmartRenamer";
import { BatchProcessor } from "./components/BatchProcessor";
import { ChromaKeyStudio } from "./components/ChromaKeyStudio";

// Register the long-job runners as soon as the AV area is imported, so the
// shared queue can execute audio conversion, compression, contact sheets,
// scene detection, frame extraction and batch files.
registerAvRunners();

/** Audio & video utilities: conversion, waveforms, scenes, frames, batch… */
export const TOOL_UI_AV: Record<string, ComponentType> = {
  "audio-converter": AudioConverter,
  "audio-compressor": AudioCompressor,
  "waveform-viewer": WaveformViewer,
  "contact-sheet": ContactSheet,
  "scene-detector": SceneDetector,
  "video-screenshots": VideoScreenshots,
  "smart-renamer": SmartRenamer,
  "batch-processor": BatchProcessor,
  "background-studio": ChromaKeyStudio,
};
