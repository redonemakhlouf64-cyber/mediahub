import { useParams } from "react-router-dom";
import { StudioShell } from "./StudioShell";

const AREAS: Record<string, { toolId: string; roadmap: string[] }> = {
  image: {
    toolId: "ai-image-studio",
    roadmap: [
      "Model registry with license + VRAM requirements per model",
      "Text-to-image and image-to-image through the local backend",
      "Inpainting / outpainting and background replacement",
      "Upscaling and face restoration (GPU)",
      "Browser demo models (small ONNX) as a no-GPU fallback",
    ],
  },
  video: {
    toolId: "ai-video-enhance",
    roadmap: [
      "Hardware detection panel (GPU, VRAM, acceleration APIs)",
      "Upscale 2x/4x with measured input/output resolution reporting",
      "Frame interpolation and FPS conversion (RIFE-class)",
      "Denoise, deblock, sharpen and color restoration",
      "Before/after comparison with real processing time stats",
    ],
  },
  "video-gen": {
    toolId: "ai-video-gen",
    roadmap: [
      "VRAM requirement display before launching heavy jobs",
      "Text-to-video and image-to-video with open models",
      "Camera and motion presets, storyboard generation",
      "Honest failure reporting — no fake generations",
    ],
  },
  tts: {
    toolId: "ai-tts",
    roadmap: [
      "Piper-class local TTS with voice picker",
      "SSML-free plain text synthesis with speed/pitch",
      "Export WAV/MP3; subtitle alignment from phonemes",
    ],
  },
  transcription: {
    toolId: "ai-transcription",
    roadmap: [
      "Whisper-class transcription with word timestamps",
      "SRT/VTT output feeding the Subtitle Studio",
      "Speaker labels where the model supports them",
    ],
  },
  separation: {
    toolId: "ai-separation",
    roadmap: [
      "Vocal / instrumental split",
      "Multi-stem separation (drums, bass, other)",
      "Stem export as separate audio files",
    ],
  },
  music: {
    toolId: "ai-music",
    roadmap: [
      "Music generation from text prompts (open models)",
      "Sound-effect generation",
      "License display for every generated asset",
    ],
  },
  translate: {
    toolId: "ai-translate",
    roadmap: [
      "Subtitle batch translation with glossary",
      "RTL-aware rendering for Arabic/Hebrew",
      "Offline neural translation via the backend",
    ],
  },
  writing: {
    toolId: "ai-write",
    roadmap: [
      "Titles, descriptions and hashtag drafts",
      "Prompt builder presets for image/video models",
      "Optional LLM endpoint connection (user-provided)",
    ],
  },
};

export function AiWorkspace() {
  const { area } = useParams();
  const cfg = AREAS[area ?? ""] ?? AREAS.image;
  return <StudioShell toolId={cfg.toolId} roadmap={cfg.roadmap} />;
}
