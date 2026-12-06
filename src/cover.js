/* ==========================================================
 * cover.js - 封面 + 过场动画
 *
 * 点击"开始游戏"
 *   阶段1: 两个开始游戏图交替闪烁, 间隔 0.5s -> 0.1s, 每次配 click 音效
 *   阶段2: 标题突变为 找到你(白) -> 闪两下 -> 找到你(纯红)
 *   阶段3: 红色找到你 向左下蔓延, 间隔 0.1s -> 0.01s
 *          5 秒内铺满屏幕, spread 音效 3.5s 起音量急升, 5 秒戛然而止
 * ========================================================== */

(function () {
  "use strict";

  /* 两张背景：明亮（伪装） / 阴暗（真相） */
  var BG_BRIGHT = "assets/cover-bright.jpg";
  var BG_DARK = "assets/cover.jpg";

  var RED_IMG = "assets/found-you-red.png";
  var WHITE_IMG = "assets/found-you-white.png";
  var SFX_CLICK = "assets/click.mp3";    /* 用于：开始游戏闪烁 */
  var SFX_SPREAD = "assets/spread.mp3";  /* 用于：找到你复制蔓延 */
  /* 电流滋滋声：直接用 mp4 文件（浏览器可直接播放其中音频） */
  var SFX_ZAP = "assets/zap.mp4";

  /* 文字在原图(1920x1080)中的位置比例 */
  var TX = 0.4203, TY = 0.1315, TW = 0.4349, TH = 0.5444;

  var cover = document.getElementById("cover");
  var coverBg = document.getElementById("coverBg");
  var titleImg = document.getElementById("titleImg");
  var start1 = document.getElementById("start1");
  var start2 = document.getElementById("start2");
  var foundLayer = document.getElementById("foundLayer");
  var copyLayer = document.getElementById("copyLayer");
  var startHit = document.getElementById("startHit");

  /* 故障层 */
  var glitchRgb = document.getElementById("glitchRgb");
  var glitchR = document.getElementById("glitchR");
  var glitchC = document.getElementById("glitchC");
  var glitchSlices = document.getElementById("glitchSlices");
  var glitchFlash = document.getElementById("glitchFlash");

  /* ---------- 背景状态 ---------- */
  var currentBg = BG_BRIGHT;

  function setBackground(src) {
    currentBg = src;
    coverBg.style.backgroundImage = 'url("' + src + '")';
    [glitchR, glitchC].forEach(function (el) {
      if (el) el.style.backgroundImage = 'url("' + src + '")';
    });
  }

  /* 初始：明亮背景（伪装成普通上学模拟器） */
  setBackground(BG_BRIGHT);

  /* ---------- 音频 ---------- */
  AudioEngine.initBGM("assets/night-view.wav");

  var audioUnlocked = false;
  function unlockAudio() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    AudioEngine.unlockAndPlay();
  }

  /* 注意：BGM 的解锁与播放由加载页的「点击屏幕」触发，
   * 这里不再全局监听 pointerdown，避免加载页点击时提前响 BGM */

  /* ==========================================================
   *  由加载页触发：资源就绪后才开始封面逻辑
   * ========================================================== */
  var assetsReady = false;

  function bootCover() {
    if (assetsReady) return;
    assetsReady = true;

    console.log("[cover] 启动封面逻辑");

    /* 音效池 */
    try {
      AudioEngine.preloadAll({
        "assets/click.mp3": 6,
        "assets/spread.mp3": 8,
        "assets/zap.mp4": 4,
        "assets/bsod-sfx2.mp4": 2,
      });
    } catch (e) {}

    /* 启动故障循环 */
    startGlitchLoop();
  }

  window.onAssetsReady = function () {
    bootCover();
  };

  /* 兜底：轮询等待封面可见，一旦可见就启动 */
  var pollCount = 0;
  var pollTimer = setInterval(function () {
    pollCount++;
    var coverEl = document.getElementById("cover");
    /* 封面可见 或 加载页已消失 → 启动 */
    var coverVisible = coverEl && !coverEl.classList.contains("hidden");
    var loadingGone = !document.getElementById("loading") ||
                      document.getElementById("loading").style.display === "none";

    if (coverVisible || loadingGone) {
      clearInterval(pollTimer);
      if (!assetsReady) {
        console.log("[cover] 兜底启动（封面已显示）");
        bootCover();
      }
    }

    /* 最多等 30 秒 */
    if (pollCount > 300) clearInterval(pollTimer);
  }, 100);

  var started = false;

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, Math.max(0, ms)); });
  }
  function show(el) { if (el) el.classList.remove("hidden"); }
  function hide(el) { if (el) el.classList.add("hidden"); }

  /* ==========================================================
   *  点击热区：跟随当前显示的按钮位置
   *  start.png : left 50.78%  top 56.30%  w 39.22%  h 14.44%
   *  start2.png: left 75.94%  top 52.87%  w 21.82%  h 15.00%
   * ========================================================== */
  var HIT_START1 = { left: 50.78, top: 56.30, w: 39.22, h: 14.44 };
  var HIT_START2 = { left: 75.94, top: 52.87, w: 21.82, h: 15.00 };

  function setHitTo(rect) {
    if (!startHit) return;
    startHit.style.left = rect.left + "%";
    startHit.style.top = rect.top + "%";
    startHit.style.width = rect.w + "%";
    startHit.style.height = rect.h + "%";
  }

  /* 初始：start.png */
  setHitTo(HIT_START1);

  /* ==========================================================
   *  封面阶段：每 3~5 秒一次全屏故障
   * ========================================================== */
  var glitchTimer = null;
  var glitchActive = false;
  var glitchStopped = false;

  function rand(a, b) { return a + Math.random() * (b - a); }

  /* 触发一次故障
   * darkMode: true = 故障期间显示阴暗背景（封面阶段的"闪露真相"）
   *            false = 故障只做视觉扰动，不换背景
   */
  function fireGlitch(opts) {
    if (glitchActive || glitchStopped) return;
    glitchActive = true;

    var o = opts || {};
    var revealDark = o.revealDark === true;
    var heavy = o.forceHeavy === true ? true : Math.random() < 0.35;
    var dur = heavy ? rand(280, 460) : rand(110, 220);

    /* ---- 0) 故障瞬间切到阴暗背景（闪露真相） ---- */
    var bgBefore = currentBg;
    if (revealDark && currentBg !== BG_DARK) {
      setBackground(BG_DARK);
    }

    /* ---- 1) RGB 双色分离 ---- */
    if (glitchRgb && glitchR && glitchC) {
      var maxShift = heavy ? rand(10, 26) : rand(3, 9);
      glitchRgb.style.opacity = String(heavy ? 0.95 : 0.7);

      var start = performance.now();
      var raf = null;
      var animate = function (now) {
        var t = (now - start) / dur;
        if (t >= 1) return;
        var jitter = 1 - t * 0.7;
        var rx = (Math.random() * 2 - 1) * maxShift * jitter;
        var cx = (Math.random() * 2 - 1) * maxShift * jitter;
        var ry = (Math.random() * 2 - 1) * maxShift * 0.12;
        var cy = (Math.random() * 2 - 1) * maxShift * 0.12;
        glitchR.style.transform = "translate3d(" + rx.toFixed(2) + "px," + ry.toFixed(2) + "px,0)";
        glitchC.style.transform = "translate3d(" + cx.toFixed(2) + "px," + cy.toFixed(2) + "px,0)";
        raf = requestAnimationFrame(animate);
      };
      requestAnimationFrame(animate);

      setTimeout(function () {
        if (raf) cancelAnimationFrame(raf);
        glitchR.style.transform = "";
        glitchC.style.transform = "";
        glitchRgb.style.opacity = "0";
      }, dur);
    }

    /* ---- 2) 横向撕裂切片 ---- */
    if (glitchSlices) {
      glitchSlices.innerHTML = "";
      var total = heavy ? Math.floor(rand(5, 10)) : Math.floor(rand(2, 5));
      var h = window.innerHeight;
      var w = window.innerWidth;

      for (var i = 0; i < total; i++) {
        var sliceH = rand(h * 0.015, h * (heavy ? 0.14 : 0.07));
        var top = rand(0, h - sliceH);
        var dx = rand(-1, 1) * w * (heavy ? 0.12 : 0.05);
        var skew = rand(-2, 2);

        var s = document.createElement("div");
        s.className = "glitch-slice";
        s.style.top = top + "px";
        s.style.height = sliceH + "px";
        s.style.backgroundImage = 'url("' + currentBg + '")';
        s.style.backgroundSize = w + "px " + h + "px";
        s.style.backgroundPosition = (-dx) + "px " + (-top) + "px";
        s.style.transform = "translateX(" + dx + "px) skewX(" + skew + "deg)";
        s.style.filter = "saturate(2.2) contrast(1.6) brightness(" + rand(0.9, heavy ? 2 : 1.4).toFixed(2) + ")";
        s.style.mixBlendMode = Math.random() < 0.4 ? "screen" : "normal";
        s.style.opacity = String(rand(0.6, 1));
        glitchSlices.appendChild(s);
      }
    }

    /* ---- 3) 闪白 ---- */
    if (glitchFlash && heavy) {
      glitchFlash.style.transition = "none";
      glitchFlash.style.opacity = String(rand(0.35, 0.7));
      requestAnimationFrame(function () {
        glitchFlash.style.transition = "opacity .12s linear";
        glitchFlash.style.opacity = "0";
      });
    }

    /* ---- 4) 整屏抖动 ---- */
    if (cover) {
      cover.classList.remove("glitching");
      void cover.offsetWidth;
      cover.classList.add("glitching");
      setTimeout(function () { cover.classList.remove("glitching"); }, 480);
    }

    /* ---- 5) 电流滋滋声 ----
     * 音效改为提前 0.5 秒在 scheduleGlitch 里播放，
     * 这里不再播放 */
    void SFX_ZAP;

    /* ---- 复位 ---- */
    setTimeout(function () {
      if (glitchSlices) glitchSlices.innerHTML = "";
      /* 故障结束：恢复故障前的背景 */
      if (revealDark) {
        setBackground(bgBefore);
      }
      glitchActive = false;
    }, dur + 40);
  }

  /* 音效提前量：比视觉故障早 0.5 秒 */
  var SFX_LEAD_MS = 500;

  /* generation 标记：每次启动/停止都 +1，旧定时器回调发现标记不对就丢弃 */
  var glitchGen = 0;
  var glitchPendingTimers = [];

  function clearGlitchTimers() {
    glitchPendingTimers.forEach(function (t) { clearTimeout(t); });
    glitchPendingTimers = [];
  }

  /* 独立的故障音效播放（不依赖音效池，确保能响） */
  var zapEl = null;

  function playZap(volume) {
    try {
      /* 复用同一个 Audio 对象，重新从头播 */
      if (!zapEl) {
        zapEl = new Audio(SFX_ZAP);
        zapEl.preload = "auto";
      }
      zapEl.volume = volume != null ? volume : 0.5;
      try { zapEl.currentTime = 0; } catch (e) {}
      var pr = zapEl.play();
      if (pr && pr.catch) {
        pr.catch(function (e) {
          console.warn("[glitch] 故障音效播放失败:", e.message);
          /* 失败重试一次 */
          setTimeout(function () {
            try {
              zapEl.load();
              zapEl.play().catch(function () {});
            } catch (err) {}
          }, 50);
        });
      }
    } catch (e) {
      console.warn("[glitch] 故障音效异常:", e.message);
    }
  }

  /* 启动随机循环：每 3~5 秒一次（故障时闪露阴暗背景）
   * 音效比视觉提前 SFX_LEAD_MS 毫秒播放 */
  function scheduleGlitch() {
    if (glitchStopped) return;
    var gap = rand(3000, 5000);
    var myGen = glitchGen;

    var t1 = setTimeout(function () {
      /* 已停止或换代 → 直接丢弃，不放音效 */
      if (glitchStopped || myGen !== glitchGen) return;

      var heavyGuess = Math.random() < 0.35;

      /* 先放音效（用独立 Audio，确保能响） */
      if (SFX_ZAP) {
        playZap(heavyGuess ? 0.6 : 0.35);
      }

      /* 0.5 秒后再爆发视觉故障 */
      var t2 = setTimeout(function () {
        /* 再次校验：已停止或换代 → 不触发视觉 */
        if (glitchStopped || myGen !== glitchGen) return;
        fireGlitch({ revealDark: true, forceHeavy: heavyGuess });
        scheduleGlitch();
      }, SFX_LEAD_MS);

      glitchPendingTimers.push(t2);
    }, gap);

    glitchPendingTimers.push(t1);
  }

  var glitchLoopStarted = false;

  function startGlitchLoop() {
    if (glitchLoopStarted) return;
    glitchLoopStarted = true;
    glitchGen++;
    scheduleGlitch();
    console.log("[glitch] ✅ 封面故障循环已启动（每 3~5 秒）");
  }

  function stopGlitchLoop() {
    glitchStopped = true;
    glitchGen++;              /* 让所有在途定时器失效 */
    clearGlitchTimers();
    if (glitchTimer) { clearTimeout(glitchTimer); glitchTimer = null; }
    if (glitchSlices) glitchSlices.innerHTML = "";
    if (glitchRgb) glitchRgb.style.opacity = "0";
    if (cover) cover.classList.remove("glitching");
    console.log("[glitch] 封面故障循环停止");
  }

  /* 首次点击（解锁音频） */
  function onFirstInteract() {
    unlockAudio();
  }
  window.addEventListener("pointerdown", onFirstInteract, { passive: true });
  window.addEventListener("keydown", onFirstInteract);

  /* ==========================================================
   *  找到你 元素
   * ========================================================== */
  var foundEl = null;

  function createFoundEl(src) {
    var screenW = window.innerWidth;
    var screenH = window.innerHeight;
    var w = screenW * TW;
    var h = screenH * TH;

    var el = document.createElement("div");
    el.className = "found-item";
    el.style.width = w + "px";
    el.style.height = h + "px";
    el.style.left = (screenW * TX) + "px";
    el.style.top = (screenH * TY) + "px";

    var img = document.createElement("img");
    img.src = src;
    img.draggable = false;
    img.alt = "";
    img.style.position = "absolute";
    img.style.left = (-screenW * TX) + "px";
    img.style.top = (-screenH * TY) + "px";
    img.style.width = screenW + "px";
    img.style.height = screenH + "px";
    img.style.maxWidth = "none";

    el.appendChild(img);
    return el;
  }

  function showFound(src) {
    if (foundEl) foundEl.remove();
    foundEl = createFoundEl(src);
    foundLayer.appendChild(foundEl);
    return foundEl;
  }
  function hideFound() { if (foundEl) foundEl.classList.add("hidden"); }
  function showFoundAgain() { if (foundEl) foundEl.classList.remove("hidden"); }
  function removeFound() { if (foundEl) { foundEl.remove(); foundEl = null; } }

  /* ==========================================================
   *  阶段 1: 开始游戏交替闪烁, 0.5s -> 0.1s
   * ========================================================== */
  async function phase1Flicker() {
    var intervals = [500, 460, 420, 380, 340, 300, 270, 240, 210, 180, 160, 140, 125, 110, 100];

    console.log("[phase1] 闪烁次数 " + intervals.length);

    /* 第几次闪烁后发生切换（第 4 次，即 i === 3 时） */
    var SWITCH_AT = 3;
    var switched = false;

    for (var i = 0; i < intervals.length; i++) {
      if (i % 2 === 0) {
        hide(start1); show(start2);
        setHitTo(HIT_START2);      /* 热区跟随新按钮 */
      } else {
        show(start1); hide(start2);
        setHitTo(HIT_START1);      /* 热区跟随旧按钮 */
      }
      AudioEngine.playSFX(SFX_CLICK, { volume: 0.45 });

      /* 闪烁几次后：先用故障遮住切换，再换背景 + 换标题 */
      if (i === SWITCH_AT && !switched) {
        switched = true;
        console.log("[phase1] 触发过渡故障 → 背景变暗 + 标题变找到你");
        await phase1SwitchWithGlitch();
      }

      await sleep(intervals[i]);
    }

    hide(start1); show(start2);
    await sleep(150);
  }

  /* ==========================================================
   *  背景切换专用：先爆发一次故障，在故障最混乱的瞬间换背景
   * ========================================================== */
  async function phase1SwitchWithGlitch() {
    /* 临时放开故障锁，强制触发一次重故障 */
    var wasStopped = glitchStopped;
    glitchStopped = false;
    glitchActive = false;

    /* 先放电流音效，提前 0.5 秒（用独立 Audio，确保能响） */
    if (SFX_ZAP) {
      playZap(0.6);
    }

    /* 等 0.5 秒后再爆发视觉故障（和其他故障一致） */
    await sleep(SFX_LEAD_MS);

    /* 触发故障（revealDark=false → 故障结束不会还原背景） */
    fireGlitch({ revealDark: false, forceHeavy: true });

    /* 等到故障最剧烈的时候再换背景，掩盖突兀感 */
    await sleep(80);

    /* 故障的混乱中切换背景和标题 */
    setBackground(BG_DARK);
    hide(titleImg);
    showFound(WHITE_IMG);

    /* 恢复原本的故障锁状态 */
    glitchStopped = wasStopped;
  }

  /* ==========================================================
   *  阶段 2: 找到你(白) 闪两下 -> 找到你(红)
   *  （标题和背景已在阶段1切换完毕）
   * ========================================================== */
  async function phase2TitleChange() {
    hide(start1);
    hide(start2);
    startHit.style.display = "none";

    /* 确保显示白色 找到你（阶段1已切换，这里兜底） */
    if (!foundEl) {
      hide(titleImg);
      showFound(WHITE_IMG);
    }

    await sleep(650);

    /* 闪两下 */
    for (var i = 0; i < 2; i++) {
      hideFound();
      await sleep(140);
      showFoundAgain();
      await sleep(140);
    }

    /* 变成红色 找到你 */
    showFound(RED_IMG);
    await sleep(400);
  }

  /* ==========================================================
   *  阶段 3: 红色找到你 向左下蔓延
   * ========================================================== */
  async function phase3CopySpread() {
    var screenW = window.innerWidth;
    var screenH = window.innerHeight;

    var itemW = screenW * TW;
    var itemH = screenH * TH;

    /* 移除阶段2那个红色主图, 改用随机生成 */
    removeFound();

    /* ---------- 9 秒时间轴, 0.25s -> 0.02s ---------- */
    var TOTAL_MS = 9000;
    var START_GAP = 250;   /* 最慢 0.25 秒一个 */
    var END_GAP = 20;      /* 最快 0.02 秒一个 */

    /* ---------- 音量曲线 (按总时长比例) ---------- */
    function getVolumeAt(elapsedMs) {
      var p = elapsedMs / TOTAL_MS;
      if (p < 0.7) return 0.4;
      if (p > 0.95) return 0.85;
      var t = (p - 0.7) / (0.95 - 0.7);
      return 0.4 + t * 0.45;
    }

    /* ---------- 随机位置生成 ---------- */
    var shown = 0;
    var startTime = performance.now();

    console.log("[phase3] 全屏随机蔓延开始");

    while (true) {
      var elapsed = performance.now() - startTime;
      if (elapsed >= TOTAL_MS) break;

      /*
       * 加速曲线: 前段慢、后段陡然变快
       * progress^0.35 让速度增长更激进
       */
      var progress = elapsed / TOTAL_MS;
      var eased = Math.pow(progress, 0.35);
      var currentGap = START_GAP - (START_GAP - END_GAP) * eased;

      /*
       * 随机位置: 保证文字整体落在屏幕内
       * 范围 = [0, 屏宽 - 文字宽] (至少有一部分可见, 但主体在屏内)
       * 允许顶部/左侧略微贴边, 但不整体跑出去
       */
      var maxX = Math.max(0, screenW - itemW);
      var maxY = Math.max(0, screenH - itemH);

      /* 加一点轻微溢出(±8%), 让边缘看起来自然, 但不至于跑没 */
      var overshootX = itemW * 0.08;
      var overshootY = itemH * 0.08;
      var x = (Math.random() * (maxX + overshootX * 2)) - overshootX;
      var y = (Math.random() * (maxY + overshootY * 2)) - overshootY;

      /* 再夹一次, 确保至少有 80% 在屏内 */
      x = Math.max(-itemW * 0.2, Math.min(x, screenW - itemW * 0.8));
      y = Math.max(-itemH * 0.2, Math.min(y, screenH - itemH * 0.8));

      var el = createFoundEl(RED_IMG);
      el.style.left = x + "px";
      el.style.top = y + "px";
      el.style.opacity = "0.9";
      copyLayer.appendChild(el);
      shown++;

      AudioEngine.playSFX(SFX_SPREAD, { volume: getVolumeAt(elapsed) });

      await sleep(currentGap);
    }

    console.log("[phase3] 已生成 " + shown + " 个, 用时 " + Math.round(performance.now() - startTime) + " ms");

    /* ---------- 戛然而止 ---------- */
    var remain = TOTAL_MS - (performance.now() - startTime);
    if (remain > 0) await sleep(remain);

    AudioEngine.stopAll();
    copyLayer.innerHTML = "";
    console.log("[phase3] 戛然而止");
  }

  /* ==========================================================
   *  阶段 4: 瞬间全屏黑 + 强制静音
   * ========================================================== */
  function phase4Blackout() {
    var black = document.getElementById("blackout");
    if (!black) {
      black = document.createElement("div");
      black.id = "blackout";
      black.className = "blackout";
      document.body.appendChild(black);
    }

    /* 瞬间变黑 */
    black.style.display = "block";
    black.classList.add("on");

    /* 立即清空封面里的所有元素 */
    var cover = document.getElementById("cover");
    if (cover) cover.innerHTML = "";

    /* 🔇 强制全部静音 */
    AudioEngine.stopAll();

    console.log("[phase4] 全屏黑 + 强制静音");
  }

  /* ==========================================================
   *  阶段 5: 黑屏 3 秒后 -> 蓝屏 6 秒 -> 突然变黑
   * ========================================================== */
  var BLACK_HOLD_MS = 3000;   /* 黑屏持续时间 */
  var BSOD_DURATION = 6000;   /* 蓝屏持续时间 */
  var BSOD_SRC = "assets/bsod.webp";
  var SFX_BSOD = "assets/bsod-sfx2.mp4";  /* 蓝屏音效（9.5秒，比蓝屏长，不需要循环） */

  var bsodTimer = null;

  async function phase5BSOD() {
    var bsodAudio = null;

    /* 黑屏保持 3 秒（这段时间完全静音） */
    await sleep(BLACK_HOLD_MS);

    console.log("[phase5] 蓝屏出现");

    /* ---- 创建蓝屏层 ---- */
    var wrap = document.createElement("div");
    wrap.id = "bsodWrap";
    wrap.className = "bsod-wrap";

    var img = document.createElement("img");
    img.className = "bsod-img";
    img.src = BSOD_SRC;
    img.draggable = false;
    img.alt = "";
    wrap.appendChild(img);

    document.body.appendChild(wrap);

    /* ---- 画面出现 → 同步播放声音 ---- */
    AudioEngine.unmute();

    /* 蓝屏音效：用独立 Audio 对象直接播，绕开被 stopAll 清理过的池子 */
    if (SFX_BSOD) {
      try {
        var bsodAudioEl = new Audio(SFX_BSOD);
        bsodAudioEl.volume = 0.8;
        bsodAudioEl.preload = "auto";
        var pr = bsodAudioEl.play();
        if (pr && pr.catch) {
          pr.catch(function (e) {
            console.warn("[phase5] 蓝屏音效播放失败:", e.message);
            /* 重试一次 */
            setTimeout(function () {
              try {
                bsodAudioEl.load();
                bsodAudioEl.play().catch(function () {});
              } catch (err) {}
            }, 60);
          });
        }
        bsodAudio = bsodAudioEl;
        console.log("[phase5] 蓝屏音效开始播放");
      } catch (e) {
        console.warn("[phase5] 蓝屏音效异常:", e.message);
      }
    }

    /* ---- 持续 6 秒 ---- */
    await sleep(BSOD_DURATION);

    console.log("[phase5] 蓝屏结束 → 突然变黑");

    /* ---- 画面消失 → 声音立即停 ---- */
    if (bsodAudio) {
      try { bsodAudio.pause(); bsodAudio.currentTime = 0; } catch (e) {}
    }
    AudioEngine.stopAll();

    /* ---- 突然变黑：直接移除蓝屏层 ---- */
    if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);

    /* 确保黑场还在 */
    var black = document.getElementById("blackout");
    if (black) {
      black.style.display = "block";
      black.classList.add("on");
    }

    console.log("[phase5] 进入黑屏，等待剧情");
  }

  /* ==========================================================
   *  主流程（流水线式：从任意阶段开始，一直跑到结束）
   * ========================================================== */
  var runId = 0;

  /* 阶段顺序表（foundRed 与 foundWhite 是同一阶段，保留别名） */
  var STAGES = ["flicker", "foundWhite", "spread", "blackout", "bsod"];

  var STAGE_ALIAS = {
    "foundRed": "foundWhite",   /* 别名：跳到红色也走同一段 */
  };

  /**
   * 运行流程
   * @param {string} fromStage 从哪个阶段开始（默认 flicker = 从头）
   */
  async function runPipeline(fromStage) {
    var myId = ++runId;

    /* 处理别名 */
    var stageName = STAGE_ALIAS[fromStage] || fromStage || "flicker";
    var startIdx = STAGES.indexOf(stageName);
    if (startIdx < 0) startIdx = 0;

    console.log("[pipeline] 从阶段 " + STAGES[startIdx] + " 开始");

    /* 准备：停掉封面故障、停 BGM */
    stopGlitchLoop();
    unlockAudio();
    AudioEngine.pauseBGM();
    started = true;
    startHit.style.display = "none";

    for (var i = startIdx; i < STAGES.length; i++) {
      if (myId !== runId) {
        console.log("[pipeline] 被中断");
        return;
      }

      var stage = STAGES[i];
      console.log("[pipeline] 执行阶段: " + stage);

      switch (stage) {
        case "flicker":
          await phase1Flicker();
          break;

        case "foundWhite":
          await phase2TitleChange();
          break;

        case "spread":
          await phase3CopySpread();
          break;

        case "blackout":
          /* 只负责变黑；3 秒等待由 phase5BSOD 内部处理 */
          phase4Blackout();
          break;

        case "bsod":
          await phase5BSOD();
          break;
      }
    }

    if (myId === runId) {
      console.log("[pipeline] 流程全部完成");
    }
  }

  /* ==========================================================
   *  旧入口保留：点击「开始游戏」
   * ========================================================== */
  async function startCutscene() {
    if (started) return;
    runPipeline("flicker");
  }

  /* 中断检查 */
  function checkAbort(myRunId) {
    return myRunId !== runId;
  }

  /* 强制中断所有进行中的流程 */
  function abortAll() {
    runId++;
    runId++; /* 双保险 */
    AudioEngine.stopAll();
    AudioEngine.pauseBGM();

    var bsod = document.getElementById("bsodWrap");
    if (bsod && bsod.parentNode) bsod.parentNode.removeChild(bsod);
    if (copyLayer) copyLayer.innerHTML = "";
    removeFound();
    if (glitchSlices) glitchSlices.innerHTML = "";
    if (glitchRgb) glitchRgb.style.opacity = "0";

    hide(start1);
    hide(start2);
    hide(titleImg);

    /* 重置封面初始状态 */
    var black = document.getElementById("blackout");
    if (black) { black.classList.remove("on"); black.style.display = "none"; }

    started = false;
  }

  /* ==========================================================
   *  开发者接口（供 devtools.js 调用）
   * ========================================================== */
  window.DevHooks = {
    /* 手动触发一次故障 */
    fireGlitch: function () {
      fireGlitch({ revealDark: true });
    },

    /**
     * 从指定阶段开始跑完整流程（一直跑到蓝屏结束）
     * phase: flicker | foundWhite | foundRed | spread | blackout | bsod
     */
    jumpToPhase: function (phase) {
      console.log("[dev] 跳转到阶段:", phase);

      /* 先彻底重置 */
      abortAll();

      /* 确保封面可见 */
      var coverEl = document.getElementById("cover");
      if (coverEl) coverEl.classList.remove("hidden");
      var loadingEl = document.getElementById("loading");
      if (loadingEl) loadingEl.style.display = "none";
      var fadeEl = document.getElementById("sceneFade");
      if (fadeEl) { fadeEl.classList.remove("on"); fadeEl.style.display = "none"; }

      /* 根据阶段准备视觉状态 */
      switch (phase) {
        case "flicker":
          /* 从头开始：明亮背景 + 标题 + 开始按钮 */
          setBackground(BG_BRIGHT);
          show(titleImg);
          show(start1);
          hide(start2);
          setHitTo(HIT_START1);
          break;

        case "foundWhite":
        case "foundRed":
        case "spread":
          /* 中段：阴暗背景 + 隐藏标题和按钮 */
          setBackground(BG_DARK);
          hide(titleImg);
          hide(start1);
          hide(start2);
          break;

        case "blackout":
        case "bsod":
          /* 后段：什么都不显示 */
          hide(titleImg);
          hide(start1);
          hide(start2);
          break;
      }

      /* 启动流水线 */
      runPipeline(phase);
    },

    /* 是否有流程在跑 */
    isRunning: function () { return started; },
  };

  startHit.addEventListener("click", startCutscene);

  document.addEventListener("gesturestart", function (e) { e.preventDefault(); }, { passive: false });
})();
