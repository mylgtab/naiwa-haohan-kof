'use strict';
// 拳皇式横版格斗核心逻辑：Node 服务器与浏览器共用（权威模拟）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KOF = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const W = 960, H = 540, FLOOR = 460;
  const BW = 44, BH = 96, CBH = 60;
  const GRAV = 2100, JUMPV = -780, WALK = 265;
  const MAXHP = 1000, MAXMETER = 60, ROUND_TIME = 60, WINS_NEED = 2;
  const SP_USES = 4;
  // 天降大招：单次施放最多命中 6 发，前 4 发部分追踪对手；落点会被平台薄板遮挡
  const RAIN_COUNT = 10, RAIN_DMG = 48, RAIN_MAX_HITS = 6;
  // 两层单向平台（仿 boss 战薄板）：只能从下往上跳穿、从上往下落踩，↓+跳 可下穿
  const PLATFORMS = [
    { x: 70, w: W - 140, y: 352 },
    { x: 110, w: W - 220, y: 252 }
  ];

  const CH = {
    naiwa:   { id: 'naiwa',   name: '奶娃', sprite: 'naiwa',   color: '#ff8fb3', special: 'summon', specialName: '通灵·奶兽乱舞', superName: '捧腹大笑', desc: '必杀·随机通灵兽 / 大招·捧腹全屏', quote: '你们还不是我奶娃的对手', artFace: -1 },
    haohan:  { id: 'haohan',  name: '豪韩', sprite: 'haohan',  color: '#ffd23f', special: 'tree',   specialName: '掷树·天崩', superName: '奶龙天降', desc: '必杀·飞掷大树 / 大招·奶龙天降', quote: '我就玩瓦你们就受着', artFace: -1 },
    yongzhe: { id: 'yongzhe', name: '牛子', sprite: 'yongzhe', color: '#7dff8a', special: 'bull',   specialName: '公牛·野蛮冲撞', superName: '巨牛·横冲直撞', desc: '必杀·公牛冲锋 / 大招·巨牛横穿全场', quote: '让你们见识一下牛子我的厉害' },
    princess:{ id: 'princess',name: '公主', sprite: 'princess',color: '#c77dff', special: 'swordqi',specialName: '断剑·剑气纵横', superName: '粉爪天降', desc: '必杀·断剑剑气 / 大招·粉爪天降', quote: '小小豪韩轻松拿下' }
  };
  const SUMMONS = ['sum_dounai', 'sum_naidan', 'sum_naishu'];
  const PROJ_SPRITE = { sum_dounai: 'sum_dounai', sum_naidan: 'sum_naidan', sum_naishu: 'sum_naishu', tree: 'tree', bull: 'w_bull', bigbull: 'w_bull', swordqi: 'swordqi', nailong: 'naiwa_idle', paw: 'paw' };

  const ATK = {
    light:   { startup: 0.06, active: 0.10, recover: 0.13, dmg: 45,  range: 64, knock: 70,  stun: 0.28, meter: 7 },
    special: { startup: 0.20, active: 0.06, recover: 0.30, dmg: 130, range: 0,  knock: 280, stun: 0.52, meter: 0, cd: 0.8 },
    // shout：放大镜头 + 头顶喊招的蓄势时间，结束后才真正放出大招
    super:   { startup: 0.25, shout: 0.6, active: 0.05, recover: 0.45, dmg: 0,   range: 0,  knock: 0,   stun: 0,    meter: 0 }
  };

  function fighter(charId, side) {
    return {
      char: charId, side,
      x: side === 0 ? 280 : 680, y: FLOOR, vx: 0, vy: 0,
      face: side === 0 ? 1 : -1,
      hp: MAXHP, meter: 0, spUses: SP_USES,
      onGround: true, groundY: FLOOR, dropT: 0, crouch: false, block: false,
      atk: null, atkCd: 0, superCd: 0, hitstun: 0, invuln: 0, tapT: 0, ko: false, win: false,
      prev: {}, combo: 0, comboT: 0, flash: 0
    };
  }

  function createMatch(c0, c1, opts) {
    const m = {
      fighters: [fighter(c0, 0), fighter(c1, 1)],
      projectiles: [],
      round: 1, wins: [0, 0], timer: ROUND_TIME,
      phase: 'intro', phaseT: 0, hitstop: 0, shake: 0,
      events: [], over: false, winner: null, roundWinner: null, t: 0,
      rainHits: {}, rainSeq: 0,
      winsNeed: (opts && opts.winsNeed) || WINS_NEED,
      buffs: [null, null]
    };
    // 兑换码礼包（buff0 / buff1）：开局气槽 + meter，每回合必杀次数 + sp
    ['buff0', 'buff1'].forEach((k, i) => {
      const b = opts && opts[k];
      if (!b) return;
      m.buffs[i] = { sp: b.sp || 0 };
      m.fighters[i].meter = Math.min(MAXMETER, b.meter || 0);
      m.fighters[i].spUses += b.sp || 0;
    });
    return m;
  }

  function resetRound(m) {
    const bonus = m.roundWinner; // 上一回合胜者奖励 1 次必杀
    m.fighters.forEach((f, i) => {
      f.x = i === 0 ? 280 : 680; f.y = FLOOR; f.vx = 0; f.vy = 0;
      f.face = i === 0 ? 1 : -1; f.hp = MAXHP;
      f.onGround = true; f.groundY = FLOOR; f.dropT = 0; f.crouch = false; f.block = false;
      f.atk = null; f.atkCd = 0; f.superCd = 0; f.hitstun = 0; f.invuln = 0; f.tapT = 0; f.ko = false; f.win = false;
      f.prev = {}; f.combo = 0; f.comboT = 0; f.flash = 0;
      f.spUses = SP_USES + (i === bonus ? 1 : 0) + (m.buffs && m.buffs[i] ? (m.buffs[i].sp || 0) : 0); f.ai = null;
      // 气（大招槽）保留继承到下一回合，不清零
    });
    m.projectiles = [];
    m.rainHits = {};
    m.timer = ROUND_TIME; m.phase = 'intro'; m.phaseT = 0; m.roundWinner = null;
  }

  function body(f) {
    const h = f.crouch ? CBH : BH;
    return { x: f.x - BW / 2, y: f.y - h, w: BW, h };
  }
  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function spawnSpecial(m, f) {
    const c = CH[f.char];
    let kind = c.special;
    if (kind === 'summon') kind = SUMMONS[Math.floor(Math.random() * SUMMONS.length)];
    m.projectiles.push({
      kind, owner: f.side, x: f.x + f.face * 46, y: f.y - 58,
      vx: f.face * 470, vy: 0, dmg: ATK.special.dmg, life: 2.4, w: 60, h: 52
    });
    m.events.push({ type: 'special', kind, char: f.char, owner: f.side, x: f.x, y: f.y - 58 });
  }

  function fireSuper(m, f) {
    const c = CH[f.char];
    const opp = m.fighters[1 - f.side];
    m.events.push({ type: 'super', char: f.char, owner: f.side, x: f.x, y: f.y - 60 });
    m.shake = Math.max(m.shake, 10); m.hitstop = Math.max(m.hitstop, 0.12);
    // 施放无敌帧：奶娃更长（代价是收招硬直加倍），天降系短暂无敌防打断
    f.invuln = Math.max(f.invuln, c.special === 'summon' ? 0.45 : 0.30);
    if (c.special === 'summon') {
      // 奶娃：捧腹效果图铺满全屏 + 重创。全屏真伤：防御、无敌帧都挡不住，避免伤害丢失
      applyHit(m, f, opp, 240, 320, 0.7, f.face, true, 0, { unblockable: true, pierceInvuln: true });
      if (f.atk) f.atk.recover = 0.75; // 更长收招硬直作为代价
    } else if (c.special === 'bull') {
      // 牛子：一头巨大公牛横穿屏幕，命中造成 300 伤害（穿透平台、无视防御）
      m.projectiles.push({
        kind: 'bigbull', owner: f.side, bigbull: true,
        x: f.face > 0 ? -20 : W + 20, y: FLOOR - 120,
        vx: f.face * 820, vy: 0, dmg: 300, knock: 420, stun: 0.8,
        life: 2.6, w: 260, h: 240
      });
      m.events.push({ type: 'bigbull', owner: f.side, dir: f.face });
    } else {
      const kind = c.special === 'tree' ? 'nailong' : 'paw';
      const id = ++m.rainSeq;
      for (let i = 0; i < RAIN_COUNT; i++) {
        // 前 4 发部分追踪对手落点，其余随机；大招弹幕穿透所有平台，只在地面炸开
        const x = i < 4
          ? Math.max(50, Math.min(W - 50, opp.x + (Math.random() - 0.5) * 140))
          : 50 + Math.random() * (W - 100);
        m.projectiles.push({
          kind, owner: f.side, rain: true, rainId: id,
          x, y: -30 - Math.random() * 280,
          vx: 0, vy: 420 + Math.random() * 260, dmg: RAIN_DMG, life: 3.2, w: 52, h: 46,
          landY: FLOOR
        });
      }
    }
  }

  function applyHit(m, att, def, dmg, knock, stun, dir, isProj, gain, opt) {
    if (def.ko) return;
    const o = opt || {};
    if (def.invuln > 0 && !o.pierceInvuln) return;
    const blocking = def.block && def.onGround && !def.atk && !o.unblockable;
    if (blocking) {
      const chip = Math.max(1, Math.round(dmg * 0.15));
      def.hp = Math.max(0, def.hp - chip);
      def.vx = dir * knock * 0.25;
      def.meter = Math.min(MAXMETER, def.meter + 4);
      m.events.push({ type: 'block', x: def.x + dir * -20, y: def.y - 60 });
    } else {
      def.hp = Math.max(0, def.hp - dmg);
      def.hitstun = stun;
      def.vx = dir * knock;
      if (!isProj && dmg >= 90) def.vy = -180;
      def.flash = 0.18;
      def.atk = null;
      const g = gain == null ? (isProj ? 8 : ATK[att.atk ? att.atk.type : 'light'].meter) : gain;
      att.meter = Math.min(MAXMETER, att.meter + g);
      def.meter = Math.min(MAXMETER, def.meter + Math.round(dmg / 40));
      att.combo++; att.comboT = 1.2;
      m.hitstop = Math.max(m.hitstop, dmg >= 90 ? 0.07 : 0.04);
      m.shake = Math.max(m.shake, dmg >= 90 ? 8 : 3);
      m.events.push({ type: 'hit', x: def.x, y: def.y - 60, dmg, big: dmg >= 90, owner: att.side });
    }
    if (def.hp <= 0) {
      def.ko = true; def.hitstun = 0; def.vy = -320; def.vx = dir * 200;
      m.events.push({ type: 'ko', x: def.x, y: def.y - 60 });
      endRound(m, att.side);
    }
  }

  function endRound(m, winnerSide) {
    if (m.phase !== 'fight') return;
    m.roundWinner = winnerSide;
    if (winnerSide != null) {
      m.wins[winnerSide]++;
      // 胜局额外加气
      const wf = m.fighters[winnerSide];
      wf.meter = Math.min(MAXMETER, wf.meter + 10);
    }
    m.phase = 'ko'; m.phaseT = 0;
    m.fighters.forEach((f, i) => { if (i === winnerSide) { f.win = true; f.atk = null; } });
    m.shake = 12;
  }

  function stepFighter(m, f, opp, input, dt) {
    f.flash = Math.max(0, f.flash - dt);
    f.invuln = Math.max(0, f.invuln - dt);
    // 双击下：0.3s 内第二次按下 ↓ 的下沿
    const downEdge = !!input.down && !f.prev.down;
    const doubleDown = downEdge && f.tapT > 0 && f.onGround && f.groundY < FLOOR && !f.atk;
    f.tapT = downEdge ? 0.3 : Math.max(0, f.tapT - dt);
    f.comboT -= dt; if (f.comboT <= 0) f.combo = 0;
    f.atkCd = Math.max(0, f.atkCd - dt);
    f.superCd = Math.max(0, f.superCd - dt);
    f.dropT = Math.max(0, f.dropT - dt);

    if (f.ko) {
      f.vy += GRAV * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.vx *= 0.92;
      if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; f.vx *= 0.8; }
      f.x = Math.max(30, Math.min(W - 30, f.x));
      return;
    }
    if (f.hitstun > 0) {
      f.hitstun -= dt;
      f.vy += GRAV * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.vx *= 0.90;
      if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; f.onGround = true; f.groundY = FLOOR; }
      f.x = Math.max(30, Math.min(W - 30, f.x));
      f.prev = input; return;
    }

    if (!f.atk) f.face = opp.x >= f.x ? 1 : -1;
    // 站在平台上双击 ↓：向下穿一层（下一层平台或地面）
    if (doubleDown) {
      f.tapT = 0; f.dropT = 0.12; f.onGround = false; f.vy = 60; f.y += 2;
    }
    const back = (f.face === 1 && input.left) || (f.face === -1 && input.right);
    f.crouch = !!input.down && f.onGround && !f.atk;
    f.block = (back || input.down || input.block) && f.onGround && !f.atk;

    // attack timeline
    if (f.atk) {
      const a = ATK[f.atk.type];
      f.atk.t += dt;
      const t = f.atk.t;
      if (f.atk.type === 'special' && !f.atk.fired && t >= a.startup) { f.atk.fired = true; spawnSpecial(m, f); }
      if (f.atk.type === 'super') {
        const sh = a.shout || 0;
        if (!f.atk.shout && t >= a.startup) {
          f.atk.shout = true;
          f.invuln = Math.max(f.invuln, sh + 0.35); // 喊招期间也不可被打断
          m.events.push({ type: 'supercast', char: f.char, owner: f.side, x: f.x, y: f.y - 60 });
        }
        if (!f.atk.fired && t >= a.startup + sh) { f.atk.fired = true; fireSuper(m, f); }
      }
      if (f.atk.type !== 'special' && f.atk.type !== 'super' && !f.atk.hitDone && t >= a.startup && t <= a.startup + a.active) {
        const hb = { x: f.face === 1 ? f.x + BW / 2 - 6 : f.x - BW / 2 - a.range + 6, y: f.y - (f.crouch ? CBH : BH) + 14, w: a.range, h: (f.crouch ? CBH : BH) - 20 };
        if (overlap(hb, body(opp))) { f.atk.hitDone = true; applyHit(m, f, opp, a.dmg, a.knock, a.stun, f.face, false); }
      }
      // applyHit/endRound 可能在本帧内清掉 f.atk（被反击/KO），先判空
      if (f.atk) {
        const rec = f.atk.recover != null ? f.atk.recover : a.recover;
        if (t >= a.startup + (a.shout || 0) + a.active + rec) f.atk = null;
      }
    } else {
      const press = k => input[k] && !f.prev[k];
      // 下穿平台已改为双击 ↓（见上方 doubleDown）
      if (doubleDown) {
        // 本帧已触发下穿，不再处理其它出招
      } else if (press('super') && f.meter >= MAXMETER && f.superCd <= 0 && f.onGround) {
        f.meter = 0; f.superCd = 1.2;
        f.atk = { type: 'super', t: 0, hitDone: true, fired: false };
      } else if (press('special') && f.spUses > 0 && f.atkCd <= 0 && f.onGround) {
        f.spUses--; f.atkCd = ATK.special.cd;
        f.atk = { type: 'special', t: 0, hitDone: false, fired: false };
      } else if (press('light')) {
        f.atk = { type: 'light', t: 0, hitDone: false };
      } else if (press('up') && f.onGround) {
        f.vy = JUMPV; f.onGround = false;
      }
    }

    // horizontal move：后退现在可以边走边防（格挡移速 45%），不再原地卡死
    if (!f.atk && !f.crouch) {
      let mv = 0;
      if (input.left) mv -= 1;
      if (input.right) mv += 1;
      f.vx = mv * WALK * (f.onGround ? 1 : 0.85) * (f.block ? 0.45 : 1);
    } else if (f.onGround) {
      f.vx *= 0.8;
    }
    const prevY = f.y;
    f.vy += GRAV * dt;
    f.x += f.vx * dt; f.y += f.vy * dt;
    let landed = false;
    if (f.vy >= 0 && f.dropT <= 0) {
      const tops = PLATFORMS.map(p => p.y).concat([FLOOR]).sort((a, b) => a - b);
      for (const ty of tops) {
        if (prevY <= ty + 0.001 && f.y >= ty) {
          const p = PLATFORMS.find(q => q.y === ty);
          if (!p || (f.x >= p.x && f.x <= p.x + p.w)) {
            f.y = ty; f.vy = 0; f.onGround = true; f.groundY = ty; landed = true; break;
          }
        }
      }
    }
    if (!landed) {
      if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; f.onGround = true; f.groundY = FLOOR; }
      else f.onGround = false;
    }
    f.x = Math.max(30, Math.min(W - 30, f.x));
    f.prev = input;
  }

  function step(m, inputs, dt) {
    m.t += dt;
    m.events.length = 0;
    m.shake = Math.max(0, m.shake - dt * 30);
    if (m.hitstop > 0) { m.hitstop -= dt; return; }
    m.phaseT += dt;

    if (m.phase === 'intro') {
      if (m.phaseT >= 1.5) { m.phase = 'fight'; m.phaseT = 0; m.events.push({ type: 'fight', round: m.round }); }
      return;
    }
    if (m.phase === 'end') return;

    const [f0, f1] = m.fighters;
    if (m.phase === 'fight') {
      m.timer = Math.max(0, m.timer - dt);
      stepFighter(m, f0, f1, inputs[0] || {}, dt);
      stepFighter(m, f1, f0, inputs[1] || {}, dt);
      // pushbox
      if (!f0.ko && !f1.ko) {
        const b0 = body(f0), b1 = body(f1);
        if (overlap(b0, b1)) {
          const push = (BW - Math.abs(f0.x - f1.x)) / 2 + 0.5;
          if (f0.x < f1.x) { f0.x -= push; f1.x += push; } else { f0.x += push; f1.x -= push; }
          f0.x = Math.max(30, Math.min(W - 30, f0.x)); f1.x = Math.max(30, Math.min(W - 30, f1.x));
        }
      }
      // projectiles
      for (let i = m.projectiles.length - 1; i >= 0; i--) {
        const p = m.projectiles[i];
        p.x += p.vx * dt; p.y += (p.vy || 0) * dt; p.life -= dt;
        const target = m.fighters[1 - p.owner];
        const pb = { x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h };
        if (!target.ko && overlap(pb, body(target))) {
          const capped = p.rain && (m.rainHits[p.rainId] || 0) >= RAIN_MAX_HITS;
          if (capped) {
            m.events.push({ type: 'rainland', x: p.x, y: p.y, kind: p.kind, capped: true });
          } else {
            if (p.rain) m.rainHits[p.rainId] = (m.rainHits[p.rainId] || 0) + 1;
            applyHit(m, m.fighters[p.owner], target, p.dmg, p.knock || ATK.special.knock, p.stun || ATK.special.stun, Math.sign(p.vx) || (target.x >= p.x ? 1 : -1), true, p.rain ? 2 : undefined, p.bigbull ? { unblockable: true, pierceInvuln: true } : undefined);
            if (p.rain) m.events.push({ type: 'rainland', x: p.x, y: p.y, kind: p.kind });
          }
          m.projectiles.splice(i, 1); continue;
        }
        if (p.rain) {
          // 落到平台薄板/地面：炸开，范围内对手受击（平台下的对手被遮挡）
          if (p.y >= p.landY) {
            const eb = { x: p.x - 30, y: p.landY - 40, w: 60, h: 52 };
            if (!target.ko && overlap(eb, body(target)) && (m.rainHits[p.rainId] || 0) < RAIN_MAX_HITS) {
              m.rainHits[p.rainId] = (m.rainHits[p.rainId] || 0) + 1;
              applyHit(m, m.fighters[p.owner], target, p.dmg, ATK.special.knock, ATK.special.stun, target.x >= p.x ? 1 : -1, true, 2);
            }
            m.events.push({ type: 'rainland', x: p.x, y: p.landY, kind: p.kind });
            m.projectiles.splice(i, 1); continue;
          }
        } else if (!p.bigbull) {
          // 必杀飞行道具被平台薄板阻挡
          let blocked = false;
          for (const pl of PLATFORMS) {
            if (overlap(pb, { x: pl.x, y: pl.y, w: pl.w, h: 12 })) { blocked = true; break; }
          }
          if (blocked) {
            m.events.push({ type: 'clank', x: p.x, y: p.y });
            m.projectiles.splice(i, 1); continue;
          }
        }
        if (p.life <= 0 || p.x < -80 || p.x > W + 80 || p.y > H + 80) m.projectiles.splice(i, 1);
      }
      if (m.phase === 'fight' && m.timer <= 0) {
        const w = f0.hp === f1.hp ? null : (f0.hp > f1.hp ? 0 : 1);
        m.events.push({ type: 'time' });
        endRound(m, w);
        if (w == null) { m.phase = 'ko'; }
      }
    } else if (m.phase === 'ko') {
      m.fighters.forEach((f, i) => stepFighter(m, f, m.fighters[1 - i], {}, dt));
      if (m.phaseT >= 2.2) {
        const need = m.winsNeed || WINS_NEED;
        if (m.wins[0] >= need || m.wins[1] >= need) {
          m.phase = 'end'; m.over = true; m.winner = m.wins[0] >= need ? 0 : 1;
          m.events.push({ type: 'end', winner: m.winner });
        } else {
          m.round++; resetRound(m);
          m.events.push({ type: 'round', round: m.round });
        }
      }
    }
  }

  // 电脑对手输入（中等难度：逼近/出招/格挡/必杀/大招/偶发跳跃）
  function aiInput(m, side) {
    const inp = { left: false, right: false, up: false, down: false, light: false, block: false, special: false, super: false };
    const f = m.fighters[side], o = m.fighters[1 - side];
    if (m.phase !== 'fight' || f.ko) return inp;
    if (!f.ai) f.ai = { t: 0, mode: 'approach', pressed: false, jump: false };
    const ai = f.ai;
    const dist = Math.abs(o.x - f.x);
    const dir = o.x >= f.x ? 1 : -1;
    ai.t -= 1 / 60;
    if (ai.t <= 0) {
      const r = Math.random();
      ai.pressed = false;
      const oppHigh = o.onGround && o.groundY < FLOOR;
      const selfHigh = f.onGround && f.groundY < FLOOR;
      if (o.atk && dist < 130 && r < 0.45) { ai.mode = 'block'; ai.t = 0.3 + Math.random() * 0.3; }
      else if (f.meter >= MAXMETER && f.superCd <= 0 && r < (oppHigh ? 0.8 : 0.6)) { ai.mode = 'super'; ai.t = 0.12; }
      else if (f.spUses > 0 && dist > 150 && dist < 430 && r < 0.5) { ai.mode = 'special'; ai.t = 0.12; }
      else if (oppHigh && dist < 220 && r < 0.4) { ai.mode = 'climb'; ai.t = 0.35; }
      else if (selfHigh && !oppHigh && dist < 260 && r < 0.35) { ai.mode = 'drop'; ai.t = 0.26; ai.dropTick = 0; }
      else if (dist > 92) { ai.mode = r < 0.15 ? 'retreat' : 'approach'; ai.t = 0.2 + Math.random() * 0.3; }
      else { ai.mode = r < 0.62 ? 'light' : (r < 0.88 ? 'block' : (f.spUses > 0 && f.atkCd <= 0 ? 'special' : 'block')); ai.t = 0.24 + Math.random() * 0.2; }
      ai.jump = Math.random() < 0.12;
    }
    const toward = () => { if (dir > 0) inp.right = true; else inp.left = true; };
    const away = () => { if (dir > 0) inp.left = true; else inp.right = true; };
    if (ai.mode === 'approach') { toward(); if (ai.jump && f.onGround) { inp.up = true; ai.jump = false; } }
    else if (ai.mode === 'climb') { toward(); if (f.onGround) inp.up = true; }
    else if (ai.mode === 'drop') {
      // 双击 ↓ 下穿：按下 → 松开 → 再按下
      ai.dropTick = (ai.dropTick || 0) + 1 / 60;
      inp.down = ai.dropTick < 0.08 || (ai.dropTick > 0.16 && ai.dropTick < 0.24);
    }
    else if (ai.mode === 'block' || ai.mode === 'retreat') away();
    else if (!ai.pressed) {
      if (ai.mode === 'light') inp.light = true;
      else if (ai.mode === 'special') inp.special = true;
      else if (ai.mode === 'super') inp.super = true;
      ai.pressed = true;
    }
    return inp;
  }

  return { W, H, FLOOR, BW, BH, CBH, MAXHP, MAXMETER, ROUND_TIME, WINS_NEED, SP_USES, RAIN_COUNT, RAIN_DMG, RAIN_MAX_HITS, PLATFORMS, CH, SUMMONS, PROJ_SPRITE, ATK, createMatch, resetRound, step, body, aiInput };
});
