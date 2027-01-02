/**
 * LocalLiveClient — talks only to the user's configured self-hosted
 * Orbit voice server. No cloud / paid APIs are contacted.
 *
 * Protocol:
 *  POST {server}/api/voice/session {pairing_code, profile} -> {token, expires_at}
 *  WS   {server}/api/voice/live?token=...
 *  Client: session.start, binary PCM16 16kHz mono, hold/resume/end,
 *          interrupt, text.input
 *  Server: JSON events + binary PCM16 audio.output at announced rate.
 */

export type LocalLiveState =
  | 'idle' | 'connecting' | 'connected' | 'listening' | 'thinking'
  | 'speaking' | 'interrupted' | 'muted' | 'onHold' | 'reconnecting'
  | 'disconnected' | 'ended' | 'error';

export interface VisualUpdate {
  kind: 'rahukalam' | 'dasha' | 'moon' | 'chart' | 'porutham' | 'panchangam'
    | 'navigate' | 'theme' | 'language' | 'reminder.pending' | string;
  data?: Record<string, unknown>;
}

export interface LocalLiveCallbacks {
  onState?: (s: LocalLiveState) => void;
  onTranscriptPartial?: (text: string) => void;
  onTranscriptFinal?: (text: string) => void;
  onAssistantText?: (text: string) => void;
  onVisual?: (v: VisualUpdate) => void;
  onTool?: (name: string, phase: 'started' | 'completed') => void;
  /** mic and playback amplitude, each 0..1, for the fluid shader. */
  onAmplitude?: (mic: number, playback: number) => void;
  onError?: (code: string, message: string) => void;
  onEvent?: (event: Record<string, unknown>) => void;
}

export interface LocalLiveOptions extends LocalLiveCallbacks {
  language?: string;
  voice?: string;
  speed?: number;
  /** start mic capture on connect (default true) */
  captureMic?: boolean;
}

const WORKLET_SRC = `
class OrbitCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.buf = [];
    this.pos = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    let peak = 0;
    for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
    // linear-interpolation resample to 16kHz, accumulate 320 samples (20ms)
    while (this.pos < ch.length) {
      const i0 = Math.floor(this.pos);
      const i1 = Math.min(i0 + 1, ch.length - 1);
      const frac = this.pos - i0;
      const v = ch[i0] * (1 - frac) + ch[i1] * frac;
      this.buf.push(Math.max(-32768, Math.min(32767, Math.round(v * 32767))));
      this.pos += this.ratio;
      if (this.buf.length >= 320) {
        const frame = new Int16Array(this.buf.splice(0, 320));
        this.port.postMessage({ frame: frame.buffer, amp: peak }, [frame.buffer]);
      }
    }
    this.pos -= ch.length;
    return true;
  }
}
registerProcessor('orbit-capture', OrbitCapture);
`;

function normaliseServer(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function testLocalVoiceConnection(
  serverUrl: string,
): Promise<{ ok: boolean; detail: string }> {
  const base = normaliseServer(serverUrl);
  if (!base) return { ok: false, detail: 'No server URL set' };
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(`${base}/api/voice/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, detail: `Server replied ${res.status}` };
    const body = await res.text();
    return { ok: true, detail: body.slice(0, 160) || 'OK' };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : 'Unreachable' };
  }
}

export class LocalLiveClient {
  private ws: WebSocket | null = null;
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private playbackGain: GainNode | null = null;
  private playbackAnalyser: AnalyserNode | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private nextPlayTime = 0;
  private outputRate = 24000;
  private state: LocalLiveState = 'idle';
  private muted = false;
  private held = false;
  private closedByUser = false;
  private reconnects = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private ampTimer: ReturnType<typeof setInterval> | null = null;
  private micAmp = 0;

  private serverUrl = '';
  private pairingCode = '';
  private profile: unknown = null;
  private opts: LocalLiveOptions = {};

  get currentState(): LocalLiveState { return this.state; }

  private setState(s: LocalLiveState) {
    this.state = s;
    this.opts.onState?.(s);
  }

  async connect(
    serverUrl: string,
    pairingCode: string,
    profile: unknown,
    opts: LocalLiveOptions = {},
  ): Promise<void> {
    this.serverUrl = normaliseServer(serverUrl);
    this.pairingCode = pairingCode;
    this.profile = profile;
    this.opts = opts;
    this.closedByUser = false;
    this.reconnects = 0;
    this.setState('connecting');
    await this.openSocket();
    if (opts.captureMic !== false) await this.startMic();
  }

  private async openSocket(): Promise<void> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    let token: string;
    try {
      const res = await fetch(`${this.serverUrl}/api/voice/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairing_code: this.pairingCode, profile: this.profile }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`Session request failed (${res.status})`);
      const data = (await res.json()) as { token?: string };
      if (!data.token) throw new Error('Server did not return a session token');
      token = data.token;
    } finally {
      clearTimeout(timer);
    }

    const wsBase = this.serverUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    const ws = new WebSocket(`${wsBase}/api/voice/live?token=${encodeURIComponent(token)}`);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error('Could not open voice WebSocket'));
      ws.onopen = () => {
        ws.send(JSON.stringify({
          type: 'session.start',
          profile: this.profile,
          language: this.opts.language ?? 'ml-IN',
          voice: this.opts.voice ?? 'Anjali',
          speed: this.opts.speed ?? 1,
        }));
        this.reconnects = 0;
        this.setState(this.muted ? 'muted' : this.held ? 'onHold' : 'connected');
        resolve();
      };
      ws.onerror = fail;
      setTimeout(() => { if (ws.readyState !== WebSocket.OPEN) fail(); }, 8000);
    });

    ws.onmessage = (ev) => this.onMessage(ev);
    ws.onerror = () => undefined; // onclose drives reconnect
    ws.onclose = () => {
      if (this.closedByUser) return;
      this.stopPlayback();
      if (this.reconnects >= 5) {
        this.setState('disconnected');
        this.opts.onError?.('disconnected', 'Local voice server disconnected');
        return;
      }
      this.reconnects += 1;
      this.setState('reconnecting');
      const delay = Math.min(8000, 500 * 2 ** (this.reconnects - 1));
      this.reconnectTimer = setTimeout(() => {
        this.openSocket().catch(() => {
          // openSocket failure without a close event: keep backing off
          if (!this.closedByUser && this.reconnects < 5) {
            this.reconnectTimer = setTimeout(() => {
              this.openSocket().catch(() => this.setState('disconnected'));
            }, delay);
          } else if (!this.closedByUser) {
            this.setState('disconnected');
          }
        });
      }, delay);
    };
  }

  private onMessage(ev: MessageEvent) {
    if (ev.data instanceof ArrayBuffer) {
      this.enqueuePlayback(ev.data);
      return;
    }
    let msg: Record<string, unknown>;
    try { msg = JSON.parse(String(ev.data)) as Record<string, unknown>; }
    catch { return; }
    this.opts.onEvent?.(msg);
    const text = typeof msg.text === 'string' ? msg.text : '';
    switch (msg.type) {
      case 'session.started': {
        const rate = Number(msg.sample_rate);
        if (rate > 0) this.outputRate = rate;
        if (!this.muted && !this.held) this.setState('listening');
        break;
      }
      case 'transcript.partial': this.opts.onTranscriptPartial?.(text); break;
      case 'transcript.final':
        this.opts.onTranscriptFinal?.(text);
        break;
      case 'assistant.thinking': this.setState('thinking'); break;
      case 'assistant.speaking': this.setState('speaking'); break;
      case 'assistant.interrupted':
        this.stopPlayback();
        this.setState('interrupted');
        break;
      case 'assistant.completed':
        if (text) this.opts.onAssistantText?.(text);
        if (!this.muted && !this.held) this.setState('listening');
        break;
      case 'tool.started': this.opts.onTool?.(String(msg.name ?? ''), 'started'); break;
      case 'tool.completed': this.opts.onTool?.(String(msg.name ?? ''), 'completed'); break;
      case 'visual.update':
        this.opts.onVisual?.({
          kind: String(msg.kind ?? ''),
          data: (msg.data as Record<string, unknown>) ?? {},
        });
        break;
      case 'session.ended':
        if (!this.closedByUser) this.setState('disconnected');
        break;
      case 'error':
        this.opts.onError?.(String(msg.code ?? 'error'), String(msg.message ?? 'Server error'));
        break;
      default: break;
    }
  }

  /* ---------------- mic capture ---------------- */

  private async startMic(): Promise<void> {
    if (this.stream) return;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const ctx = this.ensureCtx();
    const source = ctx.createMediaStreamSource(this.stream);
    const sendFrame = (buf: ArrayBuffer, amp: number) => {
      this.micAmp = amp;
      if (this.muted || this.held || this.closedByUser) return;
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(buf);
    };
    if (ctx.audioWorklet) {
      const url = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'application/javascript' }));
      try {
        await ctx.audioWorklet.addModule(url);
        const node = new AudioWorkletNode(ctx, 'orbit-capture');
        node.port.onmessage = (e: MessageEvent<{ frame: ArrayBuffer; amp: number }>) =>
          sendFrame(e.data.frame, e.data.amp);
        source.connect(node);
        this.workletNode = node;
      } finally {
        URL.revokeObjectURL(url);
      }
    } else {
      // Fallback for browsers without AudioWorklet.
      const node = ctx.createScriptProcessor(2048, 1, 1);
      let carry: number[] = [];
      node.onaudioprocess = (e) => {
        const ch = e.inputBuffer.getChannelData(0);
        const ratio = ctx.sampleRate / 16000;
        let peak = 0;
        for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
        for (let pos = 0; pos < ch.length; pos += ratio) {
          const v = ch[Math.floor(pos)];
          carry.push(Math.max(-32768, Math.min(32767, Math.round(v * 32767))));
          if (carry.length >= 320) {
            sendFrame(new Int16Array(carry.splice(0, 320)).buffer, peak);
          }
        }
      };
      source.connect(node);
      node.connect(ctx.destination);
      this.scriptNode = node;
    }
    this.startAmpPump();
  }

  /* ---------------- playback ---------------- */

  private ensureCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.playbackGain = this.ctx.createGain();
      this.playbackAnalyser = this.ctx.createAnalyser();
      this.playbackAnalyser.fftSize = 256;
      this.playbackGain.connect(this.playbackAnalyser);
      this.playbackAnalyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private enqueuePlayback(buf: ArrayBuffer) {
    const ctx = this.ensureCtx();
    const pcm = new Int16Array(buf);
    if (!pcm.length) return;
    const audio = ctx.createBuffer(1, pcm.length, this.outputRate);
    const ch = audio.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const src = ctx.createBufferSource();
    src.buffer = audio;
    src.connect(this.playbackGain!);
    const startAt = Math.max(ctx.currentTime + 0.02, this.nextPlayTime);
    src.start(startAt);
    this.nextPlayTime = startAt + audio.duration;
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
    this.startAmpPump();
  }

  stopPlayback() {
    for (const src of this.sources) {
      try { src.stop(); } catch { /* already stopped */ }
    }
    this.sources.clear();
    this.nextPlayTime = 0;
  }

  private startAmpPump() {
    if (this.ampTimer) return;
    const data = new Uint8Array(128);
    this.ampTimer = setInterval(() => {
      let playback = 0;
      if (this.playbackAnalyser && this.sources.size) {
        this.playbackAnalyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += Math.abs(v - 128);
        playback = Math.min(1, sum / data.length / 40);
      }
      this.opts.onAmplitude?.(Math.min(1, this.micAmp), playback);
      this.micAmp *= 0.6;
    }, 50);
  }

  /* ---------------- controls ---------------- */

  private send(obj: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  sendText(text: string) { this.send({ type: 'text.input', text }); }

  interrupt() {
    this.stopPlayback();
    this.send({ type: 'interrupt' });
    this.setState('interrupted');
  }

  hold() {
    this.held = true;
    this.stopPlayback();
    this.send({ type: 'session.hold' });
    this.setState('onHold');
  }

  resume() {
    this.held = false;
    this.send({ type: 'session.resume' });
    this.setState(this.muted ? 'muted' : 'listening');
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.stream?.getAudioTracks().forEach((tr) => { tr.enabled = !muted; });
    this.setState(muted ? 'muted' : this.held ? 'onHold' : 'listening');
  }

  get isMuted() { return this.muted; }
  get isHeld() { return this.held; }

  async end() {
    this.closedByUser = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.send({ type: 'session.end' });
    this.stopPlayback();
    this.ws?.close();
    this.ws = null;
    this.workletNode?.disconnect();
    this.scriptNode?.disconnect();
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.stream = null;
    if (this.ampTimer) { clearInterval(this.ampTimer); this.ampTimer = null; }
    await this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.setState('ended');
  }
}
