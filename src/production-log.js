
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const streams = ['follow', 'gift', 'gift1', 'gift2', 'gift3', 'special'];

// Byte cursors keep the full backlog on disk and let each renderer pull at its own pace.
export class ProductionLog {
  constructor(directory, resumeId) {
    fs.mkdirSync(directory, { recursive: true });
    this.id = resumeId || crypto.randomUUID();
    this.files = new Map(streams.map(kind => [kind, path.join(directory, 'production-' + kind + '.ndjson')]));
    const previous = resumeId ? [] : [...this.files.values()].filter(file => fs.existsSync(file) && fs.statSync(file).size > 0);
    if (previous.length) {
      const archive = path.join(directory, 'production-archive', new Date().toISOString().replace(/[:.]/g, '-') + '-' + this.id);
      fs.mkdirSync(archive, { recursive: true });
      for (const file of previous) fs.renameSync(file, path.join(archive, path.basename(file)));
    }
    for (const file of this.files.values()) fs.closeSync(fs.openSync(file, 'a'));
  }

  add(kind, event) {
    fs.appendFileSync(this.files.get(kind), JSON.stringify(event) + '\n');
  }

  addBatch(kind, events) {
    if (events.length) fs.appendFileSync(this.files.get(kind), events.map(event => JSON.stringify(event)).join('\n') + '\n');
  }

  page(kind, offset, limit) {
    const file = this.files.get(kind);
    if (!file) return null;
    const fd = fs.openSync(file, 'r');
    try {
      const available = Math.min(128 * 1024, fs.fstatSync(fd).size - offset);
      if (available <= 0) return { session: this.id, offset, events: [] };
      const data = Buffer.alloc(available);
      const bytes = fs.readSync(fd, data, 0, data.length, offset);
      const events = [];
      let consumed = 0;
      while (events.length < limit) {
        const end = data.indexOf(10, consumed);
        if (end < 0 || end >= bytes) break;
        events.push(JSON.parse(data.toString('utf8', consumed, end)));
        consumed = end + 1;
      }
      return { session: this.id, offset: offset + consumed, events };
    } finally {
      fs.closeSync(fd);
    }
  }
}
