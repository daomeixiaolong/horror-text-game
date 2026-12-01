/* ==========================================================
 * audio.js —— 音频引擎（声音与画面绑定 + 全局静音）
 * ========================================================== */

(function (global) {
  "use strict";

  var AudioEngine = {
    bgm: null,
    bgmVolume: 0.35,
    unlocked: false,
    _pool: {},          /* src -> { buffers, idx } */
    _loopers: [],       /* 正在循环的音频 */
    _muted: false,

    /* ---------- 预加载 ---------- */
    preload: function (src, count) {
      if (this._pool[src]) return;
      var n = count || 4;
      var buffers = [];
      for (var i = 0; i < n; i++) {
        var a = new Audio(src);
        a.preload = "auto";
        try { a.load(); } catch (e) {}
        buffers.push(a);
      }
      this._pool[src] = { buffers: buffers, idx: 0 };
    },

    preloadAll: function (map) {
      var self = this;
      Object.keys(map).forEach(function (src) {
        self.preload(src, map[src]);
      });
    },

    /* ---------- 背景音乐 ---------- */
    initBGM: function (src) {
      if (this.bgm) return;
      this.bgm = new Audio(src);
      this.bgm.loop = true;
      this.bgm.preload = "auto";
      this.bgm.volume = this.bgmVolume;
    },

    unlockAndPlay: function () {
      var self = this;
      if (this.unlocked) return Promise.resolve();
      this.unlocked = true;

      var p = Promise.resolve();
      try {
        var AC = global.AudioContext || global.webkitAudioContext;
        if (AC) {
          var ctx = new AC();
          p = (ctx.state === "suspended" ? ctx.resume() : Promise.resolve()).then(function () {
            var buf = ctx.createBuffer(1, 1, 44100);
            var srcNode = ctx.createBufferSource();
            srcNode.buffer = buf;
            srcNode.connect(ctx.destination);
            srcNode.start(0);
            self._ctx = ctx;
          });
        }
      } catch (e) {}

      return p.then(function () {
        if (!self.bgm) return;
        return self.bgm.play().catch(function (e) {
          console.warn("[audio] BGM 播放失败:", e.message);
        });
      });
    },

    pauseBGM: function () {
      if (this.bgm) {
        try { this.bgm.pause(); } catch (e) {}
      }
    },

    /* 彻底停止 BGM 并归零 */
    stopBGM: function () {
      if (!this.bgm) return;
      try {
        this.bgm.pause();
        this.bgm.currentTime = 0;
      } catch (e) {}
    },

    setBGMVolume: function (v) {
      this.bgmVolume = Math.max(0, Math.min(1, v));
      if (this.bgm) this.bgm.volume = this.bgmVolume;
    },

    /* ---------- 播放音效（从池里取） ---------- */
    playSFX: function (src, opts) {
      if (!this.unlocked || this._muted) return null;
      var o = opts || {};
      var volume = o.volume != null ? o.volume : 0.7;

      try {
        var pool = this._pool[src];
        if (!pool) {
          this.preload(src, 4);
          pool = this._pool[src];
        }

        var chosen = null;
        for (var i = 0; i < pool.buffers.length; i++) {
          var idx = (pool.idx + i) % pool.buffers.length;
          var a = pool.buffers[idx];
          if (a.paused || a.ended) {
            chosen = a;
            pool.idx = (idx + 1) % pool.buffers.length;
            break;
          }
        }

        if (!chosen) {
          chosen = new Audio(src);
          chosen.preload = "auto";
        }

        chosen.volume = volume;
        chosen.playbackRate = o.rate ? Math.max(0.1, o.rate) : 1;

        try { chosen.currentTime = 0; } catch (e) {}

        var pr = chosen.play();
        if (pr && pr.catch) {
          pr.catch(function (err) {
            console.warn("[audio] 音效播放失败:", src, err.message);
          });
        }
        return chosen;
      } catch (e) {
        console.warn("[audio] playSFX 异常:", e.message);
        return null;
      }
    },

    /* ---------- 循环播放（用于蓝屏这种短音效撑长时间） ---------- */
    playLoop: function (src, opts) {
      if (!this.unlocked || this._muted) return null;
      var o = opts || {};
      try {
        var a = new Audio(src);
        a.loop = true;
        a.volume = o.volume != null ? o.volume : 0.7;
        a.preload = "auto";
        var pr = a.play();
        if (pr && pr.catch) {
          pr.catch(function (e) {
            console.warn("[audio] 循环音效播放失败:", src, e.message);
          });
        }
        this._loopers.push(a);
        return a;
      } catch (e) {
        console.warn("[audio] playLoop 异常:", e.message);
        return null;
      }
    },

    stopLoop: function (a) {
      if (!a) return;
      try {
        a.pause();
        a.currentTime = 0;
      } catch (e) {}
      var i = this._loopers.indexOf(a);
      if (i >= 0) this._loopers.splice(i, 1);
    },

    stopAllLoops: function () {
      var list = this._loopers.slice();
      this._loopers = [];
      list.forEach(function (a) {
        try { a.pause(); a.currentTime = 0; } catch (e) {}
      });
    },

    /* ---------- 核弹：强制全部静音 ---------- */
    stopAll: function () {
      this._muted = true;

      /* BGM */
      this.stopBGM();

      /* 循环音 */
      this.stopAllLoops();

      /* 池里的所有音效 */
      Object.keys(this._pool).forEach(function (src) {
        var pool = this._pool[src];
        pool.buffers.forEach(function (a) {
          try { a.pause(); a.currentTime = 0; } catch (e) {}
        });
      }, this);

      /* 池外临时创建的：遍历文档里的 audio 元素 */
      try {
        var all = document.querySelectorAll("audio");
        for (var i = 0; i < all.length; i++) {
          try { all[i].pause(); all[i].currentTime = 0; } catch (e) {}
        }
      } catch (e) {}

      console.log("[audio] 🔇 已强制静音全部声音");
    },

    /* 解除静音（进入新阶段时调用） */
    unmute: function () {
      this._muted = false;
    },
  };

  global.AudioEngine = AudioEngine;
})(window);
