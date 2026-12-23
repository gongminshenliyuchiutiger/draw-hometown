/**
 * 畫家鄉｜DrawHometown 左下角吉祥物互動控制器
 * 支援滑鼠與觸控自由拖曳移動至任何位置，並記憶位置
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});
  const Config = DrawHometown.Config;

  class MascotController {
    constructor(elementId) {
      this.el = document.getElementById(elementId);
      if (!this.el) return;

      this.isDragging = false;
      this.startX = 0;
      this.startY = 0;
      this.originLeft = 0;
      this.originTop = 0;

      this._restorePosition();
      this._bindEvents();
    }

    _restorePosition() {
      try {
        const saved = localStorage.getItem(Config.MASCOT_POS_STORAGE);
        if (saved) {
          const pos = JSON.parse(saved);
          if (typeof pos.left === "number" && typeof pos.top === "number") {
            this._applyClampedPosition(pos.left, pos.top);
          }
        }
      } catch (err) {
        // 忽略儲存讀取錯誤，維持預設左下角位置
      }
    }

    _bindEvents() {
      this.el.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();

        const rect = this.el.getBoundingClientRect();
        this.isDragging = true;
        this.startX = e.clientX;
        this.startY = e.clientY;
        this.originLeft = rect.left;
        this.originTop = rect.top;

        this.el.classList.add("dragging");
        this.el.setPointerCapture(e.pointerId);
      });

      this.el.addEventListener("pointermove", (e) => {
        if (!this.isDragging) return;
        const dx = e.clientX - this.startX;
        const dy = e.clientY - this.startY;
        this._applyClampedPosition(this.originLeft + dx, this.originTop + dy);
      });

      const endDrag = (e) => {
        if (!this.isDragging) return;
        this.isDragging = false;
        this.el.classList.remove("dragging");
        try {
          this.el.releasePointerCapture(e.pointerId);
        } catch (err) {
          // 忽略
        }
        const rect = this.el.getBoundingClientRect();
        localStorage.setItem(
          Config.MASCOT_POS_STORAGE,
          JSON.stringify({ left: rect.left, top: rect.top })
        );
      };

      this.el.addEventListener("pointerup", endDrag);
      this.el.addEventListener("pointercancel", endDrag);

      window.addEventListener("resize", () => {
        if (this.el.style.left && this.el.style.top) {
          this._applyClampedPosition(parseFloat(this.el.style.left), parseFloat(this.el.style.top));
        }
      });
    }

    _applyClampedPosition(left, top) {
      const w = this.el.offsetWidth || 96;
      const h = this.el.offsetHeight || 96;
      const maxLeft = Math.max(0, window.innerWidth - w);
      const maxTop = Math.max(0, window.innerHeight - h);

      const clampedLeft = Math.min(Math.max(0, left), maxLeft);
      const clampedTop = Math.min(Math.max(0, top), maxTop);

      this.el.style.left = clampedLeft + "px";
      this.el.style.top = clampedTop + "px";
      this.el.style.bottom = "auto";
      this.el.style.right = "auto";
    }
  }

  DrawHometown.MascotController = MascotController;
})(window);
