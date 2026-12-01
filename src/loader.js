/* ==========================================================
 * loader.js —— 真实进度加载器 + 加载页动画
 *
 * 素材说明（都放在 D:\小龙的个人文件\跳跳\game\assets）：
 *   material1.png  跳跳奔跑（透明底）
 *   material2.png  两人并肩（正常表情，含进度条）
 *   material3.png  进度条 + 男生站立（透明底）
 *   material4.png  两人并肩（眨眼 + 爱心，含进度条）
 * ========================================================== */

(function (global) {
  "use strict";

  /* ---------- 资源清单 ---------- */
  var ASSETS = [
    /* 音频 */
    { url: "assets/night-view.wav", type: "audio" },
    { url: "assets/click.mp3", type: "audio" },
    { url: "assets/spread.mp3", type: "audio" },
    { url: "assets/zap.mp4", type: "audio" },
    { url: "assets/bsod-sfx2.mp4", type: "audio" },
    { url: "assets/tv-static.mp3", type: "audio" },

    /* 图片 */
    { url: "assets/cover-bright.jpg", type: "image" },
    { url: "assets/cover.jpg", type: "image" },
    { url: "assets/bsod.webp", type: "image" },
    { url: "assets/title.png", type: "image" },
    { url: "assets/start.png", type: "image" },
    { url: "assets/start2.png", type: "image" },
    { url: "assets/found-you-white.png", type: "image" },
    { url: "assets/found-you-red.png", type: "image" },
    { url: "assets/material1.png", type: "image" },
    { url: "assets/jumpjump-run.png", type: "image" },
    { url: "assets/material2.png", type: "image" },
    { url: "assets/material3.png", type: "image" },
    { url: "assets/material4.png", type: "image" },
  ];

  var loadedAssets = {};
  var totalBytes = 0;
  var fileSizes = {};

  /* ==========================================================
   *  UI 元素
   * ========================================================== */
  var els = {};

  function cacheEls() {
    els.loading = document.getElementById("loading");
    els.scene = document.getElementById("loadScene");
    els.chara = document.getElementById("loadChara");
    els.text = document.getElementById("loadingText");
    els.enter = document.getElementById("loadingEnter");
    els.cover = document.getElementById("cover");
    els.fade = document.getElementById("sceneFade");
  }

  /* ==========================================================
   *  跳跳的移动范围（按 material3.png 的进度条位置）
   *  material3 内容区 x=198~1746，进度条横线：
   *    左端 x ≈ 198/1920 = 10.3%
   *    男生位置 x ≈ 1560/1920 = 81.25%
   *  跳跳从进度条左端跑到男生左侧（不重叠）
   * ========================================================== */
  var TRACK_LEFT = 0.11;     /* 进度条左端（留一点余量） */
  var TRACK_RIGHT = 0.70;    /* 跳跳终点：男生左侧 */

  /* 更新进度 UI */
  function updateProgressUI(pct) {
    var p = Math.max(0, Math.min(1, pct));
    var pctNum = Math.round(p * 100);

    if (els.chara && els.scene) {
      var stageW = els.scene.offsetWidth || window.innerWidth;
      var charaW = els.chara.offsetWidth || 100;

      /* 起点：进度条左端 */
      var startX = stageW * TRACK_LEFT;
      /* 终点：让跳跳停在男生左侧，不重叠 */
      var endX = stageW * TRACK_RIGHT - charaW;
      var curX = startX + (endX - startX) * p;

      els.chara.style.transform = "translateX(" + curX.toFixed(1) + "px)";
    }

    if (els.text) els.text.textContent = "加载中 " + pctNum + "%";
  }

  /* 加载完成：material3 → material2(0.4s) → material4(停住) */
  function playCompleteSequence() {
    if (els.text) els.text.textContent = "加载完成";

    /* 隐藏跳跳（已到终点） */
    if (els.chara) els.chara.style.opacity = "0";

    /* 100%：先显示 material2（两人并肩） */
    setTimeout(function () {
      if (els.scene) els.scene.src = "assets/material2.png";
    }, 120);

    /* 0.4 秒后：切到 material4（眨眼 + 爱心） */
    setTimeout(function () {
      if (els.scene) els.scene.src = "assets/material4.png";
    }, 120 + 400);

    /* 再等一会显示"点击屏幕"提示 */
    setTimeout(function () {
      if (els.enter) els.enter.classList.remove("hidden");
      if (els.loading) els.loading.classList.add("ready");
    }, 120 + 400 + 300);
  }

  /* ==========================================================
   *  进入游戏（淡入淡出转场）
   * ========================================================== */
  var entered = false;

  function enterGame() {
    if (entered) return;
    entered = true;

    /* 解锁音频 */
    if (global.AudioEngine) {
      global.AudioEngine.unlockAndPlay();
    }

    /* 转场：淡出到黑 */
    if (els.fade) {
      els.fade.classList.add("on");
    }

    setTimeout(function () {
      /* 隐藏加载页，显示封面 */
      if (els.loading) {
        els.loading.style.display = "none";
        els.loading.classList.remove("ready");
      }
      if (els.cover) els.cover.classList.remove("hidden");

      /* 通知封面模块开始 */
      if (typeof global.onAssetsReady === "function") {
        global.onAssetsReady(loadedAssets);
      }

      /* 淡入 */
      setTimeout(function () {
        if (els.fade) {
          els.fade.classList.remove("on");
          /* 保险：彻底移除遮罩，防止挡住画面 */
          setTimeout(function () {
            els.fade.style.display = "none";
          }, 900);
        }
      }, 120);
    }, 800);
  }

  /* ==========================================================
   *  下载（真实进度）
   * ========================================================== */
  function fetchWithProgress(url, onChunk) {
    return fetch(url, { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      var len = res.headers.get("Content-Length");
      var total = len ? parseInt(len, 10) : 0;

      if (!res.body || !res.body.getReader) {
        return res.blob().then(function (blob) {
          onChunk(blob.size, blob.size);
          return blob;
        });
      }

      var reader = res.body.getReader();
      var chunks = [];
      var loaded = 0;

      function pump() {
        return reader.read().then(function (r) {
          if (r.done) {
            onChunk(loaded, total || loaded);
            return new Blob(chunks);
          }
          chunks.push(r.value);
          loaded += r.value.length;
          onChunk(loaded, total || 0);
          return pump();
        });
      }
      return pump();
    });
  }

  function loadAll(onProgress) {
    /* 第一步：HEAD 探测所有文件大小 */
    var heads = ASSETS.map(function (a) {
      return fetch(a.url, { method: "HEAD", cache: "no-store" })
        .then(function (r) {
          var len = r.headers.get("Content-Length");
          if (!len) return null;
          fileSizes[a.url] = parseInt(len, 10);
          totalBytes += fileSizes[a.url];
          return fileSizes[a.url];
        })
        .catch(function () { return null; });
    });

    return Promise.all(heads).then(function () {
      if (totalBytes === 0) {
        totalBytes = ASSETS.length;
        ASSETS.forEach(function (a) { fileSizes[a.url] = 1; });
      }

      var queue = ASSETS.slice();
      var perFile = {};
      var doneCount = 0;

      function report() {
        var sum = 0;
        Object.keys(perFile).forEach(function (k) { sum += perFile[k]; });
        var pct = totalBytes > 0 ? Math.min(1, sum / totalBytes) : 0;
        onProgress(pct);
      }

      function loadOne(asset) {
        var expected = fileSizes[asset.url] || 0;

        return fetchWithProgress(asset.url, function (loaded) {
          perFile[asset.url] = expected ? Math.min(loaded, expected) : loaded;
          report();
        }).then(function (blob) {
          var blobUrl = URL.createObjectURL(blob);
          loadedAssets[asset.url] = blobUrl;
          if (!expected) {
            perFile[asset.url] = blob.size;
            totalBytes += blob.size;
          } else {
            perFile[asset.url] = expected;
          }
          doneCount++;
          report();
          return blobUrl;
        }).catch(function (err) {
          console.warn("[loader] 失败:", asset.url, err.message);
          perFile[asset.url] = expected || 1;
          if (!expected) totalBytes += 1;
          loadedAssets[asset.url] = asset.url;
          doneCount++;
          report();
          return asset.url;
        });
      }

      function runPool(size) {
        var running = 0, idx = 0;
        return new Promise(function (resolve) {
          function next() {
            if (idx >= queue.length && running === 0) return resolve();
            while (running < size && idx < queue.length) {
              var a = queue[idx++];
              running++;
              loadOne(a).then(function () {
                running--;
                next();
              });
            }
          }
          next();
        });
      }

      return runPool(4);
    });
  }

  /* ==========================================================
   *  启动
   * ========================================================== */
  function boot() {
    cacheEls();

    /* 整页点击开始（ready 后） */
    if (els.loading) {
      els.loading.addEventListener("click", function () {
        if (els.loading.classList.contains("ready")) enterGame();
      });
    }

    /* 图片预置：先确保 material3 有尺寸，再算跳跳位置 */
    if (els.scene) {
      if (els.scene.complete) {
        updateProgressUI(0);
      } else {
        els.scene.addEventListener("load", function () {
          updateProgressUI(0);
        });
      }
    }

    loadAll(function (pct) {
      updateProgressUI(pct);
    }).then(function () {
      console.log("[loader] 全部加载完成");
      updateProgressUI(1);
      playCompleteSequence();
    }).catch(function (err) {
      console.error("[loader] 异常:", err);
      playCompleteSequence();
    });
  }

  global.GameLoader = { loadedAssets: loadedAssets };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
