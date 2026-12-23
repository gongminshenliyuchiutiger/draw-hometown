/**
 * 畫家鄉｜DrawHometown 全域設定與常數定義
 */
(function (global) {
  "use strict";

  const DrawHometown = (global.DrawHometown = global.DrawHometown || {});

  DrawHometown.Config = {
    APP_VERSION: "1.0.0",
    STORAGE_KEY: "draw_hometown_autosave_v1",
    GMAPS_KEY_STORAGE: "draw_hometown_gmaps_key",
    MAP_ENGINE_STORAGE: "draw_hometown_map_engine",
    MASCOT_POS_STORAGE: "draw_hometown_mascot_pos",

    // 預設地圖中心（台灣中心附近，學生可一鍵定位或搜尋家鄉）
    DEFAULT_CENTER: { lat: 23.973875, lng: 120.982024 },
    DEFAULT_ZOOM: 14,

    // 繪圖調色盤
    COLORS: [
      "#e63946", // 活力紅
      "#f77f00", // 溫暖橘
      "#fcbf49", // 陽光黃
      "#2a9d8f", // 青草綠
      "#2563eb", // 海洋藍
      "#7209b7", // 夢幻紫
      "#ec4899", // 櫻花粉
      "#8b5cf6", // 薰衣草
      "#78350f", // 大地棕
      "#1e293b", // 墨水黑
      "#64748b", // 岩石灰
      "#ffffff"  // 純淨白
    ],

    // 景點分類（使用 Font Awesome 6 Free Solid）
    STORY_CATEGORIES: [
      { id: "scenery", label: "自然風景", icon: "fa-solid fa-mountain-sun", unicode: "\uf6f0", color: "#059669" },
      { id: "food", label: "家鄉美食", icon: "fa-solid fa-utensils", unicode: "\uf2e7", color: "#ea580c" },
      { id: "cafe", label: "甜點飲料", icon: "fa-solid fa-mug-hot", unicode: "\uf7b6", color: "#d97706" },
      { id: "market", label: "夜市市集", icon: "fa-solid fa-store", unicode: "\uf54e", color: "#e11d48" },
      { id: "history", label: "歷史古蹟", icon: "fa-solid fa-landmark", unicode: "\uf66f", color: "#b45309" },
      { id: "culture", label: "文化廟宇", icon: "fa-solid fa-torii-gate", unicode: "\uf6a1", color: "#dc2626" },
      { id: "art", label: "藝術文創", icon: "fa-solid fa-palette", unicode: "\uf53f", color: "#9333ea" },
      { id: "school", label: "校園回憶", icon: "fa-solid fa-school", unicode: "\uf549", color: "#2563eb" },
      { id: "library", label: "圖書閱讀", icon: "fa-solid fa-book", unicode: "\uf02d", color: "#0284c7" },
      { id: "park", label: "公園綠地", icon: "fa-solid fa-tree", unicode: "\uf1bb", color: "#16a34a" },
      { id: "fun", label: "遊樂休閒", icon: "fa-solid fa-gamepad", unicode: "\uf11b", color: "#8b5cf6" },
      { id: "sport", label: "運動場館", icon: "fa-solid fa-basketball", unicode: "\uf434", color: "#f97316" },
      { id: "station", label: "交通車站", icon: "fa-solid fa-train-subway", unicode: "\uf239", color: "#475569" },
      { id: "water", label: "海邊河畔", icon: "fa-solid fa-water", unicode: "\uf773", color: "#0ea5e9" },
      { id: "secret", label: "秘密基地", icon: "fa-solid fa-star", unicode: "\uf005", color: "#7c3aed" },
      { id: "home", label: "溫暖的家", icon: "fa-solid fa-house-chimney", unicode: "\ue3af", color: "#db2777" }
    ],

    // 家鄉印章工具（全部採用 Font Awesome 圖示）
    STAMPS: [
      { id: "house", label: "房子", icon: "fa-solid fa-house", unicode: "\uf015" },
      { id: "school", label: "學校", icon: "fa-solid fa-school", unicode: "\uf549" },
      { id: "tree", label: "大樹", icon: "fa-solid fa-tree", unicode: "\uf1bb" },
      { id: "mountain", label: "山岳", icon: "fa-solid fa-mountain", unicode: "\uf6fc" },
      { id: "water", label: "河流", icon: "fa-solid fa-water", unicode: "\uf773" },
      { id: "utensils", label: "美食", icon: "fa-solid fa-utensils", unicode: "\uf2e7" },
      { id: "train", label: "車站", icon: "fa-solid fa-train", unicode: "\uf238" },
      { id: "heart", label: "喜愛", icon: "fa-solid fa-heart", unicode: "\uf004" }
    ]
  };
})(window);
