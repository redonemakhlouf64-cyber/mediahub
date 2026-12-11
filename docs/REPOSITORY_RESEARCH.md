# Repository Research

**204 audited repositories** across 124 categories. Full records: [`research/repository-directory.json`](../research/repository-directory.json) · human list: [`research/repository-directory.md`](../research/repository-directory.md).

## Method

1. Discovery via GitHub search across the 100 required research categories (editors, downloaders, enhancement, generation, audio, subtitles, design, OCR, queues, storage, WebGPU/WASM, and more).
2. Metadata fetched from the GitHub API (`gh api repos/...`): license, last push, stars/forks, language.
3. Manual assessment of dependencies, hardware needs, browser/local capability, credentials/paid requirements, offline capability, security risk and license compatibility with an MIT project.
4. Rejections recorded in `research/rejected-repositories.md`.

## Headline numbers

- Repositories audited: **204**
- Distinct licenses: **19** (top: MIT×88, Apache-2.0×34, NOASSERTION×21, GPL-3.0×18, BSD-3-Clause×9)
- Stale/abandoned (no meaningful activity): **49**
- Assessed not production-suitable: **25**
- Requires paid services: **2**
- Requires API credentials: **8**

## What this means for the platform

- Core integration favors **permissive, active, browser-capable** projects (FFmpeg ecosystem, hls.js, wavesurfer-class libraries, queue/storage primitives).
- **Downloader projects** are treated as *reference implementations for the provider layer*, never copied blindly: ToS risk, auth-bypass patterns and archived status were disqualifiers for several candidates (see rejected list).
- **Copyleft and unclear-licensed** repos are documented but kept out of the core (see LICENSE_AUDIT.md).
- **AI models** have separate weight licenses — see MODEL_CATALOG.md; non-commercial weights are excluded from production defaults.

## By category

### AI design assistants (2)

- [Penpot](https://github.com/penpot/penpot) — `MPL-2.0` · Clojure · 2026-12-10 · 63360★
- [aedifex](https://github.com/TangSY/aedifex) — `MIT` · TypeScript · 2026-12-09 · 102★

### AI prompt generation / prompt libraries (2)

- [prompts.chat (formerly awesome-chatgpt-prompts)](https://github.com/f/prompts.chat) — `NOASSERTION` · MDX · 2026-12-10 · 179753★
- [Promptflow](https://github.com/microsoft/promptflow) — `MIT` · Python · 2026-11-22 · 11289★

### AI translation (2)

- [LibreTranslate](https://github.com/LibreTranslate/LibreTranslate) — `AGPL-3.0` · Python · 2026-12-01 · 17959★
- [Firefox Translations (mozilla/translations)](https://github.com/mozilla/translations) — `MPL-2.0` · C++ · 2026-11-27 · 388★

### AI video generation (5)

- [Wan-Video/Wan2.1](https://github.com/Wan-Video/Wan2.1) — `Apache-2.0` · Python · 2026-03-05 · 17607★
- [zai-org/CogVideo](https://github.com/zai-org/CogVideo) — `Apache-2.0` · Python · 2025-11-04 · 13257★
- [Tencent-Hunyuan/HunyuanVideo](https://github.com/Tencent-Hunyuan/HunyuanVideo) — `NOASSERTION` · Python · 2026-10-08 · 12886★
- [guoyww/AnimateDiff](https://github.com/guoyww/AnimateDiff) — `Apache-2.0` · Python · 2024-07-31 · 12308★
- [Lightricks/LTX-Video](https://github.com/Lightricks/LTX-Video) — `Apache-2.0` · Python · 2026-11-02 · 11657★

### AI writing tools (1)

- [WordFlow](https://github.com/poloclub/wordflow) — `MIT` · TypeScript · 2026-04-07 · 275★

### Animated text / kinetic typography (1)

- [codrops-kinetic-typo](https://github.com/marioecg/codrops-kinetic-typo) — `MIT` · JavaScript · 2022-12-12 · 184★

### Audio enhancement (1)

- [pedalboard](https://github.com/spotify/pedalboard) — `GPL-3.0` · C++ · 2026-11-09 · 6545★

### Audio generation (1)

- [stable-audio-tools](https://github.com/Stability-AI/stable-audio-tools) — `MIT` · Python · 2026-11-01 · 3927★

### Audio noise reduction (2)

- [rnnoise](https://github.com/xiph/rnnoise) — `BSD-3-Clause` · C · 2025-02-22 · 5997★
- [noisereduce](https://github.com/timsainb/noisereduce) — `MIT` · Python · 2025-08-19 · 1887★

### Audio source separation (1)

- [demucs](https://github.com/facebookresearch/demucs) — `MIT` · Python · 2024-04-24 · 10442★

### Audio worklet / Web Audio effects (2)

- [Tonejs/Tone.js](https://github.com/Tonejs/Tone.js) — `MIT` · TypeScript · 2026-12-05 · 15040★
- [GoogleChromeLabs/web-audio-samples](https://github.com/GoogleChromeLabs/web-audio-samples) — `Apache-2.0` · JavaScript · 2026-12-03 · 760★

### Background removal (images) (1)

- [rembg](https://github.com/danielgatis/rembg) — `MIT` · Python · 2026-12-09 · 26085★

### Batch download / queue systems (2)

- [aria2/aria2](https://github.com/aria2/aria2) — `GPL-2.0` · C++ · 2026-06-25 · 43776★
- [marcopiovanello/yt-dlp-web-ui](https://github.com/marcopiovanello/yt-dlp-web-ui) — `GPL-3.0` · Go · 2026-08-21 · 2591★

### Batch processing frameworks (1)

- [Dask](https://github.com/dask/dask) — `BSD-3-Clause` · Python · 2026-12-10 · 13974★

### Browser AI inference (2)

- [WebLLM](https://github.com/mlc-ai/web-llm) — `Apache-2.0` · TypeScript · 2026-11-20 · 19459★
- [Transformers.js](https://github.com/huggingface/transformers.js) — `Apache-2.0` · JavaScript · 2026-12-10 · 16491★

### Browser media processing libraries (2)

- [Vanilagy/mediabunny](https://github.com/Vanilagy/mediabunny) — `MPL-2.0` · TypeScript · 2026-12-09 · 7635★
- [gpac/mp4box.js](https://github.com/gpac/mp4box.js) — `BSD-3-Clause` · TypeScript · 2026-12-09 · 2488★

### Browser-based video editing (4)

- [OpenCut](https://github.com/OpenCut-app/OpenCut) — `MIT` · TypeScript · 2026-09-24 · 100250★
- [Remotion](https://github.com/remotion-dev/remotion) — `Remotion License (source-available)` · TypeScript · 2026-12-10 · 78842★
- [kuldeeprajput-dev/cutnora](https://github.com/kuldeeprajput-dev/cutnora) — `MIT` · TypeScript · 2026-10-13 · 135★
- [framecrafter/framecrafter](https://github.com/framecrafter/framecrafter) — `MIT` · TypeScript · 2023-06-24 · 50★

### Canvas/WebGL compositing & effects (2)

- [pixijs/pixijs](https://github.com/pixijs/pixijs) — `MIT` · TypeScript · 2026-12-01 · 49065★
- [Fabric.js](https://github.com/fabricjs/fabric.js) — `MIT` · TypeScript · 2026-12-08 · 31582★

### Color correction / HDR processing (1)

- [colour](https://github.com/colour-science/colour) — `BSD-3-Clause` · Python · 2026-12-08 · 2717★

### Color grading (LUTs, open grading tools) (1)

- [OpenColorIO](https://github.com/AcademySoftwareFoundation/OpenColorIO) — `BSD-3-Clause` · C++ · 2026-10-01 · 2163★

### Compression artifact reduction / deblocking (1)

- [FBCNN](https://github.com/jiaxi-jiang/FBCNN) — `Apache-2.0` · Python · 2024-04-19 · 541★

### Compression optimization tools (1)

- [Squoosh](https://github.com/GoogleChromeLabs/squoosh) — `Apache-2.0` · TypeScript · 2026-12-06 · 26287★

### Contact sheet generation (gap-fill) (1)

- [amietn/vcsi](https://github.com/amietn/vcsi) — `MIT` · Python · 2026-07-21 · 649★

### Creative workflow automation (1)

- [n8n-io/n8n](https://github.com/n8n-io/n8n) — `NOASSERTION` · TypeScript · 2026-12-10 · 213650★

### Creative workflow automation (Node-RED/Temporal-style) (1)

- [Node-RED](https://github.com/node-red/node-red) — `Apache-2.0` · JavaScript · 2026-12-08 · 23967★

### Document-to-image conversion (1)

- [Gotenberg](https://github.com/gotenberg/gotenberg) — `MIT` · Go · 2026-12-08 · 13758★

### Duplicate detection (perceptual hashing) (1)

- [elisemercury/Duplicate-Image-Finder](https://github.com/elisemercury/Duplicate-Image-Finder) — `MIT` · Python · 2025-11-17 · 549★

### FFmpeg WebAssembly builds (ffmpeg.wasm etc.) (1)

- [ffmpegwasm/ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) — `MIT` · C · 2026-09-29 · 18026★

### FFmpeg interfaces/wrappers (3)

- [kkroening/ffmpeg-python](https://github.com/kkroening/ffmpeg-python) — `Apache-2.0` · Python · 2024-08-04 · 11031★
- [fluent-ffmpeg/node-fluent-ffmpeg](https://github.com/fluent-ffmpeg/node-fluent-ffmpeg) — `MIT` · JavaScript · 2025-05-22 · 8223★
- [arthenica/ffmpeg-kit](https://github.com/arthenica/ffmpeg-kit) — `LGPL-3.0` · C · 2026-07-02 · 5860★

### Face enhancement (1)

- [CodeFormer](https://github.com/sczhou/CodeFormer) — `NOASSERTION (NTU S-Lab 1.0, non-commercial)` · Python · 2025-11-18 · 18289★

### Face restoration (1)

- [GFPGAN](https://github.com/TencentARC/GFPGAN) — `NOASSERTION (Apache-2.0 per LICENSE file)` · Python · 2024-07-26 · 37725★

### Facebook media handling (2)

- [vikas5914/Facebook-Video-Downloader](https://github.com/vikas5914/Facebook-Video-Downloader) — `MIT` · HTML · 2023-11-11 · 235★
- [bellingcat/facebook-downloader](https://github.com/bellingcat/facebook-downloader) — `GPL-3.0` · Python · 2023-10-12 · 40★

### FastAPI backend scaffolds (1)

- [fastapi/full-stack-fastapi-template](https://github.com/fastapi/full-stack-fastapi-template) — `MIT` · TypeScript · 2026-12-09 · 46456★

### File storage / object storage adapters (2)

- [MinIO](https://github.com/minio/minio) — `AGPL-3.0` · Go · 2026-04-24 · 61303★
- [SeaweedFS](https://github.com/seaweedfs/seaweedfs) — `Apache-2.0` · Go · 2026-12-10 · 36501★

### File upload systems (2)

- [tusd](https://github.com/tus/tusd) — `MIT` · Go · 2026-12-02 · 3933★
- [tus-js-client](https://github.com/tus/tus-js-client) — `MIT` · JavaScript · 2026-12-02 · 2642★

### Frame interpolation (1)

- [Practical-RIFE](https://github.com/hzwer/Practical-RIFE) — `MIT` · Python · 2026-08-27 · 1068★

### GIF creation/optimization (1)

- [gifenc](https://github.com/mattdesl/gifenc) — `MIT` · JavaScript · 2024-09-19 · 438★

### GIF/animation editors (1)

- [piskelapp/piskel](https://github.com/piskelapp/piskel) — `Apache-2.0` · TypeScript · 2026-12-10 · 13058★

### Green-screen / chroma key processing (1)

- [gl-chromakey](https://github.com/bhj/gl-chromakey) — `MIT` · TypeScript · 2026-02-28 · 31★

### Icon libraries (2)

- [lucide-icons/lucide](https://github.com/lucide-icons/lucide) — `NOASSERTION` · TypeScript · 2026-12-10 · 26423★
- [tabler/tabler-icons](https://github.com/tabler/tabler-icons) — `MIT` · JavaScript · 2026-12-09 · 22991★

### Image colorization (1)

- [DeOldify](https://github.com/jantic/DeOldify) — `MIT` · Python · 2024-10-19 · 18439★

### Image conversion / format conversion (3)

- [FFmpeg](https://github.com/FFmpeg/FFmpeg) — `NOASSERTION` · C · 2026-12-10 · 69169★
- [ImageMagick](https://github.com/ImageMagick/ImageMagick) — `NOASSERTION` · C · 2026-12-10 · 18059★
- [imgproxy](https://github.com/imgproxy/imgproxy) — `Apache-2.0` · Go · 2026-12-09 · 11244★

### Image denoising (1)

- [oidn](https://github.com/RenderKit/oidn) — `Apache-2.0` · C++ · 2026-12-04 · 2136★

### Image filters / retouching (2)

- [darktable](https://github.com/darktable-org/darktable) — `GPL-3.0` · C · 2026-12-10 · 13596★
- [jspaint](https://github.com/1j01/jspaint) — `MIT` · JavaScript · 2026-07-19 · 7946★

### Image generation (general) (1)

- [generative-models](https://github.com/Stability-AI/generative-models) — `MIT` · Python · 2025-12-16 · 27361★

### Image restoration (1)

- [SwinIR](https://github.com/JingyunLiang/SwinIR) — `Apache-2.0` · Python · 2024-05-14 · 5647★

### Image text extraction (1)

- [EasyOCR](https://github.com/JaidedAI/EasyOCR) — `Apache-2.0` · Python · 2026-11-13 · 30204★

### Image upscaling (1)

- [waifu2x-ncnn-vulkan](https://github.com/nihui/waifu2x-ncnn-vulkan) — `MIT` · C++ · 2026-04-13 · 3528★

### Image-to-image generation (1)

- [pytorch-CycleGAN-and-pix2pix](https://github.com/junyanz/pytorch-CycleGAN-and-pix2pix) — `NOASSERTION (BSD-3-Clause text)` · Python · 2025-08-06 · 25288★

### Image-to-video pipelines (1)

- [Stability-AI/generative-models](https://github.com/Stability-AI/generative-models) — `MIT` · Python · 2025-12-16 · 27361★

### Instagram media handling (1)

- [instaloader/instaloader](https://github.com/instaloader/instaloader) — `MIT` · Python · 2026-12-01 · 14092★

### Job queues (3)

- [Celery](https://github.com/celery/celery) — `NOASSERTION` · Python · 2026-12-09 · 29343★
- [RQ (Redis Queue)](https://github.com/rq/rq) — `NOASSERTION` · Python · 2026-12-10 · 10716★
- [BullMQ](https://github.com/taskforcesh/bullmq) — `MIT` · TypeScript · 2026-12-10 · 9669★

### Lip synchronization (video) (2)

- [Rudrabha/Wav2Lip](https://github.com/Rudrabha/Wav2Lip) — `UNCLEAR` · Python · 2025-06-22 · 13311★
- [bytedance/LatentSync](https://github.com/bytedance/LatentSync) — `Apache-2.0` · Python · 2025-06-20 · 6391★

### Logo generation (1)

- [logocreator](https://github.com/Nutlope/logocreator) — `UNCLEAR` · TypeScript · 2026-10-23 · 9022★

### Media URL parsing libraries (1)

- [radiovisual/get-video-id](https://github.com/radiovisual/get-video-id) — `MIT` · JavaScript · 2026-12-07 · 206★

### Media accessibility (caption/a11y tooling) (1)

- [Whisper](https://github.com/openai/whisper) — `MIT` · Python · 2026-08-31 · 114462★

### Media accessibility tooling (1)

- [videojs/video.js](https://github.com/videojs/video.js) — `NOASSERTION` · TypeScript · 2026-12-10 · 40305★

### Media downloading / download managers (2)

- [agalwood/Motrix](https://github.com/agalwood/Motrix) — `NOASSERTION` · TypeScript · 2026-12-08 · 59409★
- [mikf/gallery-dl](https://github.com/mikf/gallery-dl) — `GPL-2.0` · Python · 2026-12-04 · 20836★

### Media metadata extraction in browser (2)

- [mp4box.js](https://github.com/gpac/mp4box.js) — `BSD-3-Clause` · TypeScript · 2026-12-09 · 2488★
- [mediainfo.js](https://github.com/buzz/mediainfo.js) — `BSD-2-Clause` · TypeScript · 2026-11-15 · 883★

### Media preview libraries (1)

- [Video.js](https://github.com/videojs/video.js) — `NOASSERTION` · TypeScript · 2026-12-10 · 40305★

### Metadata inspection (2)

- [ExifTool](https://github.com/exiftool/exiftool) — `GPL-3.0` · Perl · 2026-12-08 · 5386★
- [exiftool-vendored.js](https://github.com/photostructure/exiftool-vendored.js) — `MIT` · TypeScript · 2026-12-05 · 561★

### Model management / model registries / model hubs (2)

- [MLflow](https://github.com/mlflow/mlflow) — `Apache-2.0` · Python · 2026-12-10 · 29173★
- [huggingface_hub](https://github.com/huggingface/huggingface_hub) — `Apache-2.0` · Python · 2026-12-10 · 4120★

### Motion graphics / animation libraries (3)

- [anime](https://github.com/juliangarnier/anime) — `MIT` · JavaScript · 2026-12-08 · 75636★
- [lottie-web](https://github.com/airbnb/lottie-web) — `MIT` · JavaScript · 2025-09-01 · 32857★
- [Motion Canvas](https://github.com/motion-canvas/motion-canvas) — `MIT` · TypeScript · 2026-07-02 · 20879★

### Motion tracking (1)

- [Track-Anything](https://github.com/gaomingqi/Track-Anything) — `MIT` · Python · 2025-12-13 · 7011★

### Multi-track timeline editor libraries (1)

- [OpenCut-app/OpenCut](https://github.com/OpenCut-app/OpenCut) — `MIT` · TypeScript · 2026-09-24 · 100233★

### Music generation (1)

- [audiocraft](https://github.com/facebookresearch/audiocraft) — `MIT` · Python · 2026-03-03 · 24019★

### OCR (1)

- [Tesseract.js](https://github.com/naptha/tesseract.js) — `Apache-2.0` · JavaScript · 2026-05-17 · 38897★

### ONNX / NCNN inference runtimes (1)

- [Tencent/ncnn](https://github.com/Tencent/ncnn) — `NOASSERTION` · C++ · 2026-12-09 · 24177★

### ONNX / TensorRT inference runtimes (1)

- [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime) — `MIT` · C++ · 2026-12-10 · 91★

### Object removal (image/video) (3)

- [lama](https://github.com/advimman/lama) — `Apache-2.0` · Jupyter Notebook · 2025-02-05 · 10442★
- [ProPainter](https://github.com/sczhou/ProPainter) — `NOASSERTION (NTU S-Lab 1.0, non-commercial)` · Python · 2026-10-27 · 7151★
- [inpaint-web](https://github.com/lxfater/inpaint-web) — `GPL-3.0` · TypeScript · 2025-12-23 · 6142★

### Object segmentation (3)

- [segment-anything](https://github.com/facebookresearch/segment-anything) — `Apache-2.0` · Jupyter Notebook · 2024-09-18 · 55240★
- [Segment Anything 2 (SAM 2)](https://github.com/facebookresearch/sam2) — `Apache-2.0` · Jupyter Notebook · 2026-05-30 · 20328★
- [sam2](https://github.com/facebookresearch/sam2) — `Apache-2.0` · Jupyter Notebook · 2026-05-30 · 20326★

### PDF processing (2)

- [PDF.js](https://github.com/mozilla/pdf.js) — `Apache-2.0` · JavaScript · 2026-12-10 · 54270★
- [pdf-lib](https://github.com/Hopding/pdf-lib) — `MIT` · TypeScript · 2024-07-17 · 8719★

### Pinterest media handling (1)

- [limkokhole/pinterest-downloader](https://github.com/limkokhole/pinterest-downloader) — `MIT` · Python · 2024-08-09 · 457★

### Poster / graphic design (Canva alternative) (1)

- [canvix](https://github.com/mir-ashiq/canvix) — `MIT` · TypeScript · 2026-12-10 · 965★

### QR/barcode generation (1)

- [node-qrcode](https://github.com/soldair/node-qrcode) — `MIT` · JavaScript · 2024-08-23 · 8196★

### React + Vite + TypeScript UI foundations (2)

- [shadcn-ui/ui](https://github.com/shadcn-ui/ui) — `MIT` · TypeScript · 2026-12-10 · 130415★
- [radix-ui/primitives](https://github.com/radix-ui/primitives) — `MIT` · TypeScript · 2026-12-09 · 19836★

### Reddit media handling (2)

- [JohannesPertl/reddit-video-download-bot](https://github.com/JohannesPertl/reddit-video-download-bot) — `MIT` · Python · 2021-02-20 · 309★
- [thisisppn/reddit-media-downloader](https://github.com/thisisppn/reddit-media-downloader) — `UNCLEAR` · Python · 2024-04-22 · 35★

### Redis queues / worker patterns (1)

- [rq/rq](https://github.com/rq/rq) — `NOASSERTION` · Python · 2026-12-10 · 10716★

### Scene detection (1)

- [Breakthrough/PySceneDetect](https://github.com/Breakthrough/PySceneDetect) — `BSD-3-Clause` · Python · 2026-12-05 · 5802★

### Self-hosted media servers (1)

- [jellyfin/jellyfin](https://github.com/jellyfin/jellyfin) — `GPL-2.0` · C# · 2026-12-09 · 60352★

### Slow motion / motion compensation (1)

- [Zooming-Slow-Mo-CVPR-2020](https://github.com/Mukosame/Zooming-Slow-Mo-CVPR-2020) — `GPL-3.0` · Python · 2021-09-05 · 930★

### Sound effect generation (1)

- [MMAudio](https://github.com/hkchengrex/MMAudio) — `MIT` · Python · 2026-02-23 · 2389★

### Speech-to-text (2)

- [whisper.cpp](https://github.com/ggml-org/whisper.cpp) — `MIT` · C++ · 2026-12-10 · 56087★
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper) — `MIT` · Python · 2026-11-25 · 27394★

### Sticker creation tools (1)

- [sticker-forge](https://github.com/CatsJuice/sticker-forge) — `MIT` · JavaScript · 2026-08-01 · 771★

### Streaming/protocol handling (HLS/DASH) for legit direct URLs (4)

- [video-dev/hls.js](https://github.com/video-dev/hls.js) — `NOASSERTION` · TypeScript · 2026-12-10 · 17088★
- [nilaoda/N_m3u8DL-RE](https://github.com/nilaoda/N_m3u8DL-RE) — `MIT` · C# · 2026-11-23 · 9204★
- [shaka-project/shaka-player](https://github.com/shaka-project/shaka-player) — `Apache-2.0` · JavaScript · 2026-12-10 · 8295★
- [videojs/http-streaming](https://github.com/videojs/http-streaming) — `NOASSERTION` · JavaScript · 2026-11-23 · 2669★

### Subtitle editing web apps (1)

- [laubonghaudoi/subtitle-editor](https://github.com/laubonghaudoi/subtitle-editor) — `MIT` · TypeScript · 2026-12-03 · 60★

### Subtitle generation (1)

- [pyvideotrans](https://github.com/jianchang512/pyvideotrans) — `GPL-3.0` · Python · 2026-12-10 · 20019★

### Subtitle synchronization (1)

- [whisperX](https://github.com/m-bain/whisperX) — `BSD-2-Clause` · Python · 2026-11-21 · 26633★

### Subtitle translation (1)

- [subtitleedit](https://github.com/SubtitleEdit/subtitleedit) — `MIT` · C# · 2026-12-10 · 15278★

### Talking avatars / digital humans (3)

- [KlingAIResearch/LivePortrait](https://github.com/KlingAIResearch/LivePortrait) — `NOASSERTION` · Python · 2026-06-01 · 19720★
- [OpenTalker/SadTalker](https://github.com/OpenTalker/SadTalker) — `UNCLEAR` · Python · 2024-06-26 · 14238★
- [TMElyralab/MuseTalk](https://github.com/TMElyralab/MuseTalk) — `MIT` · Python · 2026-11-30 · 7190★

### TensorRT conversion tools (1)

- [wang-xinyu/tensorrtx](https://github.com/wang-xinyu/tensorrtx) — `MIT` · C++ · 2026-08-18 · 7857★

### Text-to-image generation (1)

- [stable-diffusion](https://github.com/CompVis/stable-diffusion) — `NOASSERTION (CreativeML OpenRAIL-M)` · Jupyter Notebook · 2024-06-18 · 73622★

### Text-to-speech (3)

- [Coqui TTS](https://github.com/coqui-ai/TTS) — `MPL-2.0` · Python · 2024-08-16 · 46337★
- [piper](https://github.com/rhasspy/piper) — `MIT` · C++ · 2025-08-26 · 11346★
- [kokoro-tts](https://github.com/nazdridoy/kokoro-tts) — `MIT` · Python · 2026-08-22 · 2077★

### Thumbnail creation tools (1)

- [orcanva](https://github.com/TheOrcDev/orcanva) — `MIT` · TypeScript · 2026-12-07 · 162★

### TikTok media handling (2)

- [JoeanAmier/TikTokDownloader](https://github.com/JoeanAmier/TikTokDownloader) — `GPL-3.0` · JavaScript · 2026-12-02 · 18013★
- [avilash/TikTokAPI-Python](https://github.com/avilash/TikTokAPI-Python) — `MIT` · Python · 2023-04-13 · 507★

### Timeline editing libraries (3)

- [mifi/editly](https://github.com/mifi/editly) — `MIT` · TypeScript · 2025-05-12 · 5677★
- [AcademySoftwareFoundation/OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO) — `Apache-2.0` · C++ · 2026-12-09 · 2151★
- [react-timeline-editor](https://github.com/xzdarcy/react-timeline-editor) — `MIT` · TypeScript · 2026-12-06 · 802★

### Typography / open-license fonts (2)

- [inter](https://github.com/rsms/inter) — `OFL-1.1` · Python · 2024-11-19 · 20172★
- [JetBrainsMono](https://github.com/JetBrains/JetBrainsMono) — `OFL-1.1` · Shell · 2025-01-31 · 13253★

### Video background segmentation (1)

- [RobustVideoMatting](https://github.com/PeterL1n/RobustVideoMatting) — `GPL-3.0` · Python · 2024-04-02 · 9700★

### Video chapter generation (1)

- [antoyang/VidChapters](https://github.com/antoyang/VidChapters) — `MIT` · Jupyter Notebook · 2023-11-13 · 216★

### Video compression (2)

- [paulpacifico/shutter-encoder](https://github.com/paulpacifico/shutter-encoder) — `GPL-3.0` · Java · 2026-12-07 · 2972★
- [addyosmani/video-compress](https://github.com/addyosmani/video-compress) — `MIT` · TypeScript · 2025-02-07 · 237★

### Video denoising (1)

- [fastdvdnet](https://github.com/m-tassano/fastdvdnet) — `MIT` · Python · 2024-03-02 · 694★

### Video downloading (2)

- [soimort/you-get](https://github.com/soimort/you-get) — `NOASSERTION` · Python · 2026-11-15 · 56845★
- [iawia002/lux](https://github.com/iawia002/lux) — `MIT` · Go · 2026-03-29 · 31879★

### Video editors (desktop/CLI) (6)

- [mifi/lossless-cut](https://github.com/mifi/lossless-cut) — `GPL-2.0` · TypeScript · 2026-12-09 · 46911★
- [mltframework/shotcut](https://github.com/mltframework/shotcut) — `GPL-3.0` · C++ · 2026-12-09 · 15909★
- [MoviePy](https://github.com/Zulko/moviepy) — `MIT` · Python · 2026-08-26 · 15292★
- [OpenShot/openshot-qt](https://github.com/OpenShot/openshot-qt) — `NOASSERTION` · Python · 2026-12-10 · 6920★
- [auto-editor](https://github.com/WyattBlue/auto-editor) — `Unlicense` · Nim · 2026-12-08 · 6384★
- [KDE/kdenlive](https://github.com/KDE/kdenlive) — `GPL-3.0` · C++ · 2026-12-10 · 6285★

### Video enhancement suites (4)

- [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) — `BSD-3-Clause` · Python · 2024-08-06 · 38079★
- [video2x](https://github.com/k4yt3x/video2x) — `AGPL-3.0` · C++ · 2026-03-07 · 23051★
- [REAL-Video-Enhancer](https://github.com/TNTwise/REAL-Video-Enhancer) — `AGPL-3.0` · Python · 2026-11-17 · 2492★
- [vapoursynth](https://github.com/vapoursynth/vapoursynth) — `LGPL-2.1` · C++ · 2026-12-05 · 2143★

### Video matting / segmentation (5)

- [google-ai-edge/mediapipe](https://github.com/google-ai-edge/mediapipe) — `Apache-2.0` · C++ · 2026-12-10 · 38093★
- [facebookresearch/sam2](https://github.com/facebookresearch/sam2) — `Apache-2.0` · Python · 2026-05-30 · 20326★
- [PeterL1n/RobustVideoMatting](https://github.com/PeterL1n/RobustVideoMatting) — `GPL-3.0` · Python · 2024-04-02 · 9700★
- [ZhengPeng7/BiRefNet](https://github.com/ZhengPeng7/BiRefNet) — `MIT` · Python · 2026-12-05 · 4505★
- [ZHKKKe/MODNet](https://github.com/ZHKKKe/MODNet) — `Apache-2.0` · Python · 2024-05-06 · 4392★

### Video quality measurement (1)

- [VMAF](https://github.com/Netflix/vmaf) — `NOASSERTION` · C · 2026-12-01 · 5685★

### Video stabilization (1)

- [gyroflow](https://github.com/gyroflow/gyroflow) — `GPL-3.0` · Rust · 2026-12-02 · 9832★

### Video summarization (2)

- [KaiyangZhou/pytorch-vsumm-reinforce](https://github.com/KaiyangZhou/pytorch-vsumm-reinforce) — `MIT` · Python · 2023-12-11 · 503★
- [Milkshiift/YouTubeTLDR](https://github.com/Milkshiift/YouTubeTLDR) — `MIT` · Rust · 2026-06-18 · 257★

### Video super-resolution (2)

- [VideoSuperResolution](https://github.com/LoSealL/VideoSuperResolution) — `MIT` · Python · 2020-09-11 · 1687★
- [EGVSR](https://github.com/Thmen/EGVSR) — `MIT` · Python · 2026-08-27 · 957★

### Video transcoding (1)

- [HandBrake/HandBrake](https://github.com/HandBrake/HandBrake) — `NOASSERTION` · C · 2026-12-10 · 25322★

### Video upscaling (1)

- [dandere2x](https://github.com/akai-katto/dandere2x) — `GPL-3.0` · Python · 2026-12-05 · 1508★

### Video/promo template projects (1)

- [editly](https://github.com/mifi/editly) — `MIT` · TypeScript · 2025-05-12 · 5677★

### Vimeo/Dailymotion/Twitch/SoundCloud/other source handling (3)

- [streamlink/streamlink](https://github.com/streamlink/streamlink) — `BSD-2-Clause` · Python · 2026-12-08 · 12037★
- [lay295/TwitchDownloader](https://github.com/lay295/TwitchDownloader) — `MIT` · C# · 2026-12-02 · 4185★
- [zackradisic/node-soundcloud-downloader](https://github.com/zackradisic/node-soundcloud-downloader) — `MIT` · TypeScript · 2023-01-24 · 151★

### Vocal removal (1)

- [ultimatevocalremovergui](https://github.com/Anjok07/ultimatevocalremovergui) — `MIT` · Python · 2026-10-06 · 27611★

### Voice conversion (2)

- [Retrieval-based-Voice-Conversion-WebUI](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI) — `MIT` · Python · 2026-08-04 · 39557★
- [OpenVoice](https://github.com/myshell-ai/OpenVoice) — `MIT` · Python · 2025-04-19 · 38419★

### Waveform rendering libraries (1)

- [katspaugh/wavesurfer.js](https://github.com/katspaugh/wavesurfer.js) — `BSD-3-Clause` · TypeScript · 2026-12-09 · 10496★

### WebAssembly media processing (1)

- [ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) — `MIT` · C · 2026-09-29 · 18026★

### WebCodecs editing libraries (3)

- [WebAV-Tech/WebAV](https://github.com/WebAV-Tech/WebAV) — `MIT` · TypeScript · 2026-01-10 · 2107★
- [mp4-muxer](https://github.com/vanilagy/mp4-muxer) — `MIT` · TypeScript · 2025-09-21 · 620★
- [webm-muxer](https://github.com/vanilagy/webm-muxer) — `MIT` · TypeScript · 2025-07-03 · 341★

### WebGPU inference (1)

- [TensorFlow.js](https://github.com/tensorflow/tfjs) — `Apache-2.0` · TypeScript · 2026-06-23 · 19163★

### WebGPU video/image processing (1)

- [gatewai-dev/framefields](https://github.com/gatewai-dev/framefields) — `Apache-2.0` · TypeScript · 2026-11-18 · 535★

### Workflow orchestration (3)

- [n8n](https://github.com/n8n-io/n8n) — `NOASSERTION` · TypeScript · 2026-12-10 · 213651★
- [ComfyUI](https://github.com/Comfy-Org/ComfyUI) — `GPL-3.0` · Python · 2026-12-10 · 150747★
- [Apache Airflow](https://github.com/apache/airflow) — `Apache-2.0` · Python · 2026-12-10 · 47886★

### X/Twitter media handling (3)

- [FxEmbed/FxTwitter](https://github.com/FxEmbed/FxTwitter) — `MIT` · TypeScript · 2026-12-10 · 6096★
- [d60/twikit](https://github.com/d60/twikit) — `MIT` · Python · 2026-03-10 · 4807★
- [h4ckninja/twitter-video-downloader](https://github.com/h4ckninja/twitter-video-downloader) — `UNCLEAR` · Python · 2021-07-17 · 217★

### YouTube media handling (2)

- [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) — `Unlicense` · Python · 2026-12-09 · 214376★
- [jely2002/youtube-dl-gui](https://github.com/jely2002/youtube-dl-gui) — `AGPL-3.0` · Rust · 2026-10-31 · 9849★

### yt-dlp-style extractor frameworks (2)

- [ytdl-org/youtube-dl](https://github.com/ytdl-org/youtube-dl) — `Unlicense` · Python · 2026-11-28 · 141749★
- [TeamNewPipe/NewPipeExtractor](https://github.com/TeamNewPipe/NewPipeExtractor) — `GPL-3.0` · Java · 2026-12-09 · 2105★

