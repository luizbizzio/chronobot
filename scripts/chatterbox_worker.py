"""Persistent local worker for the official Chatterbox V3 pt-BR checkpoints."""

import contextlib
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "chatterbox"
PROFILES = {
    "chrono": (0.93, 1.02, 0.40),
    "oleo": (0.72, 0.88, 0.28),
    "mimi": (1.23, 1.01, 0.48),
    "bolt": (0.86, 1.13, 0.55),
    "glitch": (1.10, 1.09, 0.57),
    "byte": (1.00, 0.96, 0.25),
    "bip": (1.36, 1.05, 0.34),
    "thief": (0.80, 1.17, 0.36),
    "boss": (0.76, 0.80, 0.34),
}


class SpeechDidNotFinish(Exception):
    pass


def load_model():
    import torch
    from safetensors.torch import load_file
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS, MTLTokenizer, S3Gen, T3, T3Config, VoiceEncoder

    threads = 1 if os.environ.get("CHRONO_TTS_BACKGROUND") == "1" else 2
    torch.set_num_threads(min(threads, os.cpu_count() or 1))
    torch.set_num_interop_threads(1)
    model_dir = DATA / "model"
    encoder = VoiceEncoder().eval()
    encoder.load_state_dict(torch.load(model_dir / "ve.pt", weights_only=True, map_location="cpu"))
    config = T3Config.multilingual()
    config.text_tokens_dict_size = 2454
    t3 = T3(config).eval()
    t3.load_state_dict(load_file(model_dir / "t3_pt_br.safetensors"))
    if os.environ.get("CHRONO_TTS_INT8", "1") == "1" and "fbgemm" in torch.backends.quantized.supported_engines:
        torch.backends.quantized.engine = "fbgemm"
        torch.ao.quantization.quantize_dynamic(t3.tfmr, {torch.nn.Linear}, dtype=torch.qint8, inplace=True)
    inference = t3.inference

    def bounded_inference(**kwargs):
        # Stop runaway takes before decoding so a cut-off sentence is never played.
        kwargs["max_new_tokens"] = t3.line_budget
        tokens = inference(**kwargs)
        if tokens.shape[-1] >= t3.line_budget and tokens[0, -1].item() != t3.hp.stop_speech_token:
            raise SpeechDidNotFinish()
        return tokens

    t3.inference = bounded_inference
    decoder = S3Gen().eval()
    missing, unexpected = decoder.load_state_dict(load_file(model_dir / "s3gen_v3.safetensors"), strict=False)
    if set(missing) - {"tokenizer._mel_filters", "tokenizer.window"} or unexpected:
        raise RuntimeError(f"Pesos S3Gen incompatíveis: {missing}, {unexpected}")
    tokenizer = MTLTokenizer(str(model_dir / "grapheme_mtl_merged_expanded_v1.json"))
    return ChatterboxMultilingualTTS(t3, decoder, encoder, tokenizer, "cpu")


def synthesize(model, voices, actor, text, attempt_offset=0, synthesis=None):
    import soundfile as sf
    import torch

    pitch, tempo, emotion = PROFILES[actor]
    synthesis = synthesis or {}
    reference = synthesis.get("reference")
    if synthesis.get("expression") is not None:
        emotion = synthesis["expression"]
    source = DATA / "references" / f"{reference}.wav" if reference else DATA / "voices" / f"{actor}.wav"
    filters = "loudnorm=I=-19:TP=-2:LRA=7,apad=pad_dur=0.16"
    if not reference:
        filters = f"rubberband=pitch={pitch ** .35}:tempo={tempo}:formant=preserved:pitchq=quality," + filters
    with torch.inference_mode():
        if actor not in voices or voices[actor][0] != (source, emotion):
            model.prepare_conditionals(str(source), exaggeration=emotion)
            voices[actor] = ((source, emotion), model.conds)
        model.conds = voices[actor][1]

        def generate(part, depth=0):
            seed = int.from_bytes(hashlib.sha256(f"{actor}:{part}".encode()).digest()[:4], "big")
            model.t3.line_budget = min(750, max(110, len(part) * 3 + 32))
            for attempt, temperature in enumerate((.64, .48)):
                torch.manual_seed(seed + attempt_offset + attempt)
                try:
                    return model.generate(
                        part, language_id="pt", exaggeration=emotion,
                        temperature=temperature, cfg_weight=.5, repetition_penalty=1.35,
                    )
                except SpeechDidNotFinish:
                    continue
            words = part.split()
            if attempt_offset < 4 or depth >= 2 or len(words) < 6:
                raise ValueError("A voz não concluiu a fala dentro do limite de síntese.")
            midpoint = len(words) // 2
            pauses = [i for i in range(2, len(words) - 1) if words[i - 1][-1] in ".!?,:"]
            split = min(pauses, key=lambda i: abs(i - midpoint), default=midpoint)
            first = generate(" ".join(words[:split]), depth + 1)
            second = generate(" ".join(words[split:]), depth + 1)
            return torch.cat((first, first.new_zeros((1, model.sr // 9)), second), dim=-1)

        audio = generate(text)
    with tempfile.TemporaryDirectory(dir=DATA) as temp:
        wav = Path(temp) / "speech.wav"
        sf.write(wav, audio.squeeze().numpy(), model.sr)
        output = Path(temp) / "render.wav"
        subprocess.run(
            ["ffmpeg", "-nostdin", "-v", "error", "-i", str(wav), "-af",
             filters, "-ar", "24000",
             "-ac", "1", str(output)],
            check=True, capture_output=True, timeout=20,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return output.read_bytes()


def serve():
    import base64

    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    os.environ.setdefault("TQDM_DISABLE", "1")
    if os.name == "nt":
        import ctypes

        kernel = ctypes.windll.kernel32
        priority = 0x40 if os.environ.get("CHRONO_TTS_BACKGROUND") == "1" else 0x4000
        kernel.SetPriorityClass(kernel.GetCurrentProcess(), priority)
    out = sys.stdout
    with contextlib.redirect_stdout(sys.stderr):
        model = load_model()
        voices = {}
        print(json.dumps({"ready": True}), file=out, flush=True)
        for line in sys.stdin:
            try:
                request = json.loads(line)
                audio = synthesize(model, voices, request["actor"], request["text"],
                                   request.get("attemptOffset", 0), request.get("synthesis"))
                response = {"audio": base64.b64encode(audio).decode("ascii")}
            except Exception as error:
                response = {"error": str(error)}
            print(json.dumps(response), file=out, flush=True)


if __name__ == "__main__":
    serve()
