'use strict';
(function () {
  const K = window.KOF;
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const VW = K.W, VH = K.H;

  // ---------- assets ----------
  const IMG = {};
  const SPRITES = ['naiwa_idle', 'naiwa_fight', 'naiwa_heal', 'haohan_idle', 'haohan_fight', 'haohan_heal',
    'yongzhe_idle', 'yongzhe_fight', 'yongzhe_heal', 'princess_idle', 'princess_fight', 'princess_heal',
    'sum_dounai', 'sum_naidan', 'sum_naishu', 'w_bull', 'tree', 'swordqi', 'paw'];
  const PORTRAITS = ['naiwa', 'haohan', 'yongzhe', 'princess'];
  let stageImg = null, bellyImg = null;
  function loadAll() {
    const jobs = [];
    SPRITES.forEach(n => jobs.push(new Promise(res => { const i = new Image(); i.onload = () => { IMG[n] = i; res(); }; i.onerror = res; i.src = 'assets/sprites/' + n + '.png'; })));
    PORTRAITS.forEach(n => jobs.push(new Promise(res => { const i = new Image(); i.onload = () => { IMG['p_' + n] = i; res(); }; i.onerror = res; i.src = 'assets/portraits/' + n + '.png'; })));
    PORTRAITS.forEach(n => ['special', 'super'].forEach(k => jobs.push(new Promise(res => {
      const i = new Image(); i.onload = () => { IMG['mv_' + n + '_' + k] = i; res(); }; i.onerror = res;
      i.src = 'assets/ui/move_' + n + '_' + k + '.png';
    }))));
    jobs.push(new Promise(res => { stageImg = new Image(); stageImg.onload = res; stageImg.onerror = res; stageImg.src = 'assets/ui/stage.jpg'; }));
    jobs.push(new Promise(res => { bellyImg = new Image(); bellyImg.onload = res; bellyImg.onerror = res; bellyImg.src = 'assets/ui/naiwa_belly.jpg'; }));
    jobs.push(new Promise(res => { const i = new Image(); i.onload = () => { IMG.shield = i; res(); }; i.onerror = res; i.src = 'assets/ui/shield.png'; }));
    return Promise.all(jobs);
  }

  // ---------- audio ----------
  let AC = null;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return AC; }
  function beep(f, d, type, vol, slide) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square'; o.frequency.value = f;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), a.currentTime + d);
    g.gain.value = vol || 0.12; g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + d);
    o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + d);
  }
  const SFX = {
    hit: () => beep(240, 0.09, 'square', 0.12, 120),
    big: () => beep(140, 0.16, 'sawtooth', 0.16, 60),
    block: () => beep(900, 0.05, 'triangle', 0.08),
    special: () => beep(520, 0.25, 'sawtooth', 0.12, 900),
    ko: () => beep(320, 0.5, 'sawtooth', 0.18, 60),
    fight: () => beep(660, 0.18, 'square', 0.12, 880),
    jump: () => beep(400, 0.08, 'triangle', 0.06, 600),
    land: () => beep(120, 0.12, 'triangle', 0.14, 45),
    laugh: () => { beep(520, 0.09, 'square', 0.1, 660); setTimeout(() => beep(640, 0.09, 'square', 0.1, 800), 110); setTimeout(() => beep(780, 0.16, 'square', 0.12, 980), 220); },
    charge: () => beep(200, 0.55, 'sawtooth', 0.1, 1400)
  };

  // ---------- layout / forced landscape ----------
  const wrap = $('wrap');
  let isPortrait = false;
  function resize() {
    const ww = window.innerWidth, wh = window.innerHeight;
    const portrait = wh > ww;
    isPortrait = portrait;
    const aw = portrait ? wh : ww, ah = portrait ? ww : wh;
    const s = Math.min(aw / VW, ah / VH);
    const cw = Math.floor(VW * s), ch = Math.floor(VH * s);
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    wrap.style.width = cw + 'px'; wrap.style.height = ch + 'px';
    wrap.style.transform = portrait ? 'translate(-50%,-50%) rotate(90deg)' : 'translate(-50%,-50%)';
    document.documentElement.style.fontSize = Math.max(10, Math.min(cw, ch) / 34) + 'px';
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 120));

  // Android/微信 打开时尽量直接锁横屏：Screen Orientation API +（触摸设备第一次点按）全屏后锁定
  const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;
  function lockLandscape() {
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        const p = screen.orientation.lock('landscape');
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) {}
  }
  let landscapeTried = false;
  function enterLandscape() {
    if (landscapeTried) return;
    landscapeTried = true;
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
    if (req) {
      try {
        const p = req.call(el);
        if (p && p.then) p.then(lockLandscape).catch(lockLandscape); else lockLandscape();
      } catch (e) { lockLandscape(); }
    } else lockLandscape();
  }
  if (isTouchDevice) {
    lockLandscape(); // 部分安卓浏览器/独立 PWA 可直接成功
    window.addEventListener('pointerdown', enterLandscape, { capture: true, passive: true });
    window.addEventListener('touchend', enterLandscape, { capture: true, passive: true });
  }
  if (screen.orientation && screen.orientation.addEventListener) {
    screen.orientation.addEventListener('change', () => setTimeout(resize, 150));
  }

  // ---------- state ----------
  let mode = 'title';           // title | select | net | play
  let playMode = null;          // 'local' | 'lan'
  let selectStep = 0;           // local: 0=P1,1=P2 ; lan: 0=own
  let picked = [null, null];
  let selIndex = 0;
  let match = null;             // local authoritative OR latest lan snapshot
  let netRole = null, netRoom = null, netPlayer = 0, es = null, serverIp = '';
  let oppLeft = false;
  const keys = {};
  const touch = {};
  let particles = [];
  let fxShake = 0;
  let superFx = null;
  let lastSendMask = -1;
  let storyStep = 0, storyLine = 0, storyLines = [], victoryShown = false;
  let cam = null; // 大招镜头：{ owner, char, t, dur }
  const prevOn = [null, null];

  // ---------- 兑换码（右上角）：ZHH666 = 开局气槽 +20、每回合必杀次数 +1（仅 P1，离线模式） ----------
  const CODE_KEY = 'kof_redeem_ZHH666';
  const CODE_BUFF = { meter: 20, sp: 1 };
  function codeActive() { try { return localStorage.getItem(CODE_KEY) === '1'; } catch (e) { return false; } }
  function newMatch(c0, c1, opts) {
    const o = Object.assign({}, opts || {});
    if (codeActive()) o.buff0 = CODE_BUFF;
    return K.createMatch(c0, c1, o);
  }

  const SCREENS = ['screen-title', 'screen-select', 'screen-net', 'screen-story', 'screen-victory'];
  function show(id) { SCREENS.forEach(s => $(s).classList.toggle('show', s === id)); }
  function hideScreens() { SCREENS.forEach(s => $(s).classList.remove('show')); }

  // ---------- story mode ----------
  const SPEAKER_COLOR = { '奶娃': '#ff8fb3', '豪韩': '#ffd23f', '牛子': '#7dff8a', '公主': '#c77dff', '旁白': '#cbb8ff' };
  const STORY = [
    { lines: [
      ['旁白', '凌晨两点，男生宿舍还亮着一盏台灯。'],
      ['豪韩', '最后一局，打完就睡。'],
      ['奶娃', '这句话，人家今晚已经听了七遍了。'],
      ['豪韩', '真的！这把赢了就下机！'],
      ['奶娃', '……你们还不是我奶娃的对手。'],
      ['旁白', '奶娃把书一合，宿舍的空气凝固了。'],
    ] },
    { fight: 'naiwa' },
    { lines: [
      ['豪韩', '哼，读书的还打不过打游戏的。'],
      ['奶娃', '呜……人家只是不想吵到别人。'],
      ['公主', '凌晨两点了还开麦？！'],
      ['豪韩', '公主殿下，再、再让我打完这局……'],
      ['公主', '小小豪韩，轻松拿下。'],
    ] },
    { fight: 'princess' },
    { lines: [
      ['公主', '咦……怎么反过来了。'],
      ['牛子', '吵死了！老子明天还要上早八！'],
      ['豪韩', '牛子你听我解释，这一队有个奶妈……'],
      ['牛子', '让你们见识一下牛子我的厉害！'],
    ] },
    { fight: 'yongzhe' },
    { lines: [
      ['牛子', '不打了不打了，被子都被你喊掉了。'],
      ['豪韩', '我就玩瓦，你们就受着。'],
      ['奶娃', '……明天记得请人家吃早饭。'],
      ['公主', '还要请奶茶。'],
      ['牛子', '加份烤冷面。'],
      ['旁白', '那一夜，豪韩的瓦赢了；宿舍的和平，输得彻底。'],
      ['旁白', '—— 完 ——'],
    ] },
  ];
  function startStory() {
    playMode = 'story'; picked = ['haohan', null]; match = null;
    storyStep = 0; storyLine = 0; victoryShown = false; mode = 'story';
    $('story-chapter').textContent = '宿舍风云 · 瓦之夜';
    runStoryStep();
  }
  function runStoryStep() {
    const st = STORY[storyStep];
    if (!st) { finishStory(); return; }
    if (st.lines) {
      storyLines = st.lines; storyLine = 0; mode = 'story';
      show('screen-story'); renderStoryLine();
    } else if (st.fight) {
      startStoryFight(st.fight);
    }
  }
  function renderStoryLine() {
    const [who, text] = storyLines[storyLine];
    const sp = $('story-speaker');
    sp.textContent = who; sp.style.color = SPEAKER_COLOR[who] || '#ffd23f';
    $('story-text').textContent = text;
    const last = storyLine === storyLines.length - 1;
    const nextIsFight = STORY[storyStep + 1] && STORY[storyStep + 1].fight;
    $('btn-story-next').textContent = last ? (nextIsFight ? '开打 ▸' : '继续 ▸') : '继续 ▸';
  }
  function storyNext() {
    if (mode !== 'story') return;
    storyLine++;
    if (storyLine >= storyLines.length) { storyStep++; runStoryStep(); }
    else renderStoryLine();
  }
  function startStoryFight(char) {
    picked = ['haohan', char];
    match = newMatch('haohan', char, { winsNeed: 1 });
    victoryShown = false;
    enterPlay();
  }
  function finishStory() {
    match = null; mode = 'title'; playMode = null; $('hint').textContent = '';
    hideScreens(); show('screen-title');
  }
  function showVictory(m) {
    if (!m || m.winner == null || victoryShown) return;
    victoryShown = true;
    const id = m.fighters[m.winner].char;
    $('victory-card').style.backgroundImage = "url('assets/ui/victory_" + id + ".jpg')";
    const isStory = playMode === 'story';
    const playerWon = isStory && m.winner === 0;
    $('btn-victory-continue').style.display = playerWon ? '' : 'none';
    $('btn-victory-rematch').style.display = playerWon ? 'none' : '';
    $('btn-victory-rematch').textContent = isStory ? '重新挑战' : '再战一局';
    hideScreens(); show('screen-victory');
  }

  // ---------- character select ----------
  function buildCards() {
    const box = $('char-cards'); box.innerHTML = '';
    Object.values(K.CH).forEach((c, i) => {
      const d = document.createElement('div');
      d.className = 'card' + (i === selIndex ? ' sel' : '');
      d.innerHTML = '<img src="assets/portraits/' + c.id + '.png"><div class="nm">' + c.name + '</div><div class="sp">' + c.desc + '</div>';
      d.onclick = () => { selIndex = i; buildCards(); };
      box.appendChild(d);
    });
  }
  function openSelect(step) {
    selectStep = step; selIndex = 0;
    $('select-title').textContent = playMode === 'local' ? (step === 0 ? '玩家1 选择角色' : '玩家2 选择角色')
      : playMode === 'cpu' ? (step === 0 ? '选择你的角色' : '选择电脑角色')
      : '选择你的角色';
    buildCards(); show('screen-select'); mode = 'select';
  }

  // ---------- input ----------
  const P1MAP = { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', KeyJ: 'light', KeyK: 'block', KeyL: 'special', KeyU: 'super' };
  const P2MAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Comma: 'light', Period: 'block', Slash: 'special', KeyM: 'super', Numpad1: 'light', Numpad2: 'block', Numpad3: 'special', Numpad0: 'super' };
  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (mode === 'story' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); storyNext(); return; }
    if (P1MAP[e.code] || P2MAP[e.code]) e.preventDefault();
    keys[e.code] = true; ac();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  function readInput(map) {
    const o = { left: false, right: false, up: false, down: false, light: false, block: false, special: false, super: false };
    for (const code in map) if (keys[code]) o[map[code]] = true;
    return o;
  }
  function ownInput() {
    const o = readInput(P1MAP);
    for (const k in touch) if (touch[k]) o[k] = true;
    return o;
  }
  function mask(o) { let m = 0; ['left', 'right', 'up', 'down', 'light', 'block', 'special', 'super'].forEach((k, i) => { if (o[k]) m |= 1 << i; }); return m; }

  // touch action buttons（脚已删除，改为防御）
  [['t-light', 'light'], ['t-block', 'block'], ['t-special', 'special'], ['t-super', 'super']].forEach(([id, k]) => {
    const el = $(id);
    const on = e => { e.preventDefault(); touch[k] = true; el.classList.add('on'); ac(); };
    const off = e => { e.preventDefault(); touch[k] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  });
  // virtual joystick（左半屏摇杆；竖屏时整块画面被旋转 90°）
  let joyId = null, joyOX = 0, joyOY = 0, joyR = 40;
  const joyBase = $('t-joy'), joyKnob = $('t-joy-knob');
  function joyUpdate(e) {
    let dx = e.clientX - joyOX, dy = e.clientY - joyOY;
    if (isPortrait) { const t = dx; dx = dy; dy = -t; }
    const mag = Math.hypot(dx, dy) || 1;
    if (mag > joyR) { dx = dx / mag * joyR; dy = dy / mag * joyR; }
    joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    const nx = dx / joyR, ny = dy / joyR;
    touch.left = nx < -0.3; touch.right = nx > 0.3;
    touch.up = ny < -0.35; touch.down = ny > 0.35;
  }
  function joyEnd(e) {
    if (e && e.pointerId !== joyId) return;
    if (e) e.preventDefault();
    joyId = null; joyKnob.style.transform = 'translate(0,0)'; joyBase.classList.remove('on');
    touch.left = touch.right = touch.up = touch.down = false;
  }
  joyBase.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (joyId !== null) return;
    joyId = e.pointerId;
    try { joyBase.setPointerCapture(e.pointerId); } catch (err) {}
    joyR = Math.max(18, (joyBase.offsetWidth - joyKnob.offsetWidth) / 2);
    joyOX = e.clientX; joyOY = e.clientY;
    joyBase.classList.add('on');
    joyUpdate(e); ac();
  });
  joyBase.addEventListener('pointermove', e => { if (e.pointerId === joyId) { e.preventDefault(); joyUpdate(e); } });
  joyBase.addEventListener('pointerup', joyEnd);
  joyBase.addEventListener('pointercancel', joyEnd);
  // 长按别选中文字/别弹右键菜单
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('selectstart', e => { if (!/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) e.preventDefault(); });

  // ---------- networking ----------
  function api(path, body) {
    return fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(r => r.ok ? r.json() : { error: '公网版仅支持人机/本机双人；局域网对战请本地运行 start.bat' })
      .catch(() => ({ error: '公网版仅支持人机/本机双人；局域网对战请本地运行 start.bat' }));
  }
  function openStream() {
    if (es) es.close();
    es = new EventSource('/api/events?room=' + encodeURIComponent(netRoom) + '&player=' + netPlayer);
    es.onmessage = ev => {
      let d; try { d = JSON.parse(ev.data); } catch (e) { return; }
      if (d.type === 'state') {
        match = d.match;
        (d.events || []).forEach(pushFx);
        if (mode !== 'play') enterPlay();
        if (match.over && !victoryShown) showVictory(match);
      } else if (d.type === 'opp_left') {
        oppLeft = true; $('hint').textContent = '对手已离开房间';
      } else if (d.type === 'opp_back') {
        oppLeft = false; $('hint').textContent = '';
      }
    };
    es.onerror = () => { /* auto-reconnect by EventSource */ };
  }
  function sendInput() {
    const o = ownInput(); const m = mask(o);
    if (m === lastSendMask) return;
    lastSendMask = m;
    fetch('/api/input', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room: netRoom, player: netPlayer, input: o }) }).catch(() => {});
  }

  function enterPlay() {
    mode = 'play'; hideScreens();
    victoryShown = false;
    $('touch').classList.toggle('show', playMode === 'lan' || playMode === 'cpu' || playMode === 'story');
    $('hint').textContent = playMode === 'local'
      ? 'P1: A/D移动 W跳 S防 J拳 K防 L必杀 U大招 · P2: 方向键 ,拳 .防 /必杀 M大招 · 平台上双击↓下穿一层 · 胜局+1必杀'
      : (playMode === 'story' ? '剧情 · ' : '') + '移动 A/D · 跳 W · 防 S/K · 拳 J · 必杀 L(每回合4次) · 大招 U(气满) · 平台上双击↓下穿一层 · 胜局+1必杀';
    particles = []; fxShake = 0; superFx = null; cam = null; prevOn[0] = prevOn[1] = null;
  }

  // ---------- fx ----------
  function pushFx(e) {
    if (e.type === 'hit') {
      SFX[e.big ? 'big' : 'hit']();
      fxShake = Math.max(fxShake, e.big ? 8 : 3);
      for (let i = 0; i < (e.big ? 16 : 8); i++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 420, vy: (Math.random() - 0.7) * 380, life: 0.35, c: e.big ? '#ffd23f' : '#fff', s: e.big ? 5 : 3 });
    } else if (e.type === 'block') { SFX.block(); for (let i = 0; i < 6; i++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, life: 0.25, c: '#7dff8a', s: 3 }); }
    else if (e.type === 'special') { SFX.special(); }
    else if (e.type === 'supercast') { cam = { owner: e.owner, char: e.char, t: 0, dur: 1.05 }; SFX.charge(); }
    else if (e.type === 'super') {
      SFX.special(); SFX.big();
      const belly = e.char === 'naiwa';
      if (belly) SFX.laugh();
      fxShake = Math.max(fxShake, belly ? 16 : 10);
      superFx = { char: e.char, name: K.CH[e.char].superName, t: belly ? 1.5 : 1.1, img: belly ? bellyImg : null, flash: belly ? 0.3 : 0 };
    }
    else if (e.type === 'bigbull') { SFX.big(); SFX.land(); fxShake = Math.max(fxShake, 14); }
    else if (e.type === 'rainland') {
      SFX.land();
      const n = e.capped ? 5 : 10;
      for (let i = 0; i < n; i++) particles.push({ x: e.x + (Math.random() - 0.5) * 30, y: e.y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 220, life: 0.4, c: i % 2 ? '#c9a06a' : '#9a9a9a', s: 4 });
    }
    else if (e.type === 'clank') { SFX.block(); for (let i = 0; i < 6; i++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 0.25, c: '#ffd23f', s: 3 }); }
    else if (e.type === 'ko') { SFX.ko(); fxShake = 14; for (let i = 0; i < 30; i++) particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 620, vy: (Math.random() - 0.8) * 560, life: 0.6, c: '#ff6b4a', s: 5 }); }
    else if (e.type === 'fight') { SFX.fight(); }
  }

  // ---------- 大招镜头：放大聚焦施法者 + 头顶闪光喊出技能名（小技能不出现） ----------
  const CAM_ZOOM = 1.55, CAM_IN = 0.16, CAM_OUT = 0.28;
  function camScale(c) {
    if (c.t < CAM_IN) { const p = c.t / CAM_IN; return 1 + (CAM_ZOOM - 1) * (1 - Math.pow(1 - p, 3)); }
    if (c.t > c.dur - CAM_OUT) { const p = Math.min(1, (c.t - (c.dur - CAM_OUT)) / CAM_OUT); return 1 + (CAM_ZOOM - 1) * (1 - p) * (1 - p); }
    return CAM_ZOOM;
  }
  function camCenter(m, c) {
    const f = m.fighters[c.owner];
    const halfW = VW / (2 * CAM_ZOOM), halfH = VH / (2 * CAM_ZOOM);
    return {
      x: Math.max(halfW, Math.min(VW - halfW, f.x)),
      y: Math.max(halfH, Math.min(VH - halfH, f.y - 70))
    };
  }
  function drawShout(m, c) {
    const f = m.fighters[c.owner];
    const el = c.t;
    const a = Math.max(0, Math.min(1, el / 0.09, (c.dur - el) / 0.2));
    if (a <= 0) return;
    const headY = f.y - 118;
    // 头顶闪光：星芒 + 光晕
    const fl = Math.min(1, el / 0.1) * Math.max(0, 1 - Math.max(0, el - 0.3) / 0.3);
    if (fl > 0) {
      ctx.save();
      ctx.translate(f.x, headY - 22);
      ctx.globalAlpha = a * fl;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 110);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.35, 'rgba(255,220,120,.55)'); g.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 110, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * fl) + ')'; ctx.lineWidth = 3;
      for (let i = 0; i < 10; i++) {
        const ang = i * Math.PI / 5 + el * 2.5, r0 = 20, r1 = 64 + 26 * (1 - fl);
        ctx.beginPath(); ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0); ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1); ctx.stroke();
      }
      ctx.restore();
    }
    // 技能名从头顶弹出
    const nameIm = IMG['mv_' + c.char + '_super'];
    if (nameIm) {
      const pop = Math.min(1, el / 0.14);
      const sc = 0.55 + 0.45 * (1 - Math.pow(1 - pop, 3)) + 0.05 * Math.sin(el * 26) * (1 - pop);
      const w = 360, h = w * nameIm.height / nameIm.width;
      ctx.save();
      ctx.translate(f.x, headY - 40 - 12 * pop);
      ctx.scale(sc, sc);
      ctx.globalAlpha = a;
      ctx.shadowColor = 'rgba(255,210,63,.95)'; ctx.shadowBlur = 20;
      ctx.drawImage(nameIm, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  // ---------- render ----------
  function drawFighter(f) {
    const c = K.CH[f.char];
    let pose = 'idle';
    if (f.ko) pose = 'idle';
    else if (f.win) pose = 'heal';
    else if (f.atk || !f.onGround || f.hitstun > 0) pose = 'fight';
    const im = IMG[c.sprite + '_' + pose]; if (!im) return;
    const hh = f.crouch ? 78 : 110;
    const ww = hh * im.width / im.height;
    const now = performance.now() / 1000;
    // 攻击前冲 + 挤压拉伸
    let lunge = 0, stretch = 0;
    if (f.atk) {
      const a = K.ATK[f.atk.type], t = f.atk.t;
      const rec = f.atk.recover != null ? f.atk.recover : a.recover;
      const dist = f.atk.type === 'heavy' ? 30 : (f.atk.type === 'special' ? 14 : (f.atk.type === 'super' ? 12 : 16));
      if (t < a.startup) lunge = dist * 0.55 * (t / a.startup);
      else if (t < a.startup + a.active) { lunge = dist; stretch = 1; }
      else lunge = dist * Math.max(0, 1 - (t - a.startup - a.active) / Math.max(0.01, rec));
    }
    // 待机/行走呼吸
    const moving = f.onGround && Math.abs(f.vx) > 30 && !f.atk;
    const bob = f.onGround && !f.atk ? Math.sin(now * (moving ? 11 : 2.6) + f.x * 0.04) * (moving ? 2.2 : 1.4) : 0;
    // shadow
    ctx.save();
    ctx.globalAlpha = 0.3; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(f.x + f.face * lunge, (f.onGround ? f.groundY : K.FLOOR) + 6, ww * 0.42, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(f.x + f.face * lunge, f.y + bob);
    const artFace = c.artFace || 1; // 原画朝向：奶娃/豪韩朝左，公主/牛子朝右
    if (f.ko) { ctx.rotate(f.face * -Math.PI / 2); ctx.translate(0, -10); }
    ctx.scale(f.face * artFace * (1 + 0.08 * stretch), 1 - 0.06 * stretch);
    if (f.flash > 0) ctx.filter = 'brightness(2.2)';
    ctx.drawImage(im, -ww / 2, -hh, ww, hh);
    ctx.filter = 'none';
    if (f.block && !f.ko) {
      const sh = IMG.shield;
      if (sh) {
        const sw = hh * 0.62;
        ctx.save(); ctx.globalAlpha = 0.95;
        ctx.drawImage(sh, ww * 0.34 * artFace - sw / 2, -hh * 0.6 - sw / 2, sw, sw);
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(125,255,138,.75)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(ww * 0.34 * artFace, -hh * 0.55, hh * 0.42, -1.2, 1.2); ctx.stroke();
    }
    if (f.invuln > 0 && !f.ko) {
      ctx.strokeStyle = 'rgba(255,210,63,' + (0.4 + 0.4 * Math.sin(Date.now() * 0.02)) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -hh * 0.5, hh * 0.62, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    drawSlash(f, lunge);
  }
  // 拳脚划痕弧光 / 必杀蓄力环
  function drawSlash(f, lunge) {
    if (!f.atk) return;
    const type = f.atk.type, a = K.ATK[type], t = f.atk.t;
    if (type === 'light' || type === 'heavy') {
      if (t < a.startup || t > a.startup + a.active + 0.04) return;
      const p = Math.min(1, (t - a.startup) / (a.active + 0.04));
      const alpha = (1 - p), heavy = type === 'heavy';
      ctx.save();
      ctx.translate(f.x + f.face * (lunge + 8), f.y - (f.crouch ? 42 : 58));
      ctx.scale(f.face, 1);
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = heavy ? '#ffd23f' : '#ffffff';
      ctx.lineWidth = heavy ? 9 : 5;
      ctx.beginPath(); ctx.arc(6, 0, heavy ? 70 : 52, -1.15 + p * 0.5, 0.55 + p * 0.35); ctx.stroke();
      ctx.globalAlpha = alpha * 0.5;
      ctx.lineWidth = heavy ? 3 : 2;
      ctx.beginPath(); ctx.arc(0, 0, heavy ? 58 : 42, -0.9 + p * 0.5, 0.4 + p * 0.35); ctx.stroke();
      ctx.restore();
    } else if (t < a.startup) {
      const p = t / a.startup;
      ctx.save();
      ctx.translate(f.x, f.y - 58);
      ctx.globalAlpha = 0.5 + 0.35 * Math.sin(p * 18);
      ctx.strokeStyle = type === 'super' ? '#7dff8a' : '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 30 + 26 * p, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }
  function drawProj(p) {
    const im = IMG[K.PROJ_SPRITE[p.kind]]; if (!im) return;
    // 天降预警：整列脉冲光柱 + 落点红圈（大招弹幕穿透平台，直落地面）
    if (p.rain && p.landY != null) {
      const pulse = 0.3 + 0.25 * Math.sin(Date.now() * 0.012 + p.x);
      ctx.save();
      const lg = ctx.createLinearGradient(0, 0, 0, p.landY);
      lg.addColorStop(0, 'rgba(255,90,90,0)'); lg.addColorStop(1, 'rgba(255,90,90,.42)');
      ctx.globalAlpha = Math.max(0.2, pulse);
      ctx.fillStyle = lg; ctx.fillRect(p.x - 10, 0, 20, p.landY);
      ctx.globalAlpha = Math.max(0.15, pulse);
      ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.landY + 4, 26, 7, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,90,90,.3)'; ctx.fill();
      ctx.restore();
    }
    const hh = p.bigbull ? 240 : (p.kind === 'tree' ? 62 : (p.kind === 'bull' ? 46 : 50));
    const ww = hh * im.width / im.height;
    ctx.save();
    ctx.translate(p.x, p.y + (p.rain ? 0 : Math.sin(p.x * 0.05) * 3));
    if (p.rain) {
      ctx.save(); ctx.globalAlpha = 0.4; ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -hh - 16); ctx.lineTo(0, -hh * 0.4); ctx.stroke(); ctx.restore();
    }
    if (p.rain && p.kind !== 'nailong') ctx.rotate(Math.PI / 2);
    ctx.scale(Math.sign(p.vx) || 1, 1);
    if (p.bigbull) {
      // 巨牛：拖尾残影 + 地面烟尘
      ctx.save();
      ctx.globalAlpha = 0.2; ctx.drawImage(im, -ww / 2 - 46, -hh / 2, ww, hh);
      ctx.globalAlpha = 0.1; ctx.drawImage(im, -ww / 2 - 96, -hh / 2, ww, hh);
      ctx.restore();
      if (Math.random() < 0.6) particles.push({
        x: p.x - Math.sign(p.vx) * ww * 0.3 + (Math.random() - 0.5) * 40, y: K.FLOOR - 4,
        vx: (Math.random() - 0.5) * 120 - Math.sign(p.vx) * 70, vy: -Math.random() * 130,
        life: 0.35, c: '#d9b38c', s: 6
      });
    } else if (!p.rain) {
      // 飞行残影（本地 -x 恒为后方）
      ctx.save();
      ctx.globalAlpha = 0.22; ctx.drawImage(im, -ww / 2 - 26, -hh / 2, ww, hh);
      ctx.globalAlpha = 0.1; ctx.drawImage(im, -ww / 2 - 52, -hh / 2, ww, hh);
      ctx.restore();
    }
    ctx.drawImage(im, -ww / 2, -hh / 2, ww, hh);
    ctx.restore();
  }
  function drawPlatforms() {
    K.PLATFORMS.forEach(p => {
      const g = ctx.createLinearGradient(0, p.y, 0, p.y + 12);
      g.addColorStop(0, '#9a7440'); g.addColorStop(0.35, '#6b4a2f'); g.addColorStop(1, '#3d2a1c');
      ctx.fillStyle = g; ctx.fillRect(p.x, p.y, p.w, 12);
      ctx.fillStyle = 'rgba(255,220,150,.5)'; ctx.fillRect(p.x, p.y, p.w, 2);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(p.x, p.y + 12, p.w, 3);
    });
  }
  function drawSuperFx(dt) {
    if (!superFx) return;
    superFx.t -= dt;
    if (superFx.t <= 0) { superFx = null; return; }
    if (superFx.flash > 0) {
      superFx.flash -= dt;
      ctx.save(); ctx.globalAlpha = Math.max(0, superFx.flash / 0.3) * 0.85;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, VW, VH); ctx.restore();
    }
    const total = superFx.img ? 1.5 : 1.1;
    const a = Math.max(0, Math.min(1, superFx.t / (total * 0.5)));
    if (superFx.img) {
      ctx.save(); ctx.globalAlpha = 0.95 * a;
      ctx.drawImage(superFx.img, 0, 0, VW, VH);
      ctx.restore();
    }
  }
  function bar(x, y, w, h, pct, color, rtl) {
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y, w, h);
    const fw = Math.max(0, w * pct);
    ctx.fillStyle = color;
    if (rtl) ctx.fillRect(x + w - fw, y, fw, h); else ctx.fillRect(x, y, fw, h);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  }
  function render(m, dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VW, VH);
    ctx.fillStyle = '#08050f'; ctx.fillRect(0, 0, VW, VH);
    const sh = Math.max(fxShake, m ? m.shake : 0);
    ctx.save();
    if (sh > 0) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    // 大招镜头：放大并聚焦施法者
    if (cam && m) {
      const z = camScale(cam), c = camCenter(m, cam);
      ctx.translate(VW / 2, VH / 2); ctx.scale(z, z); ctx.translate(-c.x, -c.y);
    }
    if (stageImg) ctx.drawImage(stageImg, 0, 0, VW, VH);
    else { ctx.fillStyle = '#241a3a'; ctx.fillRect(0, 0, VW, VH); }
    drawPlatforms();
    if (m) {
      m.projectiles.forEach(drawProj);
      // draw fighters (loser behind)
      const order = m.fighters[0].ko ? [0, 1] : [1, 0];
      order.forEach(i => drawFighter(m.fighters[i]));
      // 落地/起跳尘土
      m.fighters.forEach((f, i) => {
        if (!f.ko) {
          if (prevOn[i] === false && f.onGround) {
            for (let k = 0; k < 7; k++) particles.push({ x: f.x + (Math.random() - 0.5) * 30, y: f.y - 2, vx: (Math.random() - 0.5) * 170, vy: -Math.random() * 110, life: 0.3, c: '#d9b38c', s: 4 });
          } else if (prevOn[i] === true && !f.onGround && f.vy < -150) {
            for (let k = 0; k < 4; k++) particles.push({ x: f.x + (Math.random() - 0.5) * 20, y: f.y + 2, vx: (Math.random() - 0.5) * 120, vy: 60 + Math.random() * 80, life: 0.25, c: '#d9b38c', s: 3 });
          }
        }
        prevOn[i] = f.onGround;
      });
    }
    // particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt; if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt;
      ctx.globalAlpha = Math.max(0, p.life / 0.4); ctx.fillStyle = p.c;
      ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    ctx.globalAlpha = 1;
    if (cam && m) drawShout(m, cam);
    ctx.restore();
    // 镜头暗角
    if (cam && m) {
      const a = Math.min(1, cam.t / 0.15, (cam.dur - cam.t) / 0.25);
      if (a > 0) {
        const g = ctx.createRadialGradient(VW / 2, VH / 2, 240, VW / 2, VH / 2, 620);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,' + (0.5 * a) + ')');
        ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
      }
    }
    fxShake = Math.max(0, fxShake - dt * 30);
    if (cam) { cam.t += dt; if (cam.t >= cam.dur) cam = null; }
    drawSuperFx(dt);
    if (m) drawHUD(m);
  }
  function drawHUD(m) {
    const [a, b] = m.fighters;
    const bw = 360, bh = 22, y = 26;
    // portraits
    [a, b].forEach((f, i) => {
      const im = IMG['p_' + f.char];
      const px = i === 0 ? 16 : VW - 16 - 44;
      if (im) { ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(im, px, y - 6, 44, 44); ctx.restore(); ctx.strokeStyle = K.CH[f.char].color; ctx.lineWidth = 2; ctx.strokeRect(px, y - 6, 44, 44); }
    });
    bar(68, y, bw, bh, a.hp / K.MAXHP, '#ff5a5a', true);
    bar(VW - 68 - bw, y, bw, bh, b.hp / K.MAXHP, '#ff5a5a', false);
    ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'left'; ctx.fillText(K.CH[a.char].name, 70, y + bh + 18);
    ctx.textAlign = 'right'; ctx.fillText(K.CH[b.char].name, VW - 70, y + bh + 18);
    // round pips
    const needPips = m.winsNeed || K.WINS_NEED;
    for (let i = 0; i < needPips; i++) {
      ctx.fillStyle = i < m.wins[0] ? '#ffd23f' : 'rgba(255,255,255,.25)';
      ctx.beginPath(); ctx.arc(70 + i * 18, y + bh + 32, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i < m.wins[1] ? '#ffd23f' : 'rgba(255,255,255,.25)';
      ctx.beginPath(); ctx.arc(VW - 70 - i * 18, y + bh + 32, 6, 0, Math.PI * 2); ctx.fill();
    }
    // timer
    ctx.textAlign = 'center'; ctx.font = 'bold 34px sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(Math.ceil(m.timer), VW / 2, y + 30);
    // 大招槽（更短）+ 必杀次数（每回合4次）
    const mw = 150, mh = 12, my = VH - 26;
    [a, b].forEach((f, i) => {
      const x = i === 0 ? 20 : VW - 20 - mw;
      const full = f.meter >= K.MAXMETER;
      bar(x, my, mw, mh, f.meter / K.MAXMETER, full ? '#7dff8a' : '#5ad1ff', i === 1);
      if (full) { ctx.save(); ctx.strokeStyle = 'rgba(125,255,138,' + (0.5 + 0.5 * Math.sin(m.t * 10)) + ')'; ctx.lineWidth = 3; ctx.strokeRect(x - 2, my - 2, mw + 4, mh + 4); ctx.restore(); }
      ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = full ? '#7dff8a' : '#cbb8ff';
      ctx.textAlign = i === 0 ? 'left' : 'right';
      ctx.fillText(full ? '超·就绪' : '超', i === 0 ? 20 : VW - 20, my - 6);
      const spMax = Math.max(K.SP_USES, f.spUses);
      for (let u = 0; u < spMax; u++) {
        const ux = i === 0 ? 20 + u * 15 : VW - 20 - 10 - u * 15;
        ctx.fillStyle = u < f.spUses ? '#ffd23f' : 'rgba(255,255,255,.22)';
        ctx.fillRect(ux, my - 24, 10, 8);
      }
      ctx.fillStyle = '#ffe9a8'; ctx.textAlign = i === 0 ? 'left' : 'right';
      ctx.fillText('必', i === 0 ? 20 + spMax * 15 + 4 : VW - 20 - spMax * 15 - 4, my - 16);
    });
    // combo
    [a, b].forEach((f, i) => {
      if (f.combo >= 2) {
        ctx.font = 'bold 26px sans-serif'; ctx.fillStyle = '#ffd23f';
        ctx.textAlign = i === 0 ? 'left' : 'right';
        ctx.fillText(f.combo + ' HITS!', i === 0 ? 70 : VW - 70, 120);
      }
    });
    // banners
    ctx.textAlign = 'center';
    if (m.phase === 'intro') {
      ctx.font = 'bold 52px sans-serif'; ctx.fillStyle = '#ffd23f';
      ctx.fillText(m.phaseT < 0.9 ? 'ROUND ' + m.round : 'FIGHT!', VW / 2, VH / 2 - 20);
    } else if (m.phase === 'ko') {
      ctx.font = 'bold 64px sans-serif'; ctx.fillStyle = '#ff6b4a';
      const txt = m.roundWinner == null ? 'DRAW' : (m.timer <= 0 ? 'TIME UP' : 'K.O.');
      ctx.fillText(txt, VW / 2, VH / 2 - 20);
    } else if (m.phase === 'end') {
      ctx.font = 'bold 46px sans-serif'; ctx.fillStyle = '#ffd23f';
      ctx.fillText(K.CH[m.fighters[m.winner].char].name + ' 胜利!', VW / 2, VH / 2 - 40);
      ctx.font = '20px sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(m.wins[0] + ' : ' + m.wins[1], VW / 2, VH / 2);
    }
    if (oppLeft) { ctx.font = 'bold 24px sans-serif'; ctx.fillStyle = '#ff9c3f'; ctx.fillText('对手已离开', VW / 2, VH / 2 + 60); }
  }

  // ---------- main loop ----------
  let last = 0, acc = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    if (mode === 'play' && (playMode === 'local' || playMode === 'cpu' || playMode === 'story') && match) {
      acc += dt;
      const inputs = playMode === 'local' ? [readInput(P1MAP), readInput(P2MAP)] : [ownInput(), K.aiInput(match, 1)];
      let n = 0;
      while (acc >= 1 / 60 && n < 4) { K.step(match, inputs, 1 / 60); (match.events || []).forEach(pushFx); acc -= 1 / 60; n++; }
      if (match.over && !victoryShown) showVictory(match);
      render(match, dt);
    } else if (mode === 'play' && playMode === 'lan') {
      render(match, dt);
    } else {
      render(match, dt);
    }
  }
  // input send on a timer so it still flows when rAF is throttled (background tab)
  setInterval(() => { if (mode === 'play' && playMode === 'lan') sendInput(); }, 30);

  // ---------- buttons ----------
  $('btn-lan').onclick = () => { playMode = 'lan'; picked = [null, null]; openSelect(0); };
  $('btn-local').onclick = () => { playMode = 'local'; picked = [null, null]; openSelect(0); };
  $('btn-cpu').onclick = () => { playMode = 'cpu'; picked = [null, null]; openSelect(0); };
  $('btn-story').onclick = () => { startStory(); };
  $('btn-story-next').onclick = () => { storyNext(); };
  function refreshCodeBtn() { $('btn-code').textContent = codeActive() ? '兑换码 ✓' : '兑换码'; }
  function openCode() {
    $('code-input').value = '';
    $('code-msg').style.color = '#7dff8a';
    $('code-msg').textContent = codeActive() ? '已兑换：开局气槽 +20、每回合必杀次数 +1' : '';
    $('code-modal').classList.add('show');
    setTimeout(() => { try { $('code-input').focus(); } catch (e) {} }, 50);
  }
  function closeCode() { $('code-modal').classList.remove('show'); }
  function redeemCode() {
    const code = $('code-input').value.trim().toUpperCase();
    if (code === 'ZHH666') {
      if (codeActive()) { $('code-msg').textContent = '已经兑换过啦～'; }
      else {
        try { localStorage.setItem(CODE_KEY, '1'); } catch (e) {}
        $('code-msg').textContent = '兑换成功！开局气槽 +20，每回合必杀次数 +1';
      }
      $('code-msg').style.color = '#7dff8a';
      refreshCodeBtn();
    } else {
      $('code-msg').textContent = code ? '兑换码无效' : '请输入兑换码';
      $('code-msg').style.color = '#ff6b6b';
    }
  }
  $('btn-code').onclick = openCode;
  $('btn-code-close').onclick = closeCode;
  $('btn-code-ok').onclick = redeemCode;
  $('code-input').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); redeemCode(); } });
  $('code-modal').addEventListener('pointerdown', e => { if (e.target === $('code-modal')) closeCode(); });
  refreshCodeBtn();
  $('btn-victory-continue').onclick = () => {
    if (playMode !== 'story') return;
    hideScreens(); storyStep++; mode = 'story'; runStoryStep();
  };
  $('btn-victory-rematch').onclick = () => {
    hideScreens(); victoryShown = false;
    if (playMode === 'story') startStoryFight(STORY[storyStep].fight);
    else if (playMode === 'local' || playMode === 'cpu') { match = newMatch(picked[0], picked[1]); enterPlay(); }
    else if (playMode === 'lan') api('rematch', { room: netRoom });
  };
  function goHome() {
    if (es) { es.close(); es = null; }
    match = null; mode = 'title'; playMode = null; oppLeft = false; victoryShown = false; storyLines = [];
    $('endbar').classList.remove('show'); $('touch').classList.remove('show'); $('hint').textContent = '';
    hideScreens(); show('screen-title');
  }
  $('btn-victory-home').onclick = () => { goHome(); };
  $('btn-select-back').onclick = () => { show('screen-title'); mode = 'title'; };
  $('btn-select-ok').onclick = () => {
    const id = Object.keys(K.CH)[selIndex];
    if (playMode === 'local' || playMode === 'cpu') {
      picked[selectStep] = id;
      if (selectStep === 0) openSelect(1);
      else { match = newMatch(picked[0], picked[1]); enterPlay(); }
    } else {
      picked[0] = id;
      mode = 'net'; show('screen-net');
      $('net-choice').style.display = ''; $('net-host').style.display = 'none'; $('net-join').style.display = 'none';
    }
  };
  $('btn-net-back').onclick = () => { if (es) { es.close(); es = null; } show('screen-title'); mode = 'title'; };
  $('btn-host').onclick = () => {
    api('create', { char: picked[0], code: codeActive() }).then(d => {
      if (d.error) { $('net-choice').style.display = 'none'; $('net-host').style.display = ''; $('host-wait').textContent = d.error; return; }
      netRole = 'host'; netRoom = d.room; netPlayer = 0; serverIp = d.ip || '';
      $('net-choice').style.display = 'none'; $('net-host').style.display = '';
      $('host-ip').textContent = 'http://' + (serverIp || location.hostname) + ':' + (d.port || location.port || 80);
      $('host-room').textContent = d.room;
      openStream();
    });
  };
  $('btn-join-open').onclick = () => { $('net-choice').style.display = 'none'; $('net-join').style.display = ''; $('join-msg').textContent = ''; };
  $('btn-join').onclick = () => {
    const room = $('join-room').value.trim().toUpperCase();
    if (!room) { $('join-msg').textContent = '请输入房间号'; return; }
    api('join', { room, char: picked[0], code: codeActive() }).then(d => {
      if (d.error) { $('join-msg').textContent = d.error; return; }
      netRole = 'join'; netRoom = room; netPlayer = 1;
      openStream();
    });
  };
  $('btn-rematch').onclick = () => {
    $('endbar').classList.remove('show');
    if (playMode === 'local' || playMode === 'cpu') { match = newMatch(picked[0], picked[1]); }
    else api('rematch', { room: netRoom });
  };
  $('btn-home').onclick = () => {
    goHome();
  };

  // expose for debugging
  window.__kof = { get match() { return match; }, get mode() { return mode; }, get playMode() { return playMode; }, K, render: dt => render(match, dt || 0.016), setMatch: m => { match = m; }, fx: pushFx };

  loadAll().then(() => { resize(); requestAnimationFrame(loop); });
})();
