"""Persistent, single-threaded Brazilian Portuguese speech for live responses."""
import base64
import contextlib
import io
import json
import os
from pathlib import Path
import sys
import time
import wave
from word_alignment import word_times

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "piper"


def serve():
    import numpy as np
    import onnxruntime as ort
    from piper import PiperVoice, SynthesisConfig
    from piper.config import PiperConfig
    from kokoro_onnx import Kokoro

    if os.name == "nt":
        import ctypes
        priority = 0x40 if os.environ.get("CHRONO_TTS_BACKGROUND") == "1" else 0x4000
        ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), priority)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    models = {}
    output = sys.stdout
    print(json.dumps({"ready": True}), file=output, flush=True)
    with contextlib.redirect_stdout(sys.stderr):
        for line in sys.stdin:
            try:
                started = time.perf_counter()
                cpu = time.process_time()
                request = json.loads(line)
                source = request["synthesis"]
                engine, voice = source["engine"], source["voice"]
                if engine == "piper":
                    if voice not in ("pt_BR-cadu-medium", "pt_BR-jeff-medium", "pt_BR-faber-medium"):
                        raise ValueError("Voz Piper inválida.")
                    key = voice
                    if key not in models:
                        config = json.loads((DATA / "models" / f"{voice}.onnx.json").read_text("utf-8"))
                        models[key] = PiperVoice(
                            session=ort.InferenceSession(str(DATA / "models" / f"{voice}-aligned.onnx"),
                                                        sess_options=options, providers=["CPUExecutionProvider"]),
                            config=PiperConfig.from_dict(config))
                    buffer = io.BytesIO()
                    with wave.open(buffer, "wb") as wav:
                        alignments = models[key].synthesize_wav(request["text"], wav,
                            syn_config=SynthesisConfig(normalize_audio=False), include_alignments=True)
                    rate = models[key].config.sample_rate
                    elapsed = 0
                    phones = []
                    for phone in alignments or []:
                        end = elapsed + phone.num_samples / rate
                        phones.append((phone.phoneme, elapsed, end))
                        elapsed = end
                    phonemize = lambda text: "".join("".join(part) for part in models[key].phonemize(text))
                elif engine == "kokoro":
                    key = "kokoro"
                    if key not in models:
                        models[key] = Kokoro.from_session(
                            ort.InferenceSession(str(DATA / "kokoro" / "model-aligned.onnx"), sess_options=options,
                                                 providers=["CPUExecutionProvider"]),
                            str(DATA / "kokoro" / "voices.bin"))
                    model = models[key]
                    if ":" in voice:
                        parts = [part.split(":") for part in voice.split(",")]
                        style = sum(model.get_voice_style(name) * float(weight) for name, weight in parts)
                    else:
                        style = model.get_voice_style(voice)
                    audio, rate, timed = model.create_timed(request["text"], voice=style, speed=1, lang="pt-br")
                    phones = [(phone.phoneme, phone.start, phone.end) for phone in timed]
                    phonemize = lambda text: model.tokenizer.phonemize(text, lang="pt-br")
                    buffer = io.BytesIO()
                    with wave.open(buffer, "wb") as wav:
                        wav.setnchannels(1)
                        wav.setsampwidth(2)
                        wav.setframerate(rate)
                        wav.writeframes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())
                else:
                    raise ValueError("Motor de voz inválido.")
                # Retain at most two loaded models to bound resident memory.
                for old in list(models):
                    if len(models) <= 2:
                        break
                    if old != key:
                        del models[old]
                response = {"audio": base64.b64encode(buffer.getvalue()).decode("ascii"),
                            "words": word_times(request["text"], phones, phonemize),
                            "seconds": time.perf_counter() - started, "cpu": time.process_time() - cpu}
            except Exception as error:
                response = {"error": str(error)}
            print(json.dumps(response), file=output, flush=True)


if __name__ == "__main__":
    serve()
