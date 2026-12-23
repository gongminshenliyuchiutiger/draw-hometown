/**
 * 畫家鄉｜DrawHometown 暫儲、JSON 匯出入與高畫質 PNG 圖檔匯出模組
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});
  const Config = DrawHometown.Config;

  class ExportManager {
    constructor(mapManager, drawingEngine, storyManager) {
      this.mapManager = mapManager;
      this.drawingEngine = drawingEngine;
      this.storyManager = storyManager;
    }

    /**
     * 收集目前完整專案狀態
     */
    collectProjectState() {
      const titleInput = document.getElementById("input-project-title");
      const authorInput = document.getElementById("input-author-name");
      const opacityInput = document.getElementById("input-map-opacity");
      const view = this.mapManager.getView();

      return {
        app: "DrawHometown",
        version: Config.APP_VERSION,
        updatedAt: new Date().toISOString(),
        meta: {
          title: titleInput ? titleInput.value : "我的家鄉故事地圖",
          author: authorInput ? authorInput.value : ""
        },
        map: {
          center: view.center,
          zoom: view.zoom,
          opacity: opacityInput ? Number(opacityInput.value) : 100
        },
        showPinLabels: this.storyManager.showLabels,
        showStoryOrder: this.storyManager.showOrder,
        drawingObjects: this.drawingEngine.exportObjects(),
        stories: this.storyManager.getStories()
      };
    }

    /**
     * 預設暫儲至 localStorage
     */
    saveToLocalStorage() {
      try {
        const state = this.collectProjectState();
        localStorage.setItem(Config.STORAGE_KEY, JSON.stringify(state));
        return true;
      } catch (err) {
        console.warn("自動暫儲失敗（可能超過瀏覽器容量）：", err);
        return false;
      }
    }

    /**
     * 從 localStorage 讀取暫儲資料
     */
    loadFromLocalStorage() {
      try {
        const raw = localStorage.getItem(Config.STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.app === "DrawHometown") {
          return parsed;
        }
        return null;
      } catch (err) {
        console.warn("讀取暫儲資料失敗：", err);
        return null;
      }
    }

    clearLocalStorage() {
      localStorage.removeItem(Config.STORAGE_KEY);
    }

    /**
     * 匯出 JSON 專案檔
     */
    exportJSON() {
      const state = this.collectProjectState();
      const safeTitle = (state.meta.title || "我的家鄉").replace(/[\\/:*?"<>|]/g, "_");
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json;charset=utf-8" });
      this._triggerDownload(URL.createObjectURL(blob), `${safeTitle}_DrawHometown.json`);
    }

    /**
     * 解析並驗證匯入的 JSON 檔案
     */
    parseImportedJSON(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const data = JSON.parse(String(reader.result));
            if (!data || data.app !== "DrawHometown") {
              reject(new Error("這不是有效的「畫家鄉｜DrawHometown」JSON 專案檔"));
              return;
            }
            resolve(data);
          } catch (err) {
            reject(new Error("JSON 檔案格式錯誤，無法讀取"));
          }
        };
        reader.onerror = () => reject(new Error("讀取檔案失敗"));
        reader.readAsText(file, "utf-8");
      });
    }

    /**
     * 合成 2 倍超高畫質 PNG 作品圖檔並回傳 { blob, dataUrl, filename }
     */
    async composePNGResult(layout = "poster") {
      const state = this.collectProjectState();
      const drawCanvas = this.drawingEngine.canvas;
      const stageW = drawCanvas.width || 900;
      const stageH = drawCanvas.height || 600;
      const exportScale = 2;

      // 1. 先繪製 2 倍高畫質的地圖底圖 + 向量繪圖畫布 + 景點圖釘
      const mapStageCanvas = document.createElement("canvas");
      mapStageCanvas.width = stageW * exportScale;
      mapStageCanvas.height = stageH * exportScale;
      const mCtx = mapStageCanvas.getContext("2d");
      mCtx.imageSmoothingEnabled = true;
      mCtx.imageSmoothingQuality = "high";

      mCtx.save();
      mCtx.scale(exportScale, exportScale);

      // 白色背景
      mCtx.fillStyle = "#f1f5f9";
      mCtx.fillRect(0, 0, stageW, stageH);

      // 繪製 Leaflet 地圖圖磚（若目前為標準定位圖）
      const mapOpacity = (state.map.opacity || 100) / 100;
      mCtx.save();
      mCtx.globalAlpha = mapOpacity;
      if (this.mapManager.engine === "leaflet") {
        this._drawLeafletTilesToCanvas(mCtx);
      } else {
        this._drawFallbackGrid(mCtx, stageW, stageH, state.map.center);
      }
      mCtx.restore();

      // 疊加 2 倍向量手繪畫布（不含選取框）
      const cleanDrawCanvas = this.drawingEngine.renderToOffscreenCanvas(exportScale);
      mCtx.drawImage(cleanDrawCanvas, 0, 0, stageW, stageH);

      // 疊加景點圖釘與名稱標籤
      this._drawStoryPinsOnCanvas(
        mCtx,
        state.stories,
        state.showPinLabels !== false,
        state.showStoryOrder !== false
      );
      mCtx.restore();

      // 2. 根據選擇的版面輸出
      let finalCanvas = mapStageCanvas;
      if (layout === "poster") {
        finalCanvas = this._composePosterCanvas(mapStageCanvas, state, exportScale);
      }

      const safeTitle = (state.meta.title || "我的家鄉").replace(/[\\/:*?"<>|]/g, "_");
      const filename = `${safeTitle}_DrawHometown.png`;
      const dataUrl = finalCanvas.toDataURL("image/png");
      const blob = await new Promise((resolve) => finalCanvas.toBlob(resolve, "image/png"));
      return { blob, dataUrl, filename };
    }

    /**
     * 匯出高畫質 PNG 圖檔（支援「家鄉故事海報」與「純地圖畫布」）
     */
    async exportPNG(layout = "poster") {
      const { dataUrl, filename } = await this.composePNGResult(layout);
      this._triggerDownload(dataUrl, filename);
    }

    /**
     * 將目前畫好的作品壓縮編碼為可分享的 URL（#share=...）
     */
    async buildShareURL() {
      const state = this.collectProjectState();
      const compactState = {
        app: "DrawHometown",
        v: Config.APP_VERSION,
        meta: state.meta,
        map: state.map,
        stories: state.stories,
        objs: state.drawingObjects
      };

      const jsonStr = JSON.stringify(compactState);
      const encoded = await this._compressStringToBase64Url(jsonStr);
      const baseUrl = window.location.href.split("#")[0];
      const fullUrl = `${baseUrl}#share=${encoded}`;
      return { url: fullUrl, length: fullUrl.length };
    }

    /**
     * 從網址 Hash 解析分享的作品資料
     */
    async parseShareURL(hash) {
      if (!hash || !hash.startsWith("#share=")) return null;
      const encoded = hash.slice("#share=".length);
      if (!encoded) return null;
      const jsonStr = await this._decompressBase64UrlToString(encoded);
      const data = JSON.parse(jsonStr);
      if (!data || data.app !== "DrawHometown") {
        throw new Error("分享連結格式無效");
      }
      return {
        app: "DrawHometown",
        version: data.v || Config.APP_VERSION,
        meta: data.meta || {},
        map: data.map || {},
        stories: data.stories || [],
        drawingObjects: data.objs || []
      };
    }

    _isCanvasBlank(canvas) {
      const ctx = canvas.getContext("2d");
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] !== 0) return false;
      }
      return true;
    }

    async _compressStringToBase64Url(str) {
      const bytes = new TextEncoder().encode(str);
      if (typeof CompressionStream !== "undefined") {
        const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
        const compressedBuf = await new Response(stream).arrayBuffer();
        return "gz_" + this._uint8ToBase64Url(new Uint8Array(compressedBuf));
      }
      return "raw_" + this._uint8ToBase64Url(bytes);
    }

    async _decompressBase64UrlToString(encoded) {
      if (encoded.startsWith("gz_")) {
        const bytes = this._base64UrlToUint8(encoded.slice(3));
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
        return await new Response(stream).text();
      }
      const raw = encoded.startsWith("raw_") ? encoded.slice(4) : encoded;
      const bytes = this._base64UrlToUint8(raw);
      return new TextDecoder().decode(bytes);
    }

    _uint8ToBase64Url(uint8) {
      let binary = "";
      const chunkSize = 0x8000;
      for (let i = 0; i < uint8.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, uint8.subarray(i, i + chunkSize));
      }
      return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }

    _base64UrlToUint8(base64Url) {
      let b64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    }

    /**
     * 將目前可視區域的 Leaflet 圖磚精準繪製到 Canvas
     */
    _drawLeafletTilesToCanvas(ctx) {
      const mapEl = document.getElementById("leaflet-map");
      if (!mapEl) return;
      const mapRect = mapEl.getBoundingClientRect();
      const tiles = mapEl.querySelectorAll("img.leaflet-tile");

      tiles.forEach((tile) => {
        if (!tile.complete || tile.naturalWidth === 0) return;
        const rect = tile.getBoundingClientRect();
        const x = rect.left - mapRect.left;
        const y = rect.top - mapRect.top;
        try {
          ctx.drawImage(tile, x, y, rect.width, rect.height);
        } catch (err) {
          // 忽略偶發跨網域圖磚錯誤
        }
      });
    }

    _drawFallbackGrid(ctx, w, h, center) {
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.fillStyle = "#475569";
      ctx.font = '600 13px "Noto Sans TC", sans-serif';
      ctx.fillText(
        `中心座標：${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}（建議切換至標準定位圖以匯出完整街道底圖）`,
        16,
        h - 16
      );
    }

    _drawStoryPinsOnCanvas(ctx, stories, showLabels = true, showOrder = true) {
      stories.forEach((story, idx) => {
        const pt = this.mapManager.latLngToContainerPoint(story.lat, story.lng);
        const cat = Config.STORY_CATEGORIES.find((c) => c.id === story.category) || Config.STORY_CATEGORIES[0];

        // 圓形標記徽章
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y - 14, 15, 0, Math.PI * 2);
        ctx.fillStyle = cat.color;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();

        // Font Awesome 圖示
        ctx.fillStyle = "#ffffff";
        ctx.font = '900 13px "Font Awesome 6 Free"';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(cat.unicode, pt.x, pt.y - 14);

        // 景點名稱標籤（依使用者選擇是否顯示名稱與順序）
        if (showLabels) {
          const label = showOrder ? `${idx + 1}. ${story.name}` : story.name;
          ctx.font = '700 12px "Noto Sans TC", sans-serif';
          const textW = ctx.measureText(label).width;
          const boxW = textW + 14;
          const boxH = 22;
          const boxX = pt.x - boxW / 2;
          const boxY = pt.y + 4;

          ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
          this._roundRect(ctx, boxX, boxY, boxW, boxH, 6);
          ctx.fill();

          ctx.fillStyle = "#ffffff";
          ctx.fillText(label, pt.x, boxY + boxH / 2 + 1);
        }
        ctx.restore();
      });
    }

    /**
     * 合成 2 倍超高畫質「家鄉故事海報」版面
     */
    _composePosterCanvas(mapCanvas, state, scale = 2) {
      const logicalMapW = mapCanvas.width / scale;
      const logicalMapH = mapCanvas.height / scale;

      const padding = 32;
      const headerH = 84;
      const stories = state.stories || [];
      const showOrder = state.showStoryOrder !== false;
      const cols = 2;
      const rows = stories.length > 0 ? Math.ceil(stories.length / cols) : 0;
      const storyCardH = 92;
      const storiesSectionH = rows > 0 ? 48 + rows * (storyCardH + 12) : 0;
      const footerH = 44;

      const posterW = Math.max(820, logicalMapW + padding * 2);
      const posterH = headerH + logicalMapH + storiesSectionH + footerH + padding;

      const poster = document.createElement("canvas");
      poster.width = Math.round(posterW * scale);
      poster.height = Math.round(posterH * scale);
      const ctx = poster.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.scale(scale, scale);

      // 海報背景
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, posterW, posterH);

      // 頂部標題橫幅
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, 0, posterW, headerH);

      ctx.fillStyle = "#ffffff";
      ctx.font = '900 26px "Noto Sans TC", sans-serif';
      ctx.fillText(state.meta.title || "我的家鄉故事地圖", padding, 42);

      ctx.fillStyle = "#94a3b8";
      ctx.font = '500 14px "Noto Sans TC", sans-serif';
      const authorText = state.meta.author ? `創作者：${state.meta.author} ｜ ` : "";
      ctx.fillText(`${authorText}畫家鄉｜DrawHometown`, padding, 66);

      // 中央地圖畫作框（以高畫質繪製於邏輯尺寸區域）
      const mapX = (posterW - logicalMapW) / 2;
      const mapY = headerH + 18;
      ctx.save();
      ctx.shadowColor = "rgba(15, 23, 42, 0.15)";
      ctx.shadowBlur = 14;
      ctx.drawImage(mapCanvas, mapX, mapY, logicalMapW, logicalMapH);
      ctx.restore();

      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.strokeRect(mapX, mapY, logicalMapW, logicalMapH);

      // 下方家鄉故事圖例卡片
      if (stories.length > 0) {
        const startY = mapY + logicalMapH + 28;
        ctx.fillStyle = "#1e293b";
        ctx.font = '700 18px "Noto Sans TC", sans-serif';
        ctx.fillText(`家鄉景點故事集（共 ${stories.length} 處）`, padding, startY);

        const cardW = (posterW - padding * 2 - 16) / cols;
        stories.forEach((story, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const cx = padding + col * (cardW + 16);
          const cy = startY + 16 + row * (storyCardH + 12);
          const cat = Config.STORY_CATEGORIES.find((c) => c.id === story.category) || Config.STORY_CATEGORIES[0];

          ctx.fillStyle = "#ffffff";
          this._roundRect(ctx, cx, cy, cardW, storyCardH, 10);
          ctx.fill();
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = 1;
          ctx.stroke();

          // 色條與圖示
          ctx.fillStyle = cat.color;
          this._roundRect(ctx, cx + 12, cy + 12, 24, 24, 6);
          ctx.fill();

          ctx.fillStyle = "#ffffff";
          ctx.font = '900 12px "Font Awesome 6 Free"';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(cat.unicode, cx + 24, cy + 24);

          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.fillStyle = "#0f172a";
          ctx.font = '700 14px "Noto Sans TC", sans-serif';
          const titlePrefix = showOrder ? `${idx + 1}. ` : "";
          ctx.fillText(`${titlePrefix}${story.name}`, cx + 44, cy + 29);

          // 故事摘要（支援 2 行自動換行）
          ctx.fillStyle = "#475569";
          ctx.font = '400 12px "Noto Sans TC", sans-serif';
          const rawText = (story.content || "").replace(/\s+/g, " ").trim();
          this._drawWrappedText(ctx, rawText, cx + 14, cy + 54, cardW - 28, 18, 2);
        });
      }

      // 海報頁尾
      ctx.fillStyle = "#64748b";
      ctx.font = '500 12px "Noto Sans TC", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("畫家鄉｜DrawHometown  •  Copyright © Liyuchiutiger Gongminshen", posterW / 2, posterH - 16);

      return poster;
    }

    _drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
      if (!text) return;
      let line = "";
      let lineCount = 0;
      for (let i = 0; i < text.length; i++) {
        const testLine = line + text[i];
        if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
          lineCount++;
          if (lineCount >= maxLines) {
            ctx.fillText(line.slice(0, -1) + "...", x, y + (lineCount - 1) * lineHeight);
            return;
          }
          ctx.fillText(line, x, y + (lineCount - 1) * lineHeight);
          line = text[i];
        } else {
          line = testLine;
        }
      }
      if (line) {
        ctx.fillText(line, x, y + lineCount * lineHeight);
      }
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    _triggerDownload(url, filename) {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }

  DrawHometown.ExportManager = ExportManager;
})(window);
