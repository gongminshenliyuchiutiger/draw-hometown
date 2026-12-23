/**
 * 畫家鄉｜DrawHometown 繪圖引擎模組
 * 支援畫筆、螢光筆、橡皮擦、幾何圖形、文字標籤與 Font Awesome 印章
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});
  const Config = DrawHometown.Config;

  class DrawingEngine {
    constructor(canvasId, options = {}) {
      this.canvas = document.getElementById(canvasId);
      this.ctx = this.canvas.getContext("2d");

      this.tool = "pen";
      this.color = Config.COLORS[0];
      this.brushSize = 6;
      this.activeStamp = Config.STAMPS[0];

      this.isDrawing = false;
      this.startX = 0;
      this.startY = 0;
      this.snapshotBeforeShape = null;

      this.history = [];
      this.historyIndex = -1;
      this.maxHistory = 30;

      this.onChangeCallback = options.onChange || null;
      this.onTextRequestCallback = options.onTextRequest || null;
      this.onHistoryUpdateCallback = options.onHistoryUpdate || null;

      this._bindEvents();
      this.resize();
      this._pushHistory();
    }

    /**
     * 調整畫布尺寸並保留現有繪圖內容
     */
    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      if (w === 0 || h === 0) return;
      if (this.canvas.width === w && this.canvas.height === h) return;

      const temp = document.createElement("canvas");
      temp.width = this.canvas.width;
      temp.height = this.canvas.height;
      if (temp.width > 0 && temp.height > 0) {
        temp.getContext("2d").drawImage(this.canvas, 0, 0);
      }

      this.canvas.width = w;
      this.canvas.height = h;
      if (temp.width > 0 && temp.height > 0) {
        this.ctx.drawImage(temp, 0, 0);
      }
    }

    _bindEvents() {
      this.canvas.addEventListener("pointerdown", (e) => this._onPointerDown(e));
      this.canvas.addEventListener("pointermove", (e) => this._onPointerMove(e));
      window.addEventListener("pointerup", (e) => this._onPointerUp(e));
    }

    _getPos(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }

    _onPointerDown(e) {
      if (!this.canvas.classList.contains("mode-draw")) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;

      const { x, y } = this._getPos(e);

      if (this.tool === "text") {
        if (this.onTextRequestCallback) {
          this.onTextRequestCallback(x, y);
        }
        return;
      }

      if (this.tool === "stamp") {
        this._drawStamp(x, y);
        this._pushHistory();
        this._emitChange();
        return;
      }

      this.isDrawing = true;
      this.startX = x;
      this.startY = y;

      if (["line", "arrow", "rect", "circle"].includes(this.tool)) {
        this.snapshotBeforeShape = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
      } else {
        this.ctx.beginPath();
        this.ctx.moveTo(x, y);
        this._configureBrush();
        // 單點擊也能畫出圓點
        this.ctx.lineTo(x + 0.01, y + 0.01);
        this.ctx.stroke();
      }
    }

    _onPointerMove(e) {
      if (!this.isDrawing) return;
      const { x, y } = this._getPos(e);

      if (["line", "arrow", "rect", "circle"].includes(this.tool)) {
        if (this.snapshotBeforeShape) {
          this.ctx.putImageData(this.snapshotBeforeShape, 0, 0);
        }
        this._drawShapePreview(this.startX, this.startY, x, y);
      } else {
        this._configureBrush();
        this.ctx.lineTo(x, y);
        this.ctx.stroke();
      }
    }

    _onPointerUp() {
      if (!this.isDrawing) return;
      this.isDrawing = false;
      this.snapshotBeforeShape = null;
      this.ctx.globalAlpha = 1;
      this.ctx.globalCompositeOperation = "source-over";
      this._pushHistory();
      this._emitChange();
    }

    _configureBrush() {
      this.ctx.lineCap = "round";
      this.ctx.lineJoin = "round";

      if (this.tool === "eraser") {
        this.ctx.globalCompositeOperation = "destination-out";
        this.ctx.globalAlpha = 1;
        this.ctx.lineWidth = this.brushSize * 2.2;
        this.ctx.strokeStyle = "rgba(0,0,0,1)";
      } else if (this.tool === "highlighter") {
        this.ctx.globalCompositeOperation = "source-over";
        this.ctx.globalAlpha = 0.38;
        this.ctx.lineWidth = this.brushSize * 2.5;
        this.ctx.strokeStyle = this.color;
      } else {
        this.ctx.globalCompositeOperation = "source-over";
        this.ctx.globalAlpha = 1;
        this.ctx.lineWidth = this.brushSize;
        this.ctx.strokeStyle = this.color;
      }
    }

    _drawShapePreview(x1, y1, x2, y2) {
      this.ctx.save();
      this.ctx.globalCompositeOperation = "source-over";
      this.ctx.globalAlpha = 1;
      this.ctx.strokeStyle = this.color;
      this.ctx.fillStyle = this.color;
      this.ctx.lineWidth = this.brushSize;
      this.ctx.lineCap = "round";
      this.ctx.lineJoin = "round";

      if (this.tool === "line") {
        this.ctx.beginPath();
        this.ctx.moveTo(x1, y1);
        this.ctx.lineTo(x2, y2);
        this.ctx.stroke();
      } else if (this.tool === "arrow") {
        this._drawArrow(x1, y1, x2, y2);
      } else if (this.tool === "rect") {
        this.ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      } else if (this.tool === "circle") {
        const rx = Math.abs(x2 - x1) / 2;
        const ry = Math.abs(y2 - y1) / 2;
        const cx = Math.min(x1, x2) + rx;
        const cy = Math.min(y1, y2) + ry;
        this.ctx.beginPath();
        this.ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        this.ctx.stroke();
      }
      this.ctx.restore();
    }

    _drawArrow(x1, y1, x2, y2) {
      const headLen = Math.max(12, this.brushSize * 2.5);
      const angle = Math.atan2(y2 - y1, x2 - x1);

      this.ctx.beginPath();
      this.ctx.moveTo(x1, y1);
      this.ctx.lineTo(x2, y2);
      this.ctx.stroke();

      this.ctx.beginPath();
      this.ctx.moveTo(x2, y2);
      this.ctx.lineTo(
        x2 - headLen * Math.cos(angle - Math.PI / 6),
        y2 - headLen * Math.sin(angle - Math.PI / 6)
      );
      this.ctx.lineTo(
        x2 - headLen * Math.cos(angle + Math.PI / 6),
        y2 - headLen * Math.sin(angle + Math.PI / 6)
      );
      this.ctx.closePath();
      this.ctx.fill();
    }

    /**
     * 繪製文字標籤
     */
    drawText(x, y, text) {
      if (!text || !text.trim()) return;
      const fontSize = Math.max(16, this.brushSize * 2.2);
      this.ctx.save();
      this.ctx.font = `700 ${fontSize}px "Noto Sans TC", sans-serif`;
      this.ctx.textAlign = "center";
      this.ctx.textBaseline = "middle";

      // 白色外框提升地圖上的可讀性
      this.ctx.lineWidth = 4;
      this.ctx.strokeStyle = "#ffffff";
      this.ctx.strokeText(text, x, y);

      this.ctx.fillStyle = this.color;
      this.ctx.fillText(text, x, y);
      this.ctx.restore();

      this._pushHistory();
      this._emitChange();
    }

    /**
     * 使用 Font Awesome 6 Free 字型繪製印章圖示
     */
    _drawStamp(x, y) {
      const stamp = this.activeStamp || Config.STAMPS[0];
      const size = Math.max(26, this.brushSize * 4);

      this.ctx.save();
      this.ctx.font = `900 ${size}px "Font Awesome 6 Free"`;
      this.ctx.textAlign = "center";
      this.ctx.textBaseline = "middle";

      this.ctx.lineWidth = 4;
      this.ctx.strokeStyle = "#ffffff";
      this.ctx.strokeText(stamp.unicode, x, y);

      this.ctx.fillStyle = this.color;
      this.ctx.fillText(stamp.unicode, x, y);
      this.ctx.restore();
    }

    _pushHistory() {
      const dataUrl = this.canvas.toDataURL("image/png");
      if (this.historyIndex < this.history.length - 1) {
        this.history = this.history.slice(0, this.historyIndex + 1);
      }
      this.history.push(dataUrl);
      if (this.history.length > this.maxHistory) {
        this.history.shift();
      }
      this.historyIndex = this.history.length - 1;
      this._notifyHistory();
    }

    _notifyHistory() {
      if (this.onHistoryUpdateCallback) {
        this.onHistoryUpdateCallback({
          canUndo: this.historyIndex > 0,
          canRedo: this.historyIndex < this.history.length - 1
        });
      }
    }

    undo() {
      if (this.historyIndex <= 0) return;
      this.historyIndex--;
      this._restoreFromDataURL(this.history[this.historyIndex], false);
      this._notifyHistory();
      this._emitChange();
    }

    redo() {
      if (this.historyIndex >= this.history.length - 1) return;
      this.historyIndex++;
      this._restoreFromDataURL(this.history[this.historyIndex], false);
      this._notifyHistory();
      this._emitChange();
    }

    clear(pushHistory = true) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      if (pushHistory) {
        this._pushHistory();
        this._emitChange();
      }
    }

    exportDataURL() {
      return this.canvas.toDataURL("image/png");
    }

    loadFromDataURL(dataUrl) {
      return this._restoreFromDataURL(dataUrl, true);
    }

    _restoreFromDataURL(dataUrl, resetHistory = false) {
      return new Promise((resolve) => {
        if (!dataUrl) {
          this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
          resolve();
          return;
        }
        const img = new Image();
        img.onload = () => {
          this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
          this.ctx.drawImage(img, 0, 0);
          if (resetHistory) {
            this.history = [this.canvas.toDataURL("image/png")];
            this.historyIndex = 0;
            this._notifyHistory();
          }
          resolve();
        };
        img.onerror = () => resolve();
        img.src = dataUrl;
      });
    }

    _emitChange() {
      if (this.onChangeCallback) {
        this.onChangeCallback();
      }
    }
  }

  DrawHometown.DrawingEngine = DrawingEngine;
})(window);
