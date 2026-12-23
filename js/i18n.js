/**
 * 畫家鄉｜DrawHometown 中英雙語切換模組 (i18n)
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});
  const LANG_STORAGE_KEY = "draw_hometown_lang";

  const DICT = {
    "zh-TW": {
      pageTitle: "畫家鄉｜DrawHometown",
      brandTitleMain: "畫家鄉",
      brandTitleSub: "｜DrawHometown",
      searchPlaceholder: "搜尋地點、地址或經緯度 (25.03, 121.56)...",
      titleSearchBtn: "定位搜尋地點",
      titleLocateMeBtn: "定位我目前的位置",
      titleMapSettings: "Google Map 與底圖設定",
      titleImportJson: "匯入 JSON 專案繼續編輯",
      titleExportJson: "匯出 JSON 專案檔",
      titleExportImage: "匯出高畫質家鄉圖檔",
      titleClearAll: "一鍵清除所有繪圖與標註",
      titleShareSite: "分享自己畫好的家鄉作品",
      titleToggleLang: "Switch to English / 切換為英文",
      langBtnText: "EN",

      toolboxTitle: "創作工具箱",
      titleUndo: "復原（上一步）",
      titleRedo: "重做（下一步）",
      sectionMode: "操作模式",
      modePan: "移動地圖",
      modeDraw: "畫家鄉",
      modePin: "標註故事",
      sectionTools: "繪圖工具",
      toolSelect: "選取",
      toolPen: "畫筆",
      toolHighlighter: "螢光筆",
      toolEraser: "橡皮擦",
      toolLine: "直線",
      toolArrow: "箭頭",
      toolRect: "矩形",
      toolCircle: "圓形",
      toolText: "文字",
      toolStamp: "印章",
      sectionStamps: "選擇家鄉印章",
      sectionColorBrush: "色彩與筆刷",
      customColor: "自訂顏色",
      brushSizePrefix: "粗細：",
      mapOpacityPrefix: "底圖顯現：",

      projectTitlePlaceholder: "輸入作品名稱...",
      defaultProjectTitle: "我的家鄉故事地圖",
      authorPlaceholder: "姓名",
      autosaveSaved: "已自動暫儲",
      autosaveSaving: "暫儲中...",
      autosaveWarn: "暫儲空間不足",
      engineLeaflet: "標準定位圖",
      engineGoogle: "Google Maps",

      btnEditSelectedText: "編輯文字",
      btnGroup: "群組",
      btnUngroup: "解散",
      btnDelete: "刪除",
      selectedCount: "已選 {n} 個",

      btnPinSearched: "標註成景點",
      hintPan: "目前為「移動地圖」模式：可自由拖曳地圖、滾輪縮放，或直接拖曳圖釘調整位置。",
      hintDraw: "目前為「畫家鄉」模式：左鍵直接繪圖，按住右鍵可拖曳地圖、滾輪可縮放大小！",
      hintPin: "目前為「標註故事」模式：移動滑鼠預覽位置，點擊放置標註，或拖曳現有圖釘移動位置！",
      pinPreviewPlace: "點擊放置標註",
      pinPreviewEdit: "拖曳移動或點擊編輯",

      storiesTitle: "家鄉故事集",
      btnAddStory: "點擊地圖標註新景點",
      togglePinLabels: "圖釘上顯示景點名稱",
      toggleStoryOrder: "顯示景點順序編號",
      emptyStoriesTitle: "尚未標註任何家鄉景點",
      emptyStoriesDesc: "點擊上方按鈕或切換至「標註故事」模式，在地圖上點選喜愛的景點寫下故事吧！",
      btnFlyTitle: "飛往此景點",
      btnEditStoryTitle: "編輯故事",
      dragOrderTitle: "拖曳調整順序",

      mascotTooltip: "拖曳我到任何地方！",

      // 彈窗
      modalStoryAdd: "標註家鄉景點與故事",
      modalStoryEdit: "編輯家鄉景點故事",
      labelSpotName: "景點名稱 *",
      spotNamePlaceholder: "例如：阿公的雜貨店、百年大榕樹...",
      labelSpotCategory: "景點分類",
      labelSpotMood: "喜愛程度",
      mood5: "5 顆星 - 最愛的家鄉秘境",
      mood4: "4 顆星 - 非常推薦來走走",
      mood3: "3 顆星 - 充滿回憶的地方",
      mood2: "2 顆星 - 特別的家鄉風景",
      mood1: "1 顆星 - 路過的小驚喜",
      labelSpotStory: "家鄉故事（選填）",
      spotStoryPlaceholder: "寫下這個地方發生過什麼有趣的事、為什麼喜歡這裡，或想介紹給大家的原因...",
      coordPrefix: "經緯度：",
      btnDeleteStory: "刪除景點",
      btnCancel: "取消",
      btnSaveStory: "儲存故事",

      modalMapTitle: "Google Map 定位與底圖設定",
      mapInfoTitle: "地圖引擎說明：",
      mapInfoDesc: "本系統預設提供「標準定位圖」讓老師與學生免金鑰即可直接使用定位與繪圖。若您擁有 Google Maps JavaScript API Key，填入下方即可切換為官方 Google Maps 圖層與地址定位服務！",
      labelGmapsKey: "Google Maps API Key（選填）",
      gmapsKeyPlaceholder: "貼上您的 AIza... API Key",
      gmapsKeyHint: "金鑰僅儲存於您的瀏覽器本機（localStorage），不會上傳至任何伺服器。",
      labelMapEngine: "偏好地圖引擎",
      engineOptLeaflet: "標準定位圖（免金鑰、匯出圖檔支援完整底圖）",
      engineOptGoogle: "Google Maps（需填入上方 API Key）",
      btnClearKey: "清除金鑰",
      btnApply: "套用設定",

      modalExportTitle: "匯出家鄉作品圖檔",
      labelExportLayout: "選擇匯出樣式",
      exportPosterTitle: "家鄉故事海報（推薦）",
      exportPosterDesc: "包含作品標題、作者姓名、地圖畫作與所有景點故事圖例卡片",
      exportCanvasTitle: "純地圖畫布",
      exportCanvasDesc: "僅匯出地圖底圖、手繪創作與景點圖釘標記",
      btnDownloadPng: "下載 PNG 圖檔",

      modalTextAdd: "新增文字標籤",
      modalTextEdit: "編輯文字標籤",
      labelCanvasText: "輸入要顯示在地圖上的文字",
      canvasTextPlaceholder: "例如：我家、秘密基地...",
      btnPlaceText: "放置文字",

      modalShareTitle: "分享我的家鄉作品",
      shareLoading: "正在產生作品預覽...",
      btnCopyImg: "複製作品圖片",
      btnNativeShare: "分享作品圖檔",
      btnDownloadPoster: "下載海報",
      shareDivider: "或分享互動作品連結（對方點開即可看到你畫的地圖與故事）",
      labelShareUrl: "作品專屬連結",
      btnCopyUrl: "複製連結",
      shareQrHint: "掃描 QR Code 立即觀看我的家鄉作品",

      // 分類與印章
      cat_scenery: "自然風景",
      cat_food: "家鄉美食",
      cat_cafe: "甜點飲料",
      cat_market: "夜市市集",
      cat_history: "歷史古蹟",
      cat_culture: "文化廟宇",
      cat_art: "藝術文創",
      cat_school: "校園回憶",
      cat_library: "圖書閱讀",
      cat_park: "公園綠地",
      cat_fun: "遊樂休閒",
      cat_sport: "運動場館",
      cat_station: "交通車站",
      cat_water: "海邊河畔",
      cat_secret: "秘密基地",
      cat_home: "溫暖的家",

      stamp_house: "房子",
      stamp_school: "學校",
      stamp_tree: "大樹",
      stamp_mountain: "山岳",
      stamp_water: "河流",
      stamp_utensils: "美食",
      stamp_train: "車站",
      stamp_heart: "喜愛"
    },

    en: {
      pageTitle: "DrawHometown｜Map Your Hometown",
      brandTitleMain: "DrawHometown",
      brandTitleSub: "",
      searchPlaceholder: "Search place or Lat, Lng (25.03, 121.56)...",
      titleSearchBtn: "Search Location",
      titleLocateMeBtn: "My Current Location",
      titleMapSettings: "Google Map & Basemap Settings",
      titleImportJson: "Import JSON Project",
      titleExportJson: "Export JSON Project",
      titleExportImage: "Export High-Res PNG",
      titleClearAll: "Clear All Drawings & Pins",
      titleShareSite: "Share My Hometown Map",
      titleToggleLang: "切換為繁體中文 / Switch to Traditional Chinese",
      langBtnText: "中",

      toolboxTitle: "Toolbox",
      titleUndo: "Undo",
      titleRedo: "Redo",
      sectionMode: "Mode",
      modePan: "Pan Map",
      modeDraw: "Draw",
      modePin: "Add Pin",
      sectionTools: "Drawing Tools",
      toolSelect: "Select",
      toolPen: "Pen",
      toolHighlighter: "Marker",
      toolEraser: "Eraser",
      toolLine: "Line",
      toolArrow: "Arrow",
      toolRect: "Rect",
      toolCircle: "Circle",
      toolText: "Text",
      toolStamp: "Stamp",
      sectionStamps: "Hometown Stamps",
      sectionColorBrush: "Color & Brush",
      customColor: "Custom Color",
      brushSizePrefix: "Size:",
      mapOpacityPrefix: "Map Opacity:",

      projectTitlePlaceholder: "Project title...",
      defaultProjectTitle: "My Hometown Story Map",
      authorPlaceholder: "Name",
      autosaveSaved: "Autosaved",
      autosaveSaving: "Saving...",
      autosaveWarn: "Storage full",
      engineLeaflet: "Standard Map",
      engineGoogle: "Google Maps",

      btnEditSelectedText: "Edit Text",
      btnGroup: "Group",
      btnUngroup: "Ungroup",
      btnDelete: "Delete",
      selectedCount: "{n} selected",

      btnPinSearched: "Save as Spot",
      hintPan: "Pan Mode: Drag to move the map, scroll to zoom, or drag pins to reposition.",
      hintDraw: "Draw Mode: Left-drag to draw. Right-drag to pan map, scroll to zoom!",
      hintPin: "Pin Mode: Click anywhere on the map to add a spot, or drag existing pins!",
      pinPreviewPlace: "Click to place pin",
      pinPreviewEdit: "Drag to move or click to edit",

      storiesTitle: "Hometown Stories",
      btnAddStory: "Click Map to Add Spot",
      togglePinLabels: "Show spot names on pins",
      toggleStoryOrder: "Show order numbers",
      emptyStoriesTitle: "No hometown spots yet",
      emptyStoriesDesc: "Click the button above or switch to Pin Mode, then click on the map to add your favorite spots!",
      btnFlyTitle: "Fly to spot",
      btnEditStoryTitle: "Edit story",
      dragOrderTitle: "Drag to reorder",

      mascotTooltip: "Drag me anywhere!",

      // Modals
      modalStoryAdd: "Add Hometown Spot & Story",
      modalStoryEdit: "Edit Hometown Spot",
      labelSpotName: "Spot Name *",
      spotNamePlaceholder: "e.g., Grandma's Shop, Old Banyan Tree...",
      labelSpotCategory: "Category",
      labelSpotMood: "Rating",
      mood5: "5 Stars - Favorite Hometown Gem",
      mood4: "4 Stars - Highly Recommended",
      mood3: "3 Stars - Full of Memories",
      mood2: "2 Stars - Special Scenery",
      mood1: "1 Star - Little Surprise",
      labelSpotStory: "Hometown Story (Optional)",
      spotStoryPlaceholder: "Write about what happened here, why you love this place, or share a fun memory...",
      coordPrefix: "Coords:",
      btnDeleteStory: "Delete Spot",
      btnCancel: "Cancel",
      btnSaveStory: "Save Spot",

      modalMapTitle: "Google Map & Basemap Settings",
      mapInfoTitle: "Map Engine Info:",
      mapInfoDesc: "The Standard Map works out of the box with no API key required. If you have a Google Maps JavaScript API Key, enter it below to enable Google Maps!",
      labelGmapsKey: "Google Maps API Key (Optional)",
      gmapsKeyPlaceholder: "Paste your AIza... API Key",
      gmapsKeyHint: "Stored locally in your browser (localStorage) only.",
      labelMapEngine: "Preferred Map Engine",
      engineOptLeaflet: "Standard Map (No key required, full PNG export)",
      engineOptGoogle: "Google Maps (Requires API Key above)",
      btnClearKey: "Clear Key",
      btnApply: "Apply",

      modalExportTitle: "Export Hometown Artwork",
      labelExportLayout: "Choose Export Layout",
      exportPosterTitle: "Hometown Story Poster (Recommended)",
      exportPosterDesc: "Includes title, author, map artwork, and all spot story cards",
      exportCanvasTitle: "Map Canvas Only",
      exportCanvasDesc: "Exports only the map, drawings, and spot pins",
      btnDownloadPng: "Download PNG",

      modalTextAdd: "Add Text Label",
      modalTextEdit: "Edit Text Label",
      labelCanvasText: "Enter text to display on the map",
      canvasTextPlaceholder: "e.g., My Home, Secret Base...",
      btnPlaceText: "Place Text",

      modalShareTitle: "Share My Hometown Map",
      shareLoading: "Generating artwork preview...",
      btnCopyImg: "Copy Image",
      btnNativeShare: "Share Image",
      btnDownloadPoster: "Download Poster",
      shareDivider: "Or share interactive link (others can view your map & stories)",
      labelShareUrl: "Shareable Link",
      btnCopyUrl: "Copy Link",
      shareQrHint: "Scan QR Code to view my hometown map",

      // Categories & Stamps
      cat_scenery: "Scenery",
      cat_food: "Local Food",
      cat_cafe: "Cafe & Drinks",
      cat_market: "Night Market",
      cat_history: "Historic Site",
      cat_culture: "Temple & Culture",
      cat_art: "Art & Craft",
      cat_school: "School",
      cat_library: "Library",
      cat_park: "Park & Green",
      cat_fun: "Recreation",
      cat_sport: "Sports",
      cat_station: "Station",
      cat_water: "Coast & River",
      cat_secret: "Secret Base",
      cat_home: "Sweet Home",

      stamp_house: "House",
      stamp_school: "School",
      stamp_tree: "Tree",
      stamp_mountain: "Mountain",
      stamp_water: "River",
      stamp_utensils: "Food",
      stamp_train: "Station",
      stamp_heart: "Love"
    }
  };

  class I18nManager {
    constructor() {
      this.lang = localStorage.getItem(LANG_STORAGE_KEY) || "zh-TW";
      if (!DICT[this.lang]) this.lang = "zh-TW";
    }

    getLang() {
      return this.lang;
    }

    setLang(lang) {
      if (!DICT[lang]) return;
      this.lang = lang;
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      this.applyToDOM();
    }

    toggle() {
      const next = this.lang === "zh-TW" ? "en" : "zh-TW";
      this.setLang(next);
      return next;
    }

    t(key, vars = {}) {
      const table = DICT[this.lang] || DICT["zh-TW"];
      let str = table[key] !== undefined ? table[key] : (DICT["zh-TW"][key] || key);
      Object.keys(vars).forEach((k) => {
        str = str.replace(`{${k}}`, vars[k]);
      });
      return str;
    }

    applyToDOM() {
      document.documentElement.lang = this.lang === "en" ? "en" : "zh-Hant-TW";
      document.title = this.t("pageTitle");

      document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        el.textContent = this.t(key);
      });

      document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        const key = el.getAttribute("data-i18n-placeholder");
        el.setAttribute("placeholder", this.t(key));
      });

      document.querySelectorAll("[data-i18n-title]").forEach((el) => {
        const key = el.getAttribute("data-i18n-title");
        el.setAttribute("title", this.t(key));
      });
    }
  }

  DrawHometown.I18n = new I18nManager();
})(window);
