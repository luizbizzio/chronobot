import { applyCaptionStyle } from './captions.js';

export function createCaptionControls(onSaved) {
  const $ = id => document.getElementById(id);
  const form = $('captionForm'), controls = $('captionControls'), preview = $('captionPreview');
  let dirty = false, saving = false;
  const fields = { speakerColor: 'captionSpeakerColor', highlight: 'captionHighlight', textColor: 'captionTextColor', highlightColor: 'captionHighlightColor',
    strokeColor: 'captionStrokeColor', strokeWidth: 'captionStrokeWidth', fontSize: 'captionFontSize' };
  function values() {
    return { speakerColor: $('captionSpeakerColor').checked, highlight: $('captionHighlight').checked, textColor: $('captionTextColor').value,
      highlightColor: $('captionHighlightColor').value, strokeColor: $('captionStrokeColor').value,
      strokeWidth: $('captionStrokeWidth').valueAsNumber, fontSize: $('captionFontSize').valueAsNumber / 10 };
  }
  function updatePreview() {
    const config = values();
    applyCaptionStyle(preview, config);
    preview.style.fontSize = config.fontSize * .36 + 'rem';
    preview.querySelector('span').classList.toggle('spoken', config.highlight);
    $('captionSizeValue').textContent = config.fontSize.toLocaleString('pt-BR');
    $('captionStrokeValue').textContent = config.strokeWidth;
  }
  form.addEventListener('input', () => { dirty = true; updatePreview(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    controls.disabled = saving = true;
    const style = values(), enabled = $('captionsEnabled').checked;
    try {
      const response = await fetch('/api/operator/caption-style', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, style }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível salvar as legendas.');
      dirty = false;
      onSaved(enabled, style);
      $('captionsResult').textContent = 'Legendas salvas.';
    } catch (error) { $('captionsResult').textContent = error.message; }
    finally { controls.disabled = saving = false; }
  });
  return {
    sync(enabled, config) {
      if (!config || dirty || saving) return;
      $('captionsEnabled').checked = enabled;
      for (const [key, id] of Object.entries(fields)) {
        if (key === 'highlight' || key === 'speakerColor') $(id).checked = config[key];
        else $(id).value = key === 'fontSize' ? config[key] * 10 : config[key];
      }
      updatePreview();
    }
  };
}
