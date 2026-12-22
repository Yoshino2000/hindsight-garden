// Pure garden rules. Only observed foreground time can grow a plant.
(function (root) {
  "use strict";

  const MAX_GAP_MS = 10000;
  const ACHIEVEMENT_REVISION = 4;
  const HIDDEN_CHANCE = 0.05;
  const FOCUS_CATEGORY_LIMIT = 24;
  const CATEGORY_GOAL_MS = 10 * 60000;
  const LANGUAGES = ["zh-CN", "en", "ja"];
  const SCHEMES = ["light", "dark"];
  const SPECIES = [
    { id: "sunflower", name: "向日葵" },
    { id: "hydrangea", name: "绣球" },
    { id: "tulip", name: "郁金香" },
    { id: "daisy", name: "雏菊" },
    { id: "rose", name: "玫瑰" },
    { id: "lavender", name: "薰衣草" },
    { id: "cosmos", name: "波斯菊" },
    { id: "lily", name: "百合" },
  ];
  // badge is the picture in assets/collection/medals.png; null shows the flower itself.
  const ACHIEVEMENTS = [
    ...[
      ["first-bloom", 1, 0], ["ten-blooms", 10, 1], ["hundred-blooms", 100, 3], ["five-blooms", 5, 1],
      ["twenty-five-blooms", 25, 3], ["fifty-blooms", 50, 3], ["two-hundred-fifty-blooms", 250, 3],
      ["five-hundred-blooms", 500, 3], ["thousand-blooms", 1000, 3],
    ].map(([id, target, badge]) => ({
      id, name: `${target} 朵花`, metric: "blooms", target, badge, condition: `一共开 ${target} 朵花`,
    })),
    ...[["two-species", 2], ["four-species", 4], ["all-species", 8]].map(([id, target]) => ({
      id, name: `${target} 种花`, metric: "species", target, badge: 2, condition: `开过 ${target} 种花`,
    })),
    ...SPECIES.map((item) => ({
      id: "first-" + item.id, name: `第一朵${item.name}`, metric: "speciesBloom",
      species: item.id, target: 1, badge: null, condition: `开一朵${item.name}`,
    })),
    ...[5, 15, 25, 45, 60].map((minutes) => ({
      id: `streak-${minutes}m`, name: `连续 ${minutes} 分钟`, metric: "focusStreak",
      target: minutes * 60000, badge: 4, sinceStats: true, condition: `中间不停，养满 ${minutes} 分钟`,
    })),
    ...[1, 5, 10, 25, 50].map((hours) => ({
      id: `focus-${hours}h`, name: `一共 ${hours} 小时`, metric: "focusTotal",
      target: hours * 3600000, badge: 5, sinceStats: true, condition: `加起来养满 ${hours} 小时`,
    })),
    ...[2, 3, 5].map((count) => ({
      id: `categories-${count}x10m`, name: `${count} 个分类`, metric: "focusCategories",
      target: count, minCategoryMs: CATEGORY_GOAL_MS, badge: 6, sinceStats: true,
      condition: `在 ${count} 个分类里各养 10 分钟`,
    })),
    ...[
      { id: "ratio-single-80", name: "主要用一个分类", minTotalMs: 3600000, requiredCategories: 1, sharePercent: 80 },
      { id: "ratio-dual-25", name: "两个分类平均用", minTotalMs: 3600000, requiredCategories: 2, sharePercent: 25 },
      { id: "ratio-triple-15", name: "三个分类平均用", minTotalMs: 7200000, requiredCategories: 3, sharePercent: 15 },
    ].map((item) => ({
      ...item, metric: "focusRatio", target: 100, badge: 6, sinceStats: true,
      condition: `至少养 ${item.minTotalMs / 3600000} 小时，有 ${item.requiredCategories} 个分类各占 ${item.sharePercent}% 以上`,
    })),
    ...[1, 5, 10, 25, 50].map((count) => ({
      id: count === 1 ? "hidden-first" : `hidden-${count}`, name: `${count} 朵异色花`, metric: "hiddenBlooms",
      target: count, badge: 7, variant: "hidden", sinceHidden: true, condition: `一共开 ${count} 朵异色花`,
    })),
    ...[2, 4, 8].map((count) => ({
      id: `hidden-species-${count}`, name: `${count} 种异色花`, metric: "hiddenSpecies",
      target: count, badge: 7, variant: "hidden", sinceHidden: true, condition: `开过 ${count} 种异色花`,
    })),
    ...SPECIES.map((item) => ({
      id: `hidden-${item.id}-first`, name: `异色${item.name}`, metric: "hiddenSpeciesBloom",
      species: item.id, target: 1, badge: null, variant: "hidden", sinceHidden: true,
      condition: `开一朵异色${item.name}`,
    })),
  ];

  function integer(value, min, max, message) {
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number < min || number > max) {
      throw new Error(message);
    }
    return number;
  }

  function nameOf(value) {
    const name = typeof value === "string" ? value.trim() : "";
    if (!name || name.length > 40)
      throw new Error("名字要 1～40 个字。");
    return name;
  }

  function taskNoteOf(value) {
    if (value === undefined) return "";
    if (typeof value !== "string" || value.length > 280)
      throw new Error("备注最多 280 个字。");
    return value.trim();
  }

  function normalizeHost(value) {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text || text.length > 2048)
      throw new Error("这个网址认不出来，写成 example.com 这样。");
    let url;
    try {
      url = new URL(text.includes("://") ? text : "https://" + text);
    } catch (_) {
      throw new Error("这个网址认不出来，写成 example.com 这样。");
    }
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    ) {
      throw new Error("只能填 http 或 https 的网址。");
    }
    const host = url.hostname
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/\.$/, "");
    const labels = host.split(".");
    if (
      host.length > 120 ||
      (host !== "localhost" && labels.length < 2) ||
      labels.some(
        (label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label),
      )
    ) {
      throw new Error("网址不对，或者超过了 120 个字。");
    }
    return host;
  }

  function normalizeApp(value) {
    return typeof value === "string"
      ? value
          .trim()
          .toLowerCase()
          .replace(/\.exe$/i, "")
      : "";
  }

  function validateRules(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > 20) {
      throw new Error("「什么时候长」要写 1～20 条。");
    }
    return value.map((rule) => {
      if (
        !rule ||
        !["app", "website", "category", "superCategory"].includes(rule.type)
      ) {
        throw new Error("有一条的类型不对。");
      }
      if (rule.type === "category" || rule.type === "superCategory") {
        const id = typeof rule.value === "string" ? rule.value.trim() : "";
        if (!id || id.length > 128)
          throw new Error("有一条还没选分类。");
        const result = { type: rule.type, value: id, exact: false };
        if (rule.label !== undefined) {
          if (typeof rule.label !== "string" || rule.label.trim().length > 80) {
            throw new Error("分类名最多 80 个字。");
          }
          result.label = rule.label.trim();
        }
        return result;
      }
      if (
        typeof rule.value !== "string" ||
        !rule.value.trim() ||
        rule.value.length > 120
      ) {
        throw new Error("程序名和网址要 1～120 个字。");
      }
      const normalized =
        rule.type === "website"
          ? normalizeHost(rule.value)
          : normalizeApp(rule.value);
      if (!normalized) throw new Error("程序名不能空着。");
      return {
        type: rule.type,
        value: normalized,
        exact: rule.type === "app" && rule.exact === true,
      };
    });
  }

  function matches(rules, focus) {
    if (!focus || focus.away || !Array.isArray(rules)) return false;
    const app = normalizeApp(focus.app);
    let host = "";
    if (focus.host) {
      try {
        host = normalizeHost(focus.host);
      } catch (_) {
        /* An unknown host never matches. */
      }
    }
    return rules.some((rule) => {
      if (rule.type === "category") {
        return Boolean(focus.category?.id && focus.category.id === rule.value);
      }
      if (rule.type === "superCategory") {
        return Boolean(
          focus.category?.superCategory?.id &&
            focus.category.superCategory.id === rule.value,
        );
      }
      if (rule.type === "app") {
        const value = normalizeApp(rule.value);
        return Boolean(
          app && value && (rule.exact ? app === value : app.includes(value)),
        );
      }
      return (
        rule.type === "website" &&
        Boolean(
          host && (host === rule.value || host.endsWith("." + rule.value)),
        )
      );
    });
  }

  function validatePlant(value) {
    if (!value || typeof value !== "object")
      throw new Error("这盆花的设置有问题。");
    const species = SPECIES.find((item) => item.id === value.species);
    if (!species) throw new Error("先选一种花。");
    const targetMinutes = integer(
      value.targetMinutes,
      1,
      1440,
      "开花时间要填 1～1440 分钟的整数。",
    );
    const supplied = value.penalty || {};
    const kind = supplied.kind === undefined ? "percent" : supplied.kind;
    if (!["percent", "minutes"].includes(kind))
      throw new Error("扣进度的方式不对。");
    const amount = integer(
      supplied.amount === undefined ? 10 : supplied.amount,
      1,
      kind === "percent" ? 100 : 1440,
      "每次扣多少没填对。",
    );
    const graceSeconds = integer(
      supplied.graceSeconds === undefined ? 30 : supplied.graceSeconds,
      0,
      300,
      "「切走多少秒后扣」要填 0～300 的整数。",
    );
    return {
      name: nameOf(value.name),
      taskNote: taskNoteOf(value.taskNote),
      species: species.id,
      targetMs: targetMinutes * 60000,
      rules: validateRules(value.rules),
      penalty: {
        enabled: supplied.enabled === true,
        kind,
        amount,
        graceSeconds,
      },
      ...(value.autoReplant === true ? { autoReplant: true } : {}),
    };
  }

  function initialState() {
    return {
      schema: 2,
      paused: false,
      notify: true,
      active: null,
      garden: [],
      plans: [],
      lastPlanting: null,
      collection: null,
      hiddenCollection: null,
      earnedAchievements: {},
      achievementRevision: ACHIEVEMENT_REVISION,
      focusStats: null,
      focus: null,
      lastAt: null,
      sessionId: null,
      interruption: null,
      heartbeatAt: null,
      lastPenalty: null,
      lastBloom: null,
      lastError: null,
    };
  }

  // Reusable settings deliberately omit a flower's name and personal task memory.
  function plantingSettings(value) {
    const valid = validatePlant({ ...value, name: "方案", taskNote: "" });
    return {
      species: valid.species,
      targetMinutes: valid.targetMs / 60000,
      rules: valid.rules,
      penalty: valid.penalty,
    };
  }

  function savedPlan(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error("存过的方案读不出来。");
    return { id: validId(value.id), name: nameOf(value.name), ...plantingSettings(value) };
  }

  function savedCollection(value) {
    if (value == null) return null;
    if (typeof value !== "object" || Array.isArray(value) || !Array.isArray(value.species) ||
        value.species.length > SPECIES.length ||
        value.species.some((id) => !SPECIES.some((item) => item.id === id)) ||
        new Set(value.species).size !== value.species.length)
      throw new Error("成就的进度记录有问题，原来的数据没动。");
    return {
      totalBlooms: integer(value.totalBlooms, value.species.length, Number.MAX_SAFE_INTEGER,
        "成就的数量记录有问题，原来的数据没动。"),
      species: [...value.species],
      verifiedAt: timestamp(value.verifiedAt),
    };
  }

  function savedAchievements(value) {
    if (value === undefined) return {};
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        Object.keys(value).some((id) => !ACHIEVEMENTS.some((item) => item.id === id)))
      throw new Error("成就的记录格式不对，原来的数据没动。");
    return Object.fromEntries(Object.entries(value).map(([id, at]) => [id, timestamp(at)]));
  }

  function variantOf(plant) {
    return plant?.variant === "hidden" ? "hidden" : "normal";
  }

  function variantFromRoll(value) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value >= 1)
      throw new Error("异色的抽取记录有问题，原来的数据没动。");
    return value < HIDDEN_CHANCE ? "hidden" : "normal";
  }

  function counter(value) {
    if (!Number.isSafeInteger(value) || value < 0)
      throw new Error("养花时间有问题，原来的数据没动。");
    return value;
  }

  function initialFocusStats(now) {
    return {
      schema: 1, startedAt: timestamp(now), totalMs: 0, longestMs: 0, streakMs: 0,
      categories: [], uncategorizedMs: 0, otherMs: 0,
    };
  }

  function savedFocusStats(value) {
    if (value == null) return null;
    if (typeof value !== "object" || Array.isArray(value) || value.schema !== 1 ||
        !Array.isArray(value.categories) || value.categories.length > FOCUS_CATEGORY_LIMIT)
      throw new Error("这个版本读不了养花时间的记录，请更新插件。");
    const stats = {
      schema: 1, startedAt: timestamp(value.startedAt), totalMs: counter(value.totalMs),
      longestMs: counter(value.longestMs), streakMs: counter(value.streakMs),
      categories: value.categories.map((item) => {
        if (!item || typeof item.id !== "string" || !item.id.trim() || item.id.length > 128 ||
            typeof item.name !== "string" || item.name.length > 80 || !counter(item.ms))
          throw new Error("各分类的养花时间有问题，原来的数据没动。");
        return { id: item.id.trim(), name: item.name.trim(), ms: item.ms };
      }),
      uncategorizedMs: counter(value.uncategorizedMs), otherMs: counter(value.otherMs),
    };
    const sum = counter(stats.categories.reduce((total, item) => counter(total + item.ms),
      counter(stats.uncategorizedMs + stats.otherMs)));
    if (new Set(stats.categories.map((item) => item.id)).size !== stats.categories.length ||
        sum !== stats.totalMs || stats.longestMs > stats.totalMs || stats.streakMs > stats.longestMs)
      throw new Error("养花时间加起来对不上，原来的数据没动。");
    return stats;
  }

  function endFocusStreak(state) {
    if (state.focusStats) state.focusStats.streakMs = 0;
  }

  function creditFocus(state, elapsed) {
    if (!elapsed) return;
    const stats = state.focusStats;
    stats.totalMs = counter(stats.totalMs + elapsed);
    stats.streakMs = counter(stats.streakMs + elapsed);
    stats.longestMs = Math.max(stats.longestMs, stats.streakMs);
    const category = state.focus?.category;
    if (!category?.id) {
      stats.uncategorizedMs = counter(stats.uncategorizedMs + elapsed);
      return;
    }
    const bucket = stats.categories.find((item) => item.id === category.id);
    if (bucket) {
      bucket.ms = counter(bucket.ms + elapsed);
      if (category.name) bucket.name = category.name;
    } else if (stats.categories.length < FOCUS_CATEGORY_LIMIT) {
      stats.categories.push({ id: category.id, name: category.name || "", ms: elapsed });
    } else {
      stats.otherMs = counter(stats.otherMs + elapsed);
    }
  }

  function focusSummary(state) {
    const stats = state?.focusStats;
    const totalMs = stats?.totalMs || 0;
    const buckets = (stats?.categories || []).map((item) => ({
      ...item, kind: "category", name: item.name || "未命名分类",
    }));
    if (stats?.uncategorizedMs) buckets.push({ kind: "uncategorized", id: null, name: "未分类", ms: stats.uncategorizedMs });
    if (stats?.otherMs) buckets.push({ kind: "other", id: null, name: "其他", ms: stats.otherMs });
    buckets.sort((first, second) => second.ms - first.ms ||
      String(first.id || first.kind).localeCompare(String(second.id || second.kind)));
    return {
      startedAt: stats?.startedAt ?? null, totalMs, longestMs: stats?.longestMs || 0,
      streakMs: stats?.streakMs || 0, categoryLimit: FOCUS_CATEGORY_LIMIT,
      qualifiedCategories: (stats?.categories || []).filter((item) => item.ms >= CATEGORY_GOAL_MS).length,
      buckets: buckets.map((item) => ({ ...item, percent: totalMs ? item.ms / totalMs * 100 : 0 })),
    };
  }

  function ratioProgress(stats, item) {
    const total = stats?.totalMs || 0;
    const categories = [...(stats?.categories || [])].sort((first, second) => second.ms - first.ms);
    const categoryMs = categories[item.requiredCategories - 1]?.ms || 0;
    const actualSharePercent = total ? categoryMs / total * 100 : 0;
    // Integer comparison guards qualification at the exact boundary; display percentages are
    // approximate, and can never round an unmet condition up into an earned achievement.
    const eligible = total >= item.minTotalMs &&
      BigInt(categoryMs) * 100n >= BigInt(total) * BigInt(item.sharePercent);
    return {
      current: eligible ? 100 : Math.min(99, Math.floor(Math.min(total / item.minTotalMs,
        actualSharePercent / item.sharePercent) * 100)),
      actualSharePercent, observedTotalMs: total, eligible,
    };
  }

  function achievementProgress(state) {
    const collection = state.collection;
    const hidden = state.hiddenCollection;
    const stats = state.focusStats;
    return ACHIEVEMENTS.map((item) => {
      let current = 0;
      let extra = {};
      if (item.metric === "blooms") current = collection?.totalBlooms || 0;
      else if (item.metric === "species") current = collection?.species.length || 0;
      else if (item.metric === "speciesBloom") current = Number(collection?.species.includes(item.species) || false);
      else if (item.metric === "hiddenBlooms") current = hidden?.totalBlooms || 0;
      else if (item.metric === "hiddenSpecies") current = hidden?.species.length || 0;
      else if (item.metric === "hiddenSpeciesBloom") current = Number(hidden?.species.includes(item.species) || false);
      else if (item.metric === "focusStreak") current = stats?.longestMs || 0;
      else if (item.metric === "focusTotal") current = stats?.totalMs || 0;
      else if (item.metric === "focusCategories") current =
        (stats?.categories || []).filter((bucket) => bucket.ms >= item.minCategoryMs).length;
      else if (item.metric === "focusRatio") {
        extra = ratioProgress(stats, item);
        current = extra.current;
      }
      return { ...item, ...extra, current: Math.min(item.target, current), earnedAt: state.earnedAchievements?.[item.id] ?? null };
    });
  }

  function awardAchievements(state, now) {
    for (const item of achievementProgress(state)) {
      if (item.current >= item.target && item.earnedAt === null)
        state.earnedAchievements[item.id] = now;
    }
  }

  // A one-time verification of the current archive establishes the lifetime baseline.
  // Older deleted flowers are unknown, and verification time is not their historical earn date.
  function initializeCollection(state, totalBlooms, species, now) {
    const next = {
      ...state,
      collection: savedCollection({ totalBlooms, species: [...new Set(species)], verifiedAt: now }),
      earnedAchievements: savedAchievements(state.earnedAchievements),
    };
    return refreshAchievements(next, now);
  }

  // New catalog entries use the durable baseline, including flowers deleted since it was
  // established. Existing award dates are facts and are never replaced by an upgrade date.
  function refreshAchievements(state, now) {
    timestamp(now);
    // No old progress or target duration is a time log. Start at zero and require a fresh
    // foreground observation before settling any interval that crosses this upgrade.
    const base = state.focusStats == null ? {
      ...state, focusStats: initialFocusStats(now), focus: null, lastAt: now,
      interruption: null, heartbeatAt: null,
    } : state;
    const next = {
      ...base,
      hiddenCollection: state.hiddenCollection == null
        ? savedCollection({ totalBlooms: 0, species: [], verifiedAt: now }) : state.hiddenCollection,
      achievementRevision: ACHIEVEMENT_REVISION,
      earnedAchievements: savedAchievements(state.earnedAchievements),
    };
    awardAchievements(next, now);
    return next;
  }

  function validId(value) {
    if (typeof value !== "string" || !value.trim() || value.length > 128) {
      throw new Error("内部编号有问题，重新打开插件试试。");
    }
    return value;
  }

  function timestamp(value) {
    if (!Number.isSafeInteger(value) || value < 0)
      throw new Error("存下来的时间有问题，原来的数据没动。");
    return value;
  }

  function savedPlant(value, mature) {
    if (!value || typeof value !== "object")
      throw new Error("有一朵花的记录有问题，原来的数据没动。");
    const id = validId(value.id);
    const targetMs = integer(
      value.targetMs,
      60000,
      86400000,
      "有一朵花的时长有问题，原来的数据没动。",
    );
    if (targetMs % 60000 !== 0) throw new Error("有一朵花的时长有问题，原来的数据没动。");
    const base = {
      id,
      name: nameOf(value.name),
      species: value.species,
      targetMs,
      progressMs: integer(
        value.progressMs,
        0,
        targetMs,
        "有一朵花的进度有问题，原来的数据没动。",
      ),
      createdAt: timestamp(value.createdAt),
    };
    // Older unrelated metadata named "note" remains untouched by the store.
    if (value.taskNote !== undefined) base.taskNote = taskNoteOf(value.taskNote);
    if (!SPECIES.some((item) => item.id === base.species))
      throw new Error("有一朵花的品种认不出来，原来的数据没动。");
    if (value.variant !== undefined) {
      if (!["normal", "hidden"].includes(value.variant))
        throw new Error("这个版本认不出一朵花的颜色，请更新插件。");
      base.variant = value.variant;
    }
    if (mature) {
      if (base.progressMs !== targetMs)
        throw new Error("花园里有一朵还没开的花，原来的数据没动。");
      base.bloomAt = timestamp(value.bloomAt);
      return base;
    }
    const settings = validatePlant({
      ...value,
      targetMinutes: targetMs / 60000,
    });
    if (value.variantRoll !== undefined) {
      variantFromRoll(value.variantRoll);
      base.variantRoll = value.variantRoll;
    }
    return { ...base, taskNote: settings.taskNote, rules: settings.rules, penalty: settings.penalty,
      ...(settings.autoReplant ? { autoReplant: true } : {}) };
  }

  function cleanCategory(value, includeParent = true) {
    if (!value || typeof value !== "object" || typeof value.id !== "string")
      return null;
    const id = value.id.trim();
    if (!id || id.length > 128) return null;
    const category = {
      id,
      name:
        typeof value.name === "string" ? value.name.trim().slice(0, 80) : "",
    };
    if (includeParent)
      category.superCategory = cleanCategory(value.superCategory, false);
    return category;
  }

  function cleanFocus(value) {
    if (!value || typeof value !== "object") return null;
    let host = null;
    if (value.host) {
      try {
        host = normalizeHost(value.host);
      } catch (_) {
        /* Ignore unreadable domains. */
      }
    }
    const away = value.away === true;
    return {
      away,
      app: away
        ? null
        : typeof value.app === "string"
          ? value.app.slice(0, 120)
          : null,
      host: away ? null : host,
      category: away ? null : cleanCategory(value.category),
    };
  }

  function normalizeState(value) {
    if (value == null) return initialState();
    if (
      typeof value !== "object" ||
      Array.isArray(value) ||
      ![1, 2].includes(value.schema)
    ) {
      throw new Error("这个版本打不开花园的数据，请更新插件，不要清空数据。");
    }
    if (!Array.isArray(value.garden)) {
      throw new Error("花园的记录格式不对，原来的数据没动。");
    }
    const state = initialState();
    state.paused = value.paused === true;
    state.notify = value.notify !== false;
    if (LANGUAGES.includes(value.language)) state.language = value.language;
    if (SCHEMES.includes(value.scheme)) state.scheme = value.scheme;
    if (value.island === false) state.island = false;
    state.active =
      value.active == null ? null : savedPlant(value.active, false);
    state.garden = value.garden.map((plant) => savedPlant(plant, true));
    if (value.plans !== undefined) {
      if (!Array.isArray(value.plans) || value.plans.length > 20)
        throw new Error("方案最多存 20 个。");
      state.plans = value.plans.map(savedPlan);
      if (new Set(state.plans.map((plan) => plan.id)).size !== state.plans.length)
        throw new Error("有两个方案的编号一样。");
    }
    state.lastPlanting = value.lastPlanting == null ? null : plantingSettings(value.lastPlanting);
    state.collection = savedCollection(value.collection);
    state.hiddenCollection = savedCollection(value.hiddenCollection);
    state.earnedAchievements = savedAchievements(value.earnedAchievements);
    state.achievementRevision = value.achievementRevision === undefined ? 0 : integer(
      value.achievementRevision, 0, ACHIEVEMENT_REVISION,
      "这个版本读不了成就的记录，请更新插件。",
    );
    state.focusStats = savedFocusStats(value.focusStats);
    const ids = [
      ...state.garden.map((plant) => plant.id),
      ...(state.active ? [state.active.id] : []),
    ];
    if (new Set(ids).size !== ids.length) {
      throw new Error("有两朵花的编号一样，原来的数据没动。");
    }
    state.focus = cleanFocus(value.focus);
    state.lastAt = value.lastAt == null ? null : timestamp(value.lastAt);
    state.heartbeatAt =
      value.heartbeatAt == null ? null : timestamp(value.heartbeatAt);
    state.sessionId = value.sessionId == null ? null : validId(value.sessionId);
    if (value.interruption != null) {
      state.interruption = {
        startedAt: timestamp(value.interruption.startedAt),
        applied: value.interruption.applied === true,
      };
    }
    if (value.lastPenalty != null) {
      state.lastPenalty = {
        at: timestamp(value.lastPenalty.at),
        plantId: validId(value.lastPenalty.plantId),
        lostMs: integer(
          value.lastPenalty.lostMs,
          0,
          86400000,
          "扣进度的记录有问题，原来的数据没动。",
        ),
      };
    }
    if (value.lastBloom != null) {
      state.lastBloom = {
        id: validId(value.lastBloom.id),
        at: timestamp(value.lastBloom.at),
      };
    }
    state.lastError =
      value.lastError == null ? null : String(value.lastError).slice(0, 300);
    return state;
  }

  function stage(progressMs, targetMs) {
    if (!(targetMs > 0) || !(progressMs > 0)) return 0;
    return Math.min(4, Math.floor((Math.max(0, progressMs) / targetMs) * 4));
  }

  function growing(state) {
    return Boolean(
      state.active && !state.paused && matches(state.active.rules, state.focus),
    );
  }

  function bloom(state, now, notes) {
    if (!state.active || state.active.progressMs < state.active.targetMs)
      return;
    const plant = state.active;
    const mature = {
      id: plant.id,
      name: plant.name,
      species: plant.species,
      createdAt: plant.createdAt,
      bloomAt: now,
      targetMs: plant.targetMs,
      progressMs: plant.targetMs,
      taskNote: plant.taskNote || "",
      variant: plant.variantRoll === undefined ? "normal" : variantFromRoll(plant.variantRoll),
    };
    state.garden.unshift(mature);
    state.collection.totalBlooms = integer(state.collection.totalBlooms + 1, 1,
      Number.MAX_SAFE_INTEGER, "花的数量到上限了。");
    if (!state.collection.species.includes(mature.species))
      state.collection.species.push(mature.species);
    if (mature.variant === "hidden") {
      state.hiddenCollection.totalBlooms = counter(state.hiddenCollection.totalBlooms + 1);
      if (!state.hiddenCollection.species.includes(mature.species))
        state.hiddenCollection.species.push(mature.species);
    }
    // An opted-in pot is followed by the same species, rules, target and penalty at the bloom
    // instant. The name carries over; the task memory starts empty. The store draws its ticket.
    state.active = plant.autoReplant ? {
      id: `${plant.id.slice(0, 100)}~${now.toString(36)}`,
      name: plant.name,
      species: plant.species,
      targetMs: plant.targetMs,
      progressMs: 0,
      createdAt: now,
      taskNote: "",
      rules: plant.rules.map((rule) => ({ ...rule })),
      penalty: { ...plant.penalty },
      autoReplant: true,
    } : null;
    state.interruption = null;
    endFocusStreak(state);
    state.lastBloom = { id: mature.id, at: now };
    if (state.notify)
      notes.push({
        id: mature.id,
        body: `「${mature.name}」开花了`,
      });
  }

  function applyPenalty(state, now) {
    const plant = state.active;
    const interruption = state.interruption;
    if (
      !plant ||
      state.paused ||
      !plant.penalty.enabled ||
      !interruption ||
      interruption.applied
    )
      return;
    if (now - interruption.startedAt < plant.penalty.graceSeconds * 1000)
      return;
    const requested =
      plant.penalty.kind === "minutes"
        ? plant.penalty.amount * 60000
        : Math.round((plant.progressMs * plant.penalty.amount) / 100);
    const lostMs = Math.min(plant.progressMs, requested);
    plant.progressMs -= lostMs;
    interruption.applied = true;
    state.lastPenalty = { at: now, lostMs, plantId: plant.id };
  }

  function advance(state, now, notes) {
    if (state.lastAt === null) {
      state.lastAt = now;
      endFocusStreak(state);
      return;
    }
    const elapsed = now - state.lastAt;
    state.lastAt = now;
    if (elapsed < 0 || elapsed > MAX_GAP_MS) {
      state.focus = null;
      state.interruption = null;
      endFocusStreak(state);
      return;
    }
    if (growing(state)) {
      // Time past a bloom continues on an automatically replanted pot. A target is at least one
      // minute and a settled interval at most MAX_GAP_MS, so this runs at most twice.
      let remaining = elapsed;
      while (remaining > 0 && growing(state)) {
        const credited = Math.min(remaining, state.active.targetMs - state.active.progressMs);
        state.active.progressMs += credited;
        creditFocus(state, credited);
        remaining -= credited;
        bloom(state, now, notes);
        awardAchievements(state, now);
      }
    } else {
      endFocusStreak(state);
      applyPenalty(state, now);
    }
  }

  function reduce(previous, input, now = Date.now()) {
    let state = normalizeState(previous);
    const notes = [];
    timestamp(now);
    if (state.collection === null) state = initializeCollection(state, state.garden.length,
      state.garden.map((plant) => plant.species), now);
    else if (state.achievementRevision < ACHIEVEMENT_REVISION || state.focusStats === null || state.hiddenCollection === null)
      state = refreshAchievements(state, now);
    if (!input || typeof input !== "object")
      throw new Error("这个操作不对，重新打开插件试试。");
    if (input.type === "error" && input.sessionId !== undefined && input.sessionId !== state.sessionId)
      return { state, notes, ignored: true };
    if (input.type === "boot") {
      if (input.recoverSessionId !== undefined && input.recoverSessionId !== state.sessionId &&
          state.sessionId !== null &&
          !(Object.hasOwn(input, "expectedPreviousSessionId") && input.expectedPreviousSessionId === state.sessionId))
        return { state, notes, ignored: true };
      state.sessionId = validId(input.sessionId);
      state.focus = null;
      state.interruption = null;
      state.lastAt = now;
      state.heartbeatAt = now;
      state.lastError = null;
      endFocusStreak(state);
      return { state, notes };
    }
    if (input.type === "tick" || input.type === "focus") {
      if (!state.sessionId || input.sessionId !== state.sessionId)
        return { state, notes, ignored: true };
      let observedAt = now;
      if (input.type === "focus" && input.observedAt !== undefined) {
        observedAt = timestamp(input.observedAt);
        // Worker reception time is different from an untrusted event's own timestamp. Drop
        // queued observations that predate a newer page action, or crossed a clock reversal.
        if (observedAt > now || now - observedAt > MAX_GAP_MS ||
            (state.lastAt !== null && observedAt < state.lastAt && now >= state.lastAt)) {
          state.focus = null;
          state.interruption = null;
          state.lastAt = now;
          state.heartbeatAt = now;
          endFocusStreak(state);
          return { state, notes };
        }
      }
      // An away event cancels any pending penalty before the next clock settlement.
      if (input.type === "focus" && input.event?.away === true)
        state.interruption = null;
      advance(state, observedAt, notes);
      if (input.type === "focus") {
        const wasGrowing = growing(state);
        state.focus = cleanFocus(input.event);
        if (!growing(state)) endFocusStreak(state);
        if (
          !state.focus ||
          state.focus.away ||
          growing(state) ||
          state.paused ||
          !state.active
        ) {
          state.interruption = null;
        } else if (wasGrowing && state.active.penalty.enabled) {
          state.interruption = { startedAt: observedAt, applied: false };
          applyPenalty(state, observedAt);
        }
      }
      state.heartbeatAt = now;
      return { state, notes };
    }

    // Page actions never infer activity or charge the elapsed time since a worker tick.
    // Nor can a page action make an old observation appear fresh after sleep.
    if (
      state.lastAt !== null &&
      (now < state.lastAt || now - state.lastAt > MAX_GAP_MS)
    ) {
      state.focus = null;
      state.interruption = null;
      endFocusStreak(state);
    }
    state.lastAt = now;
    switch (input.type) {
      case "plant": {
        if (state.active)
          throw new Error("已经有一盆在长了，等它开花，或者先拔掉。");
        const id = validId(input.id);
        if (state.garden.some((plant) => plant.id === id))
          throw new Error("这朵花的编号重复了，再试一次。");
        state.active = {
          ...validatePlant(input.plant),
          id,
          createdAt: now,
          progressMs: 0,
        };
        if (input.variantRoll !== undefined) {
          variantFromRoll(input.variantRoll);
          state.active.variantRoll = input.variantRoll;
        }
        state.lastPlanting = plantingSettings(input.plant);
        state.interruption = null;
        state.lastPenalty = null;
        endFocusStreak(state);
        break;
      }
      case "replant":
        if (!state.active || state.active.id !== input.id)
          throw new Error("这盆花已经不在了，可能刚开花，也可能被拔掉了。");
        if (typeof input.enabled !== "boolean")
          throw new Error("「开花后接着种同一种」的设置不对。");
        if (input.enabled) state.active.autoReplant = true;
        else delete state.active.autoReplant;
        break;
      case "pause":
        if (typeof input.paused !== "boolean")
          throw new Error("暂停的设置不对。");
        state.paused = input.paused;
        state.interruption = null;
        endFocusStreak(state);
        break;
      case "notifications":
        if (typeof input.enabled !== "boolean")
          throw new Error("通知的设置不对。");
        state.notify = input.enabled;
        break;
      case "language":
        // Absent means "follow the system", so older saves read the same as before.
        if (input.language === "auto") delete state.language;
        else if (LANGUAGES.includes(input.language)) state.language = input.language;
        else throw new Error("语言的设置不对。");
        break;
      case "scheme":
        // Like the language, absent means "follow the system".
        if (input.scheme === "auto") delete state.scheme;
        else if (SCHEMES.includes(input.scheme)) state.scheme = input.scheme;
        else throw new Error("颜色的设置不对。");
        break;
      case "island":
        // Only "off" is saved, so older saves keep showing the pot on the island.
        if (typeof input.enabled !== "boolean")
          throw new Error("岛的设置不对。");
        if (input.enabled) delete state.island;
        else state.island = false;
        break;
      case "rules":
        if (!state.active || state.active.id !== input.id)
          throw new Error("这盆花已经不在了，可能刚开花，也可能被拔掉了。");
        state.active.rules = validateRules(input.rules);
        // Editing what grows the plant is a user choice, never an interruption.
        state.interruption = null;
        state.lastPenalty = null;
        endFocusStreak(state);
        break;
      case "rename": {
        const plant =
          state.active?.id === input.id
            ? state.active
            : state.garden.find((item) => item.id === input.id);
        if (!plant) throw new Error("这朵花已经不在了。");
        plant.name = nameOf(input.name);
        break;
      }
      case "note": {
        const plant = state.active?.id === input.id
          ? state.active : state.garden.find((item) => item.id === input.id);
        if (!plant) throw new Error("这朵花已经不在了。");
        plant.taskNote = taskNoteOf(input.note);
        break;
      }
      case "savePlan": {
        const id = validId(input.id);
        const name = nameOf(input.name);
        const plan = { id, name, ...plantingSettings(input.plant) };
        const index = state.plans.findIndex((item) => item.id === id);
        if (index === -1) {
          if (state.plans.length >= 20) throw new Error("方案最多存 20 个，先删一个。");
          state.plans.push(plan);
        } else state.plans[index] = plan;
        break;
      }
      case "deletePlan":
        if (!state.plans.some((plan) => plan.id === input.id))
          throw new Error("这个方案已经删掉了。");
        state.plans = state.plans.filter((plan) => plan.id !== input.id);
        break;
      case "delete":
        if (state.active?.id === input.id) {
          state.active = null;
          state.interruption = null;
          endFocusStreak(state);
        } else if (state.garden.some((plant) => plant.id === input.id)) {
          state.garden = state.garden.filter((plant) => plant.id !== input.id);
        } else {
          throw new Error("这朵花已经不在了。");
        }
        break;
      case "error":
        state.lastError = String(input.message || "后台出了问题。").slice(
          0,
          300,
        );
        state.focus = null;
        state.interruption = null;
        endFocusStreak(state);
        break;
      case "clearError":
        state.lastError = null;
        break;
      default:
        throw new Error("这个版本不支持这个操作。");
    }
    return { state, notes };
  }

  const api = {
    SPECIES,
    LANGUAGES,
    SCHEMES,
    ACHIEVEMENTS,
    ACHIEVEMENT_REVISION,
    HIDDEN_CHANCE,
    FOCUS_CATEGORY_LIMIT,
    MAX_GAP_MS,
    initialState,
    normalizeState,
    normalizeFlower: (value) => savedPlant(value, true),
    normalizeHost,
    normalizeApp,
    validateRules,
    validatePlant,
    plantingSettings,
    achievementProgress,
    initializeCollection,
    refreshAchievements,
    initialFocusStats,
    focusSummary,
    variantOf,
    variantFromRoll,
    matches,
    stage,
    reduce,
  };
  root.GardenCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : self);
