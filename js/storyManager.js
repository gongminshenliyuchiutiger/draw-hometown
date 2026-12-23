/**
 * 畫家鄉｜DrawHometown 家鄉景點與故事標註管理模組
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});
  const Config = DrawHometown.Config;

  class StoryManager {
    constructor(mapManager, options = {}) {
      this.mapManager = mapManager;
      this.stories = [];
      this.showLabels = true;
      this.onChangeCallback = options.onChange || null;
      this.onEditStoryCallback = options.onEditStory || null;
      this.onPositionChangeCallback = options.onPositionChange || null;

      this.listEl = document.getElementById("story-list");
      this.countBadgeEl = document.getElementById("story-count-badge");
      this.mobileBadgeEl = document.getElementById("story-badge-mobile");
    }

    setShowLabels(show) {
      this.showLabels = Boolean(show);
      this.render();
    }

    setStories(stories) {
      this.stories = Array.isArray(stories) ? stories : [];
      this.render();
    }

    getStories() {
      return this.stories;
    }

    addStory(storyData) {
      const story = {
        id: "story_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        name: storyData.name.trim(),
        category: storyData.category || "scenery",
        mood: Number(storyData.mood) || 5,
        content: storyData.content.trim(),
        lat: Number(storyData.lat),
        lng: Number(storyData.lng),
        createdAt: new Date().toISOString()
      };
      this.stories.push(story);
      this.render();
      this._emitChange();
      return story;
    }

    updateStory(id, updatedData) {
      const idx = this.stories.findIndex((s) => s.id === id);
      if (idx === -1) return null;
      this.stories[idx] = {
        ...this.stories[idx],
        name: updatedData.name.trim(),
        category: updatedData.category,
        mood: Number(updatedData.mood) || 5,
        content: updatedData.content.trim()
      };
      this.render();
      this._emitChange();
      return this.stories[idx];
    }

    updateStoryPosition(id, lat, lng, rerender = false) {
      const idx = this.stories.findIndex((s) => s.id === id);
      if (idx === -1) return null;
      this.stories[idx].lat = Number(lat);
      this.stories[idx].lng = Number(lng);
      if (rerender) {
        this.render();
      }
      this._emitChange();
      return this.stories[idx];
    }

    /**
     * 找出畫布座標附近的標註圖釘（供繪圖/標註模式下直接拖曳移動）
     */
    findStoryNearPoint(x, y, radius = 26) {
      for (let i = this.stories.length - 1; i >= 0; i--) {
        const story = this.stories[i];
        const pt = this.mapManager.latLngToContainerPoint(story.lat, story.lng);
        // 圖釘視覺中心約在錨點上方 16px
        const dx = x - pt.x;
        const dy = y - (pt.y - 16);
        if (Math.hypot(dx, dy) <= radius) {
          return story;
        }
      }
      return null;
    }

    deleteStory(id) {
      this.stories = this.stories.filter((s) => s.id !== id);
      this.render();
      this._emitChange();
    }

    clearAll() {
      this.stories = [];
      this.render();
      this._emitChange();
    }

    render() {
      const count = this.stories.length;
      if (this.countBadgeEl) this.countBadgeEl.textContent = String(count);
      if (this.mobileBadgeEl) this.mobileBadgeEl.textContent = String(count);

      // 更新地圖圖釘（支援點擊、拖曳移動位置與切換顯示名稱）
      this.mapManager.renderStoryMarkers(
        this.stories,
        (story) => {
          if (this.onEditStoryCallback) {
            this.onEditStoryCallback(story);
          }
        },
        (storyId, newLat, newLng) => {
          this.updateStoryPosition(storyId, newLat, newLng, false);
          if (this.onPositionChangeCallback) {
            this.onPositionChangeCallback();
          }
        },
        this.showLabels
      );

      if (!this.listEl) return;

      if (count === 0) {
        this.listEl.innerHTML = `
          <div class="empty-state">
            <i class="fa-solid fa-map-signs"></i>
            <p>尚未標註任何家鄉景點</p>
            <small>點擊上方按鈕或切換至「標註故事」模式，在地圖上點選喜愛的景點寫下故事吧！</small>
          </div>
        `;
        return;
      }

      this.listEl.innerHTML = "";
      this.stories.forEach((story) => {
        const cat = Config.STORY_CATEGORIES.find((c) => c.id === story.category) || Config.STORY_CATEGORIES[0];
        const card = document.createElement("div");
        card.className = "story-card";

        let starsHtml = "";
        for (let i = 1; i <= 5; i++) {
          starsHtml += i <= story.mood
            ? '<i class="fa-solid fa-star"></i>'
            : '<i class="fa-regular fa-star"></i>';
        }

        card.innerHTML = `
          <div class="story-card-header">
            <span class="story-cat-pill" style="background:${cat.color};">
              <i class="${cat.icon}"></i>
              <span>${this._escapeHtml(cat.label)}</span>
            </span>
            <div class="story-card-actions">
              <button class="icon-btn btn-fly-story" title="飛往此景點" style="width:28px;height:28px;">
                <i class="fa-solid fa-location-crosshairs"></i>
              </button>
              <button class="icon-btn btn-edit-story" title="編輯故事" style="width:28px;height:28px;">
                <i class="fa-solid fa-pen-to-square"></i>
              </button>
            </div>
          </div>
          <h4 class="story-card-title">${this._escapeHtml(story.name)}</h4>
          <p class="story-card-desc">${this._escapeHtml(story.content)}</p>
          <div class="story-card-stars" title="喜愛程度 ${story.mood} 顆星">
            ${starsHtml}
          </div>
        `;

        card.querySelector(".btn-fly-story").addEventListener("click", (e) => {
          e.stopPropagation();
          this.mapManager.setView(story.lat, story.lng, Math.max(this.mapManager.getView().zoom, 15));
        });

        card.querySelector(".btn-edit-story").addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.onEditStoryCallback) this.onEditStoryCallback(story);
        });

        card.addEventListener("click", () => {
          this.mapManager.setView(story.lat, story.lng);
          if (this.onEditStoryCallback) this.onEditStoryCallback(story);
        });

        this.listEl.appendChild(card);
      });
    }

    _escapeHtml(str) {
      const div = document.createElement("div");
      div.textContent = str || "";
      return div.innerHTML;
    }

    _emitChange() {
      if (this.onChangeCallback) {
        this.onChangeCallback(this.stories);
      }
    }
  }

  DrawHometown.StoryManager = StoryManager;
})(window);
