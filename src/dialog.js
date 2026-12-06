/* ==========================================================
 * dialog.js —— 剧情对话系统
 *
 * 用法：
 *   await say("tiaotiao", "angery", "哼！你怎么才来。");
 *   await say("tong", "normal", ["嗯。", "你也是。"]);
 *
 * 参数：
 *   charId  - 角色 ID（tiaotiao / tong）
 *   face    - 表情（normal / smile / cry / angery / confused / angeryAndShock ...）
 *   text    - 台词，字符串或数组
 *
 * 立绘：assets/characters/{charId}_{face}.png
 * ========================================================== */

(function (global) {
  "use strict";

  /* ---------- 角色显示名 ---------- */
  var CHAR_NAMES = {
    tiaotiao: "跳跳",
    tong: "桐",
  };

  var CHAR_DIR = "assets/characters/";

  /* ---------- 立绘内容区（原图 1920x1080 中的实际人物区域）
   * 跳跳：x=0~641 (642px), y=383~1079 (697px)
   * 如果其他角色位置不同，可以在这里按角色配置
   * ---------- */
  var CHARA_CONTENT = {
    default: { x: 0, y: 383, w: 642, h: 697 },
    /* 桐（男生）暂用同样配置，素材到位后按需调整 */
    tong: { x: 0, y: 383, w: 642, h: 697 },
  };

  var CANVAS_W = 1920;
  var CANVAS_H = 1080;

  /* ---------- DOM ---------- */
  var els = null;

  function init() {
    if (els) return;
    els = {
      layer: document.getElementById("dialogLayer"),
      bgWrap: document.getElementById("dialogBgWrap"),
      bg: document.getElementById("dialogBg"),
      charaWrap: document.getElementById("dialogCharaWrap"),
      chara: document.getElementById("dialogChara"),
      nameTag: document.getElementById("dialogNameTag"),
      name: document.getElementById("dialogName"),
      text: document.getElementById("dialogText"),
      next: document.getElementById("dialogNext"),
    };
  }

  /* ==========================================================
   *  打字机效果
   * ========================================================== */
  var typingTimer = null;
  var isTyping = false;
  var skipTyping = false;
  var TYPE_SPEED = 38;

  function typeText(text, done) {
    init();
    if (!els.text) { if (done) done(); return; }

    els.text.textContent = "";
    isTyping = true;
    skipTyping = false;

    var chars = Array.from(text);
    var i = 0;

    function step() {
      if (skipTyping) {
        els.text.textContent = text;
        isTyping = false;
        typingTimer = null;
        if (done) done();
        return;
      }

      if (i >= chars.length) {
        isTyping = false;
        typingTimer = null;
        if (done) done();
        return;
      }

      els.text.textContent += chars[i];
      var ch = chars[i];
      i++;

      var delay = TYPE_SPEED;
      if ("。！？…".indexOf(ch) >= 0) delay = TYPE_SPEED * 5;
      else if ("，、；：".indexOf(ch) >= 0) delay = TYPE_SPEED * 2.5;

      typingTimer = setTimeout(step, delay);
    }
    step();
  }

  function skipCurrentTyping() {
    if (isTyping) { skipTyping = true; return true; }
    return false;
  }

  /* ==========================================================
   *  对话框显示
   * ========================================================== */
  function showBox() {
    init();
    if (els.layer) {
      els.layer.classList.remove("hidden");
      els.layer.style.display = "block";
    }
  }

  function hideBox() {
    init();
    if (els.layer) els.layer.style.display = "none";
  }

  /* ==========================================================
   *  设置立绘
   *  立绘脚底落在对话框内部，头部露出在上方
   * ========================================================== */
  function setChara(charId, face) {
    init();
    if (!els.charaWrap || !els.chara) return;

    var file = CHAR_DIR + charId + "_" + face + ".png";

    var screenW = window.innerWidth;
    var screenH = window.innerHeight;

    var C = CHARA_CONTENT[charId] || CHARA_CONTENT.default;

    /* 对话框尺寸（与 setupBg 一致：铺满屏幕宽度，贴屏幕底部） */
    var boxW = screenW;
    var boxH = 326 * (boxW / 1702);
    var containerLeft = 0;
    var bottomGap = 0;

    /* 立绘大小：再放大一点 */
    var scale = ((boxH * 0.95) / C.h) * 1.45;

    var cw = C.w * scale;
    var ch = C.h * scale;

    /* 位置：对话框内部左侧，下缘贴着对话框下边并往下沉一点 */
    els.charaWrap.style.width = cw + "px";
    els.charaWrap.style.height = ch + "px";
    els.charaWrap.style.left = (containerLeft + boxW * 0.008) + "px";
    /* 底部比对话框下边缘再往下 3%，让立绘稍作下沉 */
    els.charaWrap.style.bottom = (bottomGap - boxH * 0.03) + "px";

    /* 内部图片 */
    els.chara.src = file;
    els.chara.style.width = (CANVAS_W * scale) + "px";
    els.chara.style.height = (CANVAS_H * scale) + "px";
    els.chara.style.left = (-C.x * scale) + "px";
    els.chara.style.top = (-C.y * scale) + "px";

    els.charaWrap.style.display = "block";

    els.chara.onerror = function () {
      els.charaWrap.style.display = "none";
    };
    els.chara.onload = function () {
      els.charaWrap.style.display = "block";
    };
  }

  /* ==========================================================
   *  设置对话框底图（精确裁切到可见区域）
   *  原图可见区域：x=109~1810 (1702px), y=754~1079 (326px)
   * ========================================================== */
  function setupBg() {
    init();
    if (!els.bgWrap || !els.bg) return;

    var screenW = window.innerWidth;
    var screenH = window.innerHeight;

    var BX = 109, BY = 754, BW = 1702, BH = 326;

    /* 对话框容器：铺满屏幕宽度，下缘贴屏幕下缘 */
    var containerW = screenW;
    var containerLeft = 0;

    /* 缩放到容器宽度 */
    var scale = containerW / BW;
    var containerH = BH * scale;

    /* 下缘贴屏幕底部，不留边距 */
    var bottomGap = 0;

    els.bgWrap.style.left = containerLeft + "px";
    els.bgWrap.style.width = containerW + "px";
    els.bgWrap.style.height = containerH + "px";
    els.bgWrap.style.bottom = bottomGap + "px";
    els.bgWrap.style.right = "auto";

    /* 内部图片偏移 */
    els.bg.style.width = (CANVAS_W * scale) + "px";
    els.bg.style.height = (CANVAS_H * scale) + "px";
    els.bg.style.left = (-BX * scale) + "px";
    els.bg.style.top = (-BY * scale) + "px";

    /* 名字：对话框内，顶部区域（对话框从 screenH - containerH 开始） */
    var boxTopY = screenH - containerH;

    if (els.nameTag) {
      els.nameTag.style.left = (containerLeft + containerW * 0.30) + "px";
      /* 名字往上移：从 0.14 → 0.06 */
      els.nameTag.style.top = (boxTopY + containerH * 0.06) + "px";
      els.nameTag.style.bottom = "auto";
    }

    /* 文字区：名字下方，顶部对齐，最多 4 行 */
    if (els.text) {
      var textLeft = containerLeft + containerW * 0.30;
      var textWidth = screenW - textLeft - containerW * 0.06;

      els.text.style.left = textLeft + "px";
      els.text.style.width = textWidth + "px";
      els.text.style.right = "auto";

      /* 顶部对齐，文字在名字下方留出间距 */
      var textTopY = boxTopY + containerH * 0.34;
      els.text.style.top = textTopY + "px";
      els.text.style.bottom = "auto";

      var maxLines = 4;
      var lineH = 1.55;
      var availH = containerH * 0.56;

      var fontSizePx = Math.min(
        Math.floor(availH / (maxLines * lineH)),
        Math.floor(screenW * 0.028)
      );
      fontSizePx = Math.max(16, fontSizePx);

      els.text.style.fontSize = fontSizePx + "px";
      els.text.style.lineHeight = lineH;
      els.text.style.maxHeight = (fontSizePx * lineH * maxLines) + "px";
      els.text.style.overflow = "hidden";
      els.text.style.display = "-webkit-box";
      els.text.style.webkitLineClamp = String(maxLines);
      els.text.style.webkitBoxOrient = "vertical";
      els.text.style.justifyContent = "flex-start";
    }

    /* 继续箭头 */
    if (els.next) {
      els.next.style.right = (screenW - containerLeft - containerW * 0.94) + "px";
      els.next.style.bottom = (bottomGap + containerH * 0.08) + "px";
    }
  }

  /* ==========================================================
   *  设置名字
   * ========================================================== */
  function setName(charId) {
    init();
    if (!els.name) return;
    els.name.textContent = CHAR_NAMES[charId] || charId;
  }

  /* ==========================================================
   *  等待点击
   * ========================================================== */
  function waitForClick() {
    init();
    return new Promise(function (resolve) {
      var done = false;

      function onClick(e) {
        if (done) return;
        if (skipCurrentTyping()) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        done = true;
        els.layer.removeEventListener("click", onClick);
        document.removeEventListener("click", onClick, true);
        resolve();
      }

      els.layer.addEventListener("click", onClick);
      document.addEventListener("click", onClick, true);
    });
  }

  /* ==========================================================
   *  核心：say(角色, 表情, 台词)
   * ========================================================== */
  async function say(charId, face, text) {
    init();
    showBox();
    setupBg();
    setChara(charId, face);
    setName(charId);

    var lines = Array.isArray(text) ? text : [text];

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];

      await new Promise(function (resolve) {
        typeText(line, resolve);
      });

      /* 显示继续箭头 */
      if (els.next) {
        els.next.style.opacity = "0";
        setTimeout(function () {
          if (els.next) els.next.style.opacity = "0.75";
        }, 350);
      }

      await waitForClick();
    }
  }

  /* ==========================================================
   *  清空对话
   * ========================================================== */
  function clearDialog() {
    init();
    hideBox();
    if (els.chara) { els.chara.src = ""; }
    if (els.charaWrap) els.charaWrap.style.display = "none";
    if (els.text) els.text.textContent = "";
    if (els.name) els.name.textContent = "";
  }

  /* ==========================================================
   *  创建 DOM
   * ========================================================== */
  function createDOM() {
    if (document.getElementById("dialogLayer")) return;

    var layer = document.createElement("div");
    layer.id = "dialogLayer";
    layer.className = "dialog-layer hidden";

    var html =
      '<div class="dialog-chara-wrap" id="dialogCharaWrap"><img id="dialogChara" src="" alt="" draggable="false"></div>' +
      '<div class="dialog-bg-wrap" id="dialogBgWrap"><img id="dialogBg" src="assets/dialog-box.png" alt="" draggable="false"></div>' +
      '<div class="dialog-name-tag" id="dialogNameTag"><span id="dialogName"></span></div>' +
      '<div class="dialog-text" id="dialogText"></div>' +
      '<div class="dialog-next" id="dialogNext">▼</div>';

    layer.innerHTML = html;
    document.body.appendChild(layer);
  }

  /* ==========================================================
   *  初始化
   * ========================================================== */
  function boot() {
    createDOM();
    init();
    setupBg();
    window.addEventListener("resize", function () {
      if (els && els.layer && els.layer.style.display === "block") {
        setupBg();
      }
    });
    console.log("[dialog] 对话系统已就绪");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  global.Dialogue = { say: say, clear: clearDialog, CHAR_NAMES: CHAR_NAMES };
  global.say = say;
})(window);
