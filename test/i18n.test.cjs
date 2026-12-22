"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const core = require("../core.js");
const I = require("../i18n.js");

test("system language uses its primary language and unsupported languages fall back to English", () => {
  for (const locale of ["zh-CN", "zh-TW", "ZH_hans", "zh"]) assert.equal(I.resolveLanguage(locale), "zh-CN");
  for (const locale of ["ja", "ja-JP", "JA_jp"]) assert.equal(I.resolveLanguage(locale), "ja");
  for (const locale of ["en-US", "en-GB", "fr-FR", "ko-KR", "de", "", undefined]) assert.equal(I.resolveLanguage(locale), "en");
  for (const [locale,expected] of [["ja-JP","ja"],["en-US","en"],["zh-CN","zh-CN"],["fr-FR","en"]]) {
    const context=vm.createContext({navigator:{language:locale,languages:[locale,"zh-CN"]}});
    vm.runInContext(readFileSync(require.resolve("../i18n.js"),"utf8"),context);
    assert.equal(context.GardenI18n.locale,expected);
  }
});

test("the page's cached language choice wins over the system and unreadable storage falls back", () => {
  const run = localStorage => {
    const context=vm.createContext({navigator:{language:"en-US"},localStorage});
    vm.runInContext(readFileSync(require.resolve("../i18n.js"),"utf8"),context);
    return context.GardenI18n.locale;
  };
  assert.equal(run({getItem:()=>"ja"}),"ja");
  assert.equal(run({getItem:()=>null}),"en");
  assert.equal(run({getItem(){throw new Error("blocked");}}),"en");
});

test("every catalogue entry has two complete translations with exactly the same placeholders", () => {
  const tokens = value => [...value.matchAll(/\{\d+\}/g)].map(match=>match[0]).sort();
  for (const [key,translations] of Object.entries(I.MESSAGES)) {
    assert.equal(translations.length,2,key);
    for (const text of translations) {
      assert.ok(text.trim() || key === "的",key);
      assert.deepEqual(tokens(text),tokens(key),key);
    }
  }
});

test("all built-in plant and achievement metadata localizes without changing persistent identifiers", () => {
  for (const locale of ["en", "ja"]) {
    const translator=I.create(locale);
    for (const plant of core.SPECIES) {
      assert.notEqual(translator.t(plant.name),plant.name);
    }
    for (const entry of core.ACHIEVEMENTS) {
      const before=structuredClone(entry), translated=translator.achievement(entry);
      assert.equal(translated.id,entry.id);
      for (const field of ["name","condition"]) {
        assert.notEqual(translated[field],entry[field],`${locale} ${entry.id} ${field}`);
        assert.ok(!/\{\d+\}/.test(translated[field]),`${locale} ${entry.id}`);
        if(locale==="en") assert.ok(!/[\u3400-\u9fff]/.test(translated[field]),`${entry.id} ${translated[field]}`);
      }
      assert.deepEqual(entry,before);
    }
  }
});

test("longer core templates win over generic time templates and user content stays intact", () => {
  const en=I.create("en"),ja=I.create("ja");
  assert.equal(en.message("连续 25 分钟"),"25 min straight");
  const name="论文・My花 <b> {0}";
  assert.equal(en.t("「{0}」开花了",name),`“${name}” bloomed.`);
  assert.equal(ja.message(`「${name}」开花了`),`「${name}」が咲きました`);
  assert.equal(en.message("Custom error <script>花</script>"),"Custom error <script>花</script>");
});

// Every sentence written in the sources, however it reaches the screen.
function sourceTexts() {
  const texts = new Set(), read = file => readFileSync(require.resolve(`../${file}`), "utf8");
  for (const file of ["ui/main.js", "ui/collection.js", "ui/focus-status.js", "ui/plant-guide.js", "ui/variants.js", "island.js", "core.js", "store.js"])
    for (const [literal] of read(file).matchAll(/"(?:[^"\\\n]|\\.)*"/g)) {
      const text = JSON.parse(literal);
      if (/[\u3400-\u9fff]/.test(text) && !/CREATE TRIGGER/.test(text)) texts.add(text);
    }
  return texts;
}

test("every sentence in the sources has translations, and no translation is left over", () => {
  // Language names stay in their own language; a plan nobody named is replaced before it is shown.
  const untranslated = new Set(["中文", "日本語", "方案"]);
  const missing = [...sourceTexts()].filter(text => !untranslated.has(text) && !Object.hasOwn(I.MESSAGES, text) && I.create("en").message(text) === text);
  assert.deepEqual(missing, []);
});

test("every original static HTML label, hint and accessibility attribute has offline translations", () => {
  const html=readFileSync(require.resolve("../ui/index.html"),"utf8");
  for(const match of html.matchAll(/>([^<>]+)</g)) {
    const text=match[1].trim().replace(/\s+/g," ");
    if(/[\u3400-\u9fff]/.test(text)) assert.ok(Object.hasOwn(I.MESSAGES,text),text);
  }
  for(const match of html.matchAll(/(?:aria-label|placeholder|title)="([^"]+)"/g))
    if(/[\u3400-\u9fff]/.test(match[1])) assert.ok(Object.hasOwn(I.MESSAGES,match[1]),match[1]);
});

test("recommendations and plant guide localize while keeping host category names and original URLs", () => {
  for(const locale of ["en","ja"]) {
    const context=vm.createContext({navigator:{language:locale},GardenCore:core});
    for(const file of ["../i18n.js","../ui/collection.js","../ui/plant-guide.js"])
      vm.runInContext(readFileSync(require.resolve(file),"utf8"),context);
    const C=context.GardenCollection;
    assert.equal(C.suggestName(context.GardenI18n.t("向日葵"),["我自己的分类"],"",()=>0),
      locale==="en"?"我自己的分类 Sunflower":"我自己的分類".replace("分類","分类")+"のヒマワリ");
    const suggested=C.suggestName(context.GardenI18n.t("向日葵"),[],"",()=>0);
    assert.ok(suggested.includes(locale==="en"?"Reading papers":"論文を読む"));
    assert.ok(C.suggestName("🌷".repeat(40),["分類".repeat(50)],"",()=>0).length<=40);
    const guide=context.GardenPlantGuide;
    for(const item of Object.values(guide)) for(const field of ["botanical","origin","story","meaning"]) {
      assert.ok(item[field].length>3);
      if(locale==="en") assert.ok(!/[\u3400-\u9fff]/.test(item[field]),item[field]);
    }
    assert.equal(guide.sunflower.sources[0].url,"https://plants.ces.ncsu.edu/plants/helianthus-annuus/");
  }
});
