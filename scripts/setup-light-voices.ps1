$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
  if (!(Test-Path -LiteralPath .venv-piper/Scripts/python.exe)) {
    uv venv --python 3.11 .venv-piper
    if ($LASTEXITCODE) { throw 'Falha ao criar o ambiente das vozes.' }
  }
  uv pip install --python .venv-piper/Scripts/python.exe 'piper-tts==1.8.0' 'kokoro-onnx==0.6.1' 'onnxruntime==1.32.0' 'onnx==1.23.2'
  if ($LASTEXITCODE) { throw 'Falha ao instalar o Piper e o Kokoro.' }
  $revision = '6b9cfaacb4fb2e02a9621227e3c1a48bec9710c3'
  $models = New-Item -ItemType Directory -Path data/piper/models -Force
  foreach ($voice in @('cadu','jeff','faber')) {
    $remote = "pt/pt_BR/$voice/medium"
    hf download rhasspy/piper-voices "$remote/pt_BR-$voice-medium.onnx" "$remote/pt_BR-$voice-medium.onnx.json" "$remote/MODEL_CARD" --revision $revision --local-dir data/piper/download
    if ($LASTEXITCODE) { throw "Falha ao baixar a voz $voice." }
    foreach ($extension in @('onnx','onnx.json')) {
      Copy-Item -LiteralPath "data/piper/download/$remote/pt_BR-$voice-medium.$extension" -Destination $models.FullName
    }
    Copy-Item -LiteralPath "data/piper/download/$remote/MODEL_CARD" -Destination "data/piper/models/$voice-MODEL_CARD"
  }
  $kokoro = New-Item -ItemType Directory -Path data/piper/kokoro -Force
  hf download hexgrad/Kokoro-82M LICENSE README.md VOICES.md --revision f3ff3571791e39611d31c381e3a41a3af07b4987 --local-dir data/piper/kokoro/cards
  if ($LASTEXITCODE) { throw 'Falha ao baixar as informações do Kokoro.' }
  $release = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0'
  foreach ($asset in @(@('kokoro-v1.0.int8.onnx','model.onnx'),@('voices-v1.0.bin','voices.bin'))) {
    $target = Join-Path $kokoro.FullName $asset[1]
    if (!(Test-Path -LiteralPath $target)) {
      $temporary = $target + '.download'
      Invoke-WebRequest "$release/$($asset[0])" -OutFile $temporary
      Move-Item -LiteralPath $temporary -Destination $target -Force
    }
  }
  & .venv-piper/Scripts/python.exe scripts/align-voice-models.py
  if ($LASTEXITCODE) { throw 'Falha ao preparar as marcas de tempo das legendas.' }
  Write-Output 'Vozes locais instaladas. Prepare os roteiros com npm run voice:presets.'
} finally { Pop-Location }
