// What to know about each flower, checked against the sources in docs/plant-guide-sources.md.
(function (root) {
  "use strict";
  const t = root.GardenI18n?.t || ((key, ...values) => key.replace(/\{(\d+)\}/g, (match, index) => index < values.length ? String(values[index]) : match));

  const source = (label, url) => ({ label, url });
  const flowerBook = source(t("格林纳威《花语》"), "https://www.gutenberg.org/cache/epub/31591/pg31591-images.html");

  const guide = {
    sunflower: {
      botanical: "Helianthus annuus",
      origin: t("美国西部和墨西哥。"),
      story: t("向日葵小时候跟着太阳转，夜里转回东边。长大后固定朝东，早上暖得更早，能引来更多昆虫。"),
      meaning: t("1884 年的《花语》里，高秆向日葵代表傲慢，矮秆的代表爱慕。"),
      sources: [
        source(t("北卡罗来纳州立大学"), "https://plants.ces.ncsu.edu/plants/helianthus-annuus/"),
        source(t("加州大学戴维斯分校"), "https://www.ucdavis.edu/news/sunflowers-move-clock"),
        flowerBook,
      ],
    },
    hydrangea: {
      botanical: "Hydrangea macrophylla",
      origin: t("日本。有的花球是圆的，有的扁平，外圈围着一圈大花。"),
      story: t("有些绣球在酸性土里开蓝花，在碱性土里开粉花，跟吸收了多少铝有关。白绣球一般不变色。"),
      meaning: t("1884 年的《花语》里，绣球代表自夸和无情。"),
      sources: [
        source(t("英国皇家植物园邱园"), "https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:791637-1/general-information"),
        source(t("英国皇家园艺学会"), "https://www.rhs.org.uk/plants/hydrangea/shrubby/growing-guide"),
        flowerBook,
      ],
    },
    tulip: {
      botanical: "Tulipa",
      origin: t("很多野生郁金香原产中亚，后来才传到荷兰。"),
      story: t("14 世纪，奥斯曼宫廷就种着郁金香。17 世纪，欧洲人抢着收藏，鳞茎卖得很贵。"),
      meaning: t("1884 年的《花语》里，红郁金香代表爱的告白。"),
      sources: [
        source(t("英国国民信托"), "https://www.nationaltrust.org.uk/discover/history/gardens-landscapes/history-of-tulips"),
        source(t("英国皇家园艺学会"), "https://www.rhs.org.uk/plants/tulip"),
        flowerBook,
      ],
    },
    daisy: {
      botanical: "Bellis perennis",
      origin: t("欧洲、地中海沿岸和中亚。雏菊长得矮，草坪上很常见。"),
      story: t("雏菊晚上合拢，早上再开。英文名 daisy 来自古英语，意思是「白昼之眼」。"),
      meaning: t("1884 年的《花语》里，雏菊代表纯真。"),
      sources: [
        source(t("英国皇家植物园邱园"), "https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:184409-1/general-information"),
        source(t("牛津大学"), "https://herbaria.plants.ox.ac.uk/bol/plants400/Profiles/AB/Bellis"),
        flowerBook,
      ],
    },
    rose: {
      botanical: "Rosa",
      origin: t("北半球各地都有野玫瑰。园艺玫瑰大多杂交了很多代。"),
      story: t("欧洲的老品种大多一年只开一次花。中国的玫瑰传到欧洲后，一年开多次的品种才多起来。"),
      meaning: t("1884 年的《花语》里，玫瑰代表爱情。"),
      sources: [
        source(t("伊利诺伊大学"), "https://extension.illinois.edu/roses/roses-types"),
        flowerBook,
      ],
    },
    lavender: {
      botanical: "Lavandula angustifolia",
      origin: t("从西班牙东北部到意大利一带。薰衣草属于唇形科。"),
      story: t("照片里的紫色花田常种的是杂交薰衣草（lavandin）。"),
      meaning: t("1884 年的《花语》里，薰衣草代表不信任。"),
      sources: [
        source(t("英国皇家植物园邱园"), "https://powo.science.kew.org/taxon/449008-1"),
        source(t("法国国家自然历史博物馆"), "https://www.mnhn.fr/fr/lavande-vraie"),
        flowerBook,
      ],
    },
    cosmos: {
      botanical: "Cosmos bipinnatus",
      origin: t("墨西哥。波斯菊也叫秋英，和波斯没关系。"),
      story: t("看着像一朵花，其实中间黄色的部分是很多小花挤在一起。"),
      meaning: t("1884 年的《花语》里没收录波斯菊。"),
      sources: [
        source(t("新加坡国家公园局"), "https://www.nparks.gov.sg/florafaunaweb/flora/3/6/3683"),
        source(t("加州大学欧文分校"), "https://nathistoc.bio.uci.edu/Plants%20of%20Upper%20Newport%20Bay%20(Robert%20De%20Ruff)/Asteraceae/Cosmos%20bipinnatus.htm"),
        flowerBook,
      ],
    },
    lily: {
      botanical: "Lilium",
      origin: t("北美洲、欧洲和亚洲都有野生百合。"),
      story: t("百合的鳞茎由一片片鳞片组成。埋一片到土里，就可能长出一株新百合。"),
      meaning: t("1884 年的《花语》里，白百合代表纯洁和甜美。"),
      sources: [
        source(t("英国皇家园艺学会"), "https://www.rhs.org.uk/plants/lilies"),
        source(t("爱荷华州立大学"), "https://yardandgarden.extension.iastate.edu/how-to/how-propagate-garden-lilies"),
        flowerBook,
      ],
    },
  };
  root.GardenPlantGuide = guide;
  if (typeof module !== "undefined" && module.exports) module.exports = guide;
})(typeof globalThis !== "undefined" ? globalThis : self);
