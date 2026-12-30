/* All synthesized one-shots and generated buffers for Lights Out Street (self-contained Web Audio only). */
(function (root) {
  'use strict';

  function cleanup(sources, nodes) {
    var remaining = sources.length, done = false;
    function run() {
      if (done) return;
      done = true;
      for (var i = 0; i < nodes.length; i++) {
        try { nodes[i].disconnect(); } catch (e) { /* already disconnected */ }
      }
    }
    if (!sources.length) { run(); return; }
    for (var j = 0; j < sources.length; j++) {
      sources[j].onended = function () { remaining--; if (remaining <= 0) run(); };
    }
  }

  function noiseSource(ctx, buffer, when, duration) {
    if (!buffer) buffer = makeNoiseBuffer(ctx, 2.0);
    var src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    var span = Math.max(0.05, (buffer.duration || 2) * 0.75);
    var offset = ((when * 7.13) % span + span) % span;
    src.start(when, offset); src.stop(when + duration + 0.03);
    return src;
  }

  function makeNoiseBuffer(ctx, seconds) {
    var len = Math.floor(ctx.sampleRate * (seconds || 2));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), s = 1234567;
    for (var i = 0; i < len; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 2147483648) - 1; }
    return buf;
  }

  // Stereo looping rain: soft broadband hiss + stereo droplet patter, seamless equal-power loop crossfade.
  function makeRainBuffer(ctx, seconds) {
    var sec = seconds || 8.0, rate = ctx.sampleRate, len = Math.floor(rate * sec), fade = Math.floor(rate * 0.4), total = len + fade;
    var buf = ctx.createBuffer(2, len, rate), s = 987654321;
    function rnd() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }
    var drops = [], nDrops = Math.floor(sec * 115), k;
    for (k = 0; k < nDrops; k++) {
      drops.push({ pos: Math.floor(rnd() * total), freq: 850 + rnd() * 2600, amp: 0.035 + rnd() * rnd() * 0.13, decay: 0.004 + rnd() * 0.011, pan: (rnd() * 2 - 1) * 0.85 });
    }
    for (var ch = 0; ch < 2; ch++) {
      var S = new Float32Array(total), b0 = 0, b1 = 0, b2 = 0, lpA = 0, lpB = 0, i, m, p;
      for (i = 0; i < total; i++) {
        var w = rnd() * 2 - 1;
        b0 = 0.995 * b0 + w * 0.045; b1 = 0.97 * b1 + w * 0.075; b2 = 0.86 * b2 + w * 0.11;
        lpA = 0.55 * lpA + w * 0.45; lpB = 0.24 * lpB + w * 0.24;
        S[i] = (b0 + b1 + b2) * 1.6 + (lpA - lpB) * 1.15 + w * 0.045;
      }
      for (var j = 0; j < drops.length; j++) {
        var dr = drops[j], g = ch === 0 ? Math.cos((dr.pan + 1) * Math.PI / 4) : Math.sin((dr.pan + 1) * Math.PI / 4);
        var n = Math.min(Math.floor(rate * 0.06), Math.floor(dr.decay * 5 * rate)), atk = rate * 0.0015;
        for (m = 0; m < n && dr.pos + m < total; m++) {
          var t = m / rate, att = m < atk ? m / atk : 1;
          S[dr.pos + m] += dr.amp * g * att * Math.exp(-t / dr.decay) * Math.sin(2 * Math.PI * dr.freq * t * (1 + 0.5 * t / (dr.decay * 5)));
        }
      }
      var d = buf.getChannelData(ch);
      for (p = 0; p < fade; p++) { var ph = (p / fade) * Math.PI * 0.5; d[p] = S[p] * Math.sin(ph) + S[len + p] * Math.cos(ph); }
      for (p = fade; p < len; p++) d[p] = S[p];
    }
    var sum = 0, peak = 0, count = len * 2;
    for (var a = 0; a < 2; a++) { var dd = buf.getChannelData(a); for (var b = 0; b < len; b++) { var v = dd[b]; sum += v * v; if (Math.abs(v) > peak) peak = Math.abs(v); } }
    var scale = 0.22 / (Math.sqrt(sum / count) || 1);
    if (peak * scale > 0.88) scale = 0.88 / peak;
    for (var c = 0; c < 2; c++) { var dc = buf.getChannelData(c); for (var e = 0; e < len; e++) dc[e] *= scale; }
    return buf;
  }

  function makeImpulse(ctx, seconds) {
    var rate = ctx.sampleRate, len = Math.floor(rate * seconds), buf = ctx.createBuffer(2, len, rate), s = 246813579;
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch), lp = 0;
      for (var i = 0; i < len; i++) {
        var t = i / rate; s = (s * 1664525 + 1013904223) >>> 0;
        var w = (s / 2147483648) - 1; lp = lp * 0.72 + w * 0.28;
        d[i] = lp * Math.exp(-t * 4.6) * (1 - Math.exp(-t * 180)) * 1.4;
      }
      var taps = ch === 0 ? [0.011, 0.019, 0.031, 0.047, 0.068] : [0.013, 0.023, 0.029, 0.053, 0.074];
      for (var k = 0; k < taps.length; k++) { var idx = Math.floor(taps[k] * rate); if (idx < len) d[idx] += (0.9 - k * 0.14) * (ch === 0 ? 1 : 0.9) * (k % 2 ? -1 : 1); }
    }
    return buf;
  }

  // Low aluminium tube wind chime: warm low notes with bright partials and a band-passed strike click only at the hit.
  var CHIME_DATA = {
    cells_per_loop: 4,
    hit_times_s: [0.01, 0.13, 0.32],
    hit_gains: [1.0, 0.65, 0.8],
    noise_offsets_s: [1.038, 1.766, 0.87],
    cell_pitch_index: [[4, 3, 2], [0, 3, 1], [4, 1, 3], [2, 0, 1]],
    pitches_hz: [523, 587, 659, 784, 880],
    voice_gain: 0.3925,
    attack_s: 0.003,
    partials: [
      { ratio: 1.0, amp: 0.8, tau_s: 0.45 },
      { ratio: 2.76, amp: 0.65, tau_s: 0.16 },
      { ratio: 5.4, amp: 0.55, tau_s: 0.06 },
      { ratio: 8.93, amp: 0.25, tau_s: 0.025 }
    ],
    click: { bandpass_hz: 2800, q: 0.9, gain: 1.3, tau_s: 0.005 },
    variation: { pitch_ratio: [0.992, 1.008], strike_time_s: [-0.008, 0.008] },
    distance: {
      near_m: 1.5, far_m: 12.0, highshelf_freq_hz: 2500, highshelf_gain_db_near: -7.0,
      near_tail_tau_factor: 0.7, near_first_gain_factor: 0.7,
      near_first_attack_add_s: 0.009, near_first_click_factor: 0.4
    }
  };
  var chimeCell = 0, chimeSeed = 246813579;
  function chimeRand() {
    chimeSeed = (chimeSeed * 1664525 + 1013904223) >>> 0;
    return chimeSeed / 4294967296;
  }

  function chime(ctx, dest, when, noiseBuf, near) {
    var C = CHIME_DATA, D = C.distance, V = C.variation;
    near = near || 0;
    if (near < 0) near = 0; else if (near > 1) near = 1;
    var base = typeof when === 'number' ? when : (ctx.currentTime || 0);
    var cell = chimeCell % C.cells_per_loop;
    chimeCell = (chimeCell + 1) % C.cells_per_loop;
    var pitches = C.cell_pitch_index[cell], tailFactor = 1 - near * (1 - D.near_tail_tau_factor);
    if (!noiseBuf) noiseBuf = makeNoiseBuffer(ctx, 2.0);
    var sources = [], nodes = [];
    for (var h = 0; h < C.hit_times_s.length; h++) {
      var t0 = base + C.hit_times_s[h] + (V.strike_time_s[0] + chimeRand() * (V.strike_time_s[1] - V.strike_time_s[0]));
      var pitch = C.pitches_hz[pitches[h]] * (V.pitch_ratio[0] + chimeRand() * (V.pitch_ratio[1] - V.pitch_ratio[0]));
      var gain = C.hit_gains[h], atk = C.attack_s;
      if (h === 0) {
        gain *= 1 - near * (1 - D.near_first_gain_factor);
        atk = C.attack_s + near * D.near_first_attack_add_s;
      }
      for (var i = 0; i < C.partials.length; i++) {
        var p = C.partials[i], tau = p.tau_s * tailFactor;
        var osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(pitch * p.ratio, t0);
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(p.amp * gain * C.voice_gain, t0 + atk);
        g.gain.setTargetAtTime(0, t0 + atk, tau);
        osc.connect(g); g.connect(dest);
        osc.start(t0); osc.stop(t0 + atk + 6 * tau);
        sources.push(osc); nodes.push(g, osc);
      }
      var ns = ctx.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.setValueAtTime(C.click.bandpass_hz, t0); bp.Q.setValueAtTime(C.click.q, t0);
      var cg = ctx.createGain();
      cg.gain.setValueAtTime(0, t0);
      cg.gain.linearRampToValueAtTime(C.click.gain * gain * C.voice_gain * (h === 0 ? 1 - near * (1 - D.near_first_click_factor) : 1), t0 + 0.001);
      cg.gain.setTargetAtTime(0, t0 + 0.001, C.click.tau_s);
      ns.connect(bp); bp.connect(cg); cg.connect(dest);
      ns.start(t0, C.noise_offsets_s[h]); ns.stop(t0 + 0.001 + 6 * C.click.tau_s);
      sources.push(ns); nodes.push(cg, bp, ns);
    }
    cleanup(sources, nodes);
  }

  function footstep(ctx, dest, material, when, noiseBuf, side) {
    var out = ctx.createGain(), pan = null, sources = [], nodes = [out];
    out.gain.value = 1.0;
    if (ctx.createStereoPanner) {
      pan = ctx.createStereoPanner(); pan.pan.value = (side ? 0.09 : -0.09);
      out.connect(pan); pan.connect(dest); nodes.push(pan);
    } else out.connect(dest);
    function burst(t, dur, freq, q, peak, atk) {
      var n = noiseSource(ctx, noiseBuf, t, dur), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + atk); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      n.connect(f); f.connect(g); g.connect(out); sources.push(n); nodes.push(n, f, g);
    }
    if (material === 'grate') {
      var freqs = [392, 618, 935, 1240], amps = [0.32, 0.24, 0.16, 0.09];
      for (var i = 0; i < freqs.length; i++) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(freqs[i], when);
        g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(amps[i], when + 0.003); g.gain.exponentialRampToValueAtTime(0.0002, when + 0.3);
        o.connect(g); g.connect(out); o.start(when); o.stop(when + 0.31); sources.push(o); nodes.push(g, o);
      }
      burst(when, 0.03, 1150, 3, 0.45, 0.003);
    } else if (material === 'puddle') {
      // Gentle puddle splash: watery band through a 3 kHz low-pass (no hissy peak) + soft low droplet bloops.
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000; lp.Q.value = 0.5;
      lp.connect(out); nodes.push(lp);
      var ns = noiseSource(ctx, noiseBuf, when, 0.26), hp = ctx.createBiquadFilter(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
      hp.type = 'highpass'; hp.frequency.value = 240; hp.Q.value = 0.7; bp.type = 'bandpass'; bp.Q.value = 0.85;
      bp.frequency.setValueAtTime(480, when); bp.frequency.exponentialRampToValueAtTime(1050, when + 0.1);
      ng.gain.setValueAtTime(0, when); ng.gain.linearRampToValueAtTime(0.6, when + 0.014);
      ng.gain.exponentialRampToValueAtTime(0.001, when + 0.24); ng.gain.linearRampToValueAtTime(0, when + 0.255);
      ns.connect(hp); hp.connect(bp); bp.connect(ng); ng.connect(lp); sources.push(ns); nodes.push(ns, hp, bp, ng);
      var bn = noiseSource(ctx, noiseBuf, when, 0.14), blp = ctx.createBiquadFilter(), bg = ctx.createGain();
      blp.type = 'lowpass'; blp.frequency.value = 900; blp.Q.value = 0.6;
      bg.gain.setValueAtTime(0, when); bg.gain.linearRampToValueAtTime(0.36, when + 0.01); bg.gain.exponentialRampToValueAtTime(0.001, when + 0.13);
      bn.connect(blp); blp.connect(bg); bg.connect(lp); sources.push(bn); nodes.push(bn, blp, bg);
      for (var k = 0; k < 3; k++) {
        var dt = 0.035 + k * 0.04, dro = ctx.createOscillator(), dg = ctx.createGain();
        dro.type = 'sine'; dro.frequency.setValueAtTime(620 + k * 140, when + dt); dro.frequency.exponentialRampToValueAtTime(360 + k * 70, when + dt + 0.035);
        dg.gain.setValueAtTime(0, when + dt); dg.gain.linearRampToValueAtTime(0.09, when + dt + 0.004); dg.gain.exponentialRampToValueAtTime(0.0002, when + dt + 0.05);
        dro.connect(dg); dg.connect(lp); dro.start(when + dt); dro.stop(when + dt + 0.06); sources.push(dro); nodes.push(dro, dg);
      }
    } else if (material === 'wood') {
      var wo = ctx.createOscillator(), wg = ctx.createGain();
      wo.type = 'triangle'; wo.frequency.setValueAtTime(235, when); wo.frequency.exponentialRampToValueAtTime(115, when + 0.08);
      wg.gain.setValueAtTime(0, when); wg.gain.linearRampToValueAtTime(0.85, when + 0.004); wg.gain.exponentialRampToValueAtTime(0.0005, when + 0.14);
      wo.connect(wg); wg.connect(out); wo.start(when); wo.stop(when + 0.15); sources.push(wo); nodes.push(wo, wg);
      burst(when, 0.04, 340, 3.5, 0.5, 0.003);
    } else {
      burst(when, 0.034, 980, 1.4, 0.72, 0.0025);
      var ao = ctx.createOscillator(), ag = ctx.createGain();
      ao.type = 'sine'; ao.frequency.setValueAtTime(150, when); ao.frequency.exponentialRampToValueAtTime(70, when + 0.03);
      ag.gain.setValueAtTime(0, when); ag.gain.linearRampToValueAtTime(0.5, when + 0.0025); ag.gain.exponentialRampToValueAtTime(0.001, when + 0.032);
      ao.connect(ag); ag.connect(out); ao.start(when); ao.stop(when + 0.035); sources.push(ao); nodes.push(ao, ag);
    }
    cleanup(sources, nodes);
  }

  function bump(ctx, dest, type, when, noiseBuf) {
    var out = ctx.createGain(), sources = [], nodes = [out];
    out.gain.value = 0.85; out.connect(dest);
    function tone(freq0, freq1, dur, amp, shape, tStart, atk, target) {
      var t0 = tStart === undefined ? when : tStart, a = atk || 0.003, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = shape || 'sine'; o.frequency.setValueAtTime(freq0, t0);
      if (freq1 && freq1 !== freq0) o.frequency.exponentialRampToValueAtTime(freq1, t0 + dur * 0.7);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(amp, t0 + a); g.gain.exponentialRampToValueAtTime(0.0003, t0 + dur);
      o.connect(g); g.connect(target || out); o.start(t0); o.stop(t0 + dur + 0.01); sources.push(o); nodes.push(o, g);
    }
    function burst(freq, q, dur, amp, tStart, atk, target) {
      var t0 = tStart === undefined ? when : tStart, a = atk || 0.003, n = noiseSource(ctx, noiseBuf, t0, dur), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(amp, t0 + a); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      n.connect(f); f.connect(g); g.connect(target || out); sources.push(n); nodes.push(n, f, g);
    }
    if (type === 'crate') {
      tone(155, 52, 0.17, 1.0); tone(310, 120, 0.07, 0.3, 'triangle'); burst(420, 1.6, 0.06, 0.55);
    } else if (type === 'bicycle') {
      // Gentle bicycle rattle: lower partials, 5 ms attack, 4 kHz low-pass and much lower peak.
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4000; lp.Q.value = 0.5;
      lp.connect(out); nodes.push(lp);
      tone(250, 140, 0.08, 0.18, 'sine', when, 0.005, lp);
      var offsets = [0, 0.05, 0.105, 0.17], amps = [0.2, 0.15, 0.1, 0.06], partials = [1180, 1790, 2620], pw = [1, 0.5, 0.25];
      for (var i = 0; i < offsets.length; i++) for (var j = 0; j < partials.length; j++) tone(partials[j], partials[j], 0.075, amps[i] * pw[j], 'sine', when + offsets[i], 0.005, lp);
      burst(750, 1.2, 0.045, 0.12, when, 0.005, lp);
    } else if (type === 'bollard') {
      var blp = ctx.createBiquadFilter(); blp.type = 'lowpass'; blp.frequency.value = 5200; blp.Q.value = 0.5;
      blp.connect(out); nodes.push(blp);
      tone(442, 438, 0.24, 0.24, 'sine', when, 0.005, blp); tone(1145, 1130, 0.19, 0.17, 'sine', when, 0.005, blp);
      tone(1895, 1880, 0.13, 0.10, 'sine', when, 0.005, blp); tone(2680, 2660, 0.09, 0.06, 'sine', when, 0.005, blp);
      burst(1400, 2.2, 0.03, 0.2, when, 0.005, blp);
    } else if (type === 'bin') {
      tone(215, 195, 0.38, 0.85); tone(348, 330, 0.3, 0.45); tone(585, 560, 0.2, 0.24); burst(360, 4.5, 0.12, 0.45);
    } else {
      tone(92, 44, 0.13, 1.0); burst(210, 1.2, 0.07, 0.5);
    }
    cleanup(sources, nodes);
  }

  function tick(ctx, dest, when, noiseBuf) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(780, when); o.frequency.exponentialRampToValueAtTime(560, when + 0.018);
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.32, when + 0.003); g.gain.exponentialRampToValueAtTime(0.0005, when + 0.03);
    o.connect(g); g.connect(dest); o.start(when); o.stop(when + 0.035);
    var n = noiseSource(ctx, noiseBuf, when, 0.015), f = ctx.createBiquadFilter(), ng = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 950;
    ng.gain.setValueAtTime(0, when); ng.gain.linearRampToValueAtTime(0.25, when + 0.002); ng.gain.exponentialRampToValueAtTime(0.001, when + 0.015);
    n.connect(f); f.connect(ng); ng.connect(dest); cleanup([o, n], [o, g, n, f, ng]);
  }

  function drip(ctx, dest, when, pitchScale) {
    var s = pitchScale || 1, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(980 * s, when); o.frequency.exponentialRampToValueAtTime(480 * s, when + 0.055);
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.3, when + 0.005); g.gain.exponentialRampToValueAtTime(0.0004, when + 0.085);
    o.connect(g); g.connect(dest); o.start(when); o.stop(when + 0.09); cleanup([o], [o, g]);
  }

  function tStart(ctx, when) { return Math.max(when || 0, ctx.currentTime || 0); }
  function filter(ctx, type, freq, q) { var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7; return f; }
  function toneOsc(ctx, dest, type, f0, f1, t0, dur, peak, atk, endT, nodes, sources) {
    var o = ctx.createOscillator(), g = ctx.createGain(), e = endT || dur;
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + (atk || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0003, t0 + e); g.gain.linearRampToValueAtTime(0, t0 + e + 0.015);
    o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + e + 0.02); sources.push(o); nodes.push(o, g);
  }
  function noiseBurst(ctx, dest, noiseBuf, t0, dur, type, freq, q, peak, atk, endT, nodes, sources) {
    var n = noiseSource(ctx, noiseBuf, t0, dur), f = filter(ctx, type, freq, q), g = ctx.createGain(), e = endT || dur;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + (atk || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + e); g.gain.linearRampToValueAtTime(0, t0 + e + 0.015);
    n.connect(f); f.connect(g); g.connect(dest); sources.push(n); nodes.push(n, f, g);
    return f;
  }

  // Soft power-down thunk with falling tone (~0.5 s) when the screen goes dark.
  function lightsOut(ctx, destination, when, noiseBuffer) {
    var t0 = tStart(ctx, when), sources = [], nodes = [], out = ctx.createGain();
    out.gain.value = 0.65; out.connect(destination); nodes.push(out);
    var lp = filter(ctx, 'lowpass', 1200, 0.6); lp.connect(out); nodes.push(lp);
    toneOsc(ctx, lp, 'sine', 360, 46, t0, 0.38, 0.55, 0.012, 0.45, nodes, sources);
    toneOsc(ctx, lp, 'sine', 540, 70, t0, 0.28, 0.18, 0.01, 0.34, nodes, sources);
    toneOsc(ctx, out, 'sine', 115, 44, t0, 0.11, 0.55, 0.005, 0.2, nodes, sources);
    noiseBurst(ctx, out, noiseBuffer, t0, 0.13, 'lowpass', 360, 0.7, 0.42, 0.004, 0.11, nodes, sources);
    cleanup(sources, nodes);
  }

  // Relay clunk and short rising shimmer (~0.6 s) when result screen appears (any reason).
  function lightsOn(ctx, destination, when, noiseBuffer) {
    var t0 = tStart(ctx, when), sources = [], nodes = [], out = ctx.createGain();
    out.gain.value = 0.65; out.connect(destination); nodes.push(out);
    noiseBurst(ctx, out, noiseBuffer, t0, 0.05, 'bandpass', 1150, 1.8, 0.55, 0.0015, 0.032, nodes, sources);
    toneOsc(ctx, out, 'sine', 210, 95, t0, 0.06, 0.5, 0.002, 0.09, nodes, sources);
    noiseBurst(ctx, out, noiseBuffer, t0 + 0.05, 0.03, 'bandpass', 860, 1.5, 0.26, 0.0015, 0.025, nodes, sources);
    toneOsc(ctx, out, 'sine', 165, 95, t0 + 0.05, 0.04, 0.18, 0.002, 0.055, nodes, sources);
    toneOsc(ctx, out, 'sine', 523.25, 1046.5, t0 + 0.05, 0.31, 0.11, 0.1, 0.5, nodes, sources);
    toneOsc(ctx, out, 'sine', 659.25, 1568, t0 + 0.06, 0.3, 0.075, 0.1, 0.49, nodes, sources);
    var sf = [1046.5, 1318.5, 1568, 2093], sa = [0.09, 0.07, 0.06, 0.04];
    for (var i = 0; i < sf.length; i++) {
      var ts = t0 + 0.08 + i * 0.025, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(sf[i], ts);
      g.gain.setValueAtTime(0, ts); g.gain.linearRampToValueAtTime(sa[i], ts + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0004, t0 + 0.57); g.gain.linearRampToValueAtTime(0, t0 + 0.585);
      o.connect(g); g.connect(out); o.start(ts); o.stop(t0 + 0.59); sources.push(o); nodes.push(o, g);
    }
    var air = noiseBurst(ctx, out, noiseBuffer, t0 + 0.06, 0.53, 'bandpass', 1800, 4, 0.055, 0.14, 0.5, nodes, sources);
    air.frequency.setValueAtTime(1800, t0 + 0.06); air.frequency.exponentialRampToValueAtTime(4600, t0 + 0.42);
    cleanup(sources, nodes);
  }

  // Only on arrival: latch click, soft door swing and a little shop bell (~1 s).
  function doorOpen(ctx, destination, when, noiseBuffer) {
    var t0 = tStart(ctx, when), sources = [], nodes = [], out = ctx.createGain();
    out.gain.value = 0.7; out.connect(destination); nodes.push(out);
    noiseBurst(ctx, out, noiseBuffer, t0, 0.03, 'bandpass', 2350, 3, 0.42, 0.0015, 0.022, nodes, sources);
    toneOsc(ctx, out, 'sine', 1480, 1460, t0, 0.03, 0.2, 0.0015, 0.035, nodes, sources);
    toneOsc(ctx, out, 'sine', 330, 190, t0, 0.03, 0.22, 0.002, 0.035, nodes, sources);
    noiseBurst(ctx, out, noiseBuffer, t0 + 0.065, 0.025, 'bandpass', 1950, 2.5, 0.22, 0.0015, 0.018, nodes, sources);
    var ns = noiseSource(ctx, noiseBuffer, t0 + 0.07, 0.58), bp = filter(ctx, 'bandpass', 320, 1.1), lp = filter(ctx, 'lowpass', 1400, 0.5), ng = ctx.createGain();
    bp.frequency.setValueAtTime(320, t0 + 0.07); bp.frequency.exponentialRampToValueAtTime(780, t0 + 0.3); bp.frequency.exponentialRampToValueAtTime(360, t0 + 0.62);
    ng.gain.setValueAtTime(0, t0 + 0.07); ng.gain.linearRampToValueAtTime(0.24, t0 + 0.28); ng.gain.linearRampToValueAtTime(0.0001, t0 + 0.62);
    ns.connect(bp); bp.connect(lp); lp.connect(ng); ng.connect(out); sources.push(ns); nodes.push(ns, bp, lp, ng);
    toneOsc(ctx, out, 'sine', 190, 240, t0 + 0.1, 0.35, 0.032, 0.14, 0.42, nodes, sources);
    function bellStrike(ts, scale) {
      var ratios = [1, 2.42, 3.99], amps = [0.28, 0.17, 0.08], tcs = [0.3, 0.2, 0.11];
      for (var i = 0; i < ratios.length; i++) {
        var o = ctx.createOscillator(), g = ctx.createGain(), amp = amps[i] * scale;
        var dur = Math.max(0.05, Math.min(t0 + 1.04 - ts, tcs[i] * 5.5)), endV = Math.max(0.0001, amp * Math.exp(-dur / tcs[i]));
        o.type = 'sine'; o.frequency.setValueAtTime(1568 * ratios[i], ts);
        g.gain.setValueAtTime(0, ts); g.gain.linearRampToValueAtTime(amp, ts + 0.005);
        g.gain.exponentialRampToValueAtTime(endV, ts + dur); g.gain.linearRampToValueAtTime(0, ts + dur + 0.03);
        o.connect(g); g.connect(out); o.start(ts); o.stop(ts + dur + 0.04); sources.push(o); nodes.push(o, g);
      }
    }
    bellStrike(t0 + 0.22, 1.0); bellStrike(t0 + 0.38, 0.6);
    cleanup(sources, nodes);
  }

  // Only on arrival: warm major chord, soft attack and ~2.5 s decay.
  function arrivalChord(ctx, destination, when) {
    var t0 = tStart(ctx, when), sources = [], nodes = [], out = ctx.createGain();
    out.gain.value = 0.6; out.connect(destination); nodes.push(out);
    var lp = filter(ctx, 'lowpass', 1900, 0.5); lp.connect(out); nodes.push(lp);
    var notes = [261.63, 329.63, 392.0, 523.25, 659.25], amps = [0.24, 0.19, 0.19, 0.14, 0.09];
    for (var i = 0; i < notes.length; i++) {
      var ts = t0 + i * 0.014, amp = amps[i], s = ctx.createOscillator(), tri = ctx.createOscillator(), g = ctx.createGain(), tg = ctx.createGain();
      s.type = 'sine'; s.frequency.setValueAtTime(notes[i], ts); tri.type = 'triangle'; tri.frequency.setValueAtTime(notes[i], ts); tg.gain.value = 0.16;
      g.gain.setValueAtTime(0, ts); g.gain.linearRampToValueAtTime(amp, ts + 0.085);
      g.gain.exponentialRampToValueAtTime(amp * 0.03, ts + 2.5); g.gain.linearRampToValueAtTime(0, ts + 2.65);
      s.connect(g); tri.connect(tg); tg.connect(g); g.connect(lp); s.start(ts); tri.start(ts); s.stop(ts + 2.66); tri.stop(ts + 2.66);
      sources.push(s, tri); nodes.push(s, tri, g, tg);
    }
    cleanup(sources, nodes);
  }

  root.LOSSfx = {
    makeNoiseBuffer: makeNoiseBuffer, makeRainBuffer: makeRainBuffer, makeImpulse: makeImpulse,
    chime: chime, footstep: footstep, bump: bump, tick: tick, drip: drip,
    lightsOut: lightsOut, lightsOn: lightsOn, doorOpen: doorOpen, arrivalChord: arrivalChord
  };
})(typeof window !== 'undefined' ? window : globalThis);
