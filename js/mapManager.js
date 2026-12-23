/**
 * 畫家鄉｜DrawHometown 地圖定位與雙引擎管理模組
 * 支援 Google Maps JavaScript API（填入 API Key 後啟用）與標準定位圖（免金鑰 Leaflet）
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});
  const Config = DrawHometown.Config;

  const LEAFLET_STYLES = [
    {
      id: "esri_street",
      name: "標準街道",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      attribution: "&copy; Esri"
    },
    {
      id: "nlsc_tw",
      name: "台灣中文街道",
      url: "https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}",
      attribution: "&copy; 內政部國土測繪中心"
    },
    {
      id: "satellite",
      name: "衛星影像",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      attribution: "&copy; Esri"
    },
    {
      id: "topo",
      name: "地形淡雅",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
      attribution: "&copy; Esri"
    }
  ];

  const GMAP_STYLES = ["roadmap", "hybrid", "terrain"];

  class MapManager {
    constructor() {
      this.engine = localStorage.getItem(Config.MAP_ENGINE_STORAGE) || "leaflet";
      this.gmapsKey = localStorage.getItem(Config.GMAPS_KEY_STORAGE) || "";
      this.leafletMap = null;
      this.leafletTileLayer = null;
      this.leafletMarkersLayer = null;
      this.leafletStyleIndex = 0;

      this.googleMap = null;
      this.googleMarkers = [];
      this.googleStyleIndex = 0;
      this.googleLoaded = false;

      this.center = { ...Config.DEFAULT_CENTER };
      this.zoom = Config.DEFAULT_ZOOM;
      this.onViewChangeCallback = null;
      this.onMarkerClickCallback = null;
    }

    /**
     * 初始化地圖引擎
     */
    async init(options = {}) {
      if (options.center) this.center = options.center;
      if (options.zoom) this.zoom = options.zoom;
      this.onViewChangeCallback = options.onViewChange || null;
      this.onMarkerClickCallback = options.onMarkerClick || null;

      this._initLeaflet();

      if (this.engine === "google" && this.gmapsKey) {
        try {
          await this._initGoogleMaps();
          this._activateEngine("google");
        } catch (err) {
          console.warn("Google Maps 載入失敗，自動切換為標準定位圖：", err);
          this._activateEngine("leaflet");
        }
      } else {
        this._activateEngine("leaflet");
      }
    }

    /**
     * 初始化 Leaflet 標準定位圖
     */
    _initLeaflet() {
      if (this.leafletMap) return;

      this.leafletMap = L.map("leaflet-map", {
        center: [this.center.lat, this.center.lng],
        zoom: this.zoom,
        zoomControl: false,
        attributionControl: true
      });

      this._applyLeafletStyle();
      this.leafletMarkersLayer = L.layerGroup().addTo(this.leafletMap);

      this.leafletMap.on("moveend zoomend", () => {
        if (this.engine !== "leaflet") return;
        const c = this.leafletMap.getCenter();
        this.center = { lat: c.lat, lng: c.lng };
        this.zoom = this.leafletMap.getZoom();
        if (this.onViewChangeCallback) {
          this.onViewChangeCallback(this.center, this.zoom);
        }
      });
    }

    _applyLeafletStyle() {
      if (this.leafletTileLayer) {
        this.leafletMap.removeLayer(this.leafletTileLayer);
      }
      const style = LEAFLET_STYLES[this.leafletStyleIndex];
      this.leafletTileLayer = L.tileLayer(style.url, {
        attribution: style.attribution,
        crossOrigin: "anonymous",
        maxZoom: 19
      }).addTo(this.leafletMap);
    }

    /**
     * 動態載入並初始化 Google Maps JavaScript API
     */
    _initGoogleMaps() {
      return new Promise((resolve, reject) => {
        if (!this.gmapsKey) {
          reject(new Error("未設定 Google Maps API Key"));
          return;
        }

        const setupMap = () => {
          const el = document.getElementById("google-map");
          if (!this.googleMap) {
            this.googleMap = new global.google.maps.Map(el, {
              center: this.center,
              zoom: this.zoom,
              mapTypeId: GMAP_STYLES[this.googleStyleIndex],
              disableDefaultUI: true,
              gestureHandling: "greedy"
            });

            this.googleMap.addListener("idle", () => {
              if (this.engine !== "google") return;
              const c = this.googleMap.getCenter();
              this.center = { lat: c.lat(), lng: c.lng() };
              this.zoom = this.googleMap.getZoom();
              if (this.onViewChangeCallback) {
                this.onViewChangeCallback(this.center, this.zoom);
              }
            });
          } else {
            this.googleMap.setCenter(this.center);
            this.googleMap.setZoom(this.zoom);
          }
          this.googleLoaded = true;
          resolve();
        };

        if (global.google && global.google.maps) {
          setupMap();
          return;
        }

        const callbackName = "__drawHometownGmapsInit";
        global[callbackName] = () => {
          delete global[callbackName];
          setupMap();
        };

        const script = document.createElement("script");
        script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(this.gmapsKey)}&language=zh-TW&callback=${callbackName}`;
        script.async = true;
        script.defer = true;
        script.onerror = () => reject(new Error("Google Maps 指令碼載入失敗"));
        document.head.appendChild(script);
      });
    }

    /**
     * 切換目前顯示的地圖引擎
     */
    _activateEngine(engineName) {
      this.engine = engineName;
      const leafletEl = document.getElementById("leaflet-map");
      const googleEl = document.getElementById("google-map");
      const badge = document.getElementById("map-engine-badge");

      if (engineName === "google" && this.googleLoaded) {
        leafletEl.classList.add("hidden");
        googleEl.classList.remove("hidden");
        this.googleMap.setCenter(this.center);
        this.googleMap.setZoom(this.zoom);
        if (badge) {
          badge.innerHTML = '<i class="fa-brands fa-google"></i> <span>Google Maps</span>';
        }
      } else {
        this.engine = "leaflet";
        googleEl.classList.add("hidden");
        leafletEl.classList.remove("hidden");
        this.leafletMap.setView([this.center.lat, this.center.lng], this.zoom);
        setTimeout(() => this.leafletMap.invalidateSize(), 50);
        if (badge) {
          badge.innerHTML = '<i class="fa-solid fa-map"></i> <span>標準定位圖</span>';
        }
      }
    }

    /**
     * 更新 Google Maps 設定與切換引擎
     */
    async updateSettings(engine, apiKey) {
      this.gmapsKey = (apiKey || "").trim();
      localStorage.setItem(Config.GMAPS_KEY_STORAGE, this.gmapsKey);
      localStorage.setItem(Config.MAP_ENGINE_STORAGE, engine);

      if (engine === "google") {
        if (!this.gmapsKey) {
          throw new Error("請先輸入有效的 Google Maps API Key");
        }
        await this._initGoogleMaps();
        this._activateEngine("google");
      } else {
        this._activateEngine("leaflet");
      }
    }

    setView(lat, lng, zoom) {
      this.center = { lat, lng };
      if (typeof zoom === "number") this.zoom = zoom;

      if (this.engine === "google" && this.googleMap) {
        this.googleMap.setCenter(this.center);
        if (typeof zoom === "number") this.googleMap.setZoom(this.zoom);
      } else if (this.leafletMap) {
        this.leafletMap.setView([lat, lng], this.zoom);
      }
    }

    getView() {
      return { center: { ...this.center }, zoom: this.zoom };
    }

    zoomIn() {
      if (this.engine === "google" && this.googleMap) {
        this.googleMap.setZoom(this.googleMap.getZoom() + 1);
      } else if (this.leafletMap) {
        this.leafletMap.zoomIn();
      }
    }

    zoomOut() {
      if (this.engine === "google" && this.googleMap) {
        this.googleMap.setZoom(this.googleMap.getZoom() - 1);
      } else if (this.leafletMap) {
        this.leafletMap.zoomOut();
      }
    }

    /**
     * 切換地圖樣式（街道 / 衛星 / 淡雅）
     */
    toggleStyle() {
      if (this.engine === "google" && this.googleMap) {
        this.googleStyleIndex = (this.googleStyleIndex + 1) % GMAP_STYLES.length;
        const typeId = GMAP_STYLES[this.googleStyleIndex];
        this.googleMap.setMapTypeId(typeId);
        const names = { roadmap: "街道圖", hybrid: "衛星混合", terrain: "地形圖" };
        return names[typeId] || typeId;
      } else if (this.leafletMap) {
        this.leafletStyleIndex = (this.leafletStyleIndex + 1) % LEAFLET_STYLES.length;
        this._applyLeafletStyle();
        return LEAFLET_STYLES[this.leafletStyleIndex].name;
      }
      return "";
    }

    /**
     * 搜尋地點或地址並定位
     */
    async searchPlace(query) {
      const q = (query || "").trim();
      if (!q) throw new Error("請輸入要搜尋的家鄉地點名稱");

      // 若已載入 Google Maps，優先使用 Google Geocoder
      if (this.engine === "google" && global.google && global.google.maps) {
        return new Promise((resolve, reject) => {
          const geocoder = new global.google.maps.Geocoder();
          geocoder.geocode({ address: q }, (results, status) => {
            if (status === "OK" && results[0]) {
              const loc = results[0].geometry.location;
              const lat = loc.lat();
              const lng = loc.lng();
              this.setView(lat, lng, 15);
              resolve({ lat, lng, displayName: results[0].formatted_address });
            } else {
              reject(new Error("找不到符合的地點，請嘗試更詳細的地址"));
            }
          });
        });
      }

      // 使用 OpenStreetMap Nominatim 地理編碼服務
      const url = `https://nominatim.openstreetmap.org/search?format=json&accept-language=zh-TW&limit=1&q=${encodeURIComponent(q)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("地點搜尋服務暫時無法連線");
      const data = await res.json();
      if (!data || data.length === 0) {
        throw new Error("找不到這個地點，請試著輸入縣市、鄉鎮或學校名稱");
      }
      const lat = parseFloat(data[0].lat);
      const lng = parseFloat(data[0].lon);
      this.setView(lat, lng, 15);
      return { lat, lng, displayName: data[0].display_name };
    }

    /**
     * 使用瀏覽器 GPS 定位目前位置
     */
    locateMe() {
      return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error("您的瀏覽器不支援地理定位功能"));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            this.setView(lat, lng, 16);
            resolve({ lat, lng });
          },
          (err) => {
            reject(new Error("無法取得您的位置，請確認已允許瀏覽器定位權限"));
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      });
    }

    /**
     * 將畫布像素座標轉換為經緯度
     */
    containerPointToLatLng(x, y) {
      if (this.engine === "google" && this.googleMap) {
        const bounds = this.googleMap.getBounds();
        const el = document.getElementById("google-map");
        if (!bounds || !el) return this.center;
        const ne = bounds.getNorthEast();
        const sw = bounds.getSouthWest();
        const lng = sw.lng() + (x / el.clientWidth) * (ne.lng() - sw.lng());
        const lat = ne.lat() - (y / el.clientHeight) * (ne.lat() - sw.lat());
        return { lat, lng };
      }

      const latLng = this.leafletMap.containerPointToLatLng(L.point(x, y));
      return { lat: latLng.lat, lng: latLng.lng };
    }

    /**
     * 將經緯度轉換為畫布像素座標
     */
    latLngToContainerPoint(lat, lng) {
      if (this.engine === "google" && this.googleMap) {
        const bounds = this.googleMap.getBounds();
        const el = document.getElementById("google-map");
        if (!bounds || !el) return { x: 0, y: 0 };
        const ne = bounds.getNorthEast();
        const sw = bounds.getSouthWest();
        const x = ((lng - sw.lng()) / (ne.lng() - sw.lng())) * el.clientWidth;
        const y = ((ne.lat() - lat) / (ne.lat() - sw.lat())) * el.clientHeight;
        return { x, y };
      }

      const pt = this.leafletMap.latLngToContainerPoint(L.latLng(lat, lng));
      return { x: pt.x, y: pt.y };
    }

    /**
     * 渲染故事標註圖釘到目前地圖引擎
     */
    renderStoryMarkers(stories, onMarkerClick) {
      // 清除 Leaflet 圖釘
      if (this.leafletMarkersLayer) {
        this.leafletMarkersLayer.clearLayers();
      }
      // 清除 Google Maps 圖釘
      this.googleMarkers.forEach((m) => m.setMap(null));
      this.googleMarkers = [];

      const categories = Config.STORY_CATEGORIES;

      stories.forEach((story) => {
        const cat = categories.find((c) => c.id === story.category) || categories[0];

        if (this.engine === "google" && this.googleMap && global.google) {
          const marker = new global.google.maps.Marker({
            position: { lat: story.lat, lng: story.lng },
            map: this.googleMap,
            title: story.name,
            label: {
              text: story.name.slice(0, 6),
              color: "#1e293b",
              fontWeight: "bold",
              fontSize: "12px"
            }
          });
          marker.addListener("click", () => {
            if (onMarkerClick) onMarkerClick(story);
          });
          this.googleMarkers.push(marker);
        } else if (this.leafletMap && this.leafletMarkersLayer) {
          const icon = L.divIcon({
            className: "story-div-icon",
            html: `<div class="custom-story-marker" style="background:${cat.color};"><i class="${cat.icon}"></i></div>`,
            iconSize: [34, 34],
            iconAnchor: [17, 34]
          });
          const marker = L.marker([story.lat, story.lng], { icon }).addTo(this.leafletMarkersLayer);
          marker.bindTooltip(story.name, { direction: "top", offset: [0, -28] });
          marker.on("click", () => {
            if (onMarkerClick) onMarkerClick(story);
          });
        }
      });
    }

    /**
     * 調整地圖透明度（方便學生凸顯自己的手繪創作）
     */
    setOpacity(percent) {
      const wrapper = document.getElementById("map-wrapper");
      if (wrapper) {
        wrapper.style.opacity = String(Math.max(0.1, Math.min(1, percent / 100)));
      }
    }

    /**
     * 視窗尺寸改變時重新計算地圖
     */
    invalidateSize() {
      if (this.leafletMap) {
        this.leafletMap.invalidateSize();
      }
    }
  }

  DrawHometown.MapManager = MapManager;
})(window);
