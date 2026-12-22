// What to know about each flower, checked against the sources in docs/plant-guide-sources.md.
(function (root) {
  "use strict";
  const t = root.GardenI18n?.t || ((key, ...values) => key.replace(/\{(\d+)\}/g, (match, index) => index < values.length ? String(values[index]) : match));

  const source = (label, url) => ({ label, url });
  const flowerBook = source(t("Greenaway《花语》"), "https://www.gutenberg.org/cache/epub/31591/pg31591-images.html");

  const guide = {
    sunflower: {
      botanical: "Helianthus annuus",
      origin: t("美国西部和墨西哥。一年生，菊科。"),
      story: t("没长大的时候花盘跟着太阳转，晚上再转回东边。长大以后就不转了，一直朝东。朝东的花盘早上先晒暖，来的虫子更多。"),
      meaning: t("1884 年的花语书里，高的那种是「高傲」，矮的那种是「爱慕」。"),
      sources: [
        source(t("北卡罗来纳州立大学"), "https://plants.ces.ncsu.edu/plants/helianthus-annuus/"),
        source(t("加州大学戴维斯分校"), "https://www.ucdavis.edu/news/sunflowers-move-clock"),
        flowerBook,
      ],
    },
    hydrangea: {
      botanical: "Hydrangea macrophylla",
      origin: t("日本。常见的有圆球形的，也有扁的，外面围一圈大花。"),
      story: t("有些品种会变色，土偏酸就发蓝，偏碱就发粉，跟土里的铝能不能被吸收有关。白色的一般不变。"),
      meaning: t("1884 年的花语书里是「爱吹牛」和「无情」。"),
      sources: [
        source(t("英国皇家植物园"), "https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:791637-1/general-information"),
        source(t("英国皇家园艺学会"), "https://www.rhs.org.uk/plants/hydrangea/shrubby/growing-guide"),
        flowerBook,
      ],
    },
    tulip: {
      botanical: "Tulipa",
      origin: t("很多野生郁金香长在中亚，后来才传到荷兰。"),
      story: t("十四世纪，奥斯曼的宫廷里已经在种。十七世纪欧洲人抢着收藏，球根炒得很贵。"),
      meaning: t("1884 年的花语书里，红色的是「表白」。"),
      sources: [
        source(t("英国国家信托"), "https://www.nationaltrust.org.uk/discover/history/gardens-landscapes/history-of-tulips"),
        source(t("英国皇家园艺学会"), "https://www.rhs.org.uk/plants/tulip"),
        flowerBook,
      ],
    },
    daisy: {
      botanical: "Bellis perennis",
      origin: t("欧洲、地中海和中亚。个子很矮，常长在剪过的草地上。"),
      story: t("花到晚上会合起来，早上再开。英文名 daisy 来自古英语，原来的意思是「白天的眼睛」。"),
      meaning: t("1884 年的花语书里是「天真」。"),
      sources: [
        source(t("英国皇家植物园"), "https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:184409-1/general-information"),
        source(t("牛津大学"), "https://herbaria.plants.ox.ac.uk/bol/plants400/Profiles/AB/Bellis"),
        flowerBook,
      ],
    },
    rose: {
      botanical: "Rosa",
      origin: t("野生的在北半球到处都有。花园里种的大多杂交过很多代。"),
      story: t("欧洲的老品种多数一年只开一次。中国的月季传过去以后，反复开花的品种才多起来。"),
      meaning: t("1884 年的花语书里是「爱」。"),
      sources: [
        source(t("伊利诺伊大学"), "https://extension.illinois.edu/roses/roses-types"),
        flowerBook,
      ],
    },
    lavender: {
      botanical: "Lavandula angustifolia",
      origin: t("西班牙东北部到意大利一带。跟薄荷一样是唇形科。"),
      story: t("照片里的紫色花田，种的常常是另一种，叫杂交薰衣草。"),
      meaning: t("1884 年的花语书里是「不信任」。"),
      sources: [
        source(t("英国皇家植物园"), "https://powo.science.kew.org/taxon/449008-1"),
        source(t("法国国家自然历史博物馆"), "https://www.mnhn.fr/fr/lavande-vraie"),
        flowerBook,
      ],
    },
    cosmos: {
      botanical: "Cosmos bipinnatus",
      origin: t("墨西哥，跟波斯没有关系。一年生，也叫秋英。"),
      story: t("看着是一朵，中间黄色的部分其实是很多朵小花挤在一起。"),
      meaning: t("1884 年的花语书里没有它。"),
      sources: [
        source(t("新加坡国家公园局"), "https://www.nparks.gov.sg/florafaunaweb/flora/3/6/3683"),
        source(t("加州大学尔湾分校"), "https://nathistoc.bio.uci.edu/Plants%20of%20Upper%20Newport%20Bay%20(Robert%20De%20Ruff)/Asteraceae/Cosmos%20bipinnatus.htm"),
        flowerBook,
      ],
    },
    lily: {
      botanical: "Lilium",
      origin: t("北美、欧洲和亚洲都有野生的。"),
      story: t("球根由一片片鳞片包成，掰一片埋进土里，有机会长出新的一株。"),
      meaning: t("1884 年的花语书里，白色的是「纯洁」和「甜美」。"),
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
