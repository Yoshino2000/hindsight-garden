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
      [t("应用"), focus.app || t("没认出来")],
      [t("网站"), focus.host || t("没有")],
      [t("分类"), name(focus.category, "category")],
      [t("大类"), name(focus.category?.superCategory, "superCategory")],
    ] : [[t("当前"), focus?.away ? t("已离开电脑") : t("还没收到")]];
    const result = (code, title, summary, advice, matched = []) => ({
      code, title, summary, advice, fresh, growing: code === "growing",
      observations, expected, matched,
    });
    if (!plant) return result("empty", t("还没种花"), "", "");
    if (state.paused) return result("paused", t("已暂停"), t("你手动暂停了"), t("点「继续」接着长"));
    if (!fresh) return result("stale", t("后台没连上"), t("插件后台没反应"), t("看看 Backglance 开着没，再切一下窗口"));
    if (!focus) return result("unknown", t("切一下窗口就开始长"), t("还没收到当前窗口的信息"), t("切一下窗口试试。还不行就看看 Backglance 的记录和隐私设置"));
    if (focus.away) return result("away", t("你离开电脑了"), t("有阵子没动键鼠了，先暂停了"), t("回来用电脑就接着长"));
    const matched = plant.rules.filter((rule) => root.GardenCore.matches([rule], focus)).map(label);
    if (matched.length) return result("growing", t("正在长"), t("你现在用的应用或网站属于「{0}」", matched.join(t("」「"))), "", matched);
    const deleted = plant.rules.filter((rule) => Array.isArray(options.catalogs?.[rule.type]) &&
      !options.catalogs[rule.type].some((item) => item.id === rule.value));
    const penaltyNotice = plant.penalty.enabled && state.interruption
      ? state.interruption.applied ? t("这次切走已经扣过时间了") : t("切走太久会扣时间")
      : "";
    if (deleted.length === plant.rules.length) return result("deleted", t("选的分类没了"), t("这盆花选的分类已经删了"), append(t("去「计时范围」里换个分类"), penaltyNotice));
    const missing = (rule) => rule.type === "category" ? !focus.category?.id :
      rule.type === "superCategory" ? !focus.category?.superCategory?.id :
      rule.type === "website" ? !focus.host : !focus.app;
    const allMissing = plant.rules.every(missing);
    const title = allMissing ? t("没认出你在用什么") : t("不在计时范围内");
    const categoryOnly = plant.rules.every((rule) => ["category", "superCategory"].includes(rule.type));
    const summary = allMissing ? t("读不到当前的分类或网址") :
      categoryOnly && focus.category?.id ? t("你在用的「{0}」不在这盆花的「计时范围」里", name(focus.category, "category")) :
      t("你现在用的不在「计时范围」里");
    let advice = allMissing
      ? t("看看 Backglance 的分类和隐私设置。有些浏览器不提供网址")
      : t("切回去，或去「计时范围」里加上它");
    if (deleted.length) advice = append(advice, t("你选的分类有些已经删了，记得换掉"));
    advice = append(advice, penaltyNotice);
    return result(allMissing ? "missing" : "mismatch", title, summary, advice);
  }

  root.GardenFocus = { explain };
  if (typeof module !== "undefined" && module.exports) module.exports = root.GardenFocus;
})(typeof globalThis !== "undefined" ? globalThis : self);
