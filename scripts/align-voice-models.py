"""Expose the synthesizers' existing phoneme durations without changing their audio."""
from pathlib import Path
import onnx
from piper.patch_voice_with_alignment import add_alignment_output

base = Path(__file__).resolve().parents[1] / "data" / "piper"
for name in ("cadu", "jeff", "faber"):
    source = base / "models" / f"pt_BR-{name}-medium.onnx"
    model = onnx.load(source)
    add_alignment_output(model)
    onnx.save(model, source.with_name(source.stem + "-aligned.onnx"))
model = onnx.load(base / "kokoro" / "model.onnx")
model.graph.node.append(onnx.helper.make_node("Identity", ["/encoder/Clip_output_0"], ["duration"]))
model.graph.output.append(onnx.helper.make_tensor_value_info("duration", onnx.TensorProto.FLOAT, [1, "tokens"]))
onnx.checker.check_model(model)
onnx.save(model, base / "kokoro" / "model-aligned.onnx")
