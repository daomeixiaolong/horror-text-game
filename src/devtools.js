/* ==========================================================
 * devtools.js —— 开发者模式面板
 * 触发方式：右上角隐形区域 3 秒内连点 3 次
 * ========================================================== */

(function (global) {
  "use strict";

  /* ==========================================================
   *  面板配置：后续加功能只需要往这里加条目
   * ========================================================== */
  var ACTIONS = [
    {
      group: "页面",
      items: [
        { id: "reload", label: "重新加载页面", fn: function () { location.reload(); } },
        { id: "loading", label: "回到加载页", fn: function () { location.href = location.pathname + "?v=" + Date.now(); } },
      ],
    },
    {
      group: "封面阶段",
      items: [
        { id: "to-cover", label: "跳到封面", fn: function () { jumpToCover(); } },
        { id: "glitch", label: "手动触发一次故障", fn: function () { if (global.DevHooks?.fireGlitch) global.DevHooks.fireGlitch(); } },
      ],
    },
    {
      group: "过场动画",
      items: [
        { id: "phase1", label: "跳到：开始游戏闪烁", fn: function () { jumpToPhase("flicker"); } },
        { id: "phase2", label: "跳到：找到你（白）", fn: function () { jumpToPhase("foundWhite"); } },
        { id: "phase3", label: "跳到：找到你（红）蔓延", fn: function () { jumpToPhase("spread"); } },
        { id: "phase4", label: "跳到：全屏黑", fn: function () { jumpToPhase("blackout"); } },
        { id: "phase5", label: "跳到：蓝屏", fn: function () { jumpToPhase("bsod"); } },
      ],
    },
    {
      group: "调试工具",
      items: [
        { id: "hitbox", label: "显示/隐藏点击热区", toggle: true, fn: function (on) { toggleHitbox(on); } },
        { id: "fps", label: "显示 FPS", toggle: true, fn: function (on) { toggleFPS(on); } },
      ],
    },
  ];

  /* ==========================================================
   *  跳转实现
   *  这些函数需要在 cover.js 里暴露对应的接口
   * ========================================================== */
  function jumpToCover() {
    /* 隐藏加载页，直接显示封面 */
    var loading = document.getElementById("loading");
    var cover = document.getElementById("cover");
    var fade = document.getElementById("sceneFade");

    if (loading) loading.style.display = "none";
    if (cover) cover.classList.remove("hidden");
    if (fade) { fade.classList.remove("on"); fade.style.display = "none"; }

    /* 通知封面启动 */
    if (typeof global.onAssetsReady === "function") {
      global.onAssetsReady({});
    }

    /* 解锁音频 */
    if (global.AudioEngine) {
      global.AudioEngine.unlockAndPlay();
    }
  }

  function jumpToPhase(phase) {
    /* 确保在封面 */
    jumpToCover();

    /* 调用 cover.js 暴露的跳转接口 */
    if (global.DevHooks && typeof global.DevHooks.jumpToPhase === "function") {
      global.DevHooks.jumpToPhase(phase);
    } else {
      console.warn("[dev] DevHooks.jumpToPhase 未就绪");
    }
  }

  /* ==========================================================
   *  工具：点击热区高亮
   * ========================================================== */
  var hitboxOn = false;
  var hitboxStyle = null;

  function toggleHitbox(on) {
    hitboxOn = on;

    if (on) {
      if (!hitboxStyle) {
        hitboxStyle = document.createElement("style");
        hitboxStyle.id = "dev-hitbox-style";
        hitboxStyle.textContent = `
          .hit-area {
            background: rgba(255, 0, 0, 0.28) !important;
            border: 2px dashed #ff3355 !important;
          }
          .loading-enter {
            background: rgba(0, 255, 100, 0.2) !important;
            outline: 2px dashed #00ff66 !important;
          }
        `;
        document.head.appendChild(hitboxStyle);
      }
    } else {
      if (hitboxStyle) {
        hitboxStyle.remove();
        hitboxStyle = null;
      }
    }
  }

  /* ==========================================================
   *  工具：FPS 显示
   * ========================================================== */
  var fpsOn = false;
  var fpsEl = null;
  var fpsRaf = null;

  function toggleFPS(on) {
    fpsOn = on;

    if (on) {
      if (!fpsEl) {
        fpsEl = document.createElement("div");
        fpsEl.id = "dev-fps";
        fpsEl.style.cssText =
          "position:fixed;left:8px;top:8px;z-index:99999;" +
          "background:rgba(0,0,0,.75);color:#0f0;font:12px monospace;" +
          "padding:4px 8px;border-radius:4px;pointer-events:none;";
        document.body.appendChild(fpsEl);
      }
      var last = performance.now();
      var frames = 0;

      function loop(now) {
        if (!fpsOn) { fpsRaf = null; return; }
        frames++;
        if (now - last >= 500) {
          var fps = Math.round(frames * 1000 / (now - last));
          if (fpsEl) fpsEl.textContent = fps + " FPS";
          frames = 0;
          last = now;
        }
        fpsRaf = requestAnimationFrame(loop);
      }
      if (fpsRaf) cancelAnimationFrame(fpsRaf);
      fpsRaf = requestAnimationFrame(loop);
    } else {
      if (fpsRaf) { cancelAnimationFrame(fpsRaf); fpsRaf = null; }
      if (fpsEl) { fpsEl.remove(); fpsEl = null; }
    }
  }

  /* ==========================================================
   *  UI：隐形触发区 + 面板
   * ========================================================== */
  var triggerEl = null;
  var panelEl = null;
  var tapCount = 0;
  var tapTimer = null;
  var panelOpen = false;

  function createTrigger() {
    triggerEl = document.createElement("div");
    triggerEl.id = "devTrigger";
    triggerEl.style.cssText =
      "position:fixed;right:0;top:0;width:72px;height:72px;" +
      "z-index:99990;background:transparent;cursor:default;" +
      "-webkit-tap-highlight-color:transparent;";
    document.body.appendChild(triggerEl);

    triggerEl.addEventListener("click", function () {
      tapCount++;
      if (tapTimer) clearTimeout(tapTimer);

      if (tapCount >= 3) {
        tapCount = 0;
        openPanel();
        return;
      }

      /* 3 秒内没继续点就重置 */
      tapTimer = setTimeout(function () {
        tapCount = 0;
      }, 3000);
    });
  }

  function createPanel() {
    panelEl = document.createElement("div");
    panelEl.id = "devPanel";
    panelEl.style.cssText =
      "position:fixed;right:12px;top:12px;width:280px;max-height:88vh;" +
      "overflow-y:auto;z-index:99995;display:none;" +
      "background:rgba(12,12,16,.96);color:#e8e8e8;" +
      "border:1px solid rgba(0,255,120,.35);border-radius:8px;" +
      "font:12px/1.5 -apple-system,'Segoe UI',sans-serif;" +
      "box-shadow:0 8px 40px rgba(0,0,0,.8);" +
      "backdrop-filter:blur(8px);";

    /* 标题栏 */
    var header = document.createElement("div");
    header.style.cssText =
      "display:flex;align-items:center;justify-content:space-between;" +
      "padding:10px 12px;border-bottom:1px solid rgba(0,255,120,.2);" +
      "background:rgba(0,255,120,.06);";

    var title = document.createElement("span");
    title.textContent = "🔧 开发者模式";
    title.style.cssText = "font-weight:700;color:#3f6;letter-spacing:.05em;";
    header.appendChild(title);

    var closeBtn = document.createElement("span");
    closeBtn.textContent = "✕";
    closeBtn.style.cssText = "cursor:pointer;padding:0 4px;opacity:.7;font-size:14px;";
    closeBtn.onclick = closePanel;
    header.appendChild(closeBtn);

    panelEl.appendChild(header);

    /* 内容区 */
    var body = document.createElement("div");
    body.style.cssText = "padding:8px;";

    ACTIONS.forEach(function (group) {
      var groupTitle = document.createElement("div");
      groupTitle.textContent = group.group;
      groupTitle.style.cssText =
        "padding:8px 6px 4px;font-size:11px;color:#0f8;" +
        "letter-spacing:.1em;opacity:.85;";
      body.appendChild(groupTitle);

      group.items.forEach(function (item) {
        var row = document.createElement("div");
        row.style.cssText =
          "display:flex;align-items:center;justify-content:space-between;" +
          "padding:7px 8px;margin:2px 0;border-radius:5px;" +
          "background:rgba(255,255,255,.04);cursor:pointer;" +
          "transition:background .12s;";

        row.onmouseenter = function () { row.style.background = "rgba(0,255,120,.14)"; };
        row.onmouseleave = function () { row.style.background = "rgba(255,255,255,.04)"; };

        var label = document.createElement("span");
        label.textContent = item.label;
        row.appendChild(label);

        if (item.toggle) {
          /* 开关样式 */
          var sw = document.createElement("span");
          sw.textContent = "OFF";
          sw.style.cssText =
            "font-size:10px;padding:2px 7px;border-radius:10px;" +
            "background:rgba(255,255,255,.12);color:#999;";
          row.appendChild(sw);

          row.onclick = function () {
            var on = sw.textContent === "OFF";
            sw.textContent = on ? "ON" : "OFF";
            sw.style.background = on ? "rgba(0,255,120,.3)" : "rgba(255,255,255,.12)";
            sw.style.color = on ? "#3f6" : "#999";
            item.fn(on);
          };
        } else {
          row.onclick = function () {
            item.fn();
            /* 跳转类操作后自动关闭面板 */
            if (item.id !== "glitch" && item.id !== "hitbox" && item.id !== "fps") {
              closePanel();
            }
          };
        }

        body.appendChild(row);
      });
    });

    /* 底部信息 */
    var footer = document.createElement("div");
    footer.style.cssText =
      "padding:8px 10px;margin-top:6px;font-size:10px;color:#666;" +
      "border-top:1px solid rgba(255,255,255,.08);";
    footer.textContent = "右上角连点3次可再次打开";
    body.appendChild(footer);

    panelEl.appendChild(body);
    document.body.appendChild(panelEl);
  }

  function openPanel() {
    if (!panelEl) createPanel();
    panelEl.style.display = "block";
    panelOpen = true;
    console.log("[dev] 开发者面板已打开");
  }

  function closePanel() {
    if (panelEl) panelEl.style.display = "none";
    panelOpen = false;
  }

  /* ==========================================================
   *  初始化
   * ========================================================== */
  function init() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", createTrigger);
    } else {
      createTrigger();
    }
  }

  global.DevTools = { open: openPanel, close: closePanel };
  init();
})(window);
