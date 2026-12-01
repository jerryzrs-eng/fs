const buses = ['BGM', 'Ambient', 'SFX', 'UI'];
const unit = (n) => Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
export class AudioManager {
    constructor(catalog, base, maxVoices = 12, byteBudget = 32 * 1024 * 1024) {
        this.catalog = catalog;
        this.base = base;
        this.maxVoices = maxVoices;
        this.byteBudget = byteBudget;
        this.gains = new Map();
        this.values = { master: .8, BGM: .55, Ambient: .55, SFX: .8, UI: .72 };
        this.muted = false;
        this.paused = false;
        this.hidden = false;
        this.dead = false;
        this.seq = 0;
        this.epoch = 0;
        this.camera = { center: 0, width: 800 };
        this.voices = new Map();
        this.cached = new Map();
        this.loads = new Map();
        this.controllers = new Map();
        this.lastAt = new Map();
        this.lastVariant = new Map();
        this.requests = new Map();
        this.pending = 0;
        this.reservations = 0;
        this.counts = { played: 0, throttled: 0, dropped: 0, stolen: 0, failed: 0 };
        this.hide = () => { this.hidden = true; this.epoch++; void this.ctx?.suspend().catch(() => { }); };
        this.show = () => { this.hidden = document.hidden; if (!this.hidden && !this.paused)
            void this.resumeContext(); };
        this.visibility = () => { if (document.hidden)
            this.hide();
        else
            this.show(); };
        if (!Number.isInteger(maxVoices) || maxVoices < 2 || byteBudget <= 0)
            throw new RangeError('Invalid audio budget');
        this.hidden = document.hidden;
        document.addEventListener('visibilitychange', this.visibility);
        window.addEventListener('pagehide', this.hide);
        window.addEventListener('pageshow', this.show);
    }
    async resumeContext() {
        try {
            if (!this.ctx || this.hidden || this.paused || this.dead)
                return false;
            if (this.ctx.state !== 'running') {
                const ctx = this.ctx;
                let timeout;
                try {
                    await Promise.race([ctx.resume(), new Promise(resolve => { timeout = setTimeout(resolve, 1800); })]);
                }
                finally {
                    clearTimeout(timeout);
                }
            }
            if (this.hidden || this.paused) {
                await this.ctx.suspend();
                return false;
            }
            return this.ctx.state === 'running';
        }
        catch {
            return false;
        }
    }
    /** Invoke directly in a trusted click/touch handler, before awaiting any I/O. */
    async unlock() {
        if (this.dead || this.hidden)
            return false;
        try {
            if (!this.ctx) {
                const ctor = window.AudioContext || window.webkitAudioContext;
                if (!ctor)
                    return false;
                const ctx = new ctor({ latencyHint: 'interactive' });
                this.ctx = ctx;
                this.master = ctx.createGain();
                this.master.gain.value = this.muted ? 0 : this.values.master;
                this.limiter = ctx.createDynamicsCompressor();
                this.limiter.threshold.value = -7;
                this.limiter.knee.value = 3;
                this.limiter.ratio.value = 16;
                this.limiter.attack.value = .003;
                this.limiter.release.value = .16;
                this.master.connect(this.limiter);
                this.limiter.connect(ctx.destination);
                for (const bus of buses) {
                    const node = ctx.createGain();
                    node.gain.value = this.values[bus];
                    node.connect(this.master);
                    this.gains.set(bus, node);
                }
                ctx.onstatechange = () => {
                    if (String(ctx.state) === 'interrupted')
                        this.epoch++;
                    if (ctx.state === 'running' && (this.paused || this.hidden))
                        void ctx.suspend().catch(() => { });
                };
            }
            this.paused = false;
            return await this.resumeContext();
        }
        catch {
            this.counts.failed++;
            const partial = this.ctx;
            this.gains.clear();
            this.master = undefined;
            this.limiter = undefined;
            this.ctx = undefined;
            if (partial)
                void partial.close().catch(() => { });
            return false;
        }
    }
    async suspend() {
        this.paused = true;
        this.epoch++;
        try {
            await this.ctx?.suspend();
        }
        catch {
            this.counts.failed++;
        }
    }
    volume(bus, value) {
        this.values[bus] = unit(value);
        const node = bus === 'master' ? this.master : this.gains.get(bus);
        if (node && this.ctx)
            node.gain.setTargetAtTime(bus === 'master' && this.muted ? 0 : this.values[bus], this.ctx.currentTime, .018);
    }
    mute(value) { this.muted = value; this.volume('master', this.values.master); }
    attenuation(x) {
        if (x === undefined)
            return 1;
        const distance = Math.abs(x - this.camera.center) / this.camera.width;
        return unit(1 - Math.max(0, distance - .20) / 1.25) ** 2;
    }
    view(center, width) {
        if (!Number.isFinite(center) || !Number.isFinite(width) || width <= 0)
            return;
        this.camera = { center, width };
        for (const v of this.voices.values())
            if (v.x !== undefined && !v.retiring)
                v.level.gain.setTargetAtTime(this.attenuation(v.x), this.ctx.currentTime, .07);
    }
    size(buf) { return buf.length * buf.numberOfChannels * 4; }
    used() { return [...this.cached.values()].reduce((sum, b) => sum + this.size(b), 0); }
    makeRoom(bytes) {
        for (const [url] of this.cached) {
            if (this.used() + this.reservations + bytes <= this.byteBudget)
                break;
            if (![...this.voices.values()].some(v => v.url === url))
                this.cached.delete(url);
        }
        return this.used() + this.reservations + bytes <= this.byteBudget;
    }
    async buffer(file) {
        const hit = this.cached.get(file.url);
        if (hit) {
            this.cached.delete(file.url);
            this.cached.set(file.url, hit);
            return hit;
        }
        const pending = this.loads.get(file.url);
        if (pending)
            return pending;
        if (this.loads.size >= 4) {
            this.counts.dropped++;
            return;
        }
        const ctx = this.ctx;
        const reserved = (Math.ceil(file.seconds * ctx.sampleRate) + 2) * 4;
        if (!this.makeRoom(reserved)) {
            this.counts.dropped++;
            return;
        }
        this.reservations += reserved;
        let charged = true;
        const abort = new AbortController();
        this.controllers.set(file.url, abort);
        const operation = (async () => {
            const res = await fetch(new URL(file.url, this.base), { signal: abort.signal });
            if (!res.ok)
                throw new Error('Audio HTTP ' + res.status);
            const decoded = await ctx.decodeAudioData(await res.arrayBuffer());
            this.reservations -= reserved;
            charged = false;
            if (abort.signal.aborted || this.dead)
                return;
            if (!this.makeRoom(this.size(decoded))) {
                this.counts.dropped++;
                return;
            }
            this.cached.set(file.url, decoded);
            return decoded;
        })();
        this.loads.set(file.url, operation);
        try {
            return await operation;
        }
        finally {
            if (charged)
                this.reservations -= reserved;
            this.loads.delete(file.url);
            this.controllers.delete(file.url);
        }
    }
    finish(v) {
        if (!this.voices.delete(v.id))
            return;
        v.source.onended = null;
        v.source.disconnect();
        v.level.disconnect();
    }
    stopVoice(v, seconds) {
        if (v.retiring && seconds > 0)
            return;
        v.retiring = true;
        const now = this.ctx.currentTime;
        const param = v.level.gain;
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(0, now + seconds);
        try {
            v.source.stop(now + seconds);
        }
        catch { }
        if (seconds === 0)
            this.finish(v);
    }
    /** Invalidates delayed starts as well as currently playing voices. */
    stop(owner, fade = .035) {
        this.requests.delete(owner);
        for (const v of this.voices.values())
            if (v.owner === owner)
                this.stopVoice(v, this.ctx?.state === 'running' ? Math.max(0, fade) : 0);
    }
    stopAll() {
        this.epoch++;
        this.requests.clear();
        this.bookmark = undefined;
        this.lastAt.clear();
        for (const v of this.voices.values())
            this.stopVoice(v, 0);
    }
    pauseMusic() {
        const v = [...this.voices.values()].find(v => v.bus === 'BGM' && !v.retiring);
        if (v)
            this.bookmark = { event: v.event, offset: (v.offset + this.ctx.currentTime - v.start) % v.source.buffer.duration };
        this.stop('music', .035);
    }
    resumeMusic() {
        const saved = this.bookmark;
        return saved ? this.play(saved.event, { offset: saved.offset }) : Promise.resolve(false);
    }
    async play(event, opts = {}) {
        const cue = this.catalog[event], ctx = this.ctx, epoch = this.epoch;
        if (!cue || !ctx || ctx.state !== 'running' || this.hidden || this.paused || this.dead)
            return false;
        const owner = cue.bus === 'BGM' ? 'music' : opts.owner ?? (cue.loop ? event : undefined);
        const now = performance.now();
        // Per-event admission bounds crowd bursts; persistent emitters are independently keyed.
        const key = cue.loop ? owner : event;
        if (cue.loop && owner && [...this.voices.values()].some(v => v.owner === owner && v.event === event && !v.retiring)) {
            this.requests.delete(owner);
            return true;
        }
        if (!cue.loop && now - (this.lastAt.get(key) ?? -Infinity) < cue.cooldown) {
            this.counts.throttled++;
            return false;
        }
        if (this.pending >= 16 || (!cue.loop && this.attenuation(opts.x) === 0)) {
            this.counts.dropped++;
            return false;
        }
        if (!cue.loop)
            this.lastAt.set(key, now);
        const token = ++this.seq;
        if (owner)
            this.requests.set(owner, token);
        const valid = () => epoch === this.epoch && !this.dead && !this.hidden && !this.paused && ctx.state === 'running' && (!owner || this.requests.get(owner) === token);
        this.pending++;
        try {
            const n = cue.files.length;
            const last = this.lastVariant.get(event);
            const variant = opts.variant ?? (last === undefined ? Math.floor(Math.random() * n) : (last + 1 + Math.floor(Math.random() * Math.max(1, n - 1))) % n);
            const file = cue.files[variant];
            if (!file)
                return false;
            this.lastVariant.set(event, variant);
            const buf = await this.buffer(file);
            if (!buf || !valid())
                return false;
            // Serialize admission after each await. Fading sources count against the cap.
            while (this.voices.size >= this.maxVoices) {
                const list = [...this.voices.values()];
                if (!list.some(v => v.retiring)) {
                    const victim = list.filter(v => v.priority < cue.priority).sort((a, b) => a.priority - b.priority || a.id - b.id)[0];
                    if (!victim) {
                        this.counts.dropped++;
                        return false;
                    }
                    this.stopVoice(victim, .014);
                    this.counts.stolen++;
                }
                await delay(24);
                if (!valid())
                    return false;
            }
            // Other concurrent decodes can evict a buffer while admission is waiting.
            if (!this.cached.has(file.url)) {
                if (!this.makeRoom(this.size(buf)))
                    return false;
                this.cached.set(file.url, buf);
            }
            if (owner) {
                for (const v of this.voices.values())
                    if (v.owner === owner)
                        this.stopVoice(v, v.retiring ? 0 : cue.bus === 'BGM' ? .65 : .04);
            }
            const start = ctx.currentTime;
            const source = ctx.createBufferSource();
            const level = ctx.createGain();
            const offset = Math.max(0, opts.offset || 0) % buf.duration;
            const voice = { id: token, event, owner, x: opts.x, bus: cue.bus, priority: cue.priority, source, level, url: file.url, start, offset, retiring: false };
            source.buffer = buf;
            source.loop = cue.loop;
            source.connect(level);
            level.connect(this.gains.get(cue.bus));
            level.gain.setValueAtTime(0, start);
            level.gain.linearRampToValueAtTime(this.attenuation(opts.x), start + (cue.bus === 'BGM' ? .65 : cue.loop ? .18 : .004));
            source.onended = () => this.finish(voice);
            this.voices.set(token, voice);
            try {
                source.start(start, offset);
            }
            catch (error) {
                this.finish(voice);
                throw error;
            }
            this.counts.played++;
            if (cue.bus === 'BGM')
                this.bookmark = undefined;
            return true;
        }
        catch {
            this.counts.failed++;
            return false;
        }
        finally {
            this.pending--;
            if (owner && this.requests.get(owner) === token)
                this.requests.delete(owner);
        }
    }
    /** Release idle decoded data; use stopAll first for an immediate area unload. */
    release() {
        for (const [url] of this.cached)
            if (![...this.voices.values()].some(v => v.url === url))
                this.cached.delete(url);
        for (const controller of this.controllers.values())
            controller.abort();
        this.epoch++;
    }
    stats() {
        return { state: this.ctx?.state ?? 'locked', voices: this.voices.size, nodes: (this.master ? 6 : 0) + this.voices.size * 2,
            decodedBytes: this.used(), reservedBytes: this.reservations, buffers: this.cached.size, loading: this.loads.size, pending: this.pending, ...this.counts };
    }
    async dispose() {
        this.dead = true;
        this.stopAll();
        this.release();
        document.removeEventListener('visibilitychange', this.visibility);
        window.removeEventListener('pagehide', this.hide);
        window.removeEventListener('pageshow', this.show);
        for (const gain of this.gains.values())
            gain.disconnect();
        this.gains.clear();
        this.master?.disconnect();
        this.master = undefined;
        this.limiter?.disconnect();
        this.limiter = undefined;
        if (this.ctx) {
            this.ctx.onstatechange = null;
            try {
                await this.ctx.close();
            }
            catch { }
        }
    }
}
