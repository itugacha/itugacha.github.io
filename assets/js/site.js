/* itu's bot / cafe jazz + little interactions */

(function () {
  "use strict";

  var STORAGE_KEY = "itu-music";
  var button = document.getElementById("music-toggle");
  var label = button ? button.querySelector(".music-label") : null;
  var AudioCtor = window.AudioContext || window.webkitAudioContext;
  var OfflineCtor = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  var supported = Boolean(button && AudioCtor && OfflineCtor);

  /* ---------- the little cafe band ---------- */

  var BPM = 84;
  var BEAT = 60 / BPM;
  var BAR = BEAT * 4;
  var SWING = 0.64;
  var SAMPLE_RATE = 24000;
  var LOOP_SECONDS = BAR * 8;
  var TAIL_SECONDS = 3.2;
  var MASTER = 0.68;

  var BARS = [
    { chord: [53, 57, 60, 64], bass: [38, 41, 45, 42], melody: [1 + SWING, 72] },
    { chord: [53, 59, 64, 69], bass: [43, 41, 50, 38], melody: [2 + SWING, 71] },
    { chord: [52, 55, 59, 62], bass: [36, 40, 43, 47], melody: [1, 76] },
    { chord: [55, 59, 60, 64], bass: [45, 43, 52, 40], melody: [2 + SWING, 67] },
    { chord: [53, 57, 60, 64], bass: [38, 41, 45, 42], melody: [1 + SWING, 69] },
    { chord: [53, 59, 64, 69], bass: [43, 41, 50, 38], melody: [2 + SWING, 74] },
    { chord: [55, 59, 62, 66], bass: [40, 43, 47, 45], melody: [1 + SWING, 71] },
    { chord: [55, 61, 64, 70], bass: [45, 43, 52, 40], melody: [2, 73] }
  ];

  function noteToFreq(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  function autoplayAllowed() {
    return (
      typeof navigator.getAutoplayPolicy === "function" &&
      navigator.getAutoplayPolicy("audiocontext") === "allowed"
    );
  }

  function makeNoise(ctx) {
    var length = Math.floor(ctx.sampleRate * 1.2);
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /* the whole 8 bar loop is rendered once, offline, then played as one looping
     buffer. no timers drive the notes, so nothing can stall or skip when the
     tab is busy, in the background, or after the machine wakes up. */
  function renderLoop() {
    return new Promise(function (resolve, reject) {
      if (!OfflineCtor) {
        reject(new Error("offline audio is not available"));
        return;
      }

      var length = Math.ceil((LOOP_SECONDS + TAIL_SECONDS) * SAMPLE_RATE);
      var ctx;
      try {
        ctx = new OfflineCtor(2, length, SAMPLE_RATE);
      } catch (error) {
        reject(error);
        return;
      }

      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 22;
      comp.ratio.value = 3;
      comp.attack.value = 0.012;
      comp.release.value = 0.26;

      var master = ctx.createGain();
      master.gain.value = 0.62;
      master.connect(comp);
      comp.connect(ctx.destination);

      /* soft room: a few short feedback echoes. cheaper than a convolver, so
         the loop renders in a blink even on small phones. */
      var send = ctx.createGain();
      send.gain.value = 0.3;
      var taps = [
        { delay: 0.097, feedback: 0.6, damp: 2800 },
        { delay: 0.163, feedback: 0.57, damp: 2300 },
        { delay: 0.271, feedback: 0.52, damp: 1900 }
      ];
      for (var ti = 0; ti < taps.length; ti++) {
        var tap = taps[ti];
        var delay = ctx.createDelay(1);
        delay.delayTime.value = tap.delay;
        var damp = ctx.createBiquadFilter();
        damp.type = "lowpass";
        damp.frequency.value = tap.damp;
        var fb = ctx.createGain();
        fb.gain.value = tap.feedback;
        var tapOut = ctx.createGain();
        tapOut.gain.value = 0.17;
        send.connect(delay);
        delay.connect(damp);
        damp.connect(fb);
        fb.connect(delay);
        delay.connect(tapOut);
        tapOut.connect(master);
      }

      var epBus = ctx.createGain();
      epBus.connect(master);
      epBus.connect(send);

      var melodyBus = ctx.createGain();
      melodyBus.connect(master);
      melodyBus.connect(send);

      var noise = makeNoise(ctx);

      function epNote(freq, time, duration, velocity) {
        var osc = ctx.createOscillator();
        var filter = ctx.createBiquadFilter();
        var gain = ctx.createGain();

        osc.type = "triangle";
        osc.frequency.value = freq;

        filter.type = "lowpass";
        filter.Q.value = 0.5;
        filter.frequency.setValueAtTime(1650, time);
        filter.frequency.exponentialRampToValueAtTime(680, time + duration);

        var peak = 0.085 * velocity;
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.linearRampToValueAtTime(peak, time + 0.024);
        gain.gain.exponentialRampToValueAtTime(peak * 0.42, time + 0.42);
        gain.gain.setValueAtTime(peak * 0.42, time + duration * 0.85);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.26);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(epBus);

        osc.start(time);
        osc.stop(time + duration + 0.3);
      }

      function bassNote(freq, time, duration, velocity) {
        var osc = ctx.createOscillator();
        var filter = ctx.createBiquadFilter();
        var gain = ctx.createGain();

        osc.type = "triangle";
        osc.frequency.value = freq;

        filter.type = "lowpass";
        filter.frequency.value = 420;
        filter.Q.value = 0.6;

        var level = 0.26 * velocity;
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.linearRampToValueAtTime(level, time + 0.018);
        gain.gain.exponentialRampToValueAtTime(level * 0.55, time + 0.24);
        gain.gain.setValueAtTime(level * 0.55, time + duration * 0.8);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.1);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);

        osc.start(time);
        osc.stop(time + duration + 0.13);
      }

      function noiseHit(time, duration, type, frequency, q, level) {
        var source = ctx.createBufferSource();
        source.buffer = noise;
        var filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = frequency;
        filter.Q.value = q;
        var gain = ctx.createGain();

        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.linearRampToValueAtTime(level, time + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        source.start(time, Math.random() * 0.4);
        source.stop(time + duration + 0.03);
      }

      function kick(time, velocity) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(92, time);
        osc.frequency.exponentialRampToValueAtTime(44, time + 0.12);
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.linearRampToValueAtTime(0.16 * velocity, time + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
        osc.connect(gain);
        gain.connect(master);
        osc.start(time);
        osc.stop(time + 0.22);
      }

      function vibes(freq, time, duration, velocity) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.value = freq;

        var level = 0.06 * velocity;
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.linearRampToValueAtTime(level, time + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.42);

        osc.connect(gain);
        gain.connect(melodyBus);

        osc.start(time);
        osc.stop(time + duration + 0.47);
      }

      function scheduleBar(bar, t0) {
        var at = function (beats) {
          return t0 + beats * BEAT;
        };
        var i;

        /* electric piano: a chord on one, a softer one on the swung "and" of two */
        for (i = 0; i < bar.chord.length; i++) {
          epNote(noteToFreq(bar.chord[i]), at(0) + i * 0.014, BEAT * 1.65, 0.9 - i * 0.04);
        }
        for (i = 1; i < 3; i++) {
          epNote(noteToFreq(bar.chord[i]), at(2 + SWING) + i * 0.01, BEAT * 0.85, 0.5);
        }

        /* walking upright bass */
        for (i = 0; i < 4; i++) {
          var humanize = (Math.random() - 0.5) * 0.018;
          bassNote(noteToFreq(bar.bass[i]), at(i) + humanize, BEAT * 0.92, i === 0 ? 1 : 0.82);
        }

        /* ride pattern on a soft brush: one, two, two-and, three, four, four-and */
        var ride = [
          [0, 0.72],
          [1, 0.6],
          [1 + SWING, 0.92],
          [2, 0.72],
          [3, 0.6],
          [3 + SWING, 0.92]
        ];
        for (i = 0; i < ride.length; i++) {
          noiseHit(at(ride[i][0]) + (Math.random() - 0.5) * 0.012, 0.055, "highpass", 6200, 0.7, 0.026 * ride[i][1]);
        }
        noiseHit(at(1) + (Math.random() - 0.5) * 0.015, 0.16, "bandpass", 1700, 0.9, 0.05 * 0.9);
        noiseHit(at(3) + (Math.random() - 0.5) * 0.015, 0.16, "bandpass", 1700, 0.9, 0.05 * 0.82);
        kick(at(0), 0.85);
        kick(at(2 + SWING), 0.55);

        /* a few vibraphone notes, kept sparse so the loop stays gentle */
        vibes(noteToFreq(bar.melody[1]), at(bar.melody[0]), BEAT * 1.25, 0.9);
      }

      try {
        var start = 0.04;
        for (var b = 0; b < BARS.length; b++) {
          scheduleBar(BARS[b], start + b * BAR);
        }
      } catch (error) {
        reject(error);
        return;
      }

      var rendering;
      try {
        rendering = ctx.startRendering();
      } catch (error) {
        reject(error);
        return;
      }

      rendering.then(function (rendered) {
        try {
          resolve(foldLoop(rendered, ctx));
        } catch (error) {
          reject(error);
        }
      }, reject);
    });
  }

  /* cut the ring-out tail off and fold it back onto the start, so the loop
     joins onto itself without a gap or a click */
  function foldLoop(rendered, ctx) {
    var loopLen = Math.round(LOOP_SECONDS * SAMPLE_RATE);
    var total = rendered.length;
    var out = ctx.createBuffer(2, loopLen, SAMPLE_RATE);
    var ch, i, peak = 0;

    for (ch = 0; ch < 2; ch++) {
      var src = rendered.getChannelData(ch);
      var dst = out.getChannelData(ch);
      for (i = 0; i < loopLen && i < total; i++) dst[i] = src[i];
      for (i = loopLen; i < total; i++) dst[i - loopLen] += src[i];
      for (i = 0; i < loopLen; i++) {
        var value = Math.abs(dst[i]);
        if (value > peak) peak = value;
      }
    }

    if (peak > 0.92) {
      var scale = 0.92 / peak;
      for (ch = 0; ch < 2; ch++) {
        var data = out.getChannelData(ch);
        for (i = 0; i < loopLen; i++) data[i] *= scale;
      }
    }

    return out;
  }

  /* ---------- music controls ---------- */

  var buffer = null;
  var ready = false;
  var renderPromise = null;
  var audioCtx = null;
  var source = null;
  var gain = null;
  var wantMusic = true;
  var gestureSeen = false;

  try {
    if (window.localStorage.getItem(STORAGE_KEY) === "off") {
      wantMusic = false;
    }
  } catch (error) {
    /* storage can be blocked, music still works */
  }

  function saveWant(value) {
    wantMusic = value;
    try {
      if (value) window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, "off");
    } catch (error) {
      /* ignore blocked storage */
    }
  }

  function running() {
    return Boolean(source && audioCtx && audioCtx.state === "running");
  }

  function setButton(state) {
    if (!button) return;
    button.dataset.state = state;
    button.classList.toggle("is-playing", state === "playing");
    button.setAttribute("aria-pressed", state === "playing" ? "true" : "false");
    if (!label) return;
    if (state === "playing") label.textContent = "music on";
    else if (state === "off") label.textContent = "music off";
    else if (state === "loading") label.textContent = "warming up";
    else label.textContent = "tap for music";
  }

  function updateUI() {
    if (!supported) {
      setButton("off");
    } else if (running()) {
      setButton("playing");
    } else if (!wantMusic) {
      setButton("off");
    } else if (!ready && gestureSeen) {
      setButton("loading");
    } else {
      setButton("pending");
    }
  }

  function ensureContext() {
    if (audioCtx) return;
    audioCtx = new AudioCtor();
    audioCtx.onstatechange = function () {
      if (wantMusic && source && audioCtx && audioCtx.state !== "running") {
        audioCtx.resume().catch(function () {});
      }
      updateUI();
    };
  }

  function play() {
    if (!supported || !wantMusic || !buffer) return;
    ensureContext();
    if (audioCtx.state !== "running") {
      audioCtx.resume().catch(function () {});
    }
    if (!source) {
      try {
        var g = audioCtx.createGain();
        var now = audioCtx.currentTime;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(MASTER, now + 0.9);
        g.connect(audioCtx.destination);

        var s = audioCtx.createBufferSource();
        s.buffer = buffer;
        s.loop = true;
        s.connect(g);
        s.start(0);

        source = s;
        gain = g;
      } catch (error) {
        source = null;
        gain = null;
      }
    }
    updateUI();
  }

  function stop() {
    if (source) {
      var s = source;
      var g = gain;
      source = null;
      gain = null;
      try {
        var now = audioCtx.currentTime;
        var current = Math.max(g.gain.value, 0.0001);
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(current, now);
        g.gain.linearRampToValueAtTime(0.0001, now + 0.2);
        s.stop(now + 0.25);
      } catch (error) {
        /* ignore */
      }
      s.onended = function () {
        try {
          s.disconnect();
          g.disconnect();
        } catch (error) {
          /* ignore */
        }
      };
    }
    updateUI();
  }

  function ensureRender() {
    if (renderPromise) return renderPromise;
    renderPromise = renderLoop().then(function (buf) {
      buffer = buf;
      ready = true;
      updateUI();
      if (wantMusic && source) {
        /* get ready to resume if needed */
        if (audioCtx && audioCtx.state !== "running") audioCtx.resume().catch(function () {});
      } else if (wantMusic && (gestureSeen || autoplayAllowed())) {
        play();
      }
      return buf;
    }, function (error) {
      renderPromise = null;
      supported = false;
      if (button) {
        button.disabled = true;
        button.title = "this browser cannot play the little cafe loop";
      }
      setButton("off");
      throw error;
    });
    return renderPromise;
  }

  function onButtonClick() {
    gestureSeen = true;
    if (!supported) return;

    if (running()) {
      saveWant(false);
      stop();
      return;
    }

    /* start or resume */
    saveWant(true);
    updateUI();
    if (ready) {
      play();
    } else {
      ensureRender().catch(function () {});
    }
  }

  function onFirstGesture(event) {
    if (button && button.contains(event.target)) return;
    gestureSeen = true;
    if (!supported || !wantMusic) return;
    if (ready) {
      if (!source) {
        play();
      } else if (audioCtx && audioCtx.state !== "running") {
        audioCtx.resume().catch(function () {});
      }
    }
  }

  /* some browsers suspend audio in the background or after an interruption.
     nudge it back when we can, and let the next tap do it otherwise. */
  function watchdog() {
    if (!supported || !wantMusic || !ready) return;
    if (source && audioCtx && audioCtx.state !== "running") {
      audioCtx.resume().catch(function () {});
    } else if (!source && gestureSeen) {
      play();
    }
  }

  if (!button) return;

  if (!supported) {
    button.disabled = true;
    button.title = "this browser cannot play the little cafe loop";
    setButton("off");
    return;
  }

  button.addEventListener("click", onButtonClick);
  document.addEventListener("pointerdown", onFirstGesture, true);
  document.addEventListener("keydown", onFirstGesture, true);
  document.addEventListener("visibilitychange", function () {
    if (
      document.visibilityState === "visible" &&
      wantMusic &&
      source &&
      audioCtx &&
      audioCtx.state !== "running"
    ) {
      audioCtx.resume().catch(function () {});
    }
    updateUI();
  });
  window.setInterval(watchdog, 1250);

  if (!wantMusic) {
    setButton("off");
    return;
  }

  updateUI();
  window.setTimeout(function () {
    ensureRender().catch(function () {});
  }, 40);
})();

/* hidden page view counter (not shown on the page) */
(function () {
  var parts = window.location.pathname.split("/").filter(Boolean);
  var key = parts.length ? parts[0] : "home";
  if (["home", "pc-macro", "android-macro", "card-maker"].indexOf(key) === -1) return;
  fetch("https://abacus.jasoncameron.dev/hit/itugacha/" + key, { keepalive: true }).catch(function () {});
})();
