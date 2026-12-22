// Explain the same matching decision as the worker, without observing or storing activity.
(function (root) {
  "use strict";
  const t = root.GardenI18n?.t || ((key, ...values) => key.replace(/\{(\d+)\}/g, (match, index) => index < values.length ? String(values[index]) : match));
  // Sentences follow each other with a space, except after a CJK full stop.
  const append = (text, extra) => !extra ? text : /[。！？]$/.test(text) ? text + extra : `${text} ${extra}`;

  function explain(state, now = Date.now(), options = {}) {
    const age = now - state.heartbeatAt;
    const fresh = Number.isSafeInteger(state.heartbeatAt) && age >= 0 && age < 12000;
    const plant = state.active;
    const focus = fresh ? state.focus : null;
    const label = options.ruleLabel || ((rule) => rule.label || rule.value);
    const expected = (plant?.rules || []).map(label);
    const name = (category, type) => category?.name ||
      options.catalogs?.[type]?.find((item) => item.id === category?.id)?.name ||
      (category?.id ? t("读不到名字") : t("没认出来"));
    const observations = focus && !focus.away ? [
      [t("程序"), focus.app || t("没认出来")],
      [t("网站"), focus.host || t("没有")],
      [t("分类"), name(focus.category, "category")],
      [t("大类"), name(focus.category?.superCategory, "superCategory")],
    ] : [[t("现在"), focus?.away ? t("离开了电脑") : t("还没收到")]];
    const result = (code, title, summary, advice, matched = []) => ({
      code, title, summary, advice, fresh, growing: code === "growing",
      observations, expected, matched,
    });
    if (!plant) return result("empty", t("还没种花"), "", "");
    if (state.paused) return result("paused", t("暂停了"), t("你按了暂停。"), t("点「继续」接着长。"));
    if (!fresh) return result("stale", t("后台没连上"), t("插件的后台没有回应。"), t("看看 Backglance 是不是开着，再切换一下窗口。"));
    if (!focus) return result("unknown", t("还没收到活动"), t("Backglance 还没发来你在用什么。"), t("切换一下窗口试试。还不行，就看看 Backglance 的记录和隐私设置。"));
    if (focus.away) return result("away", t("你不在电脑前"), t("有一阵没动键盘和鼠标了，先停着。"), t("回来接着用就会长。"));
    const matched = plant.rules.filter((rule) => root.GardenCore.matches([rule], focus)).map(label);
    if (matched.length) return result("growing", t("正在长"), t("你现在做的算在「{0}」里。", matched.join(t("」「"))), "", matched);
    const deleted = plant.rules.filter((rule) => Array.isArray(options.catalogs?.[rule.type]) &&
      !options.catalogs[rule.type].some((item) => item.id === rule.value));
    const penaltyNotice = plant.penalty.enabled && state.interruption
      ? state.interruption.applied ? t("这次切走已经扣过了。") : t("切走太久会扣进度。")
      : "";
    if (deleted.length === plant.rules.length) return result("deleted", t("选的分类没了"), t("这盆花选的分类已经删掉了。"), append(t("在「什么时候长」里重新选一个。"), penaltyNotice));
    const missing = (rule) => rule.type === "category" ? !focus.category?.id :
      rule.type === "superCategory" ? !focus.category?.superCategory?.id :
      rule.type === "website" ? !focus.host : !focus.app;
    const allMissing = plant.rules.every(missing);
    const title = allMissing ? t("认不出现在的活动") : t("现在用的不算");
    const categoryOnly = plant.rules.every((rule) => ["category", "superCategory"].includes(rule.type));
    const summary = allMissing ? t("读不到这盆花要的分类或网址。") :
      categoryOnly && focus.category?.id ? t("你现在用的算在「{0}」里，这盆花没选它。", name(focus.category, "category")) :
      t("现在的程序、网站和分类都不在这盆花的列表里。");
    let advice = allMissing
      ? t("看看 Backglance 的分类和隐私设置。有的浏览器不给网址。")
      : t("切回去，或者把现在用的加进「什么时候长」。");
    if (deleted.length) advice = append(advice, t("有的分类已经删掉了，记得换一个。"));
    advice = append(advice, penaltyNotice);
    return result(allMissing ? "missing" : "mismatch", title, summary, advice);
  }

  root.GardenFocus = { explain };
  if (typeof module !== "undefined" && module.exports) module.exports = root.GardenFocus;
})(typeof globalThis !== "undefined" ? globalThis : self);
