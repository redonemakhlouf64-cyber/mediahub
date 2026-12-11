# License Audit

Audited **204** repositories (generated from `research/repository-directory.json`).

Kaleido Studio is MIT. Integration policy:

- **permissive** (MIT/Apache/BSD/ISC/MPL/LGPL-as-library): eligible for direct use or as an isolated dependency.
- **copyleft** (GPL/AGPL/SSPL): never linked into the core; only eligible as a *separate process* communicating over IPC/HTTP with a documented isolation boundary, or not at all.
- **non-commercial / research-only**: excluded from production integration; listed for reference.
- **unclear** (missing/NOASSERTION license): excluded from production until the license file is verified; documented here.

## Totals

| Bucket | Count |
| --- | --- |
| permissive | 132 |
| copyleft | 27 |
| other | 5 |
| non-commercial | 2 |
| unclear | 26 |

## Permissive — eligible

Safe to depend on or port, keeping copyright notices.

- [AcademySoftwareFoundation/OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO) — `Apache-2.0` · 2026-12-09
  - compatibility: Apache-2.0 is MIT-compatible (permissive with patent grant).
- [Apache Airflow](https://github.com/apache/airflow) — `Apache-2.0` · 2026-12-10
  - compatibility: Apache-2.0 - compatible with MIT project.
- [Breakthrough/PySceneDetect](https://github.com/Breakthrough/PySceneDetect) — `BSD-3-Clause` · 2026-12-05
  - compatibility: BSD-3-Clause - MIT-compatible.
- [BullMQ](https://github.com/taskforcesh/bullmq) — `MIT` · 2026-12-10
  - compatibility: MIT - fully compatible with MIT project.
- [Dask](https://github.com/dask/dask) — `BSD-3-Clause` · 2026-12-10
  - compatibility: BSD-3-Clause - fully compatible with MIT project.
- [DeOldify](https://github.com/jantic/DeOldify) — `MIT` · 2024-10-19
  - compatibility: MIT — compatible; verify artistic-model weight terms on HF mirror
- [EGVSR](https://github.com/Thmen/EGVSR) — `MIT` · 2026-08-27
  - compatibility: MIT code is fully MIT-compatible; confirm weights terms before redistribution.
- [EasyOCR](https://github.com/JaidedAI/EasyOCR) — `Apache-2.0` · 2026-11-13
  - compatibility: Apache-2.0 - compatible with MIT project.
- [FBCNN](https://github.com/jiaxi-jiang/FBCNN) — `Apache-2.0` · 2024-04-19
  - compatibility: Apache-2.0 code — MIT-compatible with notice retention; confirm pre-trained weights distribution terms.
- [Firefox Translations (mozilla/translations)](https://github.com/mozilla/translations) — `MPL-2.0` · 2026-11-27
  - compatibility: MPL-2.0 - file-level weak copyleft: compatible with MIT project as long as modifications to MPL-covered files are published; unmodified use needs no contamination.
- [FxEmbed/FxTwitter](https://github.com/FxEmbed/FxTwitter) — `MIT` · 2026-12-10
  - compatibility: MIT - compatible.
- [GoogleChromeLabs/web-audio-samples](https://github.com/GoogleChromeLabs/web-audio-samples) — `Apache-2.0` · 2026-12-03
  - compatibility: Apache-2.0 - MIT-compatible.
- [Gotenberg](https://github.com/gotenberg/gotenberg) — `MIT` · 2026-12-08
  - compatibility: MIT - compatible with MIT project.
- [JohannesPertl/reddit-video-download-bot](https://github.com/JohannesPertl/reddit-video-download-bot) — `MIT` · 2021-02-20 — *API credentials, not production-suitable*
  - compatibility: MIT - compatible, but abandoned.
- [KaiyangZhou/pytorch-vsumm-reinforce](https://github.com/KaiyangZhou/pytorch-vsumm-reinforce) — `MIT` · 2023-12-11 — *not production-suitable*
  - compatibility: MIT - fully compatible.
- [Lightricks/LTX-Video](https://github.com/Lightricks/LTX-Video) — `Apache-2.0` · 2026-11-02
  - compatibility: Repo code Apache-2.0 (MIT-compatible); LTX-2 series ships under a separate Lightricks license - check before bundling weights.
- [MLflow](https://github.com/mlflow/mlflow) — `Apache-2.0` · 2026-12-10
  - compatibility: Apache-2.0 - compatible with MIT project.
- [MMAudio](https://github.com/hkchengrex/MMAudio) — `MIT` · 2026-02-23
  - compatibility: MIT — code compatible; verify individual checkpoint licenses on release
- [Milkshiift/YouTubeTLDR](https://github.com/Milkshiift/YouTubeTLDR) — `MIT` · 2026-06-18 — *API credentials*
  - compatibility: MIT - compatible.
- [Node-RED](https://github.com/node-red/node-red) — `Apache-2.0` · 2026-12-08
  - compatibility: Apache-2.0 - compatible with MIT project.
- [OpenColorIO](https://github.com/AcademySoftwareFoundation/OpenColorIO) — `BSD-3-Clause` · 2026-10-01
  - compatibility: BSD-3-Clause — MIT-compatible with attribution retention.
- [OpenCut-app/OpenCut](https://github.com/OpenCut-app/OpenCut) — `MIT` · 2026-09-24
  - compatibility: MIT - compatible.
- [OpenVoice](https://github.com/myshell-ai/OpenVoice) — `MIT` · 2025-04-19
  - compatibility: MIT code; OpenVoice V2 weights under CC-BY-NC (non-commercial) — incompatible with commercial MIT product unless re-licensed
- [PDF.js](https://github.com/mozilla/pdf.js) — `Apache-2.0` · 2026-12-10
  - compatibility: Apache-2.0 - compatible with MIT project.
- [Penpot](https://github.com/penpot/penpot) — `MPL-2.0` · 2026-12-10
  - compatibility: MPL-2.0 - file-level weak copyleft: generally compatible with MIT distribution if modifications to MPL files are shared; no contamination of your own files.
- [Practical-RIFE](https://github.com/hzwer/Practical-RIFE) — `MIT` · 2026-08-27
  - compatibility: MIT code and (per README) MIT-licensed trained models — fully MIT-compatible.
- [Promptflow](https://github.com/microsoft/promptflow) — `MIT` · 2026-11-22 — *API credentials*
  - compatibility: MIT - compatible with MIT project.
- [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) — `BSD-3-Clause` · 2024-08-06
  - compatibility: BSD-3-Clause code is MIT-compatible; weights (realesrgan-x4plus) are distributed under the repo's terms — verify before commercial bundling.
- [Retrieval-based-Voice-Conversion-WebUI](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI) — `MIT` · 2026-08-04
  - compatibility: MIT code, but pre-trained models are typically released for non-commercial/research use only
- [SeaweedFS](https://github.com/seaweedfs/seaweedfs) — `Apache-2.0` · 2026-12-10
  - compatibility: Apache-2.0 - fully compatible with MIT project.
- [Squoosh](https://github.com/GoogleChromeLabs/squoosh) — `Apache-2.0` · 2026-12-06
  - compatibility: Apache-2.0 - compatible with MIT project.
- [Stability-AI/generative-models](https://github.com/Stability-AI/generative-models) — `MIT` · 2025-12-16
  - compatibility: Repo detected MIT (verify LICENSE file); SVD model weights are under Stability AI Community License (free under $1M revenue) - weights not MIT.
- [SwinIR](https://github.com/JingyunLiang/SwinIR) — `Apache-2.0` · 2024-05-14
  - compatibility: Apache-2.0 is MIT-compatible (notice retention required).
- [TMElyralab/MuseTalk](https://github.com/TMElyralab/MuseTalk) — `MIT` · 2026-11-30
  - compatibility: Code MIT (MIT-compatible); model weights distributed under separate terms - verify MuseTalk checkpoint license.
- [TensorFlow.js](https://github.com/tensorflow/tfjs) — `Apache-2.0` · 2026-06-23
  - compatibility: Apache-2.0 - compatible with MIT project.
- [Tesseract.js](https://github.com/naptha/tesseract.js) — `Apache-2.0` · 2026-05-17
  - compatibility: Apache-2.0 wrapper (Tesseract engine itself Apache-2.0) - compatible with MIT project.
- [Tonejs/Tone.js](https://github.com/Tonejs/Tone.js) — `MIT` · 2026-12-05
  - compatibility: MIT - fully compatible.
- [Track-Anything](https://github.com/gaomingqi/Track-Anything) — `MIT` · 2025-12-13
  - compatibility: Repo MIT, but bundled XMem is NTU S-Lab (non-commercial) and E2FGVI has its own terms — transitive non-commercial licenses block commercial use.
- [Transformers.js](https://github.com/huggingface/transformers.js) — `Apache-2.0` · 2026-12-10
  - compatibility: Apache-2.0 - compatible with MIT project.
- [Vanilagy/mediabunny](https://github.com/Vanilagy/mediabunny) — `MPL-2.0` · 2026-12-09
  - compatibility: MPL-2.0 - file-level copyleft: modifications to mediabunny files must be shared, but linking with MIT code is fine. Compatible with care.
- [VideoSuperResolution](https://github.com/LoSealL/VideoSuperResolution) — `MIT` · 2020-09-11 — *not production-suitable*
  - compatibility: MIT — compatible in principle, but dead code with TF1 dependency is not viable.
- [Wan-Video/Wan2.1](https://github.com/Wan-Video/Wan2.1) — `Apache-2.0` · 2026-03-05
  - compatibility: Code Apache-2.0; Wan2.1 weights also stated Apache-2.0 in README - confirm per model card before redistribution.
- [WebAV-Tech/WebAV](https://github.com/WebAV-Tech/WebAV) — `MIT` · 2026-01-10
  - compatibility: MIT - fully compatible.
- [WebLLM](https://github.com/mlc-ai/web-llm) — `Apache-2.0` · 2026-11-20
  - compatibility: Apache-2.0 - compatible with MIT project.
- [Whisper](https://github.com/openai/whisper) — `MIT` · 2026-08-31
  - compatibility: MIT - fully compatible with MIT project.
- [WordFlow](https://github.com/poloclub/wordflow) — `MIT` · 2026-04-07 — *API credentials, not production-suitable*
  - compatibility: MIT - compatible with MIT project.
- [ZHKKKe/MODNet](https://github.com/ZHKKKe/MODNet) — `Apache-2.0` · 2024-05-06
  - compatibility: Apache-2.0 - MIT-compatible (verify checkpoint terms).
- [ZhengPeng7/BiRefNet](https://github.com/ZhengPeng7/BiRefNet) — `MIT` · 2026-12-05
  - compatibility: Code MIT - compatible; checkpoints have separate licenses on HF - verify each.
- [addyosmani/video-compress](https://github.com/addyosmani/video-compress) — `MIT` · 2025-02-07
  - compatibility: MIT - compatible.
- [aedifex](https://github.com/TangSY/aedifex) — `MIT` · 2026-12-09 — *API credentials, not production-suitable*
  - compatibility: MIT - compatible with MIT project.
- [amietn/vcsi](https://github.com/amietn/vcsi) — `MIT` · 2026-07-21
  - compatibility: MIT - compatible.
- [anime](https://github.com/juliangarnier/anime) — `MIT` · 2026-12-08
  - compatibility: MIT — fully compatible
- [antoyang/VidChapters](https://github.com/antoyang/VidChapters) — `MIT` · 2023-11-13 — *not production-suitable*
  - compatibility: MIT - compatible (dataset has its own terms - check).
- [arthenica/ffmpeg-kit](https://github.com/arthenica/ffmpeg-kit) — `LGPL-3.0` · 2026-07-02 — *not production-suitable*
  - compatibility: LGPL-3.0 - dynamic linking possible but not MIT-clean; archived anyway.
- [audiocraft](https://github.com/facebookresearch/audiocraft) — `MIT` · 2026-03-03
  - compatibility: MIT code; MusicGen/AudioGen weights often CC-BY-NC 4.0 — non-commercial restriction on outputs' underlying model use
- [avilash/TikTokAPI-Python](https://github.com/avilash/TikTokAPI-Python) — `MIT` · 2023-04-13 — *not production-suitable*
  - compatibility: MIT - compatible, but abandoned.
- [bytedance/LatentSync](https://github.com/bytedance/LatentSync) — `Apache-2.0` · 2025-06-20
  - compatibility: Code Apache-2.0 (MIT-compatible); LatentSync checkpoint license on HF must be verified separately.
- [canvix](https://github.com/mir-ashiq/canvix) — `MIT` · 2026-12-10
  - compatibility: MIT — compatible (Penpot excluded per brief; this is the MIT alternative)
- [codrops-kinetic-typo](https://github.com/marioecg/codrops-kinetic-typo) — `MIT` · 2022-12-12
  - compatibility: MIT — compatible; GSAP core now free for all uses
- [colour](https://github.com/colour-science/colour) — `BSD-3-Clause` · 2026-12-08
  - compatibility: BSD-3-Clause — fully MIT-compatible with attribution retention.
- [d60/twikit](https://github.com/d60/twikit) — `MIT` · 2026-03-10 — *API credentials, not production-suitable*
  - compatibility: MIT - compatible, but usage policy is the blocker.
- [demucs](https://github.com/facebookresearch/demucs) — `MIT` · 2024-04-24
  - compatibility: MIT — compatible; model weights also MIT
- [editly](https://github.com/mifi/editly) — `MIT` · 2025-05-12
  - compatibility: MIT — compatible
- [elisemercury/Duplicate-Image-Finder](https://github.com/elisemercury/Duplicate-Image-Finder) — `MIT` · 2025-11-17
  - compatibility: MIT - compatible.
- [exiftool-vendored.js](https://github.com/photostructure/exiftool-vendored.js) — `MIT` · 2026-12-05
  - compatibility: MIT wrapper - compatible with MIT target. Note the vendored exiftool binary itself is GPL-3.0 (distributed as separate executable, aggregation).
- [facebookresearch/sam2](https://github.com/facebookresearch/sam2) — `Apache-2.0` · 2026-05-30
  - compatibility: Code and checkpoints Apache-2.0 (confirm per model card) - MIT-compatible.
- [fastapi/full-stack-fastapi-template](https://github.com/fastapi/full-stack-fastapi-template) — `MIT` · 2026-12-09
  - compatibility: MIT - fully compatible.
- [fastdvdnet](https://github.com/m-tassano/fastdvdnet) — `MIT` · 2024-03-02
  - compatibility: MIT — fully compatible; check pre-trained weights (trained on DAVIS/SIDD-style data) redistribution terms.
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper) — `MIT` · 2026-11-25
  - compatibility: MIT — fully compatible (weights MIT as well)
- [ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) — `MIT` · 2026-09-29
  - compatibility: MIT (wrapper) - compatible with MIT target; the bundled FFmpeg core is LGPL/GPL - verify which core build you ship (ffmpeg.wasm ships a LGPL-compatible core by default; confirm).
- [ffmpegwasm/ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) — `MIT` · 2026-09-29
  - compatibility: MIT glue; FFmpeg core LGPL/GPL - acceptable for client-side use as separate module, verify distribution implications.
- [fluent-ffmpeg/node-fluent-ffmpeg](https://github.com/fluent-ffmpeg/node-fluent-ffmpeg) — `MIT` · 2025-05-22 — *not production-suitable*
  - compatibility: MIT - compatible, but archived.
- [framecrafter/framecrafter](https://github.com/framecrafter/framecrafter) — `MIT` · 2023-06-24 — *not production-suitable*
  - compatibility: MIT - compatible.
- [gatewai-dev/framefields](https://github.com/gatewai-dev/framefields) — `Apache-2.0` · 2026-11-18
  - compatibility: Apache-2.0 - MIT-compatible.
- [generative-models](https://github.com/Stability-AI/generative-models) — `MIT` · 2025-12-16
  - compatibility: Code MIT (compatible); weights often under Stability AI Community License with revenue thresholds — commercial product must review weight licenses.
- [gifenc](https://github.com/mattdesl/gifenc) — `MIT` · 2024-09-19
  - compatibility: MIT — fully compatible
- [gl-chromakey](https://github.com/bhj/gl-chromakey) — `MIT` · 2026-02-28
  - compatibility: MIT — fully compatible.
- [google-ai-edge/mediapipe](https://github.com/google-ai-edge/mediapipe) — `Apache-2.0` · 2026-12-10
  - compatibility: Apache-2.0 code - MIT-compatible; Google model assets have their own terms.
- [gpac/mp4box.js](https://github.com/gpac/mp4box.js) — `BSD-3-Clause` · 2026-12-09
  - compatibility: BSD-3-Clause - MIT-compatible.
- [guoyww/AnimateDiff](https://github.com/guoyww/AnimateDiff) — `Apache-2.0` · 2024-07-31 — *not production-suitable*
  - compatibility: Apache-2.0 code; underlying SD/CLIP checkpoints carry their own licenses (OpenRAIL/creative).
- [huggingface_hub](https://github.com/huggingface/huggingface_hub) — `Apache-2.0` · 2026-12-10
  - compatibility: Apache-2.0 - compatible with MIT project.
- [iawia002/lux](https://github.com/iawia002/lux) — `MIT` · 2026-03-29
  - compatibility: MIT - fully compatible.
- [imgproxy](https://github.com/imgproxy/imgproxy) — `Apache-2.0` · 2026-12-09
  - compatibility: Apache-2.0 - fully compatible with MIT project.
- [instaloader/instaloader](https://github.com/instaloader/instaloader) — `MIT` · 2026-12-01 — *API credentials*
  - compatibility: MIT - compatible.
- [jspaint](https://github.com/1j01/jspaint) — `MIT` · 2026-07-19
  - compatibility: MIT — compatible
- [katspaugh/wavesurfer.js](https://github.com/katspaugh/wavesurfer.js) — `BSD-3-Clause` · 2026-12-09
  - compatibility: BSD-3-Clause - MIT-compatible.
- [kkroening/ffmpeg-python](https://github.com/kkroening/ffmpeg-python) — `Apache-2.0` · 2024-08-04
  - compatibility: Apache-2.0 - MIT-compatible.
- [kokoro-tts](https://github.com/nazdridoy/kokoro-tts) — `MIT` · 2026-08-22
  - compatibility: MIT code; Kokoro-82M weights Apache-2.0 (voice packs vary) — compatible
- [kuldeeprajput-dev/cutnora](https://github.com/kuldeeprajput-dev/cutnora) — `MIT` · 2026-10-13
  - compatibility: MIT - compatible.
- [lama](https://github.com/advimman/lama) — `Apache-2.0` · 2025-02-05
  - compatibility: Apache-2.0 code is MIT-compatible; big-lama weights distributed under the repo's terms — verify.
- [laubonghaudoi/subtitle-editor](https://github.com/laubonghaudoi/subtitle-editor) — `MIT` · 2026-12-03
  - compatibility: MIT - fully compatible.
- [lay295/TwitchDownloader](https://github.com/lay295/TwitchDownloader) — `MIT` · 2026-12-02
  - compatibility: MIT - compatible.
- [limkokhole/pinterest-downloader](https://github.com/limkokhole/pinterest-downloader) — `MIT` · 2024-08-09
  - compatibility: MIT - compatible.
- [lottie-web](https://github.com/airbnb/lottie-web) — `MIT` · 2025-09-01
  - compatibility: MIT — compatible
- [mediainfo.js](https://github.com/buzz/mediainfo.js) — `BSD-2-Clause` · 2026-11-15
  - compatibility: BSD-2-Clause - fully compatible with MIT project.
- [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime) — `MIT` · 2026-12-10
  - compatibility: MIT - fully compatible.
- [mifi/editly](https://github.com/mifi/editly) — `MIT` · 2025-05-12
  - compatibility: MIT - fully compatible with MIT project.
- [mp4box.js](https://github.com/gpac/mp4box.js) — `BSD-3-Clause` · 2026-12-09
  - compatibility: BSD-3-Clause - fully compatible with MIT project.
- [nilaoda/N_m3u8DL-RE](https://github.com/nilaoda/N_m3u8DL-RE) — `MIT` · 2026-11-23
  - compatibility: MIT - compatible (as external tool or ported logic).
- [node-qrcode](https://github.com/soldair/node-qrcode) — `MIT` · 2024-08-23
  - compatibility: MIT — fully compatible
- [noisereduce](https://github.com/timsainb/noisereduce) — `MIT` · 2025-08-19
  - compatibility: MIT — fully compatible
- [oidn](https://github.com/RenderKit/oidn) — `Apache-2.0` · 2026-12-04
  - compatibility: Apache-2.0 including weights — MIT-compatible with notice retention.
- [orcanva](https://github.com/TheOrcDev/orcanva) — `MIT` · 2026-12-07
  - compatibility: MIT — compatible
- [pdf-lib](https://github.com/Hopding/pdf-lib) — `MIT` · 2024-07-17
  - compatibility: MIT - compatible with MIT project (license itself is fine; maintenance is the issue).
- [piper](https://github.com/rhasspy/piper) — `MIT` · 2025-08-26
  - compatibility: MIT — fully compatible; individual voice models have their own dataset licenses (often CC0/CPML) that must be checked per voice
- [piskelapp/piskel](https://github.com/piskelapp/piskel) — `Apache-2.0` · 2026-12-10
  - compatibility: Apache-2.0 - MIT-compatible.
- [pixijs/pixijs](https://github.com/pixijs/pixijs) — `MIT` · 2026-12-01
  - compatibility: MIT - fully compatible.
- [radiovisual/get-video-id](https://github.com/radiovisual/get-video-id) — `MIT` · 2026-12-07
  - compatibility: MIT - compatible.
- [radix-ui/primitives](https://github.com/radix-ui/primitives) — `MIT` · 2026-12-09
  - compatibility: MIT - fully compatible.
- [rembg](https://github.com/danielgatis/rembg) — `MIT` · 2026-12-09
  - compatibility: MIT — fully compatible; bundled U2-Net weights are Apache-2.0 (original U2-Net) — compatible.
- [rnnoise](https://github.com/xiph/rnnoise) — `BSD-3-Clause` · 2025-02-22
  - compatibility: BSD-3 — fully compatible with MIT target
- [sam2](https://github.com/facebookresearch/sam2) — `Apache-2.0` · 2026-05-30
  - compatibility: Apache-2.0 including model checkpoints — MIT-compatible with notice retention.
- [segment-anything](https://github.com/facebookresearch/segment-anything) — `Apache-2.0` · 2024-09-18
  - compatibility: Apache-2.0 code and SAM checkpoints (Apache-2.0) — MIT-compatible with notice retention.
- [shadcn-ui/ui](https://github.com/shadcn-ui/ui) — `MIT` · 2026-12-10
  - compatibility: MIT - fully compatible.
- [shaka-project/shaka-player](https://github.com/shaka-project/shaka-player) — `Apache-2.0` · 2026-12-10
  - compatibility: Apache-2.0 - MIT-compatible.
- [stable-audio-tools](https://github.com/Stability-AI/stable-audio-tools) — `MIT` · 2026-11-01
  - compatibility: MIT code compatible; Stable Audio model weights carry Stability AI Community License (non-commercial limits) — verify per-model terms
- [sticker-forge](https://github.com/CatsJuice/sticker-forge) — `MIT` · 2026-08-01
  - compatibility: MIT — compatible
- [streamlink/streamlink](https://github.com/streamlink/streamlink) — `BSD-2-Clause` · 2026-12-08
  - compatibility: BSD-2-Clause - MIT-compatible.
- [subtitleedit](https://github.com/SubtitleEdit/subtitleedit) — `MIT` · 2026-12-10
  - compatibility: MIT — compatible (core library)
- [tabler/tabler-icons](https://github.com/tabler/tabler-icons) — `MIT` · 2026-12-09
  - compatibility: MIT - fully compatible.
- [tus-js-client](https://github.com/tus/tus-js-client) — `MIT` · 2026-12-02
  - compatibility: MIT - fully compatible with MIT project.
- [tusd](https://github.com/tus/tusd) — `MIT` · 2026-12-02
  - compatibility: MIT - fully compatible with MIT project.
- [ultimatevocalremovergui](https://github.com/Anjok07/ultimatevocalremovergui) — `MIT` · 2026-10-06
  - compatibility: MIT — compatible; underlying model weights have mixed research-only licenses (check each MDX/VR model)
- [vapoursynth](https://github.com/vapoursynth/vapoursynth) — `LGPL-2.1` · 2026-12-05
  - compatibility: LGPL-2.1 core is linkable from MIT with dynamic linking + notices, but many plugins are GPL — keep plugin set curated.
- [vikas5914/Facebook-Video-Downloader](https://github.com/vikas5914/Facebook-Video-Downloader) — `MIT` · 2023-11-11 — *not production-suitable*
  - compatibility: MIT - compatible, but abandoned.
- [waifu2x-ncnn-vulkan](https://github.com/nihui/waifu2x-ncnn-vulkan) — `MIT` · 2026-04-13
  - compatibility: MIT (code); waifu2x original models derived from nagadomi/waifu2x (MIT-ish/CC — verify per-model) — ncnn port is MIT.
- [wang-xinyu/tensorrtx](https://github.com/wang-xinyu/tensorrtx) — `MIT` · 2026-08-18
  - compatibility: Repo MIT, but TensorRT itself is under NVIDIA's proprietary license - redistribution of engines/runtime constrained.
- [whisperX](https://github.com/m-bain/whisperX) — `BSD-2-Clause` · 2026-11-21
  - compatibility: BSD-2 — fully compatible with MIT target
- [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) — `Unlicense` · 2026-12-09
  - compatibility: Unlicense (public domain) - fully MIT-compatible.
- [ytdl-org/youtube-dl](https://github.com/ytdl-org/youtube-dl) — `Unlicense` · 2026-11-28
  - compatibility: Unlicense - MIT-compatible.
- [zackradisic/node-soundcloud-downloader](https://github.com/zackradisic/node-soundcloud-downloader) — `MIT` · 2023-01-24 — *not production-suitable*
  - compatibility: MIT - compatible, but abandoned.
- [zai-org/CogVideo](https://github.com/zai-org/CogVideo) — `Apache-2.0` · 2025-11-04
  - compatibility: Code Apache-2.0 is MIT-compatible; CogVideoX-5B weights are under Zhipu's separate model license - verify per checkpoint.

## Copyleft — isolation required

Usable only as a separate process (CLI/server) invoked without linking, per the project's isolation policy; otherwise excluded.

- [ComfyUI](https://github.com/Comfy-Org/ComfyUI) — `GPL-3.0` · 2026-12-10
  - compatibility: GPL-3.0 - incompatible with MIT proprietary linking; must run as a separate service/process with source-available obligations for modifications.
- [ExifTool](https://github.com/exiftool/exiftool) — `GPL-3.0` · 2026-12-08
  - compatibility: GPL-3.0 - cannot be linked into an MIT product. Usable as a separate CLI process (mere aggregation) without contaminating the app, but distribution of a combined appliance still triggers GPL obligations.
- [JoeanAmier/TikTokDownloader](https://github.com/JoeanAmier/TikTokDownloader) — `GPL-3.0` · 2026-12-02
  - compatibility: GPL-3.0 - not linkable into MIT core; external process only.
- [KDE/kdenlive](https://github.com/KDE/kdenlive) — `GPL-3.0` · 2026-12-10
  - compatibility: GPL-3.0 - not linkable into MIT core.
- [LibreTranslate](https://github.com/LibreTranslate/LibreTranslate) — `AGPL-3.0` · 2026-12-01
  - compatibility: AGPL-3.0 - NOT compatible with MIT; only deployable as a separate AGPL service with compliance, or under a commercial license from the vendor.
- [MinIO](https://github.com/minio/minio) — `AGPL-3.0` · 2026-04-24
  - compatibility: AGPL-3.0 - strong copyleft, NOT compatible with MIT distribution; only viable as a separately deployed service with full AGPL compliance (source offer for network use).
- [PeterL1n/RobustVideoMatting](https://github.com/PeterL1n/RobustVideoMatting) — `GPL-3.0` · 2024-04-02
  - compatibility: GPL-3.0 code - incompatible with an MIT product unless kept as a separate unlinked process; weights license unclear.
- [REAL-Video-Enhancer](https://github.com/TNTwise/REAL-Video-Enhancer) — `AGPL-3.0` · 2026-11-17
  - compatibility: AGPL-3.0 — not MIT-compatible; keep as separate unmodified process or desktop companion.
- [RobustVideoMatting](https://github.com/PeterL1n/RobustVideoMatting) — `GPL-3.0` · 2024-04-02
  - compatibility: GPL-3.0 — incompatible with MIT core; must ship as separate process or obtain alternative (e.g. MIT/Apache matting models).
- [TeamNewPipe/NewPipeExtractor](https://github.com/TeamNewPipe/NewPipeExtractor) — `GPL-3.0` · 2026-12-09
  - compatibility: GPL-3.0 - cannot link into MIT core; usable only in separate GPL component/process.
- [Zooming-Slow-Mo-CVPR-2020](https://github.com/Mukosame/Zooming-Slow-Mo-CVPR-2020) — `GPL-3.0` · 2021-09-05 — *not production-suitable*
  - compatibility: GPL-3.0 — incompatible with MIT core; abandoned upstream makes maintenance burden high.
- [aria2/aria2](https://github.com/aria2/aria2) — `GPL-2.0` · 2026-06-25
  - compatibility: GPL-2.0 - acceptable as a standalone executable/process, not linkable into MIT library.
- [bellingcat/facebook-downloader](https://github.com/bellingcat/facebook-downloader) — `GPL-3.0` · 2023-10-12 — *not production-suitable*
  - compatibility: GPL-3.0 - not linkable into MIT core; archived anyway.
- [dandere2x](https://github.com/akai-katto/dandere2x) — `GPL-3.0` · 2026-12-05
  - compatibility: GPL-3.0: incompatible with MIT distribution unless kept as a separate isolated process/service with no code linking.
- [darktable](https://github.com/darktable-org/darktable) — `GPL-3.0` · 2026-12-10
  - compatibility: GPL-3.0 — must remain separate process/binary; only invoke via CLI/IPC, never link
- [gyroflow](https://github.com/gyroflow/gyroflow) — `GPL-3.0` · 2026-12-02
  - compatibility: GPL-3.0 app; the stabilization core is designed as a separable library — verify its license before linking; keep as separate executable for MIT safety.
- [inpaint-web](https://github.com/lxfater/inpaint-web) — `GPL-3.0` · 2025-12-23
  - compatibility: GPL-3.0 — frontend must remain a separate GPL project or you must relicense; cannot link into MIT app.
- [jellyfin/jellyfin](https://github.com/jellyfin/jellyfin) — `GPL-2.0` · 2026-12-09
  - compatibility: GPL-2.0 - NOT linkable into MIT code; usable only as a separate process/service you do not modify-and-redistribute as part of the app.
- [jely2002/youtube-dl-gui](https://github.com/jely2002/youtube-dl-gui) — `AGPL-3.0` · 2026-10-31 — *not production-suitable*
  - compatibility: AGPL-3.0 - strongly copyleft; incompatible with MIT distribution of linked code.
- [marcopiovanello/yt-dlp-web-ui](https://github.com/marcopiovanello/yt-dlp-web-ui) — `GPL-3.0` · 2026-08-21 — *not production-suitable*
  - compatibility: GPL-3.0 - not linkable into MIT core; archived.
- [mifi/lossless-cut](https://github.com/mifi/lossless-cut) — `GPL-2.0` · 2026-12-09
  - compatibility: GPL-2.0 - cannot be incorporated into MIT codebase; can be used as standalone sibling tool.
- [mikf/gallery-dl](https://github.com/mikf/gallery-dl) — `GPL-2.0` · 2026-12-04
  - compatibility: GPL-2.0 - external process only; not linkable into MIT core.
- [mltframework/shotcut](https://github.com/mltframework/shotcut) — `GPL-3.0` · 2026-12-09
  - compatibility: GPL-3.0 cannot be linked into an MIT-licensed core; usable only as a separate process/binary reference.
- [paulpacifico/shutter-encoder](https://github.com/paulpacifico/shutter-encoder) — `GPL-3.0` · 2026-12-07
  - compatibility: GPL-3.0 - not linkable into MIT core; external process/reference only.
- [pedalboard](https://github.com/spotify/pedalboard) — `GPL-3.0` · 2026-11-09
  - compatibility: GPL-3.0 — NOT compatible with MIT target for linked/derived code; acceptable only as a separate unlinked process/CLI or if Kaleido is GPL
- [pyvideotrans](https://github.com/jianchang512/pyvideotrans) — `GPL-3.0` · 2026-12-10
  - compatibility: GPL-3.0 — incompatible with MIT-derived modules; must run as separate licensed service or be reimplemented
- [video2x](https://github.com/k4yt3x/video2x) — `AGPL-3.0` · 2026-03-07
  - compatibility: AGPL-3.0 — NOT MIT-compatible; must run as a fully separate unmodified service/container with no code sharing.

## Other / exotic

Case-by-case review required.

- [GFPGAN](https://github.com/TencentARC/GFPGAN) — `NOASSERTION (Apache-2.0 per LICENSE file)` · 2024-07-26
  - compatibility: Code Apache-2.0 (MIT-compatible) but FFHQ-derived weights raise non-commercial/dataset-rights questions — legal review required for commercial face processing.
- [JetBrainsMono](https://github.com/JetBrains/JetBrainsMono) — `OFL-1.1` · 2025-01-31
  - compatibility: OFL-1.1 — compatible
- [inter](https://github.com/rsms/inter) — `OFL-1.1` · 2024-11-19
  - compatibility: OFL-1.1 — compatible with MIT product; allows bundling/redistribution with attribution preserved
- [pytorch-CycleGAN-and-pix2pix](https://github.com/junyanz/pytorch-CycleGAN-and-pix2pix) — `NOASSERTION (BSD-3-Clause text)` · 2025-08-06
  - compatibility: LICENSE file is BSD-3-Clause text (GitHub reports NOASSERTION due to formatting) — compatible with MIT with attribution retention.
- [stable-diffusion](https://github.com/CompVis/stable-diffusion) — `NOASSERTION (CreativeML OpenRAIL-M)` · 2024-06-18 — *not production-suitable*
  - compatibility: OpenRAIL-M is a use-restricted license — NOT MIT-compatible for redistribution inside an MIT product; treat model+pipeline as a separate licensed component.

## Non-commercial / research-only

Excluded from production integration.

- [CodeFormer](https://github.com/sczhou/CodeFormer) — `NOASSERTION (NTU S-Lab 1.0, non-commercial)` · 2025-11-18 — *not production-suitable*
  - compatibility: NTU S-Lab 1.0 (non-commercial) — NOT compatible with commercial MIT product deployment.
- [ProPainter](https://github.com/sczhou/ProPainter) — `NOASSERTION (NTU S-Lab 1.0, non-commercial)` · 2026-10-27 — *not production-suitable*
  - compatibility: NTU S-Lab 1.0 is non-commercial — NOT compatible with a commercial MIT product without a separate license.

## Unclear / missing license

Public ≠ licensed. Excluded from production until verified; research-only reference.

- [Celery](https://github.com/celery/celery) — `NOASSERTION` · 2026-12-09
  - compatibility: NOASSERTION returned by GitHub (project is BSD-3-Clause per its LICENSE) - verify the LICENSE file; BSD is MIT-compatible either way.
- [FFmpeg](https://github.com/FFmpeg/FFmpeg) — `NOASSERTION` · 2026-12-10
  - compatibility: NOASSERTION: LGPL-2.1+ core, GPL-2.0 depending on build flags. GPL builds are incompatible with MIT proprietary linking - keep as a separate binary/process (aggregation is fine).
- [HandBrake/HandBrake](https://github.com/HandBrake/HandBrake) — `NOASSERTION` · 2026-12-10
  - compatibility: Effectively GPL - use as separate CLI binary/process, never link into MIT core.
- [ImageMagick](https://github.com/ImageMagick/ImageMagick) — `NOASSERTION` · 2026-12-10
  - compatibility: GitHub reports NOASSERTION: ImageMagick uses a mixed license (own license + Apache-2.0 parts). MIT-compatible only if license notices are preserved; confirm exact license per release before shipping.
- [KlingAIResearch/LivePortrait](https://github.com/KlingAIResearch/LivePortrait) — `NOASSERTION` · 2026-06-01
  - compatibility: LICENSE file body is MIT (copyright Kuaishou) though spdx reports NOASSERTION - MIT-compatible once confirmed.
- [OpenShot/openshot-qt](https://github.com/OpenShot/openshot-qt) — `NOASSERTION` · 2026-12-10
  - compatibility: Effectively GPL - not linkable into MIT core; separate-process use only.
- [OpenTalker/SadTalker](https://github.com/OpenTalker/SadTalker) — `UNCLEAR` · 2024-06-26 — *not production-suitable*
  - compatibility: No LICENSE - legally unusable in an MIT product without contacting authors. Treat as research-only.
- [RQ (Redis Queue)](https://github.com/rq/rq) — `NOASSERTION` · 2026-12-10
  - compatibility: NOASSERTION returned (project states BSD-3-Clause) - verify LICENSE; BSD-compatible with MIT.
- [Rudrabha/Wav2Lip](https://github.com/Rudrabha/Wav2Lip) — `UNCLEAR` · 2025-06-22 — *not production-suitable*
  - compatibility: UNCLEAR - no license grant; commercial HD variant is proprietary (Sync Labs). Cannot be shipped inside an MIT product.
- [Tencent-Hunyuan/HunyuanVideo](https://github.com/Tencent-Hunyuan/HunyuanVideo) — `NOASSERTION` · 2026-10-08
  - compatibility: GitHub reports NOASSERTION - Tencent Hunyuan Community License contains non-commercial/traffic restrictions; NOT MIT-compatible without legal review.
- [Tencent/ncnn](https://github.com/Tencent/ncnn) — `NOASSERTION` · 2026-12-09
  - compatibility: LICENSE.txt is Tencent's BSD-style grant (spdx NOASSERTION) - confirm it is BSD-3-Clause compatible before relicensing assumptions.
- [VMAF](https://github.com/Netflix/vmaf) — `NOASSERTION` · 2026-12-01
  - compatibility: NOASSERTION: LICENSE is Apache-2.0-based with additional patent language - treat as Apache-2.0-like but verify the exact text for patent grant scope.
- [Video.js](https://github.com/videojs/video.js) — `NOASSERTION` · 2026-12-10
  - compatibility: GitHub reports NOASSERTION (UNCLEAR) - verify the LICENSE file before shipping; project has historically been permissively licensed (Apache-2.0/BSD style).
- [agalwood/Motrix](https://github.com/agalwood/Motrix) — `NOASSERTION` · 2026-12-08
  - compatibility: UNCLEAR (NOASSERTION; project claims Unlicense) - verify before incorporating UI code.
- [h4ckninja/twitter-video-downloader](https://github.com/h4ckninja/twitter-video-downloader) — `UNCLEAR` · 2021-07-17 — *not production-suitable*
  - compatibility: UNCLEAR - no license; do not reuse.
- [logocreator](https://github.com/Nutlope/logocreator) — `UNCLEAR` · 2026-10-23 — *paid service, API credentials*
  - compatibility: UNCLEAR (no SPDX license detected) — cannot be safely vendored into MIT product without author clarification
- [lucide-icons/lucide](https://github.com/lucide-icons/lucide) — `NOASSERTION` · 2026-12-10
  - compatibility: LICENSE body is ISC (MIT-equivalent) though spdx reports NOASSERTION - compatible once confirmed.
- [n8n](https://github.com/n8n-io/n8n) — `NOASSERTION` · 2026-12-10
  - compatibility: NOASSERTION = fair-code Sustainable Use License: source-available, free for self-host/small teams, commercial redistribution restricted. NOT MIT-compatible - cannot relicense or embed in an MIT product.
- [n8n-io/n8n](https://github.com/n8n-io/n8n) — `NOASSERTION` · 2026-12-10
  - compatibility: Fair-code (Sustainable Use License) + '.ee' files excluded - NOT OSI/MIT; cannot be embedded in an MIT codebase.
- [prompts.chat (formerly awesome-chatgpt-prompts)](https://github.com/f/prompts.chat) — `NOASSERTION` · 2026-12-10
  - compatibility: UNCLEAR (NOASSERTION) - verify LICENSE; historically claimed free/open but not machine-detectable. Treat content as all-rights-reserved until confirmed.
- [rq/rq](https://github.com/rq/rq) — `NOASSERTION` · 2026-12-10
  - compatibility: LICENSE body is BSD-3-Clause style but spdx reports NOASSERTION - confirm exact text before reliance.
- [soimort/you-get](https://github.com/soimort/you-get) — `NOASSERTION` · 2026-11-15
  - compatibility: UNCLEAR/NOASSERTION - verify LICENSE file before adopting; treat as unclear until confirmed.
- [thisisppn/reddit-media-downloader](https://github.com/thisisppn/reddit-media-downloader) — `UNCLEAR` · 2024-04-22 — *not production-suitable*
  - compatibility: UNCLEAR - no license file; treat as all-rights-reserved, do not integrate code.
- [video-dev/hls.js](https://github.com/video-dev/hls.js) — `NOASSERTION` · 2026-12-10
  - compatibility: Apache-2.0 (verify NOASSERTION) - MIT-compatible.
- [videojs/http-streaming](https://github.com/videojs/http-streaming) — `NOASSERTION` · 2026-11-23
  - compatibility: UNCLEAR/NOASSERTION (Apache-2.0 in practice) - verify before adopting.
- [videojs/video.js](https://github.com/videojs/video.js) — `NOASSERTION` · 2026-12-10
  - compatibility: LICENSE file not auto-detected; Video.js is Apache-2.0 per upstream docs - confirm before relying.

## Model & weight licenses

Model weights are licensed separately from code — see [MODEL_CATALOG.md](MODEL_CATALOG.md) for commercial-use flags, VRAM requirements and output restrictions per model.
