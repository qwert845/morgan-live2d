(() => {
  'use strict';
  const { Motion, Rig, poses, clamp, follow, smooth, deformers } = window.Morgan;
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const studio = $('studio'), stage = $('stage'), canvas = $('model');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sizes = { wide: 1155, upper: 811, face: 548 };
  let motion = new Motion();
  let costume = 'royal', view = 'upper', height = sizes.upper;
  let rig, paused = reduced.matches, clock = 0, request = 0;
  let toastTimer, quietTimer, micSession, micToken = 0;
  let lastPointer;

  function notice(text) {
    $('notice').textContent = text;
    $('notice').classList.add('open');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('notice').classList.remove('open'), 2700);
  }

  function pressed(key, value) {
    for (const button of all('[data-' + key + ']')) {
      button.setAttribute('aria-pressed', button.dataset[key] === value);
    }
  }

  function icon(id, symbol, label, key) {
    const button = $(id);
    button.querySelector('use').setAttribute('href', '#' + symbol);
    button.title = label + ' (' + key + ')';
    button.setAttribute('aria-label', label);
  }

  function framing() {
    const w = canvas.width, h = canvas.height;
    const full = smooth(sizes.upper, sizes.wide, height);
    const close = 1 - smooth(sizes.face, sizes.upper, height);
    const f = motion.frame;
    const focus = {};
    deformers(f).face(432, 295, focus);
    // Use pose angles without the breathing and speech offsets, so small
    // movements never change the camera magnification.
    let span = 994;
    if (full > 0 && w / h < 1.35) {
      const pose = deformers({ ...f, ...motion.body, breath: 0 });
      for (const side of ['L', 'R']) {
        const pt = {};
        pose[side].hand(0, 105, pt);
        span = Math.max(span, 2 * (Math.abs(pt.x - 432) + 78));
      }
    }
    const tall = 1 - smooth(0.44, 0.78, w / h);
    const maxWidth = 674 + full * (span - 674) - close * 172 - tall * (185 - 79 * close) * (1 - full);
    const scale = Math.min(w / maxWidth, h / height);
    const dx = (focus.x - 432) * (0.2 + 0.49 * close) * (1 - full);
    const x = w / 2 - (432 + dx) * scale;
    const y = Math.max(h - (1104 + 40 * full) * scale, (h - height * scale) * 0.42 + (11 - 6 * close) * scale);
    return { x, y, scale };
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h || !rig) return;
    const density = Math.min(Math.max(1.45, window.devicePixelRatio), 2.5, Math.sqrt(2800000 / (w * h)));
    const width = Math.round(w * density), pixels = Math.round(h * density);
    if (width !== canvas.width) canvas.width = width;
    if (pixels !== canvas.height) canvas.height = pixels;
    draw();
  }

  function draw() {
    if (rig) rig.render(motion.frame, costume, framing(), $('headwear').value);
  }

  function animate(now) {
    request = 0;
    const elapsed = clock ? Math.min(0.08, (now - clock) / 1000) : 1 / 60;
    clock = now;
    if (!paused) {
      if (micSession) motion.mic = micSession.level();
      motion.advance(elapsed);
    }
    height = follow(height, sizes[view], 11, elapsed);
    if (Math.abs(height - sizes[view]) < 0.3) height = sizes[view];
    draw();
    if (!paused || height !== sizes[view]) schedule();
  }

  function schedule() {
    if (rig && !request && !document.hidden) request = requestAnimationFrame(animate);
  }

  function pause(value) {
    paused = value;
    studio.classList.toggle('paused', paused);
    icon('pauseButton', paused ? 'play' : 'pause', paused ? '재생' : '일시 정지', 'Space');
    if (paused && request) {
      cancelAnimationFrame(request);
      request = 0;
    }
    clock = 0;
    if (!paused || height !== sizes[view]) schedule();
  }

  function changeView(name) {
    view = name;
    pressed('view', name);
    if (reduced.matches || paused) height = sizes[view];
    schedule();
  }

  function showTools() {
    studio.classList.remove('quiet');
    clearTimeout(quietTimer);
    if (studio.classList.contains('focus')) {
      quietTimer = setTimeout(() => studio.classList.add('quiet'), 2000);
    }
  }

  function focusMode(active) {
    studio.classList.toggle('focus', active);
    icon('focusButton', active ? 'shrink' : 'expand', active ? '설정 표시' : '감상 모드', 'F');
    motion.release();
    showTools();
    resize();
  }

  // When playback is paused, allow editing a still without advancing a blink
  // or changing the position of the captured hair and fabric.
  function editStill(group) {
    if (!paused) return;
    const f = motion.frame, target = motion.target;
    if (group === 'face') {
      f.roll += target.tilt - motion.face.tilt;
      for (const k in motion.face) motion.face[k] = target[k];
      f.eyes = target.eyes;
      f.mouth = motion.talking ? 0.44 : target.mouth;
      f.smile = target.smile;
      f.stern = target.stern;
      f.blush = target.blush;
    } else if (group === 'pose') {
      motion.move = null;
      f.roll += target.poseTilt - motion.body.poseTilt;
      for (const k of Object.keys(motion.body)) motion.body[k] = target[k];
      Object.assign(f, motion.body);
      f.shift = f.lean * 2.15;
    }
    draw();
  }

  function syncRange(el) {
    const k = el.id;
    const v = motion.target[k];
    el.value = v;
    const unit = (v - Number(el.min)) / (el.max - el.min);
    el.style.setProperty('--value', unit * 100 + '%');
    const percent = ['eyes', 'mouth', 'wind', 'breath'].includes(k);
    el.previousElementSibling.textContent = percent ? Math.round(v * 100) + '%' : Number(v.toFixed(1)) + '°';
  }

  function sync() {
    for (const el of all('input[type="range"]')) syncRange(el);
    for (const key of ['autoBlink', 'tracking', 'physics']) $(key).checked = motion[key];
    $('pose').value = motion.pose;
    pressed('face', motion.expression);
    pressed('outfit', costume);
  }

  function stopMic() {
    micToken++;
    const session = micSession;
    micSession = null;
    motion.mic = null;
    $('microphone').checked = false;
    $('microphone').disabled = false;
    if (session) {
      session.stream.getTracks().forEach(track => track.stop());
      session.audio.close().catch(() => {});
    }
  }

  async function startMic() {
    const input = $('microphone');
    const token = ++micToken;
    input.disabled = true;
    let stream, audio;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (token !== micToken) return;
      audio = new AudioContext();
      const analyser = audio.createAnalyser();
      analyser.fftSize = 1024;
      audio.createMediaStreamSource(stream).connect(analyser);
      await audio.resume();
      if (token !== micToken) return;
      const samples = new Float32Array(analyser.fftSize);
      micSession = {
        stream, audio,
        level() {
          analyser.getFloatTimeDomainData(samples);
          let sum = 0;
          for (const sample of samples) sum += sample * sample;
          const rms = Math.sqrt(sum / samples.length);
          return clamp((Math.sqrt(rms) - 0.075) * 3.2);
        }
      };
      stream.getAudioTracks()[0].addEventListener('ended', () => {
        if (token === micToken) stopMic();
      });
      if (paused) pause(false);
    } catch (error) {
      if (token === micToken) {
        stopMic();
        notice(error.name === 'NotAllowedError' ? '브라우저에서 마이크 사용을 허용해 주세요.' : '마이크를 연결할 수 없습니다.');
      }
    } finally {
      if (micSession?.stream !== stream) {
        stream?.getTracks().forEach(track => track.stop());
        audio?.close().catch(() => {});
      }
      if (token === micToken) input.disabled = false;
    }
  }

  function save() {
    if (!rig) return;
    const name = ['Morgan', costume, motion.pose, motion.expression, view].join('-') + '.png';
    canvas.toBlob(blob => {
      if (!blob) return notice('이미지를 저장할 수 없습니다.');
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    }, 'image/png');
  }

  function choosePose(name) {
    motion.selectPose(name);
    if (view !== 'wide') changeView('wide');
    sync();
    editStill('pose');
  }

  function cyclePose(step) {
    const names = Object.keys(poses);
    const index = Math.max(names.indexOf(motion.pose), 0);
    choosePose(names[(index + step + names.length) % names.length]);
  }

  function reset() {
    stopMic();
    motion = new Motion();
    costume = 'royal';
    $('headwear').value = 'auto';
    stage.dataset.bg = 'night';
    pressed('scene', 'night');
    changeView('upper');
    sync();
    draw();
    notice('기본 설정으로 돌아왔습니다.');
  }

  function switchTab(tab) {
    for (const btn of all('[role="tab"]')) {
      const active = tab === btn;
      btn.setAttribute('aria-selected', active);
      btn.tabIndex = active ? 0 : -1;
      $(btn.getAttribute('aria-controls')).hidden = !active;
    }
    document.querySelector('.controls').scrollTop = 0;
    tab.focus({ preventScroll: true });
  }

  function bindControls() {
    const tabs = all('[role="tab"]');
    for (const button of tabs) {
      button.onclick = () => switchTab(button);
      button.onkeydown = event => {
        if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
          event.preventDefault();
          switchTab(tabs.find(btn => btn !== button));
        }
      };
    }
    for (const btn of all('[data-face]')) btn.onclick = () => {
      motion.selectFace(btn.dataset.face);
      sync();
      editStill('face');
    };
    for (const btn of all('[data-outfit]')) btn.onclick = () => {
      costume = btn.dataset.outfit;
      pressed('outfit', costume);
      draw();
    };
    for (const btn of all('[data-scene]')) btn.onclick = () => {
      stage.dataset.bg = btn.dataset.scene;
      pressed('scene', stage.dataset.bg);
    };
    for (const btn of all('[data-view]')) btn.onclick = () => changeView(btn.dataset.view);
    for (const input of all('input[type="range"]')) {
      input.oninput = () => {
        const key = input.id;
        motion.target[key] = Number(input.value);
        if (key === 'mouth') {
          motion.talking = false;
          if (micSession) stopMic();
        }
        const face = key === 'eyes' || key === 'mouth';
        if (!face && key !== 'wind' && key !== 'breath') {
          motion.move = null;
          motion.target.think = 0;
          $('pose').value = motion.pose = 'custom';
        }
        syncRange(input);
        editStill(face ? 'face' : 'pose');
      };
    }
    for (const key of ['tracking', 'autoBlink', 'physics']) {
      $(key).onchange = ev => {
        motion[key] = ev.target.checked;
        if (key === 'tracking') motion.release();
      };
    }
    $('headwear').onchange = draw;
    $('microphone').onchange = ev => ev.target.checked ? startMic() : stopMic();
    $('pose').onchange = ev => choosePose(ev.target.value);
    $('back').onclick = () => cyclePose(-1);
    $('next').onclick = () => cyclePose(1);
    $('pauseButton').onclick = () => pause(!paused);
    $('focusButton').onclick = () => focusMode(!studio.classList.contains('focus'));
    $('saveButton').onclick = save;
    $('resetButton').onclick = reset;
  }

  function bindStage() {
    function pointAt(e) {
      if (paused || !motion.tracking) return;
      const rect = canvas.getBoundingClientRect(), v = framing();
      const mx = (e.clientX - rect.left) * canvas.width / rect.width;
      const my = (e.clientY - rect.top) * canvas.height / rect.height;
      const x = (mx - v.x) / v.scale - 432;
      const y = (my - v.y) / v.scale - 296;
      motion.look(x / 344, y / 315);
    }
    stage.onpointermove = e => {
      showTools();
      if (e.target === stage) pointAt(e);
      else motion.release();
    };
    stage.onpointerdown = e => {
      showTools();
      if (e.target !== stage || e.button !== 0 || !e.isPrimary) return;
      lastPointer = e;
      pointAt(e);
    };
    stage.onpointerup = e => {
      const start = lastPointer;
      lastPointer = null;
      if (e.pointerType !== 'mouse') motion.release();
      if (paused || !start || e.target !== stage || e.pointerId !== start.pointerId) return;
      if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 9) motion.react();
    };
    stage.onpointercancel = stage.onpointerleave = () => {
      lastPointer = null;
      motion.release();
    };
    window.addEventListener('blur', () => motion.release());
    window.addEventListener('pagehide', stopMic);
    document.addEventListener('visibilitychange', () => {
      clock = 0;
      if (document.hidden) {
        motion.release();
        cancelAnimationFrame(request);
        request = 0;
      } else schedule();
    });
    window.addEventListener('keydown', event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      if (event.key === 'Escape') focusMode(false);
      if (event.target.matches('input,select')) return;
      const key = event.key.toLowerCase();
      if (key === 'f') $('focusButton').click();
      if (key === 's') save();
      if (key === 'r') reset();
      if (key === ' ' && !event.target.closest('button')) {
        event.preventDefault();
        pause(!paused);
      }
      if (['1', '2', '3'].includes(key)) changeView(Object.keys(sizes)[Number(key) - 1]);
      showTools();
    });
    reduced.addEventListener('change', () => { if (reduced.matches) pause(true); });
  }

  function thumbnails() {
    canvas.width = 348;
    canvas.height = 260;
    const still = new Motion().frame;
    for (const btn of all('[data-outfit]')) {
      const name = btn.dataset.outfit;
      const thumb = btn.querySelector('canvas');
      const ctx = thumb.getContext('2d');
      const scale = 260 / 610;
      const tilt = { royal: 0, santa: -5 }[name];
      rig.render({ ...still, roll: tilt }, name, { scale, x: 174 - scale * 432, y: -scale * 98 });
      ctx.fillStyle = { royal: '#244263', santa: '#623844' }[name];
      ctx.fillRect(0, 0, thumb.width, thumb.height);
      ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    }
  }

  async function start() {
    const art = await window.Morgan.loadArt();
    rig = new Rig(canvas, art);
    rig.renderer.redraw = draw;
    thumbnails();
    const glints = document.querySelector('.glints');
    for (let i = 0; i < 65; i++) {
      const dust = document.createElement('i');
      dust.style.left = (i * 53.352 % 100) + '%';
      dust.style.top = (i * 29.261 % 97 + 2) + '%';
      dust.style.animationDelay = -(i % 12) + 's';
      dust.style.animationDuration = (8 + i % 9) + 's';
      if (i % 7 === 1) dust.className = 'star';
      glints.append(dust);
    }
    bindControls();
    bindStage();
    sync();
    resize();
    new ResizeObserver(resize).observe(stage);
    $('panel').inert = false;
    studio.classList.add('ready');
    pause(paused);
  }

  start().catch(error => {
    document.querySelector('.loading').textContent = '불러오기 실패 · index.html과 model.js가 같은 폴더에 있는지 확인해 주세요.';
    console.error(error);
  });
})();
