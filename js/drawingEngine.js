/**
 * 畫家鄉｜DrawHometown 地理座標向量繪圖引擎
 * 所有繪圖物件皆綁定經緯度座標，隨地圖平移與縮放同步重繪不分離
 * 支援：選取/框選群組、移動、8點調整大小、刪除、Undo/Redo
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});
  const Config = DrawHometown.Config;

  class DrawingEngine {
    constructor(canvasId, mapManager, options = {}) {
      this.canvas = document.getElementById(canvasId);
      this.ctx = this.canvas.getContext("2d");
      this.mapManager = mapManager;

      this.tool = "pen";
      this.color = Config.COLORS[0];
      this.brushSize = 6;
      this.activeStamp = Config.STAMPS[0];

      // 向量物件陣列（全部以地理經緯度儲存）
      this.objects = [];
      this.selectedIds = new Set();

      // 繪製中狀態
      this.isDrawing = false;
      this.draftObject = null;

      // 選取/框選/移動/縮放/旋轉/端點調整狀態
      this.selectAction = null; // "marquee" | "move" | "resize" | "rotate" | "endpoint"
      this.marqueeBox = null;
      this.activeHandle = null;
      this.activeEndpointIndex = null;
      this.dragStartScreen = null;
      this.dragOriginObjects = null;
      this.dragOriginBounds = null;
      this.rotateCenter = null;
      this.rotateStartAngle = 0;
      this.isErasing = false;
      this.erasedDuringDrag = false;

      // Undo / Redo 歷史紀錄（儲存 JSON 字串快照）
      this.history = [];
      this.historyIndex = -1;
      this.maxHistory = 40;

      this.onChangeCallback = options.onChange || null;
      this.onTextRequestCallback = options.onTextRequest || null;
      this.onEditTextRequestCallback = options.onEditTextRequest || null;
      this.onHistoryUpdateCallback = options.onHistoryUpdate || null;
      this.onSelectionChangeCallback = options.onSelectionChange || null;

      this._bindEvents();
      this.resize();
      this._pushHistory();
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      if (w === 0 || h === 0) return;
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.render();
    }

    setTool(tool) {
      this.tool = tool;
      this.canvas.classList.toggle("tool-select", tool === "select");
      if (tool !== "select") {
        this.clearSelection();
      }
      this.render();
    }

    _bindEvents() {
      this.canvas.addEventListener("pointerdown", (e) => this._onPointerDown(e));
      this.canvas.addEventListener("dblclick", (e) => this._onDoubleClick(e));
      window.addEventListener("pointermove", (e) => this._onPointerMove(e));
      window.addEventListener("pointerup", (e) => this._onPointerUp(e));
    }

    _onDoubleClick(e) {
      if (!this.canvas.classList.contains("mode-draw")) return;
      const pos = this._getPos(e);
      const hit = this._hitTestObject(pos.x, pos.y);
      if (hit && hit.type === "text" && this.onEditTextRequestCallback) {
        this.onEditTextRequestCallback(hit);
      }
    }

    _getPos(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }

    _getZoom() {
      return this.mapManager.getView().zoom || Config.DEFAULT_ZOOM;
    }

    _toLatLng(x, y) {
      return this.mapManager.containerPointToLatLng(x, y);
    }

    _toScreen(pt) {
      return this.mapManager.latLngToContainerPoint(pt.lat, pt.lng);
    }

    _onPointerDown(e) {
      if (!this.canvas.classList.contains("mode-draw")) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;

      const pos = this._getPos(e);

      // 1. 選取與框選工具
      if (this.tool === "select") {
        this._handleSelectDown(pos, e);
        return;
      }

      // 2. 橡皮擦工具（點選或滑過物件即可刪除）
      if (this.tool === "eraser") {
        this.isErasing = true;
        this.erasedDuringDrag = this._eraseAtPoint(pos.x, pos.y);
        return;
      }

      // 3. 文字工具
      if (this.tool === "text") {
        if (this.onTextRequestCallback) {
          this.onTextRequestCallback(pos.x, pos.y);
        }
        return;
      }

      // 4. 印章工具
      if (this.tool === "stamp") {
        const latLng = this._toLatLng(pos.x, pos.y);
        this.objects.push({
          id: this._genId(),
          type: "stamp",
          groupId: null,
          color: this.color,
          brushSize: this.brushSize,
          baseZoom: this._getZoom(),
          points: [latLng],
          stampId: (this.activeStamp || Config.STAMPS[0]).id,
          scale: 1
        });
        this.render();
        this._pushHistory();
        this._emitChange();
        return;
      }

      // 5. 畫筆、螢光筆與幾何圖形
      this.isDrawing = true;
      const startLatLng = this._toLatLng(pos.x, pos.y);
      this.draftObject = {
        id: this._genId(),
        type: this.tool,
        groupId: null,
        color: this.color,
        brushSize: this.brushSize,
        baseZoom: this._getZoom(),
        points: [startLatLng, { ...startLatLng }]
      };
      if (this.tool === "pen" || this.tool === "highlighter") {
        this.draftObject.points = [startLatLng];
      }
      this.canvas.setPointerCapture(e.pointerId);
      this.render();
    }

    _onPointerMove(e) {
      const pos = this._getPos(e);

      if (this.tool === "select" && this.selectAction) {
        this._handleSelectMove(pos);
        return;
      }

      if (this.isErasing) {
        if (this._eraseAtPoint(pos.x, pos.y)) {
          this.erasedDuringDrag = true;
        }
        return;
      }

      if (!this.isDrawing || !this.draftObject) return;
      const latLng = this._toLatLng(pos.x, pos.y);

      if (this.draftObject.type === "pen" || this.draftObject.type === "highlighter") {
        const pts = this.draftObject.points;
        const lastScreen = this._toScreen(pts[pts.length - 1]);
        if (Math.hypot(pos.x - lastScreen.x, pos.y - lastScreen.y) >= 2.5) {
          pts.push(latLng);
        }
      } else {
        this.draftObject.points[1] = latLng;
      }
      this.render();
    }

    _onPointerUp(e) {
      if (this.tool === "select" && this.selectAction) {
        this._handleSelectUp(e);
        return;
      }

      if (this.isErasing) {
        this.isErasing = false;
        if (this.erasedDuringDrag) {
          this.erasedDuringDrag = false;
          this._pushHistory();
          this._emitChange();
        }
        return;
      }

      if (!this.isDrawing || !this.draftObject) return;
      this.isDrawing = false;
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch (err) {
        // 忽略
      }

      this.objects.push(this.draftObject);
      this.draftObject = null;
      this.render();
      this._pushHistory();
      this._emitChange();
    }

    /* ======================================================================
       選取、框選群組、移動與 8 控制點調整大小
       ====================================================================== */
    _handleSelectDown(pos, e) {
      // 0. 若單選箭頭或直線，優先檢查是否點到起點／終點拖曳控制點
      const singleLineObj = this._getSingleSelectedLineOrArrow();
      if (singleLineObj) {
        const epIdx = this._hitTestEndpointHandle(pos.x, pos.y, singleLineObj);
        if (epIdx !== null) {
          this.selectAction = "endpoint";
          this.activeEndpointIndex = epIdx;
          this.dragStartScreen = pos;
          this.dragOriginObjects = this._cloneSelectedObjects();
          this.canvas.setPointerCapture(e.pointerId);
          return;
        }
      }

      const selBounds = this.getSelectionScreenBounds();

      // 1. 檢查是否點到旋轉控制點或 8 個縮放控制點
      if (selBounds) {
        if (this._hitTestRotateHandle(pos.x, pos.y, selBounds)) {
          this.selectAction = "rotate";
          this.dragStartScreen = pos;
          this.dragOriginBounds = { ...selBounds };
          this.dragOriginObjects = this._cloneSelectedObjects();
          this.rotateCenter = {
            x: (selBounds.left + selBounds.right) / 2,
            y: (selBounds.top + selBounds.bottom) / 2
          };
          this.rotateStartAngle = Math.atan2(
            pos.y - this.rotateCenter.y,
            pos.x - this.rotateCenter.x
          );
          this.canvas.setPointerCapture(e.pointerId);
          return;
        }

        const handle = this._hitTestHandle(pos.x, pos.y, selBounds);
        if (handle) {
          this.selectAction = "resize";
          this.activeHandle = handle;
          this.dragStartScreen = pos;
          this.dragOriginBounds = { ...selBounds };
          this.dragOriginObjects = this._cloneSelectedObjects();
          this.canvas.setPointerCapture(e.pointerId);
          return;
        }
      }

      // 2. 檢查是否點到某個物件
      const hitObj = this._hitTestObject(pos.x, pos.y);
      if (hitObj) {
        if (!this.selectedIds.has(hitObj.id)) {
          if (!e.shiftKey) {
            this.selectedIds.clear();
          }
          this._selectObjectWithGroup(hitObj);
          this._notifySelectionChange();
        }
        this.selectAction = "move";
        this.dragStartScreen = pos;
        this.dragOriginObjects = this._cloneSelectedObjects();
        this.canvas.setPointerCapture(e.pointerId);
        this.render();
        return;
      }

      // 3. 點擊空白處：開始框選矩形
      if (!e.shiftKey) {
        this.selectedIds.clear();
        this._notifySelectionChange();
      }
      this.selectAction = "marquee";
      this.dragStartScreen = pos;
      this.marqueeBox = { x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y };
      this.canvas.setPointerCapture(e.pointerId);
      this.render();
    }

    _handleSelectMove(pos) {
      if (this.selectAction === "marquee" && this.marqueeBox) {
        this.marqueeBox.x2 = pos.x;
        this.marqueeBox.y2 = pos.y;
        this.render();
        return;
      }

      if (this.selectAction === "endpoint" && this.activeEndpointIndex !== null) {
        const singleLineObj = this._getSingleSelectedLineOrArrow();
        if (singleLineObj) {
          singleLineObj.points[this.activeEndpointIndex] = this._toLatLng(pos.x, pos.y);
          this.render();
        }
        return;
      }

      if (this.selectAction === "rotate" && this.dragOriginObjects && this.rotateCenter) {
        const currAngle = Math.atan2(
          pos.y - this.rotateCenter.y,
          pos.x - this.rotateCenter.x
        );
        const delta = currAngle - this.rotateStartAngle;
        const cos = Math.cos(delta);
        const sin = Math.sin(delta);
        const cx = this.rotateCenter.x;
        const cy = this.rotateCenter.y;

        this.dragOriginObjects.forEach((orig) => {
          const target = this.objects.find((o) => o.id === orig.id);
          if (!target) return;
          target.points = orig.points.map((pt) => {
            const sc = this._toScreen(pt);
            const dx = sc.x - cx;
            const dy = sc.y - cy;
            const nx = cx + dx * cos - dy * sin;
            const ny = cy + dx * sin + dy * cos;
            return this._toLatLng(nx, ny);
          });
          if (["rect", "circle", "text", "stamp"].includes(orig.type)) {
            target.rotation = (orig.rotation || 0) + delta;
          }
        });
        this.render();
        return;
      }

      if (this.selectAction === "move" && this.dragOriginObjects) {
        const dx = pos.x - this.dragStartScreen.x;
        const dy = pos.y - this.dragStartScreen.y;
        this.dragOriginObjects.forEach((orig) => {
          const target = this.objects.find((o) => o.id === orig.id);
          if (!target) return;
          target.points = orig.points.map((pt) => {
            const sc = this._toScreen(pt);
            return this._toLatLng(sc.x + dx, sc.y + dy);
          });
        });
        this.render();
        return;
      }

      if (this.selectAction === "resize" && this.dragOriginObjects && this.dragOriginBounds) {
        const b = this.dragOriginBounds;
        const dx = pos.x - this.dragStartScreen.x;
        const dy = pos.y - this.dragStartScreen.y;

        let newLeft = b.left;
        let newRight = b.right;
        let newTop = b.top;
        let newBottom = b.bottom;

        if (this.activeHandle.includes("w")) newLeft = Math.min(b.right - 12, b.left + dx);
        if (this.activeHandle.includes("e")) newRight = Math.max(b.left + 12, b.right + dx);
        if (this.activeHandle.includes("n")) newTop = Math.min(b.bottom - 12, b.top + dy);
        if (this.activeHandle.includes("s")) newBottom = Math.max(b.top + 12, b.bottom + dy);

        const origW = Math.max(12, b.right - b.left);
        const origH = Math.max(12, b.bottom - b.top);
        const newW = newRight - newLeft;
        const newH = newBottom - newTop;
        const sx = newW / origW;
        const sy = newH / origH;
        const avgScale = (sx + sy) / 2;

        this.dragOriginObjects.forEach((orig) => {
          const target = this.objects.find((o) => o.id === orig.id);
          if (!target) return;
          target.points = orig.points.map((pt) => {
            const sc = this._toScreen(pt);
            const nx = newLeft + (sc.x - b.left) * sx;
            const ny = newTop + (sc.y - b.top) * sy;
            return this._toLatLng(nx, ny);
          });
          if (orig.type === "text" || orig.type === "stamp") {
            target.scale = Math.max(0.3, Math.min(6, (orig.scale || 1) * avgScale));
          }
        });
        this.render();
      }
    }

    _handleSelectUp(e) {
      const action = this.selectAction;
      this.selectAction = null;
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch (err) {
        // 忽略
      }

      if (action === "marquee" && this.marqueeBox) {
        const box = {
          left: Math.min(this.marqueeBox.x1, this.marqueeBox.x2),
          right: Math.max(this.marqueeBox.x1, this.marqueeBox.x2),
          top: Math.min(this.marqueeBox.y1, this.marqueeBox.y2),
          bottom: Math.max(this.marqueeBox.y1, this.marqueeBox.y2)
        };
        this.marqueeBox = null;

        if (box.right - box.left > 4 || box.bottom - box.top > 4) {
          this.objects.forEach((obj) => {
            const ob = this._getObjectScreenBounds(obj);
            if (ob && !(ob.right < box.left || ob.left > box.right || ob.bottom < box.top || ob.top > box.bottom)) {
              this._selectObjectWithGroup(obj);
            }
          });
          this._notifySelectionChange();
        }
        this.render();
        return;
      }

      if (action === "move" || action === "resize" || action === "rotate" || action === "endpoint") {
        const pos = this._getPos(e);
        const movedDist = Math.hypot(pos.x - this.dragStartScreen.x, pos.y - this.dragStartScreen.y);
        this.dragOriginObjects = null;
        this.dragOriginBounds = null;
        this.activeHandle = null;
        this.activeEndpointIndex = null;
        this.rotateCenter = null;
        if (movedDist > 2) {
          this._pushHistory();
          this._emitChange();
        }
        this.render();
      }
    }

    _selectObjectWithGroup(obj) {
      if (obj.groupId) {
        this.objects.forEach((o) => {
          if (o.groupId === obj.groupId) {
            this.selectedIds.add(o.id);
          }
        });
      } else {
        this.selectedIds.add(obj.id);
      }
    }

    _cloneSelectedObjects() {
      return this.objects
        .filter((o) => this.selectedIds.has(o.id))
        .map((o) => JSON.parse(JSON.stringify(o)));
    }

    clearSelection() {
      if (this.selectedIds.size === 0) return;
      this.selectedIds.clear();
      this._notifySelectionChange();
      this.render();
    }

    groupSelected() {
      if (this.selectedIds.size < 2) return false;
      const groupId = "grp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
      this.objects.forEach((o) => {
        if (this.selectedIds.has(o.id)) {
          o.groupId = groupId;
        }
      });
      this._pushHistory();
      this._emitChange();
      this._notifySelectionChange();
      this.render();
      return true;
    }

    ungroupSelected() {
      if (this.selectedIds.size === 0) return false;
      let changed = false;
      this.objects.forEach((o) => {
        if (this.selectedIds.has(o.id) && o.groupId) {
          o.groupId = null;
          changed = true;
        }
      });
      if (changed) {
        this._pushHistory();
        this._emitChange();
        this._notifySelectionChange();
        this.render();
      }
      return changed;
    }

    deleteSelected() {
      if (this.selectedIds.size === 0) return false;
      this.objects = this.objects.filter((o) => !this.selectedIds.has(o.id));
      this.selectedIds.clear();
      this._notifySelectionChange();
      this.render();
      this._pushHistory();
      this._emitChange();
      return true;
    }

    /**
     * 事後調整選取物件的顏色與粗細（preview 為即時預覽，commit 為寫入歷史紀錄）
     */
    updateSelectedStyle({ color, brushSize }, commit = true) {
      if (this.selectedIds.size === 0) return false;
      this.objects.forEach((o) => {
        if (!this.selectedIds.has(o.id)) return;
        if (color !== undefined) o.color = color;
        if (brushSize !== undefined) o.brushSize = Number(brushSize);
      });
      this.render();
      if (commit) {
        this._pushHistory();
        this._emitChange();
      }
      return true;
    }

    commitStyleChange() {
      if (this.selectedIds.size === 0) return;
      this._pushHistory();
      this._emitChange();
    }

    _eraseAtPoint(x, y) {
      const hit = this._hitTestObject(x, y);
      if (!hit) return false;
      if (hit.groupId) {
        this.objects = this.objects.filter((o) => o.groupId !== hit.groupId);
      } else {
        this.objects = this.objects.filter((o) => o.id !== hit.id);
      }
      this.selectedIds.delete(hit.id);
      this.render();
      return true;
    }

    /* ======================================================================
       文字新增與渲染系統
       ====================================================================== */
    drawText(x, y, text) {
      if (!text || !text.trim()) return;
      const latLng = this._toLatLng(x, y);
      this.objects.push({
        id: this._genId(),
        type: "text",
        groupId: null,
        color: this.color,
        brushSize: this.brushSize,
        baseZoom: this._getZoom(),
        points: [latLng],
        text: text.trim(),
        scale: 1
      });
      this.render();
      this._pushHistory();
      this._emitChange();
    }

    updateTextObject(id, newText) {
      const obj = this.objects.find((o) => o.id === id && o.type === "text");
      if (!obj || !newText || !newText.trim()) return false;
      obj.text = newText.trim();
      this.render();
      this._pushHistory();
      this._emitChange();
      return true;
    }

    getSingleSelectedTextObject() {
      if (this.selectedIds.size !== 1) return null;
      const id = Array.from(this.selectedIds)[0];
      const obj = this.objects.find((o) => o.id === id);
      return obj && obj.type === "text" ? obj : null;
    }

    /**
     * 將所有地理向量物件即時投影繪製到目前畫布
     */
    render(showSelection = true) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      const currentZoom = this._getZoom();

      for (const obj of this.objects) {
        this._drawObject(this.ctx, obj, currentZoom);
      }
      if (this.draftObject) {
        this._drawObject(this.ctx, this.draftObject, currentZoom);
      }

      if (showSelection) {
        const bounds = this.getSelectionScreenBounds();
        if (bounds) {
          this._drawSelectionOverlay(bounds);
        }
        const singleLineObj = this._getSingleSelectedLineOrArrow();
        if (singleLineObj) {
          this._drawEndpointHandles(singleLineObj);
        }
        if (this.marqueeBox) {
          this._drawMarqueeBox(this.marqueeBox);
        }
      }
    }

    /**
     * 繪製乾淨版（不含選取框）供高畫質匯出圖檔使用
     */
    renderToOffscreenCanvas(scale = 1) {
      const off = document.createElement("canvas");
      off.width = Math.round(this.canvas.width * scale);
      off.height = Math.round(this.canvas.height * scale);
      const oCtx = off.getContext("2d");
      oCtx.scale(scale, scale);
      const currentZoom = this._getZoom();
      for (const obj of this.objects) {
        this._drawObject(oCtx, obj, currentZoom);
      }
      return off;
    }

    _drawObject(ctx, obj, currentZoom) {
      if (!obj || !obj.points || obj.points.length === 0) return;
      const pts = obj.points.map((p) => this._toScreen(p));
      const zoomScale = Math.pow(2, currentZoom - (obj.baseZoom || currentZoom));
      const lineW = Math.max(1.5, obj.brushSize * zoomScale);

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = obj.color;
      ctx.fillStyle = obj.color;

      if (obj.type === "pen" || obj.type === "highlighter") {
        ctx.globalAlpha = obj.type === "highlighter" ? 0.38 : 1;
        ctx.lineWidth = obj.type === "highlighter" ? lineW * 2.5 : lineW;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        if (pts.length === 1) {
          ctx.lineTo(pts[0].x + 0.01, pts[0].y + 0.01);
        } else {
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
        }
        ctx.stroke();
      } else if (obj.type === "line" && pts.length >= 2) {
        ctx.lineWidth = lineW;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        ctx.lineTo(pts[1].x, pts[1].y);
        ctx.stroke();
      } else if (obj.type === "arrow" && pts.length >= 2) {
        ctx.lineWidth = lineW;
        this._drawArrow(ctx, pts[0].x, pts[0].y, pts[1].x, pts[1].y, lineW);
      } else if (obj.type === "rect" && pts.length >= 2) {
        ctx.lineWidth = lineW;
        const cx = (pts[0].x + pts[1].x) / 2;
        const cy = (pts[0].y + pts[1].y) / 2;
        const w = pts[1].x - pts[0].x;
        const h = pts[1].y - pts[0].y;
        ctx.translate(cx, cy);
        if (obj.rotation) ctx.rotate(obj.rotation);
        ctx.strokeRect(-w / 2, -h / 2, w, h);
      } else if (obj.type === "circle" && pts.length >= 2) {
        ctx.lineWidth = lineW;
        const rx = Math.abs(pts[1].x - pts[0].x) / 2;
        const ry = Math.abs(pts[1].y - pts[0].y) / 2;
        const cx = Math.min(pts[0].x, pts[1].x) + rx;
        const cy = Math.min(pts[0].y, pts[1].y) + ry;
        ctx.translate(cx, cy);
        if (obj.rotation) ctx.rotate(obj.rotation);
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (obj.type === "text") {
        const fontSize = Math.max(10, Math.max(16, obj.brushSize * 2.2) * (obj.scale || 1) * zoomScale);
        ctx.translate(pts[0].x, pts[0].y);
        if (obj.rotation) ctx.rotate(obj.rotation);
        ctx.font = `700 ${fontSize}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = Math.max(2, fontSize * 0.16);
        ctx.strokeStyle = "#ffffff";
        ctx.strokeText(obj.text, 0, 0);
        ctx.fillStyle = obj.color;
        ctx.fillText(obj.text, 0, 0);
      } else if (obj.type === "stamp") {
        const stamp = Config.STAMPS.find((s) => s.id === obj.stampId) || Config.STAMPS[0];
        const size = Math.max(14, Math.max(26, obj.brushSize * 4) * (obj.scale || 1) * zoomScale);
        ctx.translate(pts[0].x, pts[0].y);
        if (obj.rotation) ctx.rotate(obj.rotation);
        ctx.font = `900 ${size}px "Font Awesome 6 Free"`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = Math.max(2, size * 0.12);
        ctx.strokeStyle = "#ffffff";
        ctx.strokeText(stamp.unicode, 0, 0);
        ctx.fillStyle = obj.color;
        ctx.fillText(stamp.unicode, 0, 0);
      }

      ctx.restore();
    }

    _drawArrow(ctx, x1, y1, x2, y2, lineW) {
      const headLen = Math.max(12, lineW * 2.5);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    }

    /* ======================================================================
       包圍盒計算與命中測試
       ====================================================================== */
    _getObjectScreenBounds(obj) {
      if (!obj || !obj.points || obj.points.length === 0) return null;
      const pts = obj.points.map((p) => this._toScreen(p));
      const zoomScale = Math.pow(2, this._getZoom() - (obj.baseZoom || this._getZoom()));

      if (obj.type === "text") {
        const fontSize = Math.max(10, Math.max(16, obj.brushSize * 2.2) * (obj.scale || 1) * zoomScale);
        this.ctx.save();
        this.ctx.font = `700 ${fontSize}px "Noto Sans TC", sans-serif`;
        const w = Math.max(24, this.ctx.measureText(obj.text || "").width);
        this.ctx.restore();
        const h = fontSize * 1.2;
        return {
          left: pts[0].x - w / 2 - 4,
          right: pts[0].x + w / 2 + 4,
          top: pts[0].y - h / 2 - 4,
          bottom: pts[0].y + h / 2 + 4
        };
      }

      if (obj.type === "stamp") {
        const size = Math.max(14, Math.max(26, obj.brushSize * 4) * (obj.scale || 1) * zoomScale);
        const half = size / 2 + 4;
        return {
          left: pts[0].x - half,
          right: pts[0].x + half,
          top: pts[0].y - half,
          bottom: pts[0].y + half
        };
      }

      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      pts.forEach((p) => {
        if (p.x < left) left = p.x;
        if (p.x > right) right = p.x;
        if (p.y < top) top = p.y;
        if (p.y > bottom) bottom = p.y;
      });
      const pad = Math.max(8, (obj.brushSize * zoomScale) / 2 + 4);
      return { left: left - pad, right: right + pad, top: top - pad, bottom: bottom + pad };
    }

    getSelectionScreenBounds() {
      if (this.selectedIds.size === 0) return null;
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      let found = false;

      this.objects.forEach((obj) => {
        if (!this.selectedIds.has(obj.id)) return;
        const b = this._getObjectScreenBounds(obj);
        if (!b) return;
        found = true;
        if (b.left < left) left = b.left;
        if (b.right > right) right = b.right;
        if (b.top < top) top = b.top;
        if (b.bottom > bottom) bottom = b.bottom;
      });

      return found ? { left, right, top, bottom } : null;
    }

    _hitTestObject(x, y) {
      for (let i = this.objects.length - 1; i >= 0; i--) {
        const obj = this.objects[i];
        const b = this._getObjectScreenBounds(obj);
        if (!b) continue;
        if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) {
          return obj;
        }
      }
      return null;
    }

    _getHandles(b) {
      const mx = (b.left + b.right) / 2;
      const my = (b.top + b.bottom) / 2;
      return [
        { id: "nw", x: b.left, y: b.top },
        { id: "n", x: mx, y: b.top },
        { id: "ne", x: b.right, y: b.top },
        { id: "e", x: b.right, y: my },
        { id: "se", x: b.right, y: b.bottom },
        { id: "s", x: mx, y: b.bottom },
        { id: "sw", x: b.left, y: b.bottom },
        { id: "w", x: b.left, y: my }
      ];
    }

    _hitTestHandle(x, y, b) {
      const handles = this._getHandles(b);
      for (const h of handles) {
        if (Math.abs(x - h.x) <= 8 && Math.abs(y - h.y) <= 8) {
          return h.id;
        }
      }
      return null;
    }

    _drawSelectionOverlay(b) {
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = "#2563eb";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(b.left, b.top, b.right - b.left, b.bottom - b.top);
      ctx.setLineDash([]);

      // 頂部旋轉控制點連線與圓形控制點
      const rx = (b.left + b.right) / 2;
      const ry = b.top - 24;
      ctx.beginPath();
      ctx.moveTo(rx, b.top);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = "#10b981";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      // 8 個白色藍框縮放控制點
      const handles = this._getHandles(b);
      handles.forEach((h) => {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 1.8;
        ctx.fillRect(h.x - 4, h.y - 4, 8, 8);
        ctx.strokeRect(h.x - 4, h.y - 4, 8, 8);
      });
      ctx.restore();
    }

    _hitTestRotateHandle(x, y, b) {
      const rx = (b.left + b.right) / 2;
      const ry = b.top - 24;
      return Math.hypot(x - rx, y - ry) <= 10;
    }

    _getSingleSelectedLineOrArrow() {
      if (this.selectedIds.size !== 1) return null;
      const id = Array.from(this.selectedIds)[0];
      const obj = this.objects.find((o) => o.id === id);
      if (obj && (obj.type === "arrow" || obj.type === "line") && obj.points.length >= 2) {
        return obj;
      }
      return null;
    }

    _drawEndpointHandles(obj) {
      const ctx = this.ctx;
      const p0 = this._toScreen(obj.points[0]);
      const p1 = this._toScreen(obj.points[1]);
      ctx.save();
      [
        { pt: p0, color: "#10b981" },
        { pt: p1, color: "#f97316" }
      ].forEach(({ pt, color }) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
      });
      ctx.restore();
    }

    _hitTestEndpointHandle(x, y, obj) {
      const p0 = this._toScreen(obj.points[0]);
      const p1 = this._toScreen(obj.points[1]);
      if (Math.hypot(x - p0.x, y - p0.y) <= 11) return 0;
      if (Math.hypot(x - p1.x, y - p1.y) <= 11) return 1;
      return null;
    }

    _drawMarqueeBox(box) {
      const ctx = this.ctx;
      const x = Math.min(box.x1, box.x2);
      const y = Math.min(box.y1, box.y2);
      const w = Math.abs(box.x2 - box.x1);
      const h = Math.abs(box.y2 - box.y1);
      ctx.save();
      ctx.fillStyle = "rgba(37, 99, 235, 0.12)";
      ctx.strokeStyle = "#2563eb";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    /* ======================================================================
       Undo / Redo 與序列化
       ====================================================================== */
    _pushHistory() {
      const snapshot = JSON.stringify(this.objects);
      if (this.historyIndex < this.history.length - 1) {
        this.history = this.history.slice(0, this.historyIndex + 1);
      }
      this.history.push(snapshot);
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

    _notifySelectionChange() {
      if (this.onSelectionChangeCallback) {
        const selected = this.objects.filter((o) => this.selectedIds.has(o.id));
        const hasGroup = selected.some((o) => Boolean(o.groupId));
        const singleText = selected.length === 1 && selected[0].type === "text" ? selected[0] : null;
        this.onSelectionChangeCallback({
          count: selected.length,
          canGroup: selected.length >= 2,
          canUngroup: hasGroup,
          singleText,
          commonColor: selected.length > 0 ? selected[0].color : null,
          commonSize: selected.length > 0 ? selected[0].brushSize : null
        });
      }
    }

    undo() {
      if (this.historyIndex <= 0) return;
      this.historyIndex--;
      this.objects = JSON.parse(this.history[this.historyIndex]);
      this.selectedIds.clear();
      this._notifySelectionChange();
      this._notifyHistory();
      this.render();
      this._emitChange();
    }

    redo() {
      if (this.historyIndex >= this.history.length - 1) return;
      this.historyIndex++;
      this.objects = JSON.parse(this.history[this.historyIndex]);
      this.selectedIds.clear();
      this._notifySelectionChange();
      this._notifyHistory();
      this.render();
      this._emitChange();
    }

    clear(pushHistory = true) {
      this.objects = [];
      this.selectedIds.clear();
      this._notifySelectionChange();
      this.render();
      if (pushHistory) {
        this._pushHistory();
        this._emitChange();
      }
    }

    exportObjects() {
      return JSON.parse(JSON.stringify(this.objects));
    }

    loadObjects(objs) {
      this.objects = Array.isArray(objs) ? JSON.parse(JSON.stringify(objs)) : [];
      this.selectedIds.clear();
      this.history = [JSON.stringify(this.objects)];
      this.historyIndex = 0;
      this._notifySelectionChange();
      this._notifyHistory();
      this.render();
    }

    _genId() {
      return "obj_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    }

    _emitChange() {
      if (this.onChangeCallback) {
        this.onChangeCallback();
      }
    }
  }

  DrawHometown.DrawingEngine = DrawingEngine;
})(window);
