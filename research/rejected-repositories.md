# Rejected Repositories

Every repository audited in `research/repository-directory.json` that is **not** an integration candidate, with the concrete reason. (Repositories accepted for vendoring or process-isolation are in `research/integration-decisions.md`.) Rejection reasons are grouped; a repository may appear in more than one group — the *governing* reason is listed first.

Summary: **26 license-blocked · 26 not-suitable-for-production · 45 stale/abandoned · 8 credential-bound · 1 paid-API · 12 abuse-prone sources · 7 license-review model repos** — with overlap, 60+ distinct repositories rejected outright. Round-2 additions (§9): **1 source-available non-open, 1 archived, 3 stale**.

## 1. License unverifiable — never vendored (26)

`NOASSERTION` / `UNCLEAR` license metadata; treated as all-rights-reserved until proven otherwise.

| Repository | Notes |
| --- | --- |
| FFmpeg | Effective GPL/LGPL; famous but unverifiable via API → user-installed binary only |
| ImageMagick | Same — Apache-2.0 core with GPL components historically; process-isolate only |
| HandBrake/HandBrake | GPL in practice, license field unverifiable |
| lucide-icons/lucide | API returned NOASSERTION (project is ISC) — icon set reviewed manually, attribution kept |
| videojs/video.js, Video.js, video-dev/hls.js, videojs/http-streaming | Player stack — not needed (native `<video>` used) |
| n8n, n8n-io/n8n | Fair-code license (Sustainable Use) — not MIT-compatible |
| Celery, RQ (Redis Queue), rq/rq | BSD-ish in practice but unverified + server-code-execution surface |
| OpenShot/openshot-qt | GPL in practice, field unverifiable |
| VMAF | BSD-2 in practice, field unverifiable — quality metric deferred |
| soimort/you-get | Unverifiable; downloader policy also applies |
| Tencent-Hunyuan/HunyuanVideo, Tencent/ncnn | Unclear terms; not needed |
| Rudrabha/Wav2Lip, OpenTalker/SadTalker, KlingAIResearch/LivePortrait | No/unclear license **and** deepfake misuse risk → rejected twice over |
| logocreator | Unclear license + requires paid Together AI API → rejected |
| thisisppn/reddit-media-downloader, h4ckninja/twitter-video-downloader | Unclear license + ToS-risk scraping |
| prompts.chat (formerly awesome-chatgpt-prompts) | Unclear license; prompt library reimplemented originally |
| agalwood/Motrix | Unclear license (MIT-like in practice) — download manager not needed |

## 2. Not suitable for production — audited and rejected (26)

`suitableForProduction: no` in the audit — research-grade code, archived, or misuse-prone:

aedifex · guoyww/AnimateDiff · WordFlow · marcopiovanello/yt-dlp-web-ui · framecrafter/framecrafter · fluent-ffmpeg/node-fluent-ffmpeg · arthenica/ffmpeg-kit (archived) · CodeFormer · vikas5914/Facebook-Video-Downloader · bellingcat/facebook-downloader · Rudrabha/Wav2Lip · ProPainter · JohannesPertl/reddit-video-download-bot (archived) · thisisppn/reddit-media-downloader · Zooming-Slow-Mo-CVPR-2020 · OpenTalker/SadTalker · stable-diffusion (weights repo) · avilash/TikTokAPI-Python · antoyang/VidChapters · KaiyangZhou/pytorch-vsumm-reinforce · VideoSuperResolution · zackradisic/node-soundcloud-downloader · d60/twikit · h4ckninja/twitter-video-downloader · jely2002/youtube-dl-gui

## 3. Stale or abandoned — no runtime dependency (45)

`releaseActivity: stale|none`. Includes: demucs, OpenVoice, GFPGAN, DeOldify, SwinIR, Real-ESRGAN, FBCNN, lama, segment-anything, RobustVideoMatting/MODNet, LatentSync, editly, gifenc, node-qrcode, pdf-lib, MinIO (archived 2026), kkroening/ffmpeg-python, fluent-ffmpeg, ffmpeg-kit, Inter/JetBrainsMono (repos; the OFL font files still ship), codrops-kinetic-typo, CogVideo, AnimateDiff, and the archived social downloader bots listed above. — *Staleness alone never blocks a design asset or reference; it blocks runtime code.*

## 4. Requires credentials or paid services — rejected (9)

- **Paid API:** logocreator (Together AI) — replaced with local Canvas text/logo tools.
- **API credentials:** instaloader (Instagram login), Promptflow, WordFlow, Reddit video bot (client id/secret), YouTubeTLDR (third-party LLM egress), twikit (X accounts), aedifex — no accounts, no credentials, no data egress in this product.

## 5. Abuse-prone sources — downloader policy (12)

Rejected because integration would require scraping, ToS violation, or account/auth manipulation. The Downloader Center instead reports these sources honestly as unavailable:

TikTokDownloader · TikTokAPI-Python · facebook-downloader (×2 repos) · reddit-media-downloader (×2) · twitter-video-downloader · twikit · youtube-dl-gui · soundcloud-downloader · you-get · Motrix (multisource manager) · reddit-video-download-bot

**Governing policy:** public direct media URLs only; no auth bypass, no DRM circumvention, no anti-bot evasion, no private content (see `SECURITY.md`).

## 6. Copyleft — process-isolate only, not vendored (32)

Not "rejected" outright, but **rejected for vendoring**; may only ever run as separate user-installed processes:

aria2 · arthenica/ffmpeg-kit · bellingcat/facebook-downloader · ComfyUI · dandere2x · darktable · ExifTool · mozilla/translations · gyroflow · inpaint-web · jellyfin · youtube-dl-gui · TikTokDownloader · kdenlive · LibreTranslate · yt-dlp-web-ui · lossless-cut · gallery-dl · MinIO · shotcut · shutter-encoder · pedalboard · Penpot · RobustVideoMatting (×2) · pyvideotrans · REAL-Video-Enhancer · NewPipeExtractor · mediabunny · vapoursynth · video2x · Zooming-Slow-Mo

## 7. Model-weight repositories requiring license review (7)

GFPGAN · CodeFormer · ProPainter · pytorch-CycleGAN-and-pix2pix · stable-diffusion · Inter · JetBrainsMono — `licenseCompatibility: review_required`; weights are **not bundled regardless**, per `docs/MODEL_CATALOG.md`.

## 8. Non-commercial weight licenses — never bundled

MusicGen/AudioGen (CC-BY-NC), OpenVoice V2, RVC community models, NTU S-Lab (1.0, non-commercial) entries — catalogued with `licenseCompatibility: non_commercial` in `research/model-directory.json`.

## 9. Round-2 additions (2026-12-10, video-editing research batch)

| Repository | Governing reason |
| --- | --- |
| Remotion | Source-available "Remotion License" — free only under revenue limits; companies need a paid license. Not OSI-open, not MIT-compatible → never vendored (78k★, active, but license rules it out). |
| Piper (archived) | Upstream repository ARCHIVED; successor moved to a GPL license → TTS stays a documented backend feature, no adoption without a fresh license review. |
| Coqui TTS | Stale since 2024-08 (MPL-2.0, heavy GPU stack) → recorded as a backend candidate only, never a runtime dependency. |
| mp4-muxer, webm-muxer | Stale (>12 months) and only useful with a hand-written WebCodecs audio pipeline — evaluated, documented in `integration-decisions.md`, not bundled this round. |
