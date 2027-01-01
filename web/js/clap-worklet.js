// Runs beside the microphone, on this device. The only thing that ever leaves this file is the word "clap".
import { Claps } from './claps.js';
registerProcessor('claps', class extends AudioWorkletProcessor { constructor() { super(); this.c = new Claps(sampleRate); } process([input]) { if (input[0] && this.c.feed(input[0])) this.port.postMessage('clap'); return true; } });
