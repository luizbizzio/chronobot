import path from 'node:path';
import { existsSync } from 'node:fs';
import { Chatterbox } from './chatterbox.js';

export class LightVoice extends Chatterbox {
  constructor(root) {
    super(root);
    this.directory = path.join(root, 'data', 'piper');
    this.python = path.join(root, '.venv-piper', 'Scripts', 'python.exe');
    this.worker = path.join(root, 'scripts', 'light_voice_worker.py');
    this.installed = [this.python, this.worker,
      ...['cadu', 'jeff', 'faber'].map(name => path.join(this.directory, 'models', 'pt_BR-' + name + '-medium-aligned.onnx')),
      ...['model-aligned.onnx', 'voices.bin'].map(name => path.join(this.directory, 'kokoro', name))
    ].every(existsSync);
    this.state = this.installed ? 'aguardando' : 'não instalado';
  }
}
