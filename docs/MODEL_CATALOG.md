# Model Catalog

**59 researched models** across 33 tasks. **No model weights ship with this release** — see the honesty note below.

| # | Model | Task | License | VRAM | CPU capable | Formats |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | [EasyOCR](https://github.com/JaidedAI/EasyOCR) | OCR | Apache-2.0 | 2-4 GB | yes | pth, fp32 |
| 2 | [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | OCR | Apache-2.0 | 0.5-2 GB | yes | paddle, onnx, fp32 |
| 3 | [Tesseract 5](https://github.com/tesseract-ocr/tesseract) | OCR | Apache-2.0 | n/a (CPU) GB | yes | traineddata, fp32 |
| 4 | [Demucs (htdemucs)](https://github.com/facebookresearch/demucs) | audio source separation | MIT | 2-4 GB | yes | pth, fp32 |
| 5 | [UVR / MDX-NET](https://github.com/Anjok07/ultimatevocalremovergui) | audio source separation | MIT | 2-8 GB | yes | onnx, fp32 |
| 6 | [CodeFormer](https://github.com/sczhou/CodeFormer) | face restoration | S-Lab License 1.0 | 4-8 GB | yes | pth, fp32 |
| 7 | [GFPGAN](https://github.com/TencentARC/GFPGAN) | face restoration | Apache-2.0 | 2-4 GB | yes | pth, fp32 |
| 8 | [LaMa](https://github.com/advimman/lama) | image inpainting | Apache-2.0 | 2-4 GB | yes | onnx, ckpt, fp32 |
| 9 | [MAT (Mask-Aware Transformer)](https://github.com/fenglinglwb/MAT) | image inpainting | CC BY-NC 4.0 | 4-8 GB | yes | pth, fp32 |
| 10 | [Stable Diffusion Inpainting (v1.5)](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-inpainting) | image inpainting/editing | CreativeML OpenRAIL-M | 4-6 GB | yes | safetensors, ckpt, fp16, onnx |
| 11 | [BiRefNet](https://github.com/ZhengPeng7/BiRefNet) | image matting/segmentation | MIT | 4-8 GB | yes | pth, safetensors, fp16 |
| 12 | [Segment Anything (SAM v1)](https://github.com/facebookresearch/segment-anything) | image segmentation | Apache-2.0 | 4-8 GB | yes | pth, fp32 |
| 13 | [MediaPipe Selfie Segmentation](https://github.com/google-ai-edge/mediapipe) | image segmentation (background) | Apache-2.0 | 0.5-1 GB | yes | tflite, fp32 |
| 14 | [ESRGAN](https://github.com/xinntao/ESRGAN) | image upscaling | Apache-2.0 | 2-4 GB | yes | pth, fp32 |
| 15 | [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) | image upscaling | BSD-3-Clause | 2-4 GB | yes | pth, fp32 |
| 16 | [SwinIR](https://github.com/JingyunLiang/SwinIR) | image upscaling | Apache-2.0 | 4-8 GB | yes | pth, fp32 |
| 17 | [waifu2x](https://github.com/nagadomi/waifu2x) | image upscaling/denoising | MIT | 1 GB | yes | t7, ncnn, onnx |
| 18 | [CLIP (ViT-B/32)](https://github.com/openai/CLIP) | image-text embedding/classification | MIT | 1 GB | yes | safetensors, onnx, fp16 |
| 19 | [Stable Video Diffusion (img2vid)](https://huggingface.co/stabilityai/stable-video-diffusion-img2vid) | image-to-video | Stability AI Community License | 12-16 GB | no | safetensors, fp16 |
| 20 | [SAM 2](https://github.com/facebookresearch/sam2) | image/video segmentation | Apache-2.0 | 4-8 GB | yes | safetensors, pt, fp16 |
| 21 | [Real-ESRGAN ncnn Vulkan](https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan) | image/video upscaling | MIT | 1-2 GB | yes | ncnn, vulkan, fp16 |
| 22 | [Depth Anything V2 (Small)](https://huggingface.co/depth-anything/Depth-Anything-V2-Small) | monocular depth estimation | Apache-2.0 | 1-4 GB | yes | safetensors, fp16 |
| 23 | [AudioCraft](https://github.com/facebookresearch/audiocraft) | music/audio generation framework | MIT | 4-16 GB | yes | pth, safetensors, fp32 |
| 24 | [YOLO (Ultralytics YOLO11/YOLOv8)](https://github.com/ultralytics/ultralytics) | object detection | AGPL-3.0 | 1-4 GB | yes | onnx, pt, fp16 |
| 25 | [Vosk](https://github.com/alphacep/vosk-api) | speech-to-text | Apache-2.0 | n/a (CPU) GB | yes | fp32 |
| 26 | [Whisper (OpenAI)](https://github.com/openai/whisper) | speech-to-text | MIT | 2-6 GB | yes | safetensors, fp16, onnx, gguf |
| 27 | [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | speech-to-text | MIT | 1-4 GB | yes | safetensors, fp16, int8 |
| 28 | [WhisperX](https://github.com/m-bain/whisperX) | speech-to-text (word timestamps) | BSD-2-Clause | 2-6 GB | yes | safetensors, fp16 |
| 29 | [Stable Audio Open 1.0](https://huggingface.co/stabilityai/stable-audio-open-1.0) | text-to-audio (SFX/music) | Stability AI Community License | 8-16 GB | no | safetensors, fp16, fp32 |
| 30 | [FLUX.1 dev](https://huggingface.co/black-forest-labs/FLUX.1-dev) | text-to-image | FLUX.1 [dev] Non-Commercial License | 8-24 GB | no | safetensors, fp16, fp8, gguf |
| 31 | [FLUX.1 schnell](https://huggingface.co/black-forest-labs/FLUX.1-schnell) | text-to-image | Apache-2.0 | 8-24 GB | no | safetensors, fp16, fp8, gguf |
| 32 | [Hunyuan-DiT](https://huggingface.co/Tencent/Hunyuan-DiT) | text-to-image | Tencent Hunyuan Community License | 8-16 GB | no | safetensors, fp16 |
| 33 | [Kandinsky 4](https://github.com/ai-forever/Kandinsky-4) | text-to-image | Apache-2.0 | 16+ GB | no | fp16, fp32 |
| 34 | [PixArt-alpha XL-2 1024-MS](https://huggingface.co/PixArt-alpha/PixArt-XL-2-1024-MS) | text-to-image | CreativeML OpenRAIL++-M | 8-16 GB | yes | safetensors, fp16 |
| 35 | [PixArt-sigma XL-2 1024-MS](https://huggingface.co/PixArt-alpha/PixArt-Sigma-XL-2-1024-MS) | text-to-image | CreativeML OpenRAIL++-M | 8-16 GB | yes | safetensors, fp16 |
| 36 | [Playground v2.5](https://huggingface.co/playgroundai/playground-v2.5-1024px-aesthetic) | text-to-image | Playground v2.5 Community License | 8-12 GB | yes | safetensors, fp16 |
| 37 | [Stable Cascade](https://huggingface.co/stabilityai/stable-cascade) | text-to-image | Stability AI Non-Commercial Research Community License | 16-24 GB | no | safetensors, fp16, bf16 |
| 38 | [Stable Diffusion 1.5](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5) | text-to-image | CreativeML OpenRAIL-M | 4-6 GB | yes | safetensors, ckpt, fp16, onnx |
| 39 | [Stable Diffusion 3.5 Medium](https://huggingface.co/stabilityai/stable-diffusion-3.5-medium) | text-to-image | Stability AI Community License | 12-16 GB | no | safetensors, fp16, fp8 |
| 40 | [Stable Diffusion XL Base 1.0](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0) | text-to-image | OpenRAIL++ | 8-12 GB | yes | safetensors, fp16, onnx |
| 41 | [MusicGen](https://huggingface.co/facebook/musicgen-small) | text-to-music | CC-BY-NC 4.0 | 4-8 GB | yes | safetensors, fp32 |
| 42 | [Coqui TTS (idiap fork)](https://github.com/idiap/coqui-ai-TTS) | text-to-speech | MPL-2.0 | 2-8 GB | yes | pth, onnx, fp16 |
| 43 | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) | text-to-speech | Apache-2.0 | 1 GB | yes | onnx, fp32 |
| 44 | [Piper](https://github.com/rhasspy/piper) | text-to-speech | MIT | n/a (CPU) GB | yes | onnx, fp32 |
| 45 | [XTTS-v2](https://huggingface.co/coqui/XTTS-v2) | text-to-speech (voice cloning) | Coqui Public Model License (CPML) | 4-8 GB | yes | pth, fp16 |
| 46 | [Bark](https://github.com/suno-ai/bark) | text-to-speech/sound effects | MIT | 6-12 GB | yes | pth, fp32 |
| 47 | [AnimateDiff](https://github.com/guoyww/AnimateDiff) | text-to-video | Apache-2.0 | 8-12 GB | no | ckpt, fp16 |
| 48 | [Wan 2.1 (T2V 1.3B)](https://huggingface.co/Wan-AI/Wan2.1-T2V-1.3B) | text-to-video | Apache-2.0 | 8-16 GB | no | safetensors, pth, fp16 |
| 49 | [CogVideoX-5B](https://huggingface.co/zai-org/CogVideoX-5b) | text-to-video/image-to-video | CogVideoX License | 16-24 GB | no | safetensors, fp16 |
| 50 | [LTX-Video](https://huggingface.co/Lightricks/LTX-Video) | text-to-video/image-to-video | LTXV Open Weights License 0.X | 8-24 GB | no | safetensors, fp16, fp8 |
| 51 | [MarianMT (OPUS-MT)](https://huggingface.co/Helsinki-NLP/opus-mt-en-de) | translation | CC-BY-4.0 | 1 GB | yes | safetensors, fp32, onnx |
| 52 | [NLLB-200 (distilled 600M)](https://huggingface.co/facebook/nllb-200-distilled-600M) | translation | CC-BY-NC 4.0 | 2-4 GB | yes | safetensors, fp16, onnx |
| 53 | [RIFE (Practical-RIFE)](https://github.com/hzwer/Practical-RIFE) | video frame interpolation | MIT | 2-4 GB | yes | pth, fp32 |
| 54 | [BackgroundMattingV2](https://github.com/PeterL1n/BackgroundMattingV2) | video matting | MIT | 4 GB | yes | pth, fp32 |
| 55 | [MODNet](https://github.com/ZHKKKe/MODNet) | video matting | Apache-2.0 | 1-2 GB | yes | pth, onnx, fp32 |
| 56 | [Robust Video Matting (RVM)](https://github.com/PeterL1n/RobustVideoMatting) | video matting | GPL-3.0 | 2-4 GB | yes | pth, onnx, fp32 |
| 57 | [BasicVSR++ (MMagic)](https://github.com/open-mmlab/mmagic) | video super-resolution | Apache-2.0 | 8-16 GB | no | pth, fp32 |
| 58 | [RVC (Retrieval-based Voice Conversion)](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI) | voice conversion | MIT | 4-6 GB | yes | pth, fp32 |
| 59 | [OpenVoice](https://github.com/myshell-ai/OpenVoice) | voice conversion/cloning | MIT | 2-4 GB | yes | pth, fp32 |

## Honesty note

No model weights are bundled with this release. Every AI capability listed here is REQUIRES_BACKEND or NOT_IMPLEMENTED in the tool registry until a local backend with the weights is configured.

Integration policy per task:

- **text-to-image** — 11 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image upscaling** — 3 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **video matting** — 3 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **speech-to-text** — 3 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **text-to-speech** — 3 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **OCR** — 3 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image inpainting** — 2 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **face restoration** — 2 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **text-to-video/image-to-video** — 2 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **text-to-video** — 2 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **audio source separation** — 2 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **translation** — 2 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image inpainting/editing** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image/video upscaling** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image upscaling/denoising** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image-to-video** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **video super-resolution** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **video frame interpolation** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image/video segmentation** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image segmentation** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image matting/segmentation** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image segmentation (background)** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **speech-to-text (word timestamps)** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **text-to-speech (voice cloning)** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **text-to-speech/sound effects** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **voice conversion/cloning** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **text-to-music** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **music/audio generation framework** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **text-to-audio (SFX/music)** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **voice conversion** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **image-text embedding/classification** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **object detection** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.
- **monocular depth estimation** — 1 model(s) researched; backend integration deferred to the local-backend roadmap stage.

