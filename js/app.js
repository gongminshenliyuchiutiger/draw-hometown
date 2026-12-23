/**
 * 畫家鄉｜DrawHometown 主應用程式控制器
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});
  const Config = DrawHometown.Config;

  class App {
    constructor() {
      this.currentMode = "pan"; // pan | draw | pin
      this.pendingTextPos = null;
      this.editingTextId = null;
      this.autosaveTimer = null;

      this.mapManager = new DrawHometown.MapManager();
      this.drawingEngine = null;
      this.storyManager = null;
      this.exportManager = null;
      this.mascotController = null;
    }

    async init() {
      this._initUIOptions();
      DrawHometown.I18n.applyToDOM();

      this.drawingEngine = new DrawHometown.DrawingEngine("draw-canvas", this.mapManager, {
        onChange: () => this._scheduleAutosave(),
        onTextRequest: (x, y) => this._openTextModal(x, y),
        onEditTextRequest: (textObj) => this._openEditTextModal(textObj),
        onHistoryUpdate: ({ canUndo, canRedo }) => {
          document.getElementById("btn-undo").disabled = !canUndo;
          document.getElementById("btn-redo").disabled = !canRedo;
        },
        onSelectionChange: (sel) => this._updateSelectionToolbar(sel)
      });

      this.storyManager = new DrawHometown.StoryManager(this.mapManager, {
        onChange: () => this._scheduleAutosave(),
        onEditStory: (story) => this._openStoryModal(story),
        onPositionChange: () => this.showToast("已更新景點標註位置", "success")
      });

      this.exportManager = new DrawHometown.ExportManager(
        this.mapManager,
        this.drawingEngine,
        this.storyManager
      );

      this.mascotController = new DrawHometown.MascotController("mascot-widget");

      // 優先檢查網址是否帶有分享作品參數（#share=...），否則載入預設暫儲
      let initialProject = null;
      let loadedFromShare = false;
      if (window.location.hash && window.location.hash.startsWith("#share=")) {
        try {
          initialProject = await this.exportManager.parseShareURL(window.location.hash);
          loadedFromShare = Boolean(initialProject);
        } catch (err) {
          this.showToast("分享連結解析失敗，已載入本機暫儲作品", "warning");
        }
      }
      if (!initialProject) {
        initialProject = this.exportManager.loadFromLocalStorage();
      }

      await this.mapManager.init({
        center: initialProject && initialProject.map && initialProject.map.center
          ? initialProject.map.center
          : Config.DEFAULT_CENTER,
        zoom: initialProject && initialProject.map && initialProject.map.zoom
          ? initialProject.map.zoom
          : Config.DEFAULT_ZOOM,
        onRenderSync: () => this.drawingEngine.render(),
        onViewChange: () => this._scheduleAutosave()
      });

      if (initialProject) {
        await this._applyProjectState(initialProject, !loadedFromShare);
        if (loadedFromShare) {
          const title = (initialProject.meta && initialProject.meta.title) || "我的家鄉故事地圖";
          this.showToast(`已載入分享的家鄉作品：《${title}》`, "success");
        } else {
          this.showToast("已自動載入您上次暫儲的家鄉創作", "success");
        }
      }

      this._bindEvents();
      this.setMode("pan");
    }

    /**
     * 動態產生調色盤、印章與故事分類選項
     */
    _initUIOptions() {
      // 調色盤
      const paletteEl = document.getElementById("color-palette");
      paletteEl.innerHTML = "";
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
          // 若目前有選取物件，事後同步變更其顏色
          if (this.drawingEngine.selectedIds.size > 0) {
            this.drawingEngine.updateSelectedStyle({ color: hex }, true);
            const selPicker = document.getElementById("sel-color-picker");
            if (selPicker) selPicker.value = hex;
          }
        });
        paletteEl.appendChild(btn);
      });

      this._renderDynamicI18nOptions();
    }

    /**
     * 依目前語言渲染印章與分類下拉選單
     */
    _renderDynamicI18nOptions() {
      const I18n = DrawHometown.I18n;

      // 印章選項
      const stampGrid = document.getElementById("stamp-grid");
      const activeStampId = (this.drawingEngine && this.drawingEngine.activeStamp && this.drawingEngine.activeStamp.id) || Config.STAMPS[0].id;
      stampGrid.innerHTML = "";
      Config.STAMPS.forEach((stamp) => {
        const label = I18n.t("stamp_" + stamp.id);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "stamp-item" + (stamp.id === activeStampId ? " active" : "");
        btn.innerHTML = `<i class="${stamp.icon}"></i><span>${label}</span>`;
        btn.addEventListener("click", () => {
          document.querySelectorAll(".stamp-item").forEach((s) => s.classList.remove("active"));
          btn.classList.add("active");
          this.drawingEngine.activeStamp = stamp;
        });
        stampGrid.appendChild(btn);
      });

      // 故事分類下拉選單
      const catSelect = document.getElementById("story-category");
      const prevVal = catSelect.value || Config.STORY_CATEGORIES[0].id;
      catSelect.innerHTML = "";
      Config.STORY_CATEGORIES.forEach((cat) => {
        const opt = document.createElement("option");
        opt.value = cat.id;
        opt.textContent = I18n.t("cat_" + cat.id);
        catSelect.appendChild(opt);
      });
      catSelect.value = prevVal;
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
          this.drawingEngine.setTool(tool);
          document.getElementById("stamp-picker-section").classList.toggle("hidden", tool !== "stamp");
          this.setMode("draw");
        });
      });

      // 選取物件工具列（改色、改粗細、編輯文字、群組、解散、刪除）與 Delete 鍵快捷刪除
      const selColorPicker = document.getElementById("sel-color-picker");
      const selSizeSlider = document.getElementById("sel-size-slider");

      selColorPicker.addEventListener("input", (e) => {
        this.drawingEngine.updateSelectedStyle({ color: e.target.value }, false);
      });
      selColorPicker.addEventListener("change", () => {
        this.drawingEngine.commitStyleChange();
      });

      selSizeSlider.addEventListener("input", (e) => {
        const val = Number(e.target.value);
        this.drawingEngine.updateSelectedStyle({ brushSize: val }, false);
        document.getElementById("input-brush-size").value = String(val);
        document.getElementById("brush-size-label").textContent = String(val);
      });
      selSizeSlider.addEventListener("change", () => {
        this.drawingEngine.commitStyleChange();
      });

      document.getElementById("btn-edit-selected-text").addEventListener("click", () => {
        const textObj = this.drawingEngine.getSingleSelectedTextObject();
        if (textObj) {
          this._openEditTextModal(textObj);
        }
      });
      document.getElementById("btn-group-selected").addEventListener("click", () => {
        if (this.drawingEngine.groupSelected()) {
          this.showToast("已將選取的物件設為群組！", "success");
        }
      });
      document.getElementById("btn-ungroup-selected").addEventListener("click", () => {
        if (this.drawingEngine.ungroupSelected()) {
          this.showToast("已解散群組", "info");
        }
      });
      document.getElementById("btn-delete-selected").addEventListener("click", () => {
        if (this.drawingEngine.deleteSelected()) {
          this.showToast("已刪除選取的物件", "info");
        }
      });
      window.addEventListener("keydown", (e) => {
        if (e.key !== "Delete" && e.key !== "Backspace") return;
        const tag = (document.activeElement && document.activeElement.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (this.drawingEngine.deleteSelected()) {
          e.preventDefault();
          this.showToast("已刪除選取的物件", "info");
        }
      });

      // 自訂顏色與筆刷粗細（若選取狀態下有選中物件，亦會事後同步修改）
      const customColorInput = document.getElementById("input-custom-color");
      customColorInput.addEventListener("input", (e) => {
        this.drawingEngine.color = e.target.value;
        document.querySelectorAll(".color-swatch").forEach((s) => s.classList.remove("active"));
        if (this.drawingEngine.selectedIds.size > 0) {
          this.drawingEngine.updateSelectedStyle({ color: e.target.value }, false);
          document.getElementById("sel-color-picker").value = e.target.value;
        }
      });
      customColorInput.addEventListener("change", () => {
        if (this.drawingEngine.selectedIds.size > 0) {
          this.drawingEngine.commitStyleChange();
        }
      });

      const brushSizeInput = document.getElementById("input-brush-size");
      brushSizeInput.addEventListener("input", (e) => {
        const val = Number(e.target.value);
        this.drawingEngine.brushSize = val;
        document.getElementById("brush-size-label").textContent = String(val);
        if (this.drawingEngine.selectedIds.size > 0) {
          this.drawingEngine.updateSelectedStyle({ brushSize: val }, false);
          document.getElementById("sel-size-slider").value = String(val);
        }
      });
      brushSizeInput.addEventListener("change", () => {
        if (this.drawingEngine.selectedIds.size > 0) {
          this.drawingEngine.commitStyleChange();
        }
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
      const searchBanner = document.getElementById("search-location-banner");
      const searchNameEl = document.getElementById("search-location-name");

      const showSearchedPlace = (lat, lng, label) => {
        this.mapManager.showSearchMarker(lat, lng, label);
        if (searchNameEl) searchNameEl.textContent = label;
        if (searchBanner) searchBanner.classList.remove("hidden");
      };

      const hideSearchedPlace = () => {
        this.mapManager.clearSearchMarker();
        if (searchBanner) searchBanner.classList.add("hidden");
      };

      const doSearch = async () => {
        try {
          this.showToast("正在搜尋地點...", "info");
          const res = await this.mapManager.searchPlace(searchInput.value);
          const shortName = res.isCoords
            ? res.displayName
            : (res.displayName || searchInput.value).split(",")[0].trim();
          showSearchedPlace(res.lat, res.lng, shortName);
          this.showToast(`已定位至：${shortName}`, "success");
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
          const pos = await this.mapManager.locateMe();
          showSearchedPlace(pos.lat, pos.lng, "我目前的位置");
          this.showToast("已定位至您目前的位置！", "success");
          this._scheduleAutosave();
        } catch (err) {
          this.showToast(err.message, "danger");
        }
      });

      document.getElementById("btn-pin-searched-place").addEventListener("click", () => {
        const loc = this.mapManager.lastSearchLocation;
        if (!loc) return;
        this._openStoryModal(null, { lat: loc.lat, lng: loc.lng }, loc.name);
      });

      document.getElementById("btn-clear-search-pin").addEventListener("click", hideSearchedPlace);

      // 右側浮動地圖控制
      document.getElementById("btn-zoom-in").addEventListener("click", () => this.mapManager.zoomIn());
      document.getElementById("btn-zoom-out").addEventListener("click", () => this.mapManager.zoomOut());
      document.getElementById("btn-toggle-map-style").addEventListener("click", () => {
        const styleName = this.mapManager.toggleStyle();
        this.showToast(`已切換底圖樣式：${styleName}`, "info");
      });

      // 點擊或拖曳畫布上的標註圖釘 + 右鍵拖曳地圖 + 滾輪縮放地圖 + 標註前預覽游標
      this._bindCanvasMapInteractions();

      document.getElementById("btn-add-story-mode").addEventListener("click", () => {
        this.setMode("pin");
        this._closeMobileDrawers();
        this.showToast("請在地圖上點擊想要標註的景點位置", "info");
      });

      document.getElementById("toggle-show-pin-labels").addEventListener("change", (e) => {
        this.storyManager.setShowLabels(e.target.checked);
        this._scheduleAutosave();
      });

      document.getElementById("toggle-show-story-order").addEventListener("change", (e) => {
        this.storyManager.setShowOrder(e.target.checked);
        this._scheduleAutosave();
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
          this.mapManager.clearSearchMarker();
          const searchBanner = document.getElementById("search-location-banner");
          if (searchBanner) searchBanner.classList.add("hidden");
          this.showToast("已新增家鄉景點！", "success");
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

      // 文字標籤表單（支援新增與再次編輯）
      document.getElementById("form-text-input").addEventListener("submit", (e) => {
        e.preventDefault();
        const text = document.getElementById("input-canvas-text").value;
        if (this.editingTextId && text.trim()) {
          this.drawingEngine.updateTextObject(this.editingTextId, text.trim());
          this.editingTextId = null;
          this.showToast("已更新文字內容", "success");
        } else if (this.pendingTextPos && text.trim()) {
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

      // 分享網站功能
      this._bindShareEvents();

      // 中英雙語切換
      const langBtn = document.getElementById("btn-toggle-lang");
      if (langBtn) {
        langBtn.addEventListener("click", () => {
          const nextLang = DrawHometown.I18n.toggle();
          this._renderDynamicI18nOptions();
          this.storyManager.render();
          this.setMode(this.currentMode);
          this.showToast(nextLang === "en" ? "Switched to English" : "已切換為繁體中文", "info");
        });
      }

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

      const pinPreview = document.getElementById("pin-cursor-preview");
      if (pinPreview && mode !== "pin") {
        pinPreview.classList.add("hidden");
      }

      const hintEl = document.getElementById("mode-hint-text");
      if (hintEl) {
        const I18n = DrawHometown.I18n;
        if (mode === "pan") {
          hintEl.textContent = I18n.t("hintPan");
        } else if (mode === "draw") {
          hintEl.textContent = I18n.t("hintDraw");
        } else if (mode === "pin") {
          hintEl.textContent = I18n.t("hintPin");
        }
      }
    }

    /**
     * 綁定畫布與地圖的互動：右鍵拖曳地圖、滾輪縮放、標註前預覽圖示、拖曳現有標註
     */
    _bindCanvasMapInteractions() {
      const canvas = document.getElementById("draw-canvas");
      const stage = canvas.parentElement;
      const pinPreview = document.getElementById("pin-cursor-preview");
      const previewLabel = pinPreview ? pinPreview.querySelector(".pin-preview-label") : null;

      let isRightPanning = false;
      let lastPanX = 0;
      let lastPanY = 0;

      let draggingStory = null;
      let dragMoved = false;
      let dragStartX = 0;
      let dragStartY = 0;

      // 阻止畫布與地圖右鍵預設選單
      stage.addEventListener("contextmenu", (e) => e.preventDefault());

      // 滑鼠滾輪縮放地圖（於繪圖與標註模式下皆可使用）
      canvas.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          this.mapManager.zoomAtPoint(e.deltaY, e.clientX - rect.left, e.clientY - rect.top);
          this._scheduleAutosave();
        },
        { passive: false }
      );

      canvas.addEventListener("pointerdown", (e) => {
        // 右鍵按住拖曳地圖
        if (e.button === 2) {
          e.preventDefault();
          isRightPanning = true;
          lastPanX = e.clientX;
          lastPanY = e.clientY;
          canvas.classList.add("right-panning");
          return;
        }

        // 標註模式：檢查是否點到現有圖釘（可拖曳移動或點擊編輯）
        if (this.currentMode === "pin" && e.button === 0) {
          const rect = canvas.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          const hit = this.storyManager.findStoryNearPoint(x, y);
          if (hit) {
            draggingStory = hit;
            dragMoved = false;
            dragStartX = x;
            dragStartY = y;
            canvas.setPointerCapture(e.pointerId);
          }
        }
      });

      window.addEventListener("pointermove", (e) => {
        if (isRightPanning) {
          const dx = lastPanX - e.clientX;
          const dy = lastPanY - e.clientY;
          lastPanX = e.clientX;
          lastPanY = e.clientY;
          this.mapManager.panBy(dx, dy);
          return;
        }

        if (draggingStory) {
          const rect = canvas.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          if (Math.hypot(x - dragStartX, y - dragStartY) > 4) {
            dragMoved = true;
          }
          if (dragMoved) {
            const newLatLng = this.mapManager.containerPointToLatLng(x, y);
            this.storyManager.updateStoryPosition(draggingStory.id, newLatLng.lat, newLatLng.lng, true);
          }
          return;
        }

        // 標註模式下更新跟隨游標的預覽圖示位置
        if (this.currentMode === "pin" && pinPreview) {
          const rect = canvas.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
          if (inside) {
            const hit = this.storyManager.findStoryNearPoint(x, y);
            pinPreview.style.left = `${x}px`;
            pinPreview.style.top = `${y}px`;
            pinPreview.classList.remove("hidden");
            if (previewLabel) {
              previewLabel.textContent = hit ? "拖曳移動或點擊編輯" : "點擊放置標註";
            }
          } else {
            pinPreview.classList.add("hidden");
          }
        }
      });

      window.addEventListener("pointerup", (e) => {
        if (isRightPanning && e.button === 2) {
          isRightPanning = false;
          canvas.classList.remove("right-panning");
          this._scheduleAutosave();
          return;
        }

        if (draggingStory) {
          const targetStory = draggingStory;
          const moved = dragMoved;
          draggingStory = null;
          dragMoved = false;
          try {
            canvas.releasePointerCapture(e.pointerId);
          } catch (err) {
            // 忽略
          }
          if (moved) {
            this.showToast(`已移動「${targetStory.name}」的標註位置`, "success");
          } else {
            this._openStoryModal(targetStory);
          }
        }
      });

      canvas.addEventListener("pointerleave", () => {
        if (pinPreview && !draggingStory) {
          pinPreview.classList.add("hidden");
        }
      });

      canvas.addEventListener("click", (e) => {
        if (this.currentMode !== "pin") return;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        // 若點擊位置有現有圖釘，交由 pointerup 處理（避免重複彈出新增視窗）
        if (this.storyManager.findStoryNearPoint(x, y)) return;
        const latLng = this.mapManager.containerPointToLatLng(x, y);
        this._openStoryModal(null, latLng);
      });
    }

    /**
     * 綁定分享自己畫好的作品按鈕與彈窗互動
     */
    _bindShareEvents() {
      const shareBtn = document.getElementById("btn-share-site");
      const previewImg = document.getElementById("share-poster-preview");
      const previewLoading = document.getElementById("share-preview-loading");
      const copyImageBtn = document.getElementById("btn-copy-share-image");
      const nativeBtn = document.getElementById("btn-native-share");
      const downloadBtn = document.getElementById("btn-share-download-png");
      const urlInput = document.getElementById("input-share-url");
      const urlHint = document.getElementById("share-url-hint");
      const copyUrlBtn = document.getElementById("btn-copy-share-url");
      const qrWrap = document.getElementById("share-qr-wrap");
      const qrImg = document.getElementById("share-qr-img");

      if (!shareBtn) return;

      let latestPngResult = null;

      shareBtn.addEventListener("click", async () => {
        this._openModal("modal-share-site");
        previewLoading.classList.remove("hidden");
        previewImg.src = "";
        urlInput.value = "正在產生作品專屬連結...";
        urlHint.textContent = "";
        qrWrap.classList.add("hidden");

        try {
          latestPngResult = await this.exportManager.composePNGResult("poster");
          previewImg.src = latestPngResult.dataUrl;

          // 檢查裝置是否支援檔案分享
          if (navigator.canShare && latestPngResult.blob) {
            const testFile = new File([latestPngResult.blob], latestPngResult.filename, { type: "image/png" });
            nativeBtn.classList.toggle("hidden", !navigator.canShare({ files: [testFile] }));
          } else {
            nativeBtn.classList.add("hidden");
          }
        } catch (err) {
          this.showToast("產生作品預覽失敗", "danger");
        } finally {
          previewLoading.classList.add("hidden");
        }

        try {
          const { url, length } = await this.exportManager.buildShareURL();
          urlInput.value = url;

          if (length <= 2800) {
            qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(url)}`;
            qrWrap.classList.remove("hidden");
            urlHint.textContent = "對方掃描 QR Code 或點開連結，即可直接觀看你畫好的家鄉地圖與故事！";
          } else {
            qrWrap.classList.add("hidden");
            urlHint.textContent = `作品筆跡較豐富（連結共 ${length} 字元），已省略 QR Code；建議複製連結或直接「複製作品圖片」分享！`;
          }
        } catch (err) {
          urlInput.value = window.location.href;
          urlHint.textContent = "作品資料較大，建議直接複製圖片或下載海報分享。";
        }
      });

      copyImageBtn.addEventListener("click", async () => {
        if (!latestPngResult || !latestPngResult.blob) return;
        try {
          if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
            await navigator.clipboard.write([
              new ClipboardItem({ "image/png": latestPngResult.blob })
            ]);
            this.showToast("已複製作品圖片！可直接貼到 LINE、FB 或簡報中", "success");
          } else {
            this.showToast("您的瀏覽器不支援複製圖片，請改用「下載海報」", "warning");
          }
        } catch (err) {
          this.showToast("複製圖片失敗，請改用「下載海報」", "warning");
        }
      });

      downloadBtn.addEventListener("click", () => {
        if (!latestPngResult) return;
        this.exportManager._triggerDownload(latestPngResult.dataUrl, latestPngResult.filename);
        this.showToast("已下載作品海報！", "success");
      });

      copyUrlBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(urlInput.value);
          this.showToast("已複製作品專屬連結！", "success");
        } catch (err) {
          urlInput.select();
          document.execCommand("copy");
          this.showToast("已複製作品專屬連結！", "success");
        }
      });

      nativeBtn.addEventListener("click", async () => {
        if (!latestPngResult || !latestPngResult.blob) return;
        const title = document.getElementById("input-project-title").value || "我的家鄉故事地圖";
        const file = new File([latestPngResult.blob], latestPngResult.filename, { type: "image/png" });
        try {
          await navigator.share({
            title: `${title}｜畫家鄉 DrawHometown`,
            text: "這是我畫的家鄉故事地圖，快來看看！",
            files: [file]
          });
        } catch (err) {
          // 使用者取消分享不顯示錯誤
        }
      });
    }

    _openStoryModal(story = null, latLng = null, defaultName = "") {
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
        nameEl.value = defaultName || "";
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
      this.editingTextId = null;
      this.pendingTextPos = { x, y };
      document.getElementById("modal-text-title").innerHTML = '<i class="fa-solid fa-font"></i> 新增文字標籤';
      const input = document.getElementById("input-canvas-text");
      input.value = "";
      this._openModal("modal-text-input");
      setTimeout(() => input.focus(), 80);
    }

    _openEditTextModal(textObj) {
      if (!textObj) return;
      this.editingTextId = textObj.id;
      this.pendingTextPos = null;
      document.getElementById("modal-text-title").innerHTML = '<i class="fa-solid fa-pen"></i> 編輯文字標籤';
      const input = document.getElementById("input-canvas-text");
      input.value = textObj.text || "";
      this._openModal("modal-text-input");
      setTimeout(() => {
        input.focus();
        input.select();
      }, 80);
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
      if (Array.isArray(state.drawingObjects)) {
        this.drawingEngine.loadObjects(state.drawingObjects);
      } else {
        this.drawingEngine.clear(false);
      }
      const showLabels = state.showPinLabels !== false;
      const toggleLabels = document.getElementById("toggle-show-pin-labels");
      if (toggleLabels) toggleLabels.checked = showLabels;
      this.storyManager.setShowLabels(showLabels);

      const showOrder = state.showStoryOrder !== false;
      const toggleOrder = document.getElementById("toggle-show-story-order");
      if (toggleOrder) toggleOrder.checked = showOrder;
      this.storyManager.setShowOrder(showOrder);

      this.storyManager.setStories(state.stories || []);
      if (saveAfter) {
        this.exportManager.saveToLocalStorage();
      }
    }

    _updateSelectionToolbar(sel) {
      const toolbar = document.getElementById("selection-toolbar");
      const countLabel = document.getElementById("selection-count-label");
      const selColorPicker = document.getElementById("sel-color-picker");
      const selSizeSlider = document.getElementById("sel-size-slider");
      const editTextBtn = document.getElementById("btn-edit-selected-text");
      const groupBtn = document.getElementById("btn-group-selected");
      const ungroupBtn = document.getElementById("btn-ungroup-selected");
      if (!toolbar) return;

      if (!sel || sel.count === 0) {
        toolbar.classList.add("hidden");
        return;
      }

      toolbar.classList.remove("hidden");
      countLabel.textContent = DrawHometown.I18n.t("selectedCount", { n: sel.count });
      if (selColorPicker && sel.commonColor) {
        selColorPicker.value = sel.commonColor;
      }
      if (selSizeSlider && sel.commonSize) {
        selSizeSlider.value = String(sel.commonSize);
      }
      if (editTextBtn) {
        editTextBtn.classList.toggle("hidden", !sel.singleText);
      }
      groupBtn.disabled = !sel.canGroup;
      ungroupBtn.disabled = !sel.canUngroup;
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
