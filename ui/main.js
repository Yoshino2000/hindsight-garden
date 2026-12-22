// The page uses the same small classic-script modules as the worker. Commands are committed
// through the store; an open page never pretends to observe the foreground on its own.
(() => {
  "use strict";
  const I = GardenI18n;
  const t = I.t;
  I.localizeDocument(document);
  const C = GardenCore;
  const $ = (id) => document.getElementById(id);
  const STAGES = [t("种子"), t("发芽"), t("长叶"), t("长花苞"), t("开花")];
  // Interface languages, each named in its own language. "auto" follows the system.
  const LANGUAGE_NAMES = { "zh-CN": "中文", en: "English", ja: "日本語" };
  let pendingScheme = false;
  // Petals that fall when a flower opens. Rare flowers use the colour in variants.js.
  const PANELS = {
    plant: "panel-plant", pot: "panel-pot", rules: "rules-edit-panel",
    album: "panel-album", achievements: "panel-achievements", settings: "panel-settings",
  };
  const store = GardenStore.createStore((method, params) =>
    hindsight.call(method, params),
    { readonlyArchive: true },
  );
  const selectGardenView = GardenLayout.createViewSelector();
  let state = null;
  let busy = false;
  let polling = false;
  let generation = 0;
  let selectedFlower = null;
  let flowerSignature = "";
  let noteId = null;
  let planSignature = "";
  let collectionSignature = "";
  let reviewSignature = "";
  let focusSignature = "";
  let gardenTheme = "meadow";
  let selectedAchievement = null;
  let achievementFilter = "all";
  let openPanelName = "";
  let panelOpener = null;
  let renameId = null;
  let deleteId = null;
  let ruleCounter = 0;
  let seenPenalty = null;
  let seenBloom = null;
  let bloomReturnFocus = null;
  let plantedNotice = false;
  let firstRender = true;
  let gardenSignature = "";
  let gardenPage = 0;
  let gardenMode = "week";
  let gardenWeek = "";
  let gardenView = null;
  let albumSignature = "";
  let yardSignature = "";
  let weekSignature = "";
  let ambienceEnabled = true;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = window.matchMedia("(max-width: 999px), (max-aspect-ratio: 12499/10000)");
  const visitors = GardenAmbience.createVisitors(
    document.querySelector(".ambience-bird"), document.querySelector(".ambience-butterfly"),
  );
  GardenAmbience.createThemeEffects(document.querySelector(".garden-scene"));
  const breeze = GardenBreeze.createBreeze($("garden-grid"));
  let errorSource = "";
  let noticeTimer = 0;
  let editPlantId = null;
  let catalogRequest = null;
  const catalogs = {
    category: { items: [], loaded: false, error: null },
    superCategory: { items: [], loaded: false, error: null },
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function species(id) {
    const item = C.SPECIES.find((item) => item.id === id) || C.SPECIES[0];
    return { ...item, name: t(item.name) };
  }

  // A pot strip holds five equal cells, seed to bloom; every pot stands centred on the bottom edge.
  function sprite(node, id, stage) {
    const safeId = species(id).id;
    const frame = Math.max(0, Math.min(4, Number(stage) || 0));
    node.style.backgroundImage = `url("../assets/${safeId}.png")`;
    node.style.backgroundPosition = `${frame * 25}% 100%`;
  }

  function minutes(ms) {
    const value = Math.max(0, Number(ms) || 0) / 60000;
    return value < 1
      ? t("{0} 秒", Math.floor(value * 60))
      : t("{0} 分钟", Number(value.toFixed(1)));
  }

  function previewSpecies(id) {
    const item = species(id);
    const guide = GardenPlantGuide[item.id];
    sprite($("species-preview-sprite"), item.id, 4);
    $("species-preview-name").textContent = item.name;
    $("species-preview-botanical").textContent = guide.botanical;
    for (const field of ["origin", "story", "meaning"])
      $("species-preview-" + field).textContent = guide[field];
    $("species-preview-sources").textContent =
      t("来源：{0}", guide.sources.map((source) => source.label).join(t("、")));
    $("species-preview-sources").title = guide.sources.map((source) => source.url).join("\n");
  }

  function picture(src) {
    const image = el("img");
    image.src = src;
    image.alt = "";
    image.draggable = false;
    return image;
  }

  function gardenArtwork(id, variant = "normal", size = "medium") {
    const image = picture(`../assets/garden/${species(id).id}${size === "medium" ? "" : `-${size}`}${variant === "hidden" ? "-hidden" : ""}.png`);
    image.className = "garden-flower-art";
    return image;
  }

  function date(at) {
    const value = new Date(at);
    return Number.isFinite(value.getTime())
      ? value.toLocaleDateString(I.locale, {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "—";
  }

  function showError(error, source = "action") {
    errorSource = source;
    $("error").textContent = I.message(error?.message || String(error));
    // Nothing has loaded yet and the opening screen covers the messages, so it says what went wrong.
    if (!$("loading").hidden) $("loading").textContent = $("error").textContent;
    $("error").hidden = false;
  }

  function notice(text) {
    plantedNotice = false;
    clearTimeout(noticeTimer);
    $("notice").textContent = text;
    $("notice").hidden = !text;
    if (text) noticeTimer = setTimeout(() => { $("notice").hidden = true; }, 5000);
  }

  // The garden and the current pot are always on screen. Everything else opens as one panel:
  // over the whole window when it is narrow, in the right column when it is wide.
  function openPanel(name, opener = document.activeElement) {
    if (name === openPanelName) return;
    clearActionError();
    closeFlowerDrawer(false);
    closeAchievementDrawer(false);
    if (name !== "rules") closeFlowerActions();
    if (!openPanelName) panelOpener = opener;
    const wasRules = openPanelName === "rules";
    openPanelName = name;
    for (const [key, id] of Object.entries(PANELS)) $(id).hidden = key !== name && !(name === "rules" && key === "pot");
    $(PANELS.pot).inert = name === "rules";
    document.body.dataset.panel = name;
    for (const button of document.querySelectorAll("[data-open]"))
      button.setAttribute("aria-expanded", String(button.dataset.open === name));
    updateAmbience();
    if (name === "pot" && wasRules) $("edit-rules").focus({ preventScroll: true });
    else if (name === "rules") $("edit-rules-list").querySelector("select")?.focus({ preventScroll: true });
    else if (name) $(PANELS[name]).querySelector(".panel-head button")?.focus({ preventScroll: true });
    else if (panelOpener?.isConnected && !panelOpener.hidden) panelOpener.focus({ preventScroll: true });
    if (!name) panelOpener = null;
  }

  function closePanel() { openPanel(""); }

  function clearActionError() {
    if (!["action", "date"].includes(errorSource)) return;
    $("error").hidden = true;
    $("error").textContent = "";
    errorSource = "";
  }

  function updateAmbience() {
    const enabled = ambienceEnabled && !reducedMotion.matches;
    const running = document.visibilityState === "visible" &&
      !document.body.classList.contains("compact") && !(openPanelName && narrow.matches);
    document.querySelector(".garden-scene").dataset.motion = String(enabled && running);
    visitors.setRunning(enabled && running);
    breeze.setRunning(enabled && running);
    $("garden-motion").checked = enabled;
    $("garden-motion").disabled = reducedMotion.matches;
    $("garden-motion-hint").textContent = reducedMotion.matches ? t("系统设置里关掉了动画") : "";
  }

  function compact(enabled) {
    document.body.classList.toggle("compact", enabled);
    $("compact-toggle").checked = enabled;
    $("compact-exit").hidden = !enabled;
    if (enabled) closePanel();
    updateAmbience();
    try {
      localStorage.setItem("garden-compact", String(enabled));
    } catch (_) {
      /* Storage can be unavailable in a preview. */
    }
  }

  function ruleText(rule) {
    if (rule.type === "category" || rule.type === "superCategory") {
      const catalog = catalogs[rule.type];
      const item = catalog.items.find((entry) => entry.id === rule.value);
      const name = item?.name || rule.label || rule.value;
      return item || !catalog.loaded ? name : t("{0}（已删除）", name);
    }
    return rule.type === "app" && rule.exact ? t("{0}（全名）", rule.value) : rule.value;
  }

  function catalogStatus() {
    const failed = Object.entries(catalogs).filter(([, value]) => value.error);
    const text = catalogRequest
      ? t("正在加载分类…")
      : failed.length
        ? t("有些分类没加载出来，应用和网站还能选")
        : "";
    for (const id of ["catalog-status", "edit-catalog-status"])
      $(id).textContent = text;
    for (const id of ["refresh-catalogs", "refresh-edit-catalogs"])
      $(id).disabled = Boolean(catalogRequest);
  }

  function readCatalog(method) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error(t("加载分类超时了，过会儿再试"))),
        8000,
      );
      Promise.resolve()
        .then(() => hindsight.call(method, {}))
        .then(
          (items) => {
            clearTimeout(timeout);
            if (!Array.isArray(items)) throw new Error(t("分类列表格式不对"));
            resolve(
              items.filter(
                (item) =>
                  item &&
                  typeof item.id === "string" &&
                  item.id &&
                  typeof item.name === "string",
              ),
            );
          },
          (error) => {
            clearTimeout(timeout);
            reject(error);
          },
        )
        .catch(reject);
    });
  }

  function refreshRuleOptions(row) {
    const type = row.querySelector(".rule-type").value;
    const select = row.querySelector(".rule-category");
    if (!["category", "superCategory"].includes(type)) return;
    const selectedId = select.value || select.dataset.savedValue || "";
    const savedLabel =
      select.selectedOptions[0]?.dataset.label ||
      select.dataset.savedLabel ||
      selectedId;
    const catalog = catalogs[type];
    const placeholder = el(
      "option",
      "",
      catalog.items.length
        ? t("选一个")
        : catalogRequest
          ? t("加载中…")
          : catalog.error
            ? t("分类没加载出来，可以先选应用或网站")
            : t("还没有分类，可以先选应用或网站"),
    );
    placeholder.value = "";
    const options = [
      placeholder,
      ...catalog.items.map((item) => {
        const parent = type === "category" ? item.superCategory?.name : null;
        const option = el(
          "option",
          "",
          parent ? t("{0}（{1}）", item.name, parent) : item.name,
        );
        option.value = item.id;
        option.dataset.label = item.name;
        return option;
      }),
    ];
    if (selectedId && !catalog.items.some((item) => item.id === selectedId)) {
      const label = catalog.loaded
        ? t("{0}（已删除）", savedLabel)
        : t("{0}（加载中）", savedLabel);
      const missing = el("option", "", label);
      missing.value = selectedId;
      missing.dataset.label = savedLabel;
      options.push(missing);
    }
    select.replaceChildren(...options);
    select.value = selectedId;
    select.dataset.savedValue = selectedId;
    select.dataset.savedLabel = savedLabel;
  }

  async function refreshCatalogs() {
    if (catalogRequest) return catalogRequest;
    catalogRequest = Promise.allSettled([
      readCatalog("categories.list"),
      readCatalog("super_categories.list"),
    ]);
    catalogStatus();
    try {
      const results = await catalogRequest;
      for (const [index, type] of ["category", "superCategory"].entries()) {
        const result = results[index];
        if (result.status === "fulfilled") {
          catalogs[type].items = result.value;
          catalogs[type].loaded = true;
          catalogs[type].error = null;
        } else
          catalogs[type].error =
            result.reason?.message || String(result.reason);
      }
      for (const row of document.querySelectorAll(".rule-row"))
        refreshRuleOptions(row);
      if (state) { renderCurrent(); renderPlans(); }
    } finally {
      catalogRequest = null;
      catalogStatus();
    }
  }

  function penaltyText(penalty) {
    if (!penalty?.enabled) return t("只暂停，不扣时间");
    return t("切走 {0} 秒后扣 {1}", penalty.graceSeconds, penalty.kind === "minutes" ? t("{0} 分钟", penalty.amount) : `${penalty.amount}%`);
  }

  function idFor(prefix) {
    return globalThis.crypto?.randomUUID?.() || `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function selectedPlan() {
    return $("plan-select").value === "last"
      ? state?.lastPlanting
      : state?.plans.find((item) => item.id === $("plan-select").value);
  }

  function categoryName(rule) {
    const catalog = catalogs[rule.type];
    const item = catalog?.items.find((item) => item.id === rule.value);
    return item?.name || (catalog?.loaded && !catalog.error && rule.value
      ? t("{0}（已删除）", rule.label || rule.value) : "");
  }


  function renderPlanSummary() {
    const plan = selectedPlan();
    const editable = Boolean(plan && $("plan-select").value !== "last");
    $("plan-update").disabled = !editable || busy;
    $("plan-delete").disabled = !editable || busy;
    $("plan-summary").textContent = plan
      ? t("{0}，{1} 分钟\n{2}\n切走后：{3}", species(plan.species).name, plan.targetMinutes, plan.rules.map(ruleText).join(t("、")), penaltyText(plan.penalty))
      : "";
    $("plan-summary").hidden = !plan;
  }

  function renderPlans() {
    const signature = JSON.stringify([state.plans, state.lastPlanting, catalogs.category.items, catalogs.superCategory.items]);
    if (signature !== planSignature) {
      planSignature = signature;
      const selected = $("plan-select").value;
      const empty = el("option", "", t("不用"));
      empty.value = "";
      const options = [empty];
      if (state.lastPlanting) {
        const last = el("option", "", t("跟上次一样"));
        last.value = "last";
        options.push(last);
      }
      for (const plan of state.plans) {
        const option = el("option", "", GardenCollection.planLabel(plan, categoryName));
        option.value = plan.id;
        options.push(option);
      }
      $("plan-select").replaceChildren(...options);
      $("plan-count").textContent = `${state.plans.length} / 20`;
      $("plan-row").hidden = options.length === 1;
      $("plan-select").value = options.some((item) => item.value === selected) ? selected : "";
    }
    renderPlanSummary();
  }

  function usePlan() {
    const plan = selectedPlan();
    if (!plan || state?.active || busy) return;
    const radio = [...document.querySelectorAll('input[name="species"]')].find((item) => item.value === plan.species);
    if (radio) radio.checked = true;
    previewSpecies(plan.species);
    $("target-minutes").value = String(plan.targetMinutes);
    syncMinutePresets();
    $("rules").replaceChildren();
    for (const rule of plan.rules) addRule("rules", rule, false);
    $("penalty-enabled").checked = plan.penalty.enabled;
    $("penalty-kind").value = plan.penalty.kind;
    $("penalty-amount-label").textContent = plan.penalty.kind === "percent" ? t("每次扣（%）") : t("每次扣（分钟）");
    $("penalty-amount").max = plan.penalty.kind === "percent" ? "100" : "1440";
    $("penalty-amount").value = String(plan.penalty.amount);
    $("penalty-grace").value = String(plan.penalty.graceSeconds);
    $("penalty-options").hidden = !plan.penalty.enabled;
    for (const input of $("penalty-options").querySelectorAll("input, select")) input.disabled = !plan.penalty.enabled;
    // Loading a preset changes settings, never starts a plant or copies an old task.
    if (plan.penalty.enabled) $("penalty-enabled").closest("details").open = true;
  }

  async function savePlan(update = false) {
    if (!state || busy) return;
    const current = update ? selectedPlan() : null;
    if (update && (!current || $("plan-select").value === "last")) return;
    const id = current?.id || idFor("plan");
    const input = rawPlant();
    input.name = input.name.trim() || species(input.species).name;
    const saved = await command({ type: "savePlan", id, name: $("plan-name").value, plant: input }, () => {
      notice(update ? t("方案更新了") : t("方案存好了"));
    });
    if (saved) { $("plan-select").value = id; renderPlanSummary(); }
  }

  function renderReview() {
    const signature = JSON.stringify([gardenMode, gardenWeek, gardenView.review]);
    if (signature === reviewSignature) return;
    reviewSignature = signature;
    const review = gardenView.review;
    const week = gardenView.weeks.find((item) => item.key === gardenWeek);
    $("week-review-title").textContent = gardenMode !== "week" || !week ? t("全部") : week.current ? t("本周") : weekRange(week);
    $("week-review-stats").replaceChildren(...statList([
      ...(gardenMode === "week" ? [[t("已开花"), t("{0} 朵花", review.count)]] : []), [t("品种"), t("{0} 种", review.speciesCount)],
      [t("用时"), GardenCollection.totalTime(review.targetMs)],
    ]));
    // Follow the planting picker's order rather than the internal English IDs.
    const order = (id) => {
      const index = C.SPECIES.findIndex((item) => item.id === id);
      return index === -1 ? C.SPECIES.length : index;
    };
    $("week-review-species").replaceChildren(...[...review.species].sort((first, second) =>
      order(first.id) - order(second.id)).map((item) => {
      const chip = el("span", "review-species-chip");
      chip.title = species(item.id).name;
      chip.append(gardenArtwork(item.id), el("span", "visually-hidden", species(item.id).name), el("b", "", String(item.count)));
      return chip;
    }));
  }

  function statList(entries) {
    return entries.map(([label, value]) => {
      const item = el("div");
      item.append(el("dt", "", label), el("dd", "", value));
      return item;
    });
  }

  function focusTime(value) {
    return value < 3600000 ? minutes(value) : GardenCollection.totalTime(value);
  }

  function achievementProgressText(item) {
    if (["focusStreak", "focusTotal"].includes(item.metric))
      return `${focusTime(item.current)} / ${focusTime(item.target)}`;
    if (item.metric === "focusCategories") return t("{0} / {1} 个分类", item.current, item.target);
    if (item.metric === "focusRatio") return `${item.current}%`;
    if (["blooms", "hiddenBlooms"].includes(item.metric)) return t("{0} / {1} 朵花", item.current, item.target);
    if (["species", "hiddenSpecies"].includes(item.metric)) return t("{0} / {1} 种花", item.current, item.target);
    return `${item.current} / ${item.target}`;
  }

  function focusAchievementActual(item) {
    const summary = C.focusSummary(state);
    if (item.metric === "focusStreak") return t("目前最长：{0}", focusTime(summary.longestMs));
    if (item.metric === "focusTotal") return t("共 {0}", focusTime(summary.totalMs));
    if (item.metric === "focusCategories") return t("已有 {0} 个分类满 10 分钟", summary.qualifiedCategories);
    return t("累计 {0}，用时排第 {1} 的分类占 {2}%", focusTime(summary.totalMs), item.displayTier.requiredCategories, Number(item.displayTier.actualSharePercent.toFixed(1)));
  }

  function renderFocusStatistics() {
    const signature = JSON.stringify(state.focusStats);
    if (signature === focusSignature) return;
    focusSignature = signature;
    const summary = C.focusSummary(state);
    $("focus-statistics-since").textContent = summary.startedAt === null ? "" : t("从{0}算起", date(summary.startedAt));
    $("focus-statistics-summary").replaceChildren(...statList([
      [t("累计"), focusTime(summary.totalMs)], [t("连续最长"), focusTime(summary.longestMs)], ...(summary.streakMs ? [[t("这盆花"), focusTime(summary.streakMs)]] : []),
    ]));
    const colors = ["#4f8fd9", "#e8b02e", "#d9584a", "#5e9c4f", "#9a63cf", "#e07aa5"];
    const categoryColors = new Map((state.focusStats?.categories || []).map((bucket, index) =>
      [bucket.id, colors[index % colors.length]]));
    const categoryNames = new Map((state.focusStats?.categories || []).map(bucket => [bucket.id, bucket.name]));
    const buckets = [...summary.buckets].sort((first, second) => second.ms - first.ms);
    const color = (bucket) => {
      if (bucket.kind !== "category") return bucket.kind === "other" ? "#8b8896" : "#b9b6c4";
      return categoryColors.get(bucket.id) || colors[0];
    };
    $("focus-distribution-bar").replaceChildren(...buckets.map((bucket) => {
      const segment = el("span");
      segment.style.width = `${bucket.percent}%`;
      segment.style.backgroundColor = color(bucket);
      return segment;
    }));
    const rows = buckets.map((bucket) => {
      const row = el("li");
      const dot = el("span", "focus-category-dot");
      dot.style.backgroundColor = color(bucket);
      row.append(dot, el("span", "", bucket.kind === "category" ? categoryNames.get(bucket.id) || t("没起名的分类") : I.message(bucket.name)),
        el("span", "", focusTime(bucket.ms)));
      return row;
    });
    $("focus-distribution-preview").replaceChildren(...rows.slice(0, 4));
    $("focus-distribution-rest").replaceChildren(...rows.slice(4));
    $("focus-distribution-more").hidden = rows.length <= 4;
    $("focus-distribution-empty").hidden = summary.totalMs !== 0;
    $("focus-distribution-bar").hidden = summary.totalMs === 0;
  }

  function renderCollection() {
    renderFocusStatistics();
    const progress = C.achievementProgress(state).map(I.achievement);
    const hidden = state.hiddenCollection?.species || [];
    const pips = JSON.stringify(hidden);
    if ($("hidden-collection-pips").dataset.signature !== pips) {
      $("hidden-collection-pips").dataset.signature = pips;
      $("hidden-collection-pips").replaceChildren(...C.SPECIES.map((item) => {
        const found = hidden.includes(item.id);
        const pip = el("span");
        pip.setAttribute("role", "img");
        pip.setAttribute("aria-label", found ? t(GardenVariants.PALETTES[item.id].name) : t("{0}还没开出过稀有色", species(item.id).name));
        pip.dataset.found = String(found);
        pip.title = found ? t(GardenVariants.PALETTES[item.id].name) : species(item.id).name;
        pip.append(gardenArtwork(item.id, found ? "hidden" : "normal"));
        return pip;
      }));
    }
    const chosen = GardenCollection.theme(gardenTheme, state.earnedAchievements);
    document.querySelector(".app").dataset.theme = chosen.id;
    const groups = GardenCollection.achievementGroups(progress);
    $("collection-summary").textContent = `${progress.filter((item) => item.earnedAt !== null).length} / ${progress.length}`;
    const signature = JSON.stringify([progress, chosen.id, achievementFilter]);
    if (signature === collectionSignature) return;
    collectionSignature = signature;
    const matches = (item, filter) => filter === "all" ||
      (filter === "earned" ? item.earnedCount > 0 : filter === "blooms" ? item.metric === "blooms" : filter === "hidden" ? item.metric.startsWith("hidden") : filter === "focus" ? item.metric.startsWith("focus") : ["species", "speciesBloom"].includes(item.metric));
    const visible = groups.filter((item) => matches(item, achievementFilter));
    for (const button of $("achievement-filters").children) {
      const filter = button.dataset.filter;
      button.setAttribute("aria-pressed", String(filter === achievementFilter));
      const name = { all: t("全部"), blooms: t("数量"), species: t("品种"), focus: t("时长"), hidden: t("稀有色"), earned: t("已拿到") }[filter];
      button.textContent = name;
    }
    $("achievement-empty").hidden = visible.length !== 0;
    $("achievement-list").replaceChildren(...visible.map((item) => {
      const card = el("button", "achievement");
      card.type = "button";
      card.dataset.achievement = item.id;
      card.dataset.earned = String(item.earnedCount > 0);
      card.dataset.metal = item.metal;
      card.dataset.complete = String(item.complete);
      card.setAttribute("aria-expanded", String(selectedAchievement === item.id));
      card.setAttribute("aria-controls", "achievement-drawer");
      const level = item.tiers.length > 1 ? item.levelName : "";
      const status = item.complete ? t("已拿到") : achievementProgressText(item);
      card.setAttribute("aria-label", [item.name, level, status].filter(Boolean).join(t("，")));
      const text = el("span", "achievement-text");
      text.append(el("span", "achievement-name", item.name));
      if (item.tiers.length > 1) text.append(tierPips(item));
      card.append(achievementArtwork(item.displayTier), text, el("span", "achievement-status", status));
      card.addEventListener("click", () => {
        closeFlowerDrawer(false);
        selectedAchievement = item.id;
        renderAchievement();
      });
      return card;
    }));
    renderAchievement();
    $("theme-options").replaceChildren(...GardenCollection.THEMES.map((item) => {
      const unlocked = !item.achievement || state.earnedAchievements[item.achievement] !== undefined;
      const button = el("button", "theme-card");
      button.type = "button";
      button.dataset.theme = item.id;
      button.disabled = !unlocked;
      button.setAttribute("aria-pressed", String(chosen.id === item.id));
      const art = el("span", "theme-art");
      art.setAttribute("aria-hidden", "true");
      button.append(art, el("span", "", item.name));
      if (!unlocked) button.append(el("small", "", item.need));
      button.addEventListener("click", () => {
        gardenTheme = item.id;
        try { localStorage.setItem("garden-theme", gardenTheme); } catch (_) { /* Presentation remains usable without local storage. */ }
        renderCollection();
        [...$("theme-options").children].find((button) => button.dataset.theme === item.id)?.focus({ preventScroll: true });
      });
      return button;
    }));
  }

  // One square per level, in the colour of its medal once it is earned.
  function tierPips(item) {
    const pips = el("span", "tier-pips");
    pips.setAttribute("aria-hidden", "true");
    for (const tier of item.tiers) {
      const pip = el("i");
      pip.dataset.metal = tier.earned ? tier.metal : "none";
      pips.append(pip);
    }
    return pips;
  }

  function achievementArtwork(item) {
    const art = el("span", "achievement-art");
    art.setAttribute("aria-hidden", "true");
    if (item.species) art.append(gardenArtwork(item.species, item.variant));
    else {
      art.classList.add("medal");
      art.style.setProperty("--medal", String(item.badge ?? 0));
    }
    return art;
  }

  function closeAchievementDrawer(restoreFocus = false) {
    const previous = selectedAchievement;
    selectedAchievement = null;
    $("achievement-drawer").hidden = true;
    for (const button of $("achievement-list").children) button.setAttribute("aria-expanded", "false");
    if (restoreFocus) [...$("achievement-list").children]
      .find((button) => button.dataset.achievement === previous)?.focus({ preventScroll: true });
  }

  function renderAchievement() {
    const item = GardenCollection.achievementGroups(C.achievementProgress(state).map(I.achievement)).find((entry) => entry.id === selectedAchievement);
    if (!item || openPanelName !== "achievements") { closeAchievementDrawer(false); return; }
    const opening = $("achievement-drawer").hidden;
    const title = el("h2", "", item.name);
    title.id = "achievement-detail-title";
    const actual = item.metric === "blooms" ? t("共 {0} 朵花", state.collection.totalBlooms) :
      item.metric === "species" ? t("共 {0} 种", state.collection.species.length) :
      item.metric === "hiddenBlooms" ? t("共 {0} 朵花", state.hiddenCollection?.totalBlooms || 0) :
      item.metric === "hiddenSpecies" ? t("共 {0} 种", state.hiddenCollection?.species.length || 0) :
      item.metric.startsWith("focus") ? focusAchievementActual(item) : "";
    const head = el("div", "achievement-head");
    const text = el("div");
    text.append(title);
    if (actual) text.append(el("p", "hint", actual));
    head.append(achievementArtwork(item.displayTier), text);
    const tiers = el("ol", "tiers");
    for (const tier of item.tiers) {
      const row = el("li");
      const mark = el("i", "tier-mark");
      mark.dataset.metal = tier.earned ? tier.metal : "none";
      mark.setAttribute("aria-hidden", "true");
      row.append(mark, el("span", "tier-name", tier.condition),
        el("span", "tier-status", tier.earned ? date(tier.earnedAt) : achievementProgressText(tier)));
      const rewards = GardenCollection.THEMES.filter((theme) => theme.achievement === tier.id).map((theme) => theme.name);
      const notes = [rewards.length ? t("可在设置里选「{0}」", rewards.join(t("」「"))) : ""].filter(Boolean);
      if (notes.length) row.append(el("small", "hint", notes.join(t("，"))));
      tiers.append(row);
    }
    const footnote = item.metric === "focusStreak" ? t("中途一停，连续时长就从头算。开花或改「计时范围」也会重算") : "";
    $("achievement-details").replaceChildren(head, tiers);
    if (footnote) $("achievement-details").append(el("p", "hint", footnote));
    for (const button of $("achievement-list").children)
      button.setAttribute("aria-expanded", String(button.dataset.achievement === item.id));
    $("achievement-drawer").hidden = false;
    if (opening) $("achievement-close").focus({ preventScroll: true });
  }

  function renderCurrent() {
    const plant = state.active;
    const explanation = GardenFocus.explain(state, Date.now(), {
      ruleLabel: ruleText,
      catalogs: Object.fromEntries(Object.entries(catalogs).map(([type, catalog]) =>
        [type, catalog.loaded && !catalog.error ? catalog.items : null])),
    });
    const { fresh, growing } = explanation;
    if (plantedNotice && (growing || !plant)) notice("");
    $("current-hero").hidden = !plant;
    $("dock-empty").hidden = Boolean(plant);
    if (plant ? openPanelName === "plant" : ["pot", "rules"].includes(openPanelName)) closePanel();
    $("notify").checked = state.notify;
    $("island").checked = state.island !== false;
    if (plant) $("auto-replant").checked = plant.autoReplant === true;
    const slot = $(plant ? "active-notification-slot" : "plant-notification-slot");
    if ($("notification-settings").parentElement !== slot) slot.append($("notification-settings"));
    $("notification-settings").hidden = false;
    $("connection").textContent = fresh ? "" : t("后台没连上");
    $("connection").hidden = fresh;
    $("connection").dataset.fresh = String(fresh);
    if (!plant) {
      $("plant-form-hint").textContent = state.paused ? t("计时暂停了，种下后点「继续」才开始计时") : "";
      $("plant-form-hint").hidden = !state.paused;
      return;
    }
    const stage = C.stage(plant.progressMs, plant.targetMs);
    const ratio = Math.max(0, Math.min(100, (plant.progressMs / plant.targetMs) * 100));
    sprite($("hero-sprite"), plant.species, stage);
    sprite($("detail-sprite"), plant.species, stage);
    $("plant-name").textContent = plant.name;
    $("detail-name").textContent = plant.name;
    $("pot-left").textContent = t("还差 {0}", remainingText(Math.max(0, plant.targetMs - plant.progressMs)));
    $("progress-fill").style.width = `${ratio}%`;
    $("progress").setAttribute("aria-valuenow", String(Math.round(ratio)));
    $("progress-time").textContent = plant.progressMs < 60000 ? `${minutes(plant.progressMs)} / ${minutes(plant.targetMs)}` : t("{0} 分钟", `${Math.floor(plant.progressMs / 60000)} / ${plant.targetMs / 60000}`);
    $("progress-next").textContent = progressNext(plant.progressMs, plant.targetMs);
    $("pause").textContent = state.paused ? t("继续") : t("暂停");
    $("pause").classList.toggle("primary", state.paused);
    $("growth-status").textContent = explanation.title;
    $("growth-status").dataset.status = explanation.code;
    $("growth-hint").textContent = explanation.summary;
    $("growth-explanation-title").textContent = growing ? t("为什么在长") : t("为什么没在长");
    $("growth-observation").replaceChildren(...explanation.observations.flatMap(([label, value]) =>
      [el("dt", "", label), el("dd", "", value)]));
    $("growth-advice").textContent = growing ? "" : explanation.advice;
    $("active-rules").textContent = plant.rules.map(ruleText).join(t("、"));
    $("penalty-summary").textContent = penaltyText(plant.penalty);
    $("active-task-note").textContent = plant.taskNote || "";
    $("note-active").textContent = plant.taskNote ? t("修改") : t("添加");
    $("planted-at").textContent = date(plant.createdAt);
  }

  // Remaining time rounds up to whole minutes; stages split the target into quarters.
  function remainingText(ms) {
    return ms < 60000 ? t("{0} 秒", Math.max(1, Math.ceil(ms / 1000))) : t("{0} 分钟", Math.ceil(ms / 60000));
  }

  function progressNext(progressMs, targetMs) {
    const left = targetMs - progressMs;
    if (!(left > 0)) return "";
    const stage = C.stage(progressMs, targetMs);
    const toNext = stage >= 3 ? left : Math.ceil(((stage + 1) * targetMs) / 4) - progressMs;
    return t("{0}后{1}", remainingText(toNext), STAGES[Math.min(4, stage + 1)]);
  }

  function renderGarden() {
    const nextView = selectGardenView(state.garden, {
      mode: gardenMode,
      week: gardenWeek,
      page: gardenPage,
    });
    if (nextView === gardenView) return;
    gardenView = nextView;
    const { layout } = gardenView;
    gardenMode = gardenView.mode;
    gardenWeek = gardenView.week;
    gardenPage = layout.page;
    const weekIndex = gardenView.weeks.findIndex((week) => week.key === gardenWeek);
    const week = gardenView.weeks[weekIndex];
    const weekly = gardenMode === "week" && Boolean(week);
    $("garden-collection-total").textContent = t("共 {0} 朵花", gardenView.total);
    $("garden-scene-title").textContent = !weekly ? t("全部") : week.current ? t("本周") : weekRange(week);
    // Weeks are listed newest first.
    $("garden-earlier").hidden = $("garden-later").hidden = !weekly;
    $("garden-earlier").disabled = !weekly || weekIndex + 1 >= gardenView.weeks.length;
    $("garden-later").disabled = !weekly || weekIndex === 0;
    renderWeekIndex();
    renderReview();
    const summary = t("{0} 朵花", layout.total);
    const hours = GardenCollection.longTime(gardenView.review.targetMs);
    $("garden-hours").textContent = layout.total > 0 ? hours : "";
    $("photo-hours").textContent = hours;
    $("photo-count").textContent = summary;
    $("photo-range").textContent = weekly ? weekRange(week) : t("全部");
    // An earlier week shows the yard as it was then. Weeks are listed newest first.
    const grown = GardenScene.items(weekly
      ? gardenView.weeks.slice(weekIndex).reduce((sum, item) => sum + item.targetMs, 0)
      : gardenView.review.targetMs);
    for (const item of document.querySelectorAll(".yard-item")) item.hidden = !grown.includes(item.dataset.item);
    renderYard(gardenView.weeks.reduce((sum, item) => sum + item.targetMs, 0));
    if ($("garden-period-summary").textContent !== summary) $("garden-period-summary").textContent = summary;
    $("garden-period-summary").hidden = layout.total === 0;
    if ($("garden-album-context").textContent !== summary) $("garden-album-context").textContent = summary;
    $("garden-empty").textContent = weekly && gardenView.total > 0 ? t("那周没有花开") : t("花开了就会种到这里");
    $("garden-empty").hidden = layout.total > 0;
    $("garden-pagination").hidden = layout.pageCount <= 1;
    $("garden-prev").disabled = layout.page === 0;
    $("garden-next").disabled = layout.page + 1 >= layout.pageCount;
    $("garden-page-label").textContent = `${layout.page + 1} / ${layout.pageCount}`;
    const signature = JSON.stringify({
      plots: layout.plots.map(({ plant }) => [plant.id, plant.name, plant.species, plant.targetMs, C.variantOf(plant)]),
    });
    $("garden-album-navigation").hidden = gardenView.albumPageCount <= 1;
    $("garden-album-prev").disabled = gardenView.albumPage === 0;
    $("garden-album-next").disabled = gardenView.albumPage + 1 >= gardenView.albumPageCount;
    $("garden-album-range").textContent = `${gardenView.albumStart + 1}–${gardenView.albumStart + gardenView.gardens.length} / ${layout.pageCount}`;
    $("garden-jump-control").hidden = gardenView.albumPageCount <= 1;
    $("garden-jump").max = String(layout.pageCount);
    if (!$("garden-jump").matches(":focus")) $("garden-jump").value = String(layout.page + 1);
    renderAlbum(JSON.stringify({ plants: gardenView.gardens.map((garden) => garden.plots.map(({ plant }) => [plant.id, plant.species, plant.targetMs, C.variantOf(plant)])), mode: gardenMode, week: gardenWeek, start: gardenView.albumStart, grown }), grown);
    if (signature === gardenSignature) { renderFlower(); return; }
    gardenSignature = signature;
    if (!layout.plots.some((plot) => plot.plant.id === selectedFlower))
      selectedFlower = null;
    const flowers = layout.plots.map(({ plant, slot }) => {
      const button = flowerAt("button", plant, slot);
      button.type = "button";
      button.dataset.plantId = plant.id;
      button.title = plant.name;
      button.setAttribute("aria-label", plant.name);
      button.setAttribute("aria-expanded", String(selectedFlower === plant.id));
      button.setAttribute("aria-controls", "flower-details");
      button.addEventListener("click", () => {
        closeFlowerActions();
        closeAchievementDrawer(false);
        selectedFlower = plant.id;
        renderFlower();
      });
      return button;
    });
    $("garden-grid").replaceChildren(...flowers);
    breeze.refresh();
    renderFlower();
  }

  // A flower at its place in the yard. The style sheet picks the tall or the wide position.
  function flowerAt(tag, plant, slot) {
    const flower = el(tag, "garden-flower");
    flower.dataset.size = GardenScene.size(plant.targetMs);
    const [x, y] = GardenScene.TALL[slot];
    const [wideX, wideY] = GardenScene.WIDE[slot];
    for (const [name, value] of Object.entries({ x, y, "wide-x": wideX, "wide-y": wideY }))
      flower.style.setProperty(`--${name}`, String(value));
    const bloom = el("span", "garden-flower-bloom");
    bloom.append(gardenArtwork(plant.species, C.variantOf(plant), flower.dataset.size));
    flower.append(bloom);
    return flower;
  }

  const YARD_NAMES = { pond: t("池塘"), shed: t("小屋"), lantern: t("灯"), tree: t("大树"), cat: t("猫") };

  // What the yard has, and how many more hours the next thing takes.
  function renderYard(totalMs) {
    const next = GardenScene.next(totalMs);
    const text = next ? t("再种 {0}就有{1}了", GardenCollection.totalTime(Math.ceil(next.leftMs / 60000) * 60000), YARD_NAMES[next.id]) : t("都齐了");
    if (text === yardSignature) return;
    yardSignature = text;
    $("yard-next").textContent = text;
    const have = GardenScene.items(totalMs);
    $("yard-items").replaceChildren(...GardenScene.ITEMS.map(([id, hours], index) => {
      const item = el("li");
      item.dataset.have = String(have.includes(id));
      const art = el("span", "yard-art");
      art.setAttribute("aria-hidden", "true");
      art.style.setProperty("--cell", String(index));
      item.append(art, el("span", "", YARD_NAMES[id]), el("small", "hint", t("{0} 小时", hours)));
      return item;
    }));
  }

  // Leaves only the picture on screen, for a screenshot. The page itself cannot save files.
  function showPhoto(on) {
    if (on) closePanel();
    closeFlowerDrawer(false);
    document.body.toggleAttribute("data-photo", on);
    $("photo-exit").hidden = !on;
    if (on) { notice(t("截完图，点一下画面返回")); $("photo-exit").focus({ preventScroll: true }); }
    else { notice(""); $("open-photo").focus({ preventScroll: true }); }
  }

  function weekRange(week) {
    const start = new Date(week.start);
    const end = new Date(week.end);
    // end is the exclusive next Monday; calendar subtraction also handles DST.
    end.setDate(end.getDate() - 1);
    const year = start.getFullYear() === new Date().getFullYear() ? "" : `${start.getFullYear()}/`;
    return `${year}${start.getMonth() + 1}/${start.getDate()}–${end.getMonth() + 1}/${end.getDate()}`;
  }

  function yardItem(id) {
    const item = el("div", "yard-item");
    item.dataset.item = id;
    return item;
  }

  function renderAlbum(signature, grown) {
    $("garden-album").hidden = gardenView.layout.total === 0;
    if (signature === albumSignature) {
      for (const card of $("garden-album").querySelectorAll("button")) {
        card.setAttribute("aria-pressed", String(Number(card.dataset.gardenPage) === gardenPage));
      }
      return;
    }
    albumSignature = signature;
    const cards = gardenView.gardens.map((garden) => {
      const card = el("button", "garden-album-card");
      card.type = "button";
      card.dataset.gardenPage = String(garden.page);
      card.setAttribute("aria-pressed", String(garden.page === gardenPage));
      card.setAttribute("aria-label", t("第 {0} 个院子，{1} 朵花", garden.page + 1, garden.count));
      const scene = el("div", "garden-scene garden-miniature");
      scene.setAttribute("aria-hidden", "true");
      const ground = el("div", "ground");
      const items = grown.filter((id) => id !== "cat").map(yardItem);
      scene.append(ground, ...items, el("div", "yard-prop"),
        ...garden.plots.map(({ plant, slot }) => flowerAt("span", plant, slot)));
      if (grown.includes("cat")) scene.append(yardItem("cat"));
      card.append(scene, el("span", "garden-album-caption", t("{0} 朵花", garden.count)));
      card.addEventListener("click", () => {
        gardenPage = garden.page;
        changeGardenPage(0);
      });
      return card;
    });
    $("garden-album").replaceChildren(...cards);
  }

  function renderWeekIndex() {
    $("garden-week-browser").hidden = gardenMode !== "week";
    for (const mode of ["week", "all"]) $(`garden-mode-${mode}`).setAttribute("aria-pressed", String(gardenMode === mode));
    const index = GardenLayout.weekPage(gardenView.weeks, gardenWeek);
    const { page, start, pageCount, weeks: visible } = index;
    const signature = JSON.stringify({ start, weeks: visible });
    if (signature !== weekSignature) {
      weekSignature = signature;
      const cards = visible.map((week) => {
        const entry = el("li");
        entry.dataset.week = week.key;
        const button = el("button", "garden-week-card");
        button.type = "button";
        button.dataset.week = week.key;
        button.setAttribute("aria-controls", "garden-album-panel");
        button.append(el("span", "", week.current ? t("本周") : weekRange(week)),
          el("span", "week-card-count", t("{0} 朵花", week.count)));
        button.addEventListener("click", () => changeGardenScope("week", week.key));
        entry.append(button);
        return entry;
      });
      $("garden-week-list").replaceChildren(...cards);
    }
    for (const entry of $("garden-week-list").children) {
      const selected = entry.dataset.week === gardenWeek;
      entry.dataset.selected = String(selected);
      entry.firstElementChild.setAttribute("aria-pressed", String(selected));
    }
    $("garden-album-layout").dataset.mode = gardenMode;
    $("garden-week-navigation").hidden = pageCount <= 1;
    $("garden-week-prev").disabled = page === 0;
    $("garden-week-next").disabled = index.next === null;
    $("garden-week-range").textContent = `${page + 1} / ${pageCount}`;
    $("garden-this-week").disabled = gardenView.weeks.some((week) => week.current && week.key === gardenWeek);
  }

  function placeFlowerActions(inDrawer) {
    const container = $(inDrawer ? "flower-drawer-actions" : "flower-action-home");
    for (const id of ["rename-panel", "delete-panel", "note-panel"])
      if ($(id).parentElement !== container) container.append($(id));
  }

  function closeFlowerDrawer(restoreFocus = false) {
    const previous = selectedFlower;
    const ownedActions = !$("flower-drawer").hidden ||
      $("rename-panel").parentElement === $("flower-drawer-actions") ||
      $("delete-panel").parentElement === $("flower-drawer-actions") ||
      $("note-panel").parentElement === $("flower-drawer-actions");
    selectedFlower = null;
    flowerSignature = "";
    $("flower-drawer").hidden = true;
    $("flower-details").hidden = true;
    if (ownedActions) closeFlowerActions();
    placeFlowerActions(false);
    for (const button of $("garden-grid").querySelectorAll("button"))
      button.setAttribute("aria-expanded", "false");
    if (restoreFocus && previous)
      [...$("garden-grid").querySelectorAll("button")]
        .find((button) => button.dataset.plantId === previous)?.focus({ preventScroll: true });
  }

  function renderFlower() {
    const plant = state.garden.find((item) => item.id === selectedFlower);
    if (!plant) {
      closeFlowerDrawer(false);
      return;
    }
    const opening = $("flower-drawer").hidden;
    $("flower-details").hidden = false;
    for (const button of $("garden-grid").querySelectorAll("button")) {
      button.setAttribute(
        "aria-expanded",
        String(button.dataset.plantId === selectedFlower),
      );
    }
    const signature = JSON.stringify([plant.id, plant.name, plant.species, plant.createdAt, plant.bloomAt, plant.targetMs, plant.taskNote, plant.variant]);
    if (signature === flowerSignature && !opening) return;
    flowerSignature = signature;
    const heading = el("h2", "", plant.name);
    heading.id = "flower-detail-title";
    const metadata = el("dl", "facts");
    const artwork = el("div", "flower-detail-art");
    artwork.append(gardenArtwork(plant.species, C.variantOf(plant)));
    for (const [label, value] of [
      [t("品种"), C.variantOf(plant) === "hidden" ? t(GardenVariants.PALETTES[plant.species].name) : species(plant.species).name],
      [t("用时"), GardenCollection.totalTime(plant.targetMs)],
      [t("种下时间"), date(plant.createdAt)],
      [t("开花时间"), date(plant.bloomAt)],
      ...(plant.taskNote ? [[t("备注"), plant.taskNote]] : []),
    ]) {
      metadata.append(el("dt", "", label), el("dd", "", value));
    }
    const actions = el("div", "buttons");
    for (const [id, label, action] of [
      ["flower-rename", t("改名"), openRename],
      ["flower-note", plant.taskNote ? t("改备注") : t("加备注"), openNote],
      ["flower-remove", t("拔掉"), openDelete],
    ]) {
      const button = el("button", id === "flower-remove" ? "button danger-text" : "button", label);
      button.id = id;
      button.type = "button";
      button.addEventListener("click", () => action(plant));
      actions.append(button);
    }
    $("flower-details").replaceChildren(artwork, heading, metadata, actions);
    $("flower-drawer").hidden = false;
    if (opening) $("flower-drawer-close").focus({ preventScroll: true });
  }

  function changeGardenPage(delta) {
    gardenPage += delta;
    if (typeof closeFlowerDrawer === "function") closeFlowerDrawer(false);
    selectedFlower = null;
    closeFlowerActions();
    closeAchievementDrawer(false);
    gardenSignature = "";
    if (state) renderGarden();
    saveGardenView();
  }

  function closeFlowerActions() {
    editPlantId = null;
    $("rename-panel").hidden = true;
    $("delete-panel").hidden = true;
    $("note-panel").hidden = true;
    noteId = null;
    renameId = null;
    deleteId = null;
  }

  function saveGardenView() {
    try {
      localStorage.setItem("garden-view", JSON.stringify({ mode: gardenMode, week: gardenWeek, page: gardenPage }));
    } catch (_) {
      // A blocked local preference store must not affect the plant database.
    }
  }

  function changeGardenScope(mode, week = gardenWeek) {
    gardenMode = mode;
    gardenWeek = week;
    gardenPage = 0;
    changeGardenPage(0);
  }

  function locateWeek() {
    const value = $("garden-week-date").value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      showError(new Error(t("先选个日期")), "date");
      return;
    }
    const [year, month, day] = value.split("-").map(Number);
    const selected = new Date(0);
    selected.setFullYear(year, month - 1, day);
    // An afternoon sample keeps the minimum supported day after the Unix epoch even
    // in UTC+13/+14. This is only a calendar lookup, never an activity timestamp.
    selected.setHours(18, 0, 0, 0);
    if (!Number.isFinite(selected.getTime()) || selected.getFullYear() !== year || selected.getMonth() !== month - 1 || selected.getDate() !== day) {
      showError(new Error(t("日历上没这一天，换个日期试试")), "date");
      return;
    }
    if (year < 1970) {
      showError(new Error(t("最早只能选1970年1月1日")), "date");
      return;
    }
    if (errorSource === "date") { $("error").hidden = true; $("error").textContent = ""; errorSource = ""; }
    const view = GardenLayout.createView([], { mode: "week", now: selected.getTime() });
    changeGardenScope("week", view.week);
  }

  function openNote(plant) {
    closeFlowerActions();
    noteId = plant.id;
    placeFlowerActions(!$("flower-drawer").hidden && plant.id === selectedFlower);
    $("note-input").value = plant.taskNote || "";
    $("note-panel").hidden = false;
    $("note-input").focus();
  }

  async function saveNote() {
    if (!noteId || !$("note-input").reportValidity()) return;
    const id = noteId;
    const saved = await command({ type: "note", id, note: $("note-input").value }, () => {
      $("note-panel").hidden = true;
      noteId = null;
      notice(t("备注存好了"));
    });
    if (saved) $(state.active?.id === id ? "note-active" : "flower-note")?.focus({ preventScroll: true });
  }

  // The scheme needs no reload: scheme.js swaps the data-scheme attribute that style.css keys on.
  function syncScheme() {
    if (!pendingScheme) GardenScheme.set(state.scheme || "auto");
    for (const button of $("scheme-options").children)
      button.setAttribute("aria-pressed", String(button.dataset.scheme === GardenScheme.choice));
  }

  function syncLanguage() {
    const saved = state.language || "";
    if (document.activeElement !== $("language")) $("language").value = state.language || "auto";
    let cached = null;
    try { cached = localStorage.getItem("garden-language") || ""; } catch (_) { return; }
    if (cached === saved) return;
    try {
      if (saved) localStorage.setItem("garden-language", saved);
      else localStorage.removeItem("garden-language");
      if ((localStorage.getItem("garden-language") || "") !== saved) return;
    } catch (_) { return; }
    // After the reload the cache matches, so this runs at most once per change.
    if (I.resolveLanguage(saved || navigator.language || navigator.languages?.[0]) !== I.locale) location.reload();
  }

  function render() {
    $("loading").hidden = true;
    syncLanguage();
    syncScheme();
    const exists = (id) => state.active?.id === id || state.garden.some((plant) => plant.id === id);
    if ((renameId && !exists(renameId)) || (deleteId && !exists(deleteId)) || (noteId && !exists(noteId)))
      closeFlowerActions();
    renderCurrent();
    renderPlans();
    renderCollection();
    renderGarden();
    if (openPanelName === "rules" && editPlantId !== state.active?.id) closePanel();
    if (state.lastError) showError(new Error(state.lastError), "runtime");
    else if (["runtime", "connection"].includes(errorSource)) {
      $("error").hidden = true;
      errorSource = "";
    }
    if (state.lastPenalty && state.lastPenalty.at !== seenPenalty) {
      if (!firstRender && state.active?.id === state.lastPenalty.plantId)
        notice(
          t("切走太久，扣了 {0}", minutes(state.lastPenalty.lostMs)),
        );
      seenPenalty = state.lastPenalty.at;
    }
    if (state.lastBloom && state.lastBloom.at !== seenBloom) {
      let stored = null;
      try {
        const raw = localStorage.getItem("garden-bloom-seen");
        stored = raw === null ? null : Number(raw);
      } catch (_) { /* Without local memory, only blooms seen while the page is open are revealed. */ }
      const shown = bloomRevealDue(state.lastBloom, stored, firstRender) && showBloom(state.lastBloom.id);
      if (!firstRender) notice(shown ? "" : t("花开了，已经种进院子了"));
      seenBloom = state.lastBloom.at;
      try { localStorage.setItem("garden-bloom-seen", String(seenBloom)); } catch (_) { /* Optional. */ }
    }
    firstRender = false;
  }

  // A bloom observed by an open page is always revealed. When the page opens, only a bloom newer
  // than the last one this browser revealed is shown; a first visit records the current one quietly.
  function bloomRevealDue(bloom, stored, opening) {
    if (!bloom || bloom.at === stored) return false;
    return !opening || (Number.isFinite(stored) && bloom.at > stored);
  }

  function showBloom(id) {
    const plant = state.garden.find((item) => item.id === id);
    if (!plant) return false;
    const variant = C.variantOf(plant);
    const palette = variant === "hidden" ? GardenVariants.PALETTES[plant.species] : null;
    const reveal = $("bloom-reveal");
    $("bloom-reveal-art").replaceChildren(gardenArtwork(plant.species, variant));
    $("bloom-reveal-title").textContent = plant.name;
    $("bloom-reveal-meta").textContent = t("{0}，用了 {1}", palette ? t(palette.name) : species(plant.species).name, GardenCollection.totalTime(plant.targetMs));
    const total = state.garden.reduce((sum, item) => sum + (Number.isFinite(item.targetMs) ? item.targetMs : 0), 0);
    const had = GardenScene.items(total - plant.targetMs);
    const gained = GardenScene.items(total).filter((item) => !had.includes(item)).map((item) => YARD_NAMES[item]);
    $("bloom-reveal-yard").hidden = !gained.length;
    $("bloom-reveal-yard").textContent = t("院子里多了{0}", gained.join(t("、")));
    $("bloom-reveal-next").hidden = !(state.active?.autoReplant && state.active.createdAt === plant.bloomAt);
    $("bloom-reveal-variant").hidden = !palette;
    reveal.dataset.plantId = plant.id;
    reveal.dataset.variant = variant;
    reveal.dataset.motion = String(ambienceEnabled && !reducedMotion.matches);
    if (reveal.hidden) bloomReturnFocus = document.activeElement;
    else { reveal.hidden = true; void reveal.offsetWidth; }
    reveal.hidden = false;
    reveal.querySelector(".bloom-card").focus({ preventScroll: true });
    return true;
  }

  function closeBloom(restoreFocus = true) {
    if ($("bloom-reveal").hidden) return;
    $("bloom-reveal").hidden = true;
    $("bloom-reveal-art").replaceChildren();
    if (restoreFocus && bloomReturnFocus?.isConnected) bloomReturnFocus.focus({ preventScroll: true });
    bloomReturnFocus = null;
  }

  // Open the garden page that holds a flower and show its details.
  function showGardenFlower(id) {
    const plant = state?.garden.find((item) => item.id === id);
    if (!plant) return false;
    if (document.body.classList.contains("compact")) compact(false);
    closePanel();
    const at = Number.isSafeInteger(plant.bloomAt) ? plant.bloomAt : plant.createdAt;
    changeGardenScope("week", Number.isSafeInteger(at) ? GardenLayout.localWeek(at).key : "");
    const visible = () => gardenView.layout.plots.some((plot) => plot.plant.id === id);
    while (!visible() && gardenPage + 1 < gardenView.layout.pageCount) changeGardenPage(1);
    if (!visible()) return false;
    selectedFlower = id;
    renderFlower();
    return true;
  }

  async function command(input, success) {
    if (busy) return false;
    busy = true;
    generation += 1;
    for (const button of document.querySelectorAll(
      ".action-panel button, #plan-save, #plan-update, #plan-delete, #plan-delete-yes, #confirm-plant, #pause, #rename-save, #save-rules-edit",
    ))
      button.disabled = true;
    $("error").hidden = true;
    try {
      const result = await store.apply(input);
      state = result.partial ? await store.load() : result.state;
      if (success) success();
      render();
      return true;
    } catch (error) {
      showError(error);
      return false;
    } finally {
      busy = false;
      for (const button of document.querySelectorAll(
        ".action-panel button, #plan-save, #plan-update, #plan-delete, #plan-delete-yes, #confirm-plant, #pause, #rename-save, #save-rules-edit",
      ))
        button.disabled = false;
      if (state) renderPlanSummary();
    }
  }

  function addRule(containerId = "rules", seed = null, focusNew = true) {
    const container = $(containerId);
    if (container.children.length >= 20) {
      notice(t("最多 20 条"));
      return;
    }
    const number = ++ruleCounter;
    const row = el("div", "rule-row");
    const top = el("div", "rule-top");
    const type = el("select", "rule-type");
    type.setAttribute("aria-label", t("第 {0} 条的类型", number));
    for (const [value, text] of [
      ["category", t("分类")],
      ["superCategory", t("大类")],
      ["app", t("应用")],
      ["website", t("网站")],
    ]) {
      const option = el("option", "", text);
      option.value = value;
      type.append(option);
    }
    type.value = seed?.type || "category";
    const remove = el("button", "icon-button remove-rule");
    remove.append($("achievement-close").firstElementChild.cloneNode(true));
    remove.type = "button";
    remove.setAttribute("aria-label", t("删掉第 {0} 条", number));
    remove.addEventListener("click", () => {
      if (container.children.length === 1) {
        notice(t("至少留一条"));
        return;
      }
      row.remove();
    });
    top.append(type, remove);
    const value = el("input", "rule-value");
    value.required = true;
    value.maxLength = 120;
    value.placeholder = t("比如 Code");
    value.setAttribute("aria-label", t("第 {0} 条的内容", number));
    value.value = ["app", "website"].includes(seed?.type) ? seed.value : "";
    const category = el("select", "rule-category");
    category.required = true;
    category.setAttribute("aria-label", t("第 {0} 条的分类", number));
    category.dataset.savedValue = ["category", "superCategory"].includes(
      seed?.type,
    )
      ? seed.value
      : "";
    category.dataset.savedLabel = seed?.label || category.dataset.savedValue;
    category.addEventListener("change", () => {
      category.dataset.savedValue = category.value;
      category.dataset.savedLabel =
        category.selectedOptions[0]?.dataset.label || "";
      category.setCustomValidity("");
    });
    const exactLabel = el("label", "rule-exact");
    const exact = el("input");
    exact.type = "checkbox";
    exact.className = "switch rule-exact-input";
    exact.checked = seed?.exact === true;
    exactLabel.append(t("只匹配全名"), exact);
    function changeType() {
      const grouped = ["category", "superCategory"].includes(type.value);
      category.hidden = !grouped;
      category.disabled = !grouped;
      value.hidden = grouped;
      value.disabled = grouped;
      exactLabel.hidden = type.value !== "app";
      exact.disabled = type.value !== "app";
      value.placeholder =
        type.value === "website"
          ? t("比如 example.com")
          : t("比如 Code");
      value.setCustomValidity("");
      refreshRuleOptions(row);
    }
    type.addEventListener("change", () => {
      category.value = "";
      category.dataset.savedValue = "";
      category.dataset.savedLabel = "";
      changeType();
    });
    value.addEventListener("input", () => value.setCustomValidity(""));
    row.append(top, category, value, exactLabel);
    container.append(row);
    changeType();
    if (focusNew && container.children.length > 1) {
      (category.disabled ? value : category).focus();
    }
  }

  function readRules(containerId) {
    return [...$(containerId).children].map((row) => {
      const type = row.querySelector(".rule-type").value;
      const grouped = ["category", "superCategory"].includes(type);
      const category = row.querySelector(".rule-category");
      return {
        type,
        value: grouped
          ? category.value
          : row.querySelector(".rule-value").value,
        label: grouped
          ? (
              category.selectedOptions[0]?.dataset.label ||
              category.dataset.savedLabel ||
              category.value
            ).slice(0, 80)
          : "",
        exact: type === "app" && row.querySelector(".rule-exact-input").checked,
      };
    });
  }

  function recommendName() {
    if (!state || state.active || busy) return;
    const input = $("plant-name-input");
    const plantSpecies = species(document.querySelector('input[name="species"]:checked')?.value);
    const labels = readRules("rules").filter((rule) => {
      const catalog = catalogs[rule.type];
      return ["category", "superCategory"].includes(rule.type) && rule.value &&
        catalog?.loaded && !catalog.error && catalog.items.some((item) => item.id === rule.value);
    }).map((rule) => categoryName(rule));
    input.value = GardenCollection.suggestName(plantSpecies.name, labels, input.value);
    input.setCustomValidity("");
    $("name-recommendation").textContent = t("名字填好了，还能改");
  }

  function rawPlant() {
    return {
      name: $("plant-name-input").value,
      taskNote: $("plant-task-note").value,
      species:
        document.querySelector('input[name="species"]:checked')?.value ||
        C.SPECIES[0].id,
      targetMinutes: Number($("target-minutes").value),
      rules: readRules("rules"),
      autoReplant: $("auto-replant").checked,
      penalty: {
        enabled: $("penalty-enabled").checked,
        kind: $("penalty-kind").value,
        amount: Number($("penalty-amount").value),
        graceSeconds: Number($("penalty-grace").value),
      },
    };
  }

  function resetPlantForm() {
    $("plant-form").reset();
    $("name-recommendation").textContent = "";
    previewSpecies(C.SPECIES[0].id);
    $("rules").replaceChildren();
    ruleCounter = 0;
    addRule("rules", null, false);
    $("penalty-options").hidden = true;
    for (const input of $("penalty-options").querySelectorAll("input, select"))
      input.disabled = true;
    $("penalty-amount-label").textContent = t("每次扣（%）");
    $("penalty-amount").max = "100";
    for (const input of $("plant-form").querySelectorAll("input"))
      input.setCustomValidity("");
    syncMinutePresets();
  }

  function syncMinutePresets() {
    const value = $("target-minutes").value;
    for (const button of $("minute-presets").children)
      button.setAttribute("aria-pressed", String(button.dataset.minutes === value));
  }

  function openPlant() {
    if (!state || state.active) return;
    resetPlantForm();
    openPanel("plant", $("start-plant"));
    refreshCatalogs();
  }

  function closePlant() {
    resetPlantForm();
    closePanel();
  }

  // To the middle, because the message covers the bottom of the page. A fieldset is :invalid too.
  function focusInvalid(formId) {
    const field = $(formId).querySelector(":is(input, select):invalid");
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }

  async function plant() {
    if (!$("plant-name-input").value.trim()) recommendName();
    const input = rawPlant();
    try {
      C.validatePlant(input);
      for (const rule of input.rules) {
        if (!["category", "superCategory"].includes(rule.type)) continue;
        const catalog = catalogs[rule.type];
        if (!catalog.loaded || catalog.error) throw new Error(t("分类没加载出来。可以点「刷新分类」，也可以选应用或网站"));
        if (!catalog.items.some((item) => item.id === rule.value))
          throw new Error(t("分类「{0}」已经删了，换个分类再种", rule.label || rule.value));
      }
    } catch (error) {
      showError(error);
      focusInvalid("plant-form");
      return;
    }
    const id =
      globalThis.crypto?.randomUUID?.() ||
      `plant-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await command({ type: "plant", id, plant: input }, () => {
      closePlant();
      notice(t("已种下"));
      plantedNotice = true;
    });
  }

  function openRulesEdit() {
    if (!state?.active) return;
    closeFlowerActions();
    $("edit-rules-list").replaceChildren();
    for (const rule of state.active.rules)
      addRule("edit-rules-list", rule, false);
    openPanel("rules");
    editPlantId = state.active.id;
    refreshCatalogs();
  }

  async function saveRulesEdit() {
    const rules = readRules("edit-rules-list");
    try {
      C.validateRules(rules);
    } catch (error) {
      showError(error);
      focusInvalid("rules-edit-form");
      return;
    }
    await command({ type: "rules", id: editPlantId, rules }, () => {
      openPanel("pot");
      notice(t("已保存"));
    });
  }

  function openRename(plant) {
    closeFlowerActions();
    placeFlowerActions(!$("flower-drawer").hidden && selectedFlower === plant.id);
    renameId = plant.id;
    $("rename-input").value = plant.name;
    $("rename-input").setCustomValidity("");
    $("rename-panel").hidden = false;
    $("delete-panel").hidden = true;
    $("rename-input").focus();
    $("rename-input").select();
  }

  async function saveRename() {
    if (!$("rename-input").reportValidity()) return;
    const saved = await command(
      { type: "rename", id: renameId, name: $("rename-input").value },
      () => {
        $("rename-panel").hidden = true;
        notice(t("名字改好了"));
      },
    );
    if (saved) $($("flower-drawer").hidden ? "rename-active" : "flower-rename")?.focus({ preventScroll: true });
  }

  function openDelete(plant) {
    closeFlowerActions();
    placeFlowerActions(!$("flower-drawer").hidden && selectedFlower === plant.id);
    deleteId = plant.id;
    $("delete-title").textContent = plant.id === state.active?.id ? t("拔掉这盆花？") : t("拔掉这朵花？");
    $("delete-message").textContent =
      t("拔掉后，「{0}」和它的记录就都找不回来了", plant.name);
    $("delete-panel").hidden = false;
    $("rename-panel").hidden = true;
    $("delete-cancel").focus();
  }

  async function poll() {
    if (polling || busy || document.visibilityState !== "visible") return;
    polling = true;
    const current = generation;
    try {
      const value = await store.load();
      if (current !== generation || document.visibilityState !== "visible") return;
      state = value;
      render();
    } catch (error) {
      showError(error, "connection");
    } finally {
      polling = false;
    }
  }

  for (const [index, item] of C.SPECIES.map(item => species(item.id)).entries()) {
    const label = el("label", "species-option");
    const picture = el("div", "plant-sprite");
    picture.setAttribute("aria-hidden", "true");
    sprite(picture, item.id, 4);
    const radio = el("input");
    radio.type = "radio";
    radio.name = "species";
    radio.value = item.id;
    radio.checked = index === 0;
    radio.defaultChecked = index === 0;
    radio.setAttribute("aria-label", item.name);
    radio.addEventListener("change", () => previewSpecies(item.id));
    label.append(radio, picture, el("span", "", item.name));
    $("species-options").append(label);
  }

  $("open-photo").addEventListener("click", () => showPhoto(true));
  $("photo-exit").addEventListener("click", () => showPhoto(false));
  $("photo-exit").addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); showPhoto(false); } });
  for (const button of document.querySelectorAll("[data-open]")) button.addEventListener("click", () =>
    openPanel(openPanelName === button.dataset.open ? "" : button.dataset.open, button));
  for (const button of document.querySelectorAll("[data-close]")) button.addEventListener("click", closePanel);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || !openPanelName || !$("flower-drawer").hidden ||
        !$("achievement-drawer").hidden || !$("bloom-reveal").hidden) return;
    event.preventDefault();
    if (openPanelName === "rules") openPanel("pot");
    else if ([...$("flower-action-home").children].some((panel) => !panel.hidden)) {
      const back = !$("note-panel").hidden ? "note-active" : !$("rename-panel").hidden ? "rename-active" : "delete-active";
      closeFlowerActions();
      $(back).focus({ preventScroll: true });
    }
    else closePanel();
  });
  narrow.addEventListener("change", updateAmbience);
  $("compact-toggle").addEventListener("change", () => compact($("compact-toggle").checked));
  $("compact-exit").addEventListener("click", () => compact(false));
  $("start-plant").addEventListener("click", openPlant);
  $("recommend-name").addEventListener("click", recommendName);
  for (const button of $("minute-presets").children) {
    button.setAttribute("aria-label", t("{0} 分钟", Number(button.dataset.minutes)));
    button.addEventListener("click", () => {
      $("target-minutes").value = button.dataset.minutes;
      $("target-minutes").setCustomValidity("");
      $("target-minutes").dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  $("target-minutes").addEventListener("input", syncMinutePresets);
  $("bloom-reveal-close").addEventListener("click", () => closeBloom());
  $("bloom-reveal").querySelector(".bloom-backdrop").addEventListener("click", () => closeBloom());
  $("bloom-reveal-garden").addEventListener("click", () => {
    const id = $("bloom-reveal").dataset.plantId;
    closeBloom(false);
    showGardenFlower(id);
  });
  $("bloom-reveal").addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    closeBloom();
  });
  // Weeks are listed newest first; only weeks with flowers, this week and a chosen week are listed.
  function stepWeek(offset) {
    const week = gardenView?.weeks[gardenView.weeks.findIndex((item) => item.key === gardenWeek) + offset];
    if (week) changeGardenScope("week", week.key);
  }
  $("garden-earlier").addEventListener("click", () => stepWeek(1));
  $("garden-later").addEventListener("click", () => stepWeek(-1));
  $("garden-prev").addEventListener("click", () => changeGardenPage(-1));
  $("garden-next").addEventListener("click", () => changeGardenPage(1));
  $("garden-motion").addEventListener("change", () => {
    ambienceEnabled = $("garden-motion").checked;
    try { localStorage.setItem("garden-ambience", String(ambienceEnabled)); } catch (_) { /* Local display preference only. */ }
    updateAmbience();
  });
  document.addEventListener("visibilitychange", () => {
    updateAmbience();
    if (document.visibilityState === "visible") poll();
  });
  reducedMotion.addEventListener("change", updateAmbience);
  $("garden-album-prev").addEventListener("click", () => {
    if (gardenView) changeGardenPage((gardenView.albumPage - 1) * GardenLayout.ALBUM_SIZE - gardenPage);
  });
  $("garden-album-next").addEventListener("click", () => {
    if (gardenView) changeGardenPage((gardenView.albumPage + 1) * GardenLayout.ALBUM_SIZE - gardenPage);
  });
  function jumpToGarden() {
    if (!gardenView || !$("garden-jump").reportValidity()) return;
    const page = Number($("garden-jump").value) - 1;
    if (Number.isSafeInteger(page)) changeGardenPage(page - gardenPage);
  }
  $("garden-jump-confirm").addEventListener("click", jumpToGarden);
  $("garden-jump").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      jumpToGarden();
    }
  });
  $("garden-mode-week").addEventListener("click", () => changeGardenScope("week"));
  $("garden-mode-all").addEventListener("click", () => changeGardenScope("all"));
  $("garden-this-week").addEventListener("click", () => changeGardenScope("week", ""));
  function moveGardenWeek(delta) {
    if (!gardenView) return;
    const page = GardenLayout.weekPage(gardenView.weeks, gardenWeek);
    const key = delta < 0 ? page.previous : page.next;
    if (key) changeGardenScope("week", key);
  }
  $("garden-week-prev").addEventListener("click", () => moveGardenWeek(-1));
  $("garden-week-next").addEventListener("click", () => moveGardenWeek(1));
  $("plan-name").addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); savePlan(); }
  });
  $("achievement-close").addEventListener("click", () => closeAchievementDrawer(true));
  for (const button of $("achievement-filters").children) button.addEventListener("click", () => {
    closeAchievementDrawer(false);
    achievementFilter = button.dataset.filter;
    renderCollection();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!$("achievement-drawer").hidden && !$("achievement-drawer").contains(event.target) &&
        !event.target.closest?.(".achievement")) closeAchievementDrawer(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("achievement-drawer").hidden) { event.preventDefault(); closeAchievementDrawer(true); }
  });
  $("plan-select").addEventListener("change", () => {
    $("plan-delete-confirm").hidden = true;
    const plan = selectedPlan();
    $("plan-name").value = plan?.name || "";
    renderPlanSummary();
    usePlan();
  });
  $("plan-save").addEventListener("click", () => savePlan());
  $("plan-update").addEventListener("click", () => savePlan(true));
  $("plan-delete").addEventListener("click", () => { $("plan-delete-confirm").hidden = false; $("plan-delete-no").focus(); });
  $("plan-delete-no").addEventListener("click", () => { $("plan-delete-confirm").hidden = true; $("plan-delete").focus(); });
  $("plan-delete-yes").addEventListener("click", async () => {
    const plan = selectedPlan();
    if (!plan?.id) return;
    await command({ type: "deletePlan", id: plan.id }, () => {
      $("plan-delete-confirm").hidden = true;
      $("plan-name").value = "";
      notice(t("方案删掉了"));
    });
  });
  $("garden-week-locate").addEventListener("click", locateWeek);
  $("garden-week-date").addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); locateWeek(); }
  });
  $("note-active").addEventListener("click", () => state?.active && openNote(state.active));
  $("note-save").addEventListener("click", saveNote);
  $("note-cancel").addEventListener("click", () => {
    const id = noteId;
    $("note-panel").hidden = true;
    noteId = null;
    $(state?.active?.id === id ? "note-active" : "flower-note")?.focus({ preventScroll: true });
  });
  $("confirm-plant").addEventListener("click", plant);
  $("add-rule").addEventListener("click", () => addRule());
  $("edit-rules").addEventListener("click", openRulesEdit);
  $("add-edit-rule").addEventListener("click", () =>
    addRule("edit-rules-list"),
  );
  $("save-rules-edit").addEventListener("click", saveRulesEdit);
  for (const id of ["cancel-rules-edit", "leave-rules-edit"]) $(id).addEventListener("click", () => openPanel("pot"));
  for (const id of ["refresh-catalogs", "refresh-edit-catalogs"]) {
    $(id).addEventListener("click", refreshCatalogs);
  }
  $("rules-edit-form").addEventListener("submit", (event) =>
    event.preventDefault(),
  );
  $("rules-edit-form").addEventListener("keydown", (event) => {
    if (
      event.key !== "Enter" ||
      event.target.tagName !== "INPUT" ||
      event.target.type === "checkbox"
    )
      return;
    event.preventDefault();
    saveRulesEdit();
  });
  $("plant-form").addEventListener("submit", (event) => event.preventDefault());
  $("plant-form").addEventListener("keydown", (event) => {
    if (
      event.key !== "Enter" ||
      event.target.tagName !== "INPUT" ||
      event.target.type === "checkbox" ||
      event.target.type === "radio" ||
      event.target.id === "plan-name"
    )
      return;
    event.preventDefault();
    plant();
  });
  $("penalty-enabled").addEventListener("change", () => {
    $("penalty-options").hidden = !$("penalty-enabled").checked;
    for (const input of $("penalty-options").querySelectorAll("input, select"))
      input.disabled = !$("penalty-enabled").checked;
  });
  $("penalty-kind").addEventListener("change", () => {
    const percent = $("penalty-kind").value === "percent";
    $("penalty-amount-label").textContent = percent
      ? t("每次扣（%）")
      : t("每次扣（分钟）");
    $("penalty-amount").max = percent ? "100" : "1440";
    $("penalty-amount").value = percent ? "10" : "1";
  });
  $("pause").addEventListener(
    "click",
    () => state && command({ type: "pause", paused: !state.paused }),
  );
  $("auto-replant").addEventListener("change", async () => {
    // Before planting this is a form choice; on a growing pot it is saved immediately.
    if (!state?.active) return;
    if (!(await command({ type: "replant", id: state.active.id, enabled: $("auto-replant").checked })) && state?.active)
      $("auto-replant").checked = state.active.autoReplant === true;
  });
  for (const value of ["auto", ...C.LANGUAGES]) {
    const option = el("option", "", value === "auto" ? t("跟随系统") : LANGUAGE_NAMES[value]);
    option.value = value;
    if (value !== "auto") option.lang = value;
    $("language").append(option);
  }
  $("language").addEventListener("change", async () => {
    if (!(await command({ type: "language", language: $("language").value })) && state)
      $("language").value = state.language || "auto";
  });
  for (const button of $("scheme-options").children) button.addEventListener("click", async () => {
    // Switch at once; a failed save puts the saved choice back.
    pendingScheme = true;
    GardenScheme.set(button.dataset.scheme);
    if (state) syncScheme();
    const saved = await command({ type: "scheme", scheme: button.dataset.scheme });
    pendingScheme = false;
    if (!saved && state) syncScheme();
  });
  $("island").addEventListener("change", async () => {
    if (!(await command({ type: "island", enabled: $("island").checked })) && state)
      $("island").checked = state.island !== false;
  });
  $("notify").addEventListener("change", async () => {
    if (
      !(await command({
        type: "notifications",
        enabled: $("notify").checked,
      })) &&
      state
    )
      $("notify").checked = state.notify;
  });
  $("rename-active").addEventListener(
    "click",
    () => state?.active && openRename(state.active),
  );
  $("delete-active").addEventListener(
    "click",
    () => state?.active && openDelete(state.active),
  );
  $("rename-save").addEventListener("click", saveRename);
  $("rename-input").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveRename();
    }
  });
  $("flower-drawer-close").addEventListener("click", () => closeFlowerDrawer(true));
  document.addEventListener("pointerdown", (event) => {
    if (!$("flower-drawer").hidden && !$("flower-drawer").contains(event.target) &&
        !event.target.closest?.(".garden-flower")) closeFlowerDrawer(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || $("flower-drawer").hidden) return;
    event.preventDefault();
    if (!$("rename-panel").hidden || !$("delete-panel").hidden || !$("note-panel").hidden) {
      const action = !$("note-panel").hidden ? "flower-note" : !$("rename-panel").hidden ? "flower-rename" : "flower-remove";
      closeFlowerActions();
      $(action)?.focus({ preventScroll: true });
    } else closeFlowerDrawer(true);
  });
  $("rename-cancel").addEventListener("click", () => {
    $("rename-panel").hidden = true;
    $($("flower-drawer").hidden ? "rename-active" : "flower-rename")?.focus({ preventScroll: true });
  });
  $("delete-cancel").addEventListener("click", () => {
    $("delete-panel").hidden = true;
    $($("flower-drawer").hidden ? "delete-active" : "flower-remove")?.focus({ preventScroll: true });
  });
  $("delete-confirm").addEventListener("click", async () => {
    const fromDrawer = !$("flower-drawer").hidden;
    const removed = await command({ type: "delete", id: deleteId }, () => {
      $("delete-panel").hidden = true;
      notice(t("已拔掉"));
    });
    if (removed && fromDrawer) $("open-album").focus({ preventScroll: true });
  });
  try {
    gardenTheme = localStorage.getItem("garden-theme") || "meadow";
    ambienceEnabled = localStorage.getItem("garden-ambience") !== "false";
    compact(localStorage.getItem("garden-compact") === "true");
    const saved = JSON.parse(localStorage.getItem("garden-view") || "null");
    if (saved && typeof saved === "object") {
      // Weekly albums are the default even when an older page saved the all-time mode.
      gardenMode = "week";
      gardenWeek = typeof saved.week === "string" ? saved.week : "";
      gardenPage = Number.isSafeInteger(saved.page) ? Math.max(0, saved.page) : 0;
    }
  } catch (_) {
    compact(false);
  }
  updateAmbience();
  resetPlantForm();
  refreshCatalogs();
  poll();
  setInterval(poll, 2000);
})();
