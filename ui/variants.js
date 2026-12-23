// The rare colour of each flower. The pictures are assets/garden/<species>[-size]-hidden.png;
// the colour here is for petals that fall when one blooms.
(function (root) {
  "use strict";
  const PALETTES = {
    sunflower: { name: "粉色向日葵", color: "#f08cb8" },
    hydrangea: { name: "橙色绣球", color: "#f2965c" },
    tulip: { name: "蓝色郁金香", color: "#4aa8e8" },
    daisy: { name: "紫色雏菊", color: "#a77be0" },
    rose: { name: "蓝色玫瑰", color: "#6f7fe8" },
    lavender: { name: "绿色薰衣草", color: "#4cc9a6" },
    cosmos: { name: "橙色波斯菊", color: "#f5a13c" },
    lily: { name: "粉色百合", color: "#ee7fa8" },
  };
  root.GardenVariants = { PALETTES };
  if (typeof module !== "undefined" && module.exports) module.exports = root.GardenVariants;
})(typeof globalThis !== "undefined" ? globalThis : self);
