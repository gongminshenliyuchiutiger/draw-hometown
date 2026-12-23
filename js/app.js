/**
 * 畫家鄉｜DrawHometown 主應用程式控制器
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});
  const Config = DrawHometown.Config;

  class App {
    constructor() {
      this.currentMode = "draw"; // pan | draw | pin
      this.pendingTextPos = null;
      this.autosaveTimer = null;

      this.mapManager = new DrawHometown.MapManager();
      this.drawingEngine = null;
      this.storyManager = null;
      this.exportManager = null;
      this.mascotController = null;
    }

    async init() {
      this._initUIOptions();

      this.drawingEngine = new DrawHometown.DrawingEngine("draw-canvas", {
        onChange: () => this._scheduleAutosave(),
        onTextRequest: (x, y) => this._openTextModal(x, y),
        onHistoryUpdate: ({ canUndo, canRedo }) => {
          document.getElementById("btn-undo").disabled = !canUndo;
          document.getElementById("btn-redo").disabled = !canRedo;
        }
      });

      this.storyManager = new DrawHometown.StoryManager(this.mapManager, {
        onChange: () => this._scheduleAutosave(),
        onEditStory: (story) => this._openStoryModal(story)
      });

      this.exportManager = new DrawHometown.ExportManager(
        this.mapManager,
        this.drawingEngine,
        this.storyManager
      );

      this.mascotController = new DrawHometown.MascotController("mascot-widget");

      // 嘗試載入預設暫儲
      const saved = this.exportManager.loadFromLocalStorage();
      await this.mapManager.init({
        center: saved && saved.map && saved.map.center ? saved.map.center : Config.DEFAULT_CENTER,
        zoom: saved && saved.map && saved.map.zoom ? saved.map.zoom : Config.DEFAULT_ZOOM,
        onViewChange: () => this._scheduleAutosave()
      });

      if (saved) {
        await this._applyProjectState(saved, false);
        this.showToast("已自動載入您上次暫儲的家鄉創作", "success");
      }

      this._bindEvents();
      this.setMode("draw");
    }

    /**
     * 動態產生調色盤、印章與故事分類選項
     */
    _initUIOptions() {
      // 調色盤
      const paletteEl = document.getElementById("color-palette");
      Config.COLORS.forEach((hex, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "color-swatch" + (idx === 0 ? " active" : "");
        btn.style.backgroundColor = hex;
        btn.title = hex;
        btn.addEventListener("click", () => {
          document.querySelectorAll(".color-swatch").forEach((s) => s.classList.remove("active"));
          btn.classList.add("active");
          this.drawingEngine.color = hex;
          document.getElementById("input-custom-color").value = hex;
        });
        paletteEl.appendChild(btn);
      });

      // 印章選項
      const stampGrid = document.getElementById("stamp-grid");
      Config.STAMPS.forEach((stamp, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "stamp-item" + (idx === 0 ? " active" : "");
        btn.innerHTML = `<i class="${stamp.icon}"></i><span>${stamp.label}</span>`;
        btn.addEventListener("click", () => {
          document.querySelectorAll(".stamp-item").forEach((s) => s.classList.remove("active"));
          btn.classList.add("active");
          this.drawingEngine.activeStamp = stamp;
        });
        stampGrid.appendChild(btn);
      });

      // 故事分類下拉選單
      const catSelect = document.getElementById("story-category");
      Config.STORY_CATEGORIES.forEach((cat) => {
        const opt = document.createElement("option");
        opt.value = cat.id;
        opt.textContent = cat.label;
        catSelect.appendChild(opt);
      });
    }

    _bindEvents() {
      // 視窗縮放時同步畫布與地圖
      window.addEventListener("resize", () => {
        this.drawingEngine.resize();
        this.mapManager.invalidateSize();
      });

      // 操作模式切換
      document.querySelectorAll(".mode-btn").forEach((btn) => {
        btn.addEventListener("click", () => this.setMode(btn.dataset.mode));
      });

      // 繪圖工具切換
      document.querySelectorAll(".tool-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.querySelectorAll(".tool-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          const tool = btn.dataset.tool;
          this.drawingEngine.tool = tool;
          document.getElementById("stamp-picker-section").classList.toggle("hidden", tool !== "stamp");
          this.setMode("draw");
        });
      });

      // 自訂顏色與筆刷粗細
      document.getElementById("input-custom-color").addEventListener("input", (e) => {
        this.drawingEngine.color = e.target.value;
        document.querySelectorAll(".color-swatch").forEach((s) => s.classList.remove("active"));
      });

      document.getElementById("input-brush-size").addEventListener("input", (e) => {
        const val = Number(e.target.value);
        this.drawingEngine.brushSize = val;
        document.getElementById("brush-size-label").textContent = String(val);
      });

      document.getElementById("input-map-opacity").addEventListener("input", (e) => {
        const val = Number(e.target.value);
        this.mapManager.setOpacity(val);
        document.getElementById("map-opacity-label").textContent = String(val);
        this._scheduleAutosave();
      });

      // Undo / Redo
      document.getElementById("btn-undo").addEventListener("click", () => this.drawingEngine.undo());
      document.getElementById("btn-redo").addEventListener("click", () => this.drawingEngine.redo());

      // 地圖搜尋與定位
      const searchInput = document.getElementById("input-search-place");
      const doSearch = async () => {
        try {
          this.showToast("正在搜尋地點...", "info");
          const res = await this.mapManager.searchPlace(searchInput.value);
          this.showToast(`已定位至：${res.displayName.split(",")[0]}`, "success");
          this._scheduleAutosave();
        } catch (err) {
          this.showToast(err.message, "danger");
        }
      };
      document.getElementById("btn-search-place").addEventListener("click", doSearch);
      searchInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          doSearch();
        }
      });

      document.getElementById("btn-locate-me").addEventListener("click", async () => {
        try {
          this.showToast("正在取得您的 GPS 位置...", "info");
          await this.mapManager.locateMe();
          this.showToast("已定位至您目前的位置！", "success");
          this._scheduleAutosave();
        } catch (err) {
          this.showToast(err.message, "danger");
        }
      });

      // 右側浮動地圖控制
      document.getElementById("btn-zoom-in").addEventListener("click", () => this.mapManager.zoomIn());
      document.getElementById("btn-zoom-out").addEventListener("click", () => this.mapManager.zoomOut());
      document.getElementById("btn-toggle-map-style").addEventListener("click", () => {
        const styleName = this.mapManager.toggleStyle();
        this.showToast(`已切換底圖樣式：${styleName}`, "info");
      });

      // 點擊畫布放置景點故事圖釘
      document.getElementById("draw-canvas").addEventListener("click", (e) => {
        if (this.currentMode !== "pin") return;
        const rect = e.target.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const latLng = this.mapManager.containerPointToLatLng(x, y);
        this._openStoryModal(null, latLng);
      });

      document.getElementById("btn-add-story-mode").addEventListener("click", () => {
        this.setMode("pin");
        this._closeMobileDrawers();
        this.showToast("請在地圖上點擊想要標註的景點位置", "info");
      });

      // 作品標題與作者名稱變動自動暫儲
      document.getElementById("input-project-title").addEventListener("input", () => this._scheduleAutosave());
      document.getElementById("input-author-name").addEventListener("input", () => this._scheduleAutosave());

      // 故事表單送出與刪除
      document.getElementById("form-story").addEventListener("submit", (e) => {
        e.preventDefault();
        const id = document.getElementById("story-id").value;
        const payload = {
          name: document.getElementById("story-name").value,
          category: document.getElementById("story-category").value,
          mood: document.getElementById("story-mood").value,
          content: document.getElementById("story-content").value,
          lat: document.getElementById("story-lat").value,
          lng: document.getElementById("story-lng").value
        };

        if (id) {
          this.storyManager.updateStory(id, payload);
          this.showToast("已更新景點故事", "success");
        } else {
          this.storyManager.addStory(payload);
          this.showToast("已新增家鄉景點故事！", "success");
        }
        this._closeModal("modal-story");
      });

      document.getElementById("btn-delete-story").addEventListener("click", () => {
        const id = document.getElementById("story-id").value;
        if (!id) return;
        if (confirm("確定要刪除這個家鄉景點故事嗎？")) {
          this.storyManager.deleteStory(id);
          this._closeModal("modal-story");
          this.showToast("已刪除景點故事", "info");
        }
      });

      // 文字標籤表單
      document.getElementById("form-text-input").addEventListener("submit", (e) => {
        e.preventDefault();
        const text = document.getElementById("input-canvas-text").value;
        if (this.pendingTextPos && text.trim()) {
          this.drawingEngine.drawText(this.pendingTextPos.x, this.pendingTextPos.y, text.trim());
        }
        this._closeModal("modal-text-input");
      });

      // Google Maps 設定彈窗
      document.getElementById("btn-map-settings").addEventListener("click", () => {
        document.getElementById("input-gmaps-key").value = this.mapManager.gmapsKey || "";
        document.getElementById("select-map-engine").value = this.mapManager.engine || "leaflet";
        this._openModal("modal-map-settings");
      });

      document.getElementById("btn-clear-gmaps-key").addEventListener("click", () => {
        document.getElementById("input-gmaps-key").value = "";
        document.getElementById("select-map-engine").value = "leaflet";
      });

      document.getElementById("btn-save-map-settings").addEventListener("click", async () => {
        const engine = document.getElementById("select-map-engine").value;
        const key = document.getElementById("input-gmaps-key").value;
        try {
          await this.mapManager.updateSettings(engine, key);
          this.storyManager.render();
          this._closeModal("modal-map-settings");
          this.showToast(
            engine === "google" ? "已成功切換至 Google Maps！" : "已切換至標準定位圖",
            "success"
          );
        } catch (err) {
          this.showToast(err.message, "danger");
        }
      });

      // 匯出 JSON / 匯入 JSON
      document.getElementById("btn-export-json").addEventListener("click", () => {
        this.exportManager.exportJSON();
        this.showToast("已匯出 JSON 專案檔，下次可匯入繼續編輯！", "success");
      });

      const fileInput = document.getElementById("file-import-json");
      document.getElementById("btn-import-json").addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const data = await this.exportManager.parseImportedJSON(file);
          await this._applyProjectState(data, true);
          this.showToast("已成功匯入 JSON 專案，可以繼續創作囉！", "success");
        } catch (err) {
          this.showToast(err.message, "danger");
        } finally {
          fileInput.value = "";
        }
      });

      // 匯出圖檔
      document.getElementById("btn-export-image").addEventListener("click", () => {
        this._openModal("modal-export-image");
      });

      document.getElementById("btn-confirm-export-png").addEventListener("click", async () => {
        const checked = document.querySelector('input[name="export-layout"]:checked');
        const layout = checked ? checked.value : "poster";
        this._closeModal("modal-export-image");
        this.showToast("正在合成高畫質圖檔...", "info");
        await this.exportManager.exportPNG(layout);
        this.showToast("圖檔匯出完成！", "success");
      });

      // 一鍵清除
      document.getElementById("btn-clear-all").addEventListener("click", () => {
        if (confirm("確定要一鍵清除所有手繪創作、景點故事與暫儲紀錄嗎？此動作無法復原！")) {
          this.drawingEngine.clear(true);
          this.storyManager.clearAll();
          document.getElementById("input-project-title").value = "我的家鄉故事地圖";
          document.getElementById("input-author-name").value = "";
          document.getElementById("input-map-opacity").value = "100";
          document.getElementById("map-opacity-label").textContent = "100";
          this.mapManager.setOpacity(100);
          this.exportManager.clearLocalStorage();
          this.showToast("已一鍵清除所有內容，重新開始創作吧！", "warning");
        }
      });

      // 關閉彈窗按鈕
      document.querySelectorAll(".modal-close").forEach((btn) => {
        btn.addEventListener("click", () => this._closeModal(btn.dataset.close));
      });

      // RWD 側欄開關
      const toolsSidebar = document.getElementById("tools-sidebar");
      const storiesSidebar = document.getElementById("stories-sidebar");

      document.getElementById("btn-toggle-tools").addEventListener("click", () => {
        storiesSidebar.classList.remove("open");
        toolsSidebar.classList.toggle("open");
      });
      document.getElementById("btn-close-tools").addEventListener("click", () => {
        toolsSidebar.classList.remove("open");
      });

      document.getElementById("btn-toggle-stories").addEventListener("click", () => {
        toolsSidebar.classList.remove("open");
        storiesSidebar.classList.toggle("open");
      });
      document.getElementById("btn-close-stories").addEventListener("click", () => {
        storiesSidebar.classList.remove("open");
      });
    }

    setMode(mode) {
      this.currentMode = mode;
      document.querySelectorAll(".mode-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.mode === mode);
      });

      const canvas = document.getElementById("draw-canvas");
      canvas.classList.remove("mode-pan", "mode-draw", "mode-pin");
      canvas.classList.add("mode-" + mode);

      const hintEl = document.getElementById("mode-hint-text");
      if (hintEl) {
        if (mode === "pan") {
          hintEl.textContent = "目前為「移動地圖」模式：可自由拖曳與滾輪縮放地圖，尋找您的家鄉位置。";
        } else if (mode === "draw") {
          hintEl.textContent = "目前為「畫家鄉」模式：可直接在地圖上繪圖；若要移動地圖，請切換至「移動地圖」或使用右側 +/- 按鈕。";
        } else if (mode === "pin") {
          hintEl.textContent = "目前為「標註故事」模式：請直接點擊地圖上喜愛的景點位置，寫下您的家鄉故事！";
        }
      }
    }

    _openStoryModal(story = null, latLng = null) {
      const titleEl = document.getElementById("modal-story-title");
      const idEl = document.getElementById("story-id");
      const nameEl = document.getElementById("story-name");
      const catEl = document.getElementById("story-category");
      const moodEl = document.getElementById("story-mood");
      const contentEl = document.getElementById("story-content");
      const latEl = document.getElementById("story-lat");
      const lngEl = document.getElementById("story-lng");
      const coordText = document.getElementById("story-coord-text");
      const delBtn = document.getElementById("btn-delete-story");

      if (story) {
        titleEl.innerHTML = '<i class="fa-solid fa-pen-to-square"></i> 編輯家鄉景點故事';
        idEl.value = story.id;
        nameEl.value = story.name;
        catEl.value = story.category;
        moodEl.value = String(story.mood);
        contentEl.value = story.content;
        latEl.value = story.lat;
        lngEl.value = story.lng;
        coordText.textContent = `經緯度：${Number(story.lat).toFixed(5)}, ${Number(story.lng).toFixed(5)}`;
        delBtn.classList.remove("hidden");
      } else {
        titleEl.innerHTML = '<i class="fa-solid fa-map-pin"></i> 標註家鄉景點與故事';
        idEl.value = "";
        nameEl.value = "";
        catEl.value = Config.STORY_CATEGORIES[0].id;
        moodEl.value = "5";
        contentEl.value = "";
        latEl.value = latLng.lat;
        lngEl.value = latLng.lng;
        coordText.textContent = `經緯度：${latLng.lat.toFixed(5)}, ${latLng.lng.toFixed(5)}`;
        delBtn.classList.add("hidden");
      }

      this._openModal("modal-story");
      setTimeout(() => nameEl.focus(), 80);
    }

    _openTextModal(x, y) {
      this.pendingTextPos = { x, y };
      const input = document.getElementById("input-canvas-text");
      input.value = "";
      this._openModal("modal-text-input");
      setTimeout(() => input.focus(), 80);
    }

    _openModal(id) {
      document.getElementById(id).classList.remove("hidden");
    }

    _closeModal(id) {
      document.getElementById(id).classList.add("hidden");
    }

    _closeMobileDrawers() {
      document.getElementById("tools-sidebar").classList.remove("open");
      document.getElementById("stories-sidebar").classList.remove("open");
    }

    async _applyProjectState(state, saveAfter = true) {
      if (state.meta) {
        document.getElementById("input-project-title").value = state.meta.title || "我的家鄉故事地圖";
        document.getElementById("input-author-name").value = state.meta.author || "";
      }
      if (state.map) {
        if (state.map.center) {
          this.mapManager.setView(state.map.center.lat, state.map.center.lng, state.map.zoom || Config.DEFAULT_ZOOM);
        }
        const opacity = typeof state.map.opacity === "number" ? state.map.opacity : 100;
        document.getElementById("input-map-opacity").value = String(opacity);
        document.getElementById("map-opacity-label").textContent = String(opacity);
        this.mapManager.setOpacity(opacity);
      }
      if (state.drawingDataUrl) {
        await this.drawingEngine.loadFromDataURL(state.drawingDataUrl);
      } else {
        this.drawingEngine.clear(false);
      }
      this.storyManager.setStories(state.stories || []);
      if (saveAfter) {
        this.exportManager.saveToLocalStorage();
      }
    }

    _scheduleAutosave() {
      const statusEl = document.getElementById("autosave-status");
      if (statusEl) {
        statusEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 暫儲中...';
      }
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = setTimeout(() => {
        const ok = this.exportManager.saveToLocalStorage();
        if (statusEl) {
          statusEl.innerHTML = ok
            ? '<i class="fa-solid fa-cloud-check"></i> 已自動暫儲'
            : '<i class="fa-solid fa-triangle-exclamation"></i> 暫儲空間不足';
        }
      }, 450);
    }

    showToast(message, type = "info") {
      const container = document.getElementById("toast-container");
      if (!container) return;

      const iconMap = {
        success: "fa-solid fa-circle-check",
        danger: "fa-solid fa-circle-exclamation",
        warning: "fa-solid fa-triangle-exclamation",
        info: "fa-solid fa-circle-info"
      };

      const toast = document.createElement("div");
      toast.className = `toast toast-${type}`;
      toast.innerHTML = `<i class="${iconMap[type] || iconMap.info}"></i><span></span>`;
      toast.querySelector("span").textContent = message;
      container.appendChild(toast);

      setTimeout(() => {
        toast.remove();
      }, 3200);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const app = new App();
    global.__drawHometownApp = app;
    app.init();
  });
})(window);
