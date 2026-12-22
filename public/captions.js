export function applyCaptionStyle(element, config) {
  element.style.setProperty('--caption-color', config.textColor);
  element.style.setProperty('--caption-highlight', config.highlightColor);
  element.style.setProperty('--caption-stroke-color', config.strokeColor);
  element.style.setProperty('--caption-stroke-width', config.strokeWidth);
  element.style.setProperty('--caption-size', config.fontSize);
}

export function estimatedWordTimes(text, duration) {
  const words = text.match(/\S+/gu) || [];
  const weights = words.map(word => Math.max(1, (word.match(/[aeiouáéíóúâêôãõü]+/giu) || []).length) +
    (/[.!?…]$/u.test(word) ? 1.2 : /[,;:]$/u.test(word) ? .5 : 0));
  const scale = Math.max(0, duration - .16) / (weights.reduce((a,b) => a+b, 0) || 1);
  let start = .06;
  return words.map((word, index) => {
    const end = start + weights[index]*scale;
    const item = { word, start, end };
    start = end;
    return item;
  });
}

export function createCaptions(element, stage, settings) {
  let text = '', name = '', words = [], clock, spans = [], index = -1, page = -1;
  let boundaries = [], lastStyle = '', speakerColor;
  let lastHighlight;
  function style() {
    const highlightColor = settings.captions.speakerColor !== false && /^#[0-9a-f]{6}$/i.test(speakerColor) ? speakerColor : settings.captions.highlightColor;
    const key = JSON.stringify([settings.captions, highlightColor]);
    if (key !== lastStyle) {
      applyCaptionStyle(stage, { ...settings.captions, highlightColor });
      lastStyle = key;
    }
    element.hidden = !settings.general.captions || !text;
  }
  function renderPage(next) {
    page = next;
    element.replaceChildren();
    if (name) {
      const label = document.createElement('span');
      label.className = 'caption-speaker';
      label.textContent = name;
      element.append(label);
    }
    spans = [];
    const start = boundaries[page], end = boundaries[page+1] ?? words.length;
    for (let i = start; i < end; i++) {
      const span = document.createElement('span');
      span.textContent = words[i].word;
      span.className = 'caption-word';
      spans.push([span, i]);
      if (i > start) element.append(' ');
      element.append(span);
    }
  }
  return {
    style,
    start(reply, speaker, times, playback, color) {
      speakerColor = color;
      text = reply;
      name = speaker || '';
      clock = playback;
      const state = clock();
      words = times?.length ? times : estimatedWordTimes(text, state.duration || text.length*.065);
      boundaries = [0];
      let count = 0, length = 0;
      for (let i = 0; i < words.length; i++) {
        if (count && (count >= 7 || length + words[i].word.length > 43)) {
          boundaries.push(i); count = length = 0;
        }
        count++; length += words[i].word.length+1;
      }
      if (boundaries.length > 1 && words.length-boundaries.at(-1)<3) {
        const previous = boundaries.at(-2);
        const tail = words.slice(previous).map(item => item.word).join(' ');
        if (words.length-previous<=10 && tail.length<=56) boundaries.pop();
      }
      index = -1;
      renderPage(0);
      style();
    },
    step() {
      style();
      if (!clock || !text) return;
      const { time, boundary } = clock();
      let next = -1;
      if (boundary !== undefined) {
        const spoken = text.slice(0,boundary).match(/\S+/gu);
        next = spoken?.length || 0;
      } else {
        let lo = 0, hi = words.length;
        while (lo < hi) {
          const mid = (lo+hi) >>> 1;
          if (words[mid].start <= time) lo = mid+1;
          else hi = mid;
        }
        if (lo && time <= words[lo-1].end) next = lo-1;
      }
      const nextPage = next < 0 ? page : Math.max(0,boundaries.findLastIndex(start => start <= next));
      const changedPage = page !== nextPage;
      if (changedPage) renderPage(nextPage);
      if (next !== index || changedPage || lastHighlight !== settings.captions.highlight) {
        for (const [span, word] of spans) span.classList.toggle('spoken', settings.captions.highlight && word === next);
      }
      index = next;
      lastHighlight = settings.captions.highlight;
    },
    clear() {
      text = ''; words = []; clock = null;
      element.replaceChildren();
      style();
    }
  };
}
