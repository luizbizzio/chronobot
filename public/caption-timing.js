export function readWordTimes(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 12 || view.getUint32(0, false) !== 0x52494646) return [];
  for (let offset = 12; offset + 8 <= view.byteLength;) {
    const size = view.getUint32(offset + 4, true);
    if (offset + 8 + size > view.byteLength) return [];
    if (view.getUint32(offset, false) === 0x6374696d) {
      try {
        const words = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset + 8, size)));
        if (!Array.isArray(words)) return [];
        let previous = 0;
        return words.every(item => {
          const valid = typeof item.word === 'string' && Number.isFinite(item.start) && Number.isFinite(item.end) &&
            item.start >= previous && item.end >= item.start;
          previous = item.end;
          return valid;
        }) ? words : [];
      } catch { return []; }
    }
    offset += 8 + size + size % 2;
  }
  return [];
}
