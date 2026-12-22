$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
  if (!(Test-Path .venv-chatterbox/Scripts/python.exe)) {
    uv venv --python 3.11 .venv-chatterbox
  }
  uv pip install --python .venv-chatterbox/Scripts/python.exe --torch-backend cpu 'chatterbox-tts @ git+https://github.com/resemble-ai/chatterbox.git@ab55923c27757c90cfcc407baa57dc25a7d25217'
  hf download ResembleAI/Chatterbox-Multilingual-pt-br t3_pt_br.safetensors s3gen_v3.safetensors grapheme_mtl_merged_expanded_v1.json --revision b3952f18bc2eaa72b9bd7c17d2c4653bcad4770d --local-dir data/chatterbox/model
  hf download ResembleAI/chatterbox ve.pt --revision 5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18 --local-dir data/chatterbox/model

  Add-Type -AssemblyName System.Speech
  $voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()
  try {
    $pt = $voice.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'pt-BR' } | Select-Object -First 1
    if (!$pt) { throw 'Instale uma voz de português brasileiro no Windows para gerar as referências sintéticas.' }
    $voice.SelectVoice($pt.VoiceInfo.Name)
    $voice.Rate = 1
    $voices = New-Item -ItemType Directory -Path data/chatterbox/voices -Force
    $source = Join-Path $voices.FullName 'reference.wav'
    $voice.SetOutputToWaveFile($source)
    $voice.Speak('Bom dia, pessoal. Hoje vamos conferir as etiquetas e separar as peças do motor.')
    $voice.SetOutputToNull()
    $profiles = [ordered]@{ chrono=.93; oleo=.72; mimi=1.23; bolt=.86; glitch=1.10; byte=1.00; bip=1.36; thief=.80; boss=.76 }
    foreach ($actor in $profiles.Keys) {
      $pitch = $profiles[$actor].ToString([Globalization.CultureInfo]::InvariantCulture)
      $output = Join-Path $voices.FullName "$actor.wav"
      ffmpeg -nostdin -v error -y -i $source -af "rubberband=pitch=${pitch}:formant=shifted:pitchq=quality" -ac 1 -ar 24000 $output
    }
    Remove-Item -LiteralPath $source
  } finally {
    $voice.Dispose()
  }
} finally {
  Pop-Location
}
