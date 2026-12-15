import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { basicText, hasBasicText, widestBasicText } from "../src/editor/basicText.js";
import { fitTextWidth } from "../src/editor/canvasTransform.js";
import { layerLabel, problems } from "../src/editor/clockSettings.js";
import labels from "../src/i18n/componentLabels.js";

const mono = text => [...text].length;
const width = weights => text => [...text].reduce((w, c) => w + (weights[c] ?? 1), 0);
const now = new Date(2026, 11, 31, 1, 2, 3);

test("time measurement respects valid digits and proportional fonts independently of the preview", () => {
  assert.equal(basicText(5, now), "01:02:03");
  assert.equal(widestBasicText(5, mono), "23:59:59");
  const measure = width({8:10, 5:5, 1:3});
  assert.equal(widestBasicText(5, measure), "18:58:58");
  assert.deepEqual([406, 407, 408, 409, 466, 467].map(id => widestBasicText(id, measure)),
    ["1", "8", "5", "8", "5", "8"]);
  assert.equal(widestBasicText(15, width({p:2})), "pm");
  assert.equal(widestBasicText(526, width({P:2})), "PM");
});

test("date and weekday formats use the widest rendered name and separator", () => {
  assert.equal(basicText(6, now), "TH");
  assert.equal(basicText(196, now), "26");
  assert.equal(basicText(215, now), "01");
  assert.equal(widestBasicText(31, mono), "WEDNESDAY");
  assert.equal(widestBasicText(31, width({F:15})), "FRIDAY");
  assert.equal(widestBasicText(180, mono), "SEPTEMBER");
  assert.equal(widestBasicText(194, mono), "June");
  assert.match(widestBasicText(535, mono), /^十[一二]月$/);
  assert.match(widestBasicText(153, width({"/":3})), /^20\d\d\/\d\d\/\d\d$/);
});

test("weather covers words, signs, three-digit readings, ranges and units", () => {
  assert.equal(basicText(54, now), "Sunny");
  assert.equal(widestBasicText(54, mono), "Scattered clouds");
  assert.equal(widestBasicText(376, mono), "晴转多云");
  assert.equal(widestBasicText(149, mono), "100%");
  assert.equal(widestBasicText(342, mono), "100");
  assert.equal(widestBasicText(32, width({"-":5})), "-99");
  assert.equal(widestBasicText(254, width({"-":5})), "-99°");
  assert.equal(widestBasicText(339, width({1:5, F:2})), "111°F");
  assert.equal(widestBasicText(157, width({"-":5})), "-99° ~ -99°");
  assert.equal(widestBasicText(238, mono), "H:-99°");
  assert.match(widestBasicText(147, mono), /^\d{3}km\/h$/);
  assert.match(widestBasicText(340, mono), /^\d{4}hPa$/);
});

test("no invented widths for images, pointers, albums, wrapped text, or uncontrolled data", () => {
  for (const id of [18, 57, 81, 93, 131, 234, 240, 261, 410, 445, 480, 515, 556, 104, 999]) {
    assert.equal(hasBasicText(id), false);
    assert.equal(widestBasicText(id, mono), null);
  }
  for (const locale of Object.values(labels)) {
    assert.ok(locale["tf.fitWidth"]);
    for (const key of ["{sample}", "{w}", "{need}"]) {
      assert.ok(locale["tf.textWidth"].includes(key));
      assert.ok(locale["tf.widthNoFit"].includes(key));
    }
  }
});

test("PC Monitor identifies #5 by its list label when #6 is exactly flush with the bottom", () => {
  const cfg = JSON.parse(readFileSync(new URL("../public/template/demo/3191.cfg", import.meta.url), "utf8"));
  const names = {156: "月/日", 254: "温度"};
  const check = () => problems(cfg, 480, 480, disp => names[disp]);
  cfg.ItemList[0].y = cfg.ItemList[6].y = 429;
  assert.equal(cfg.ItemList[6].y + cfg.ItemList[6].h, 480);
  const issues = check();
  assert.deepEqual(issues.map(issue => issue.index), [5]);
  assert.ok(issues[0].message.startsWith("#5 · 月/日 · Y 430 → 429 px"));
  Object.assign(cfg.ItemList[5], issues[0].fix);
  assert.deepEqual(check(), []);
  cfg.ItemList[6].y = 430;
  assert.ok(check()[0].message.startsWith("#6 · 温度 · Y 430 → 429 px"));
});

test("width hints update at the pixel boundary without modifying the layer", () => {
  const app = readFileSync(new URL("../src/editor/app.js", import.meta.url), "utf8");
  const hint = vm.runInNewContext(app.slice(app.indexOf("  function textWidthHint("),
    app.indexOf("  function checkDisplay(")) + "\ntextWidthHint", {
    state: {config:{}, width:480, height:480}, tf: {lookup: () => null, layerLabel}, usesDisplayFont: () => true, fitTextWidth,
    hasBasicText, widestBasicText, MULTI_LINE_DISP_IDS: new Set(), widthCache: new WeakMap(),
    fontStore: {isImageFont: () => false}, resolveItemFontId: () => 1,
    canvasTextFont: item => item.size, normalizeCharSpacing: Number,
    widthContext: {measureText(text) { return {width: mono(text) * this.font}; }},
    measureTextWithSpacing: (ctx, text, sep) => ctx.measureText(text).width + sep * (mono(text) - 1),
    guessAlign: value => value, dispComment: () => "Time",
    t: (key, vars) => JSON.stringify(vars)
  });
  const item = {disp:4, size:10.1, sep:0, alig:"center", x:430, y:30, w:50, h:40};
  const issue = hint(item, 0);
  assert.ok(issue.message.startsWith("#0 · Time · "));
  assert.match(issue.message, /"need":51/);
  assert.equal(issue.fixLabel, "tf.fitWidth");
  assert.deepEqual(issue.fix, {x:429, y:30, w:51});
  assert.equal(item.w, 50);
  Object.assign(item, issue.fix);
  assert.equal(hint(item, 0), undefined);
  item.alig = "right";
  assert.match(hint(item, 0).message, /"need":53/);
  item.sep = 2;
  assert.match(hint(item, 0).message, /"need":61/);
  item.size = 8;
  assert.equal(hint(item, 0), undefined);
  item.w = 8;
  item.size = 100;
  assert.equal(hint(item, 0).fix, null);
  item.image_addr = "example.webp";
  assert.equal(hint(item, 0), undefined);
});

test("one-click widening preserves alignment, respects both edges and never partially fits", () => {
  const box = {x:120, y:10, w:60, h:30};
  const fit = (align, x=box.x, w=160) => fitTextWidth({...box, x}, w, align, 400, 200);
  assert.deepEqual(fit("left"), {x:120, y:10, w:160});
  assert.equal(fit("center").x, 70);
  assert.equal(fit("right").x, 20);
  assert.equal(fit("right", 2).x, 0);
  assert.equal(fit("left", 340).x, 240);
  assert.deepEqual(fit("center", 200, 400), {x:0, y:10, w:400});
  assert.equal(fit("left", 100, 401), null);
});

test("rotated text remains inside the canvas, including top and bottom corners", () => {
  const item = {disp:4, x:400, y:0, w:40, h:40, angle:90};
  assert.deepEqual(fitTextWidth(item, 200, "left", 480, 480), {x:280, y:80, w:200});
  assert.equal(fitTextWidth(item, 200, "left", 480, 150), null);
  for (const angle of [-45, 0, 30, 90, 135, 180]) {
    const box = {...item, y:440, angle};
    const fix = fitTextWidth(box, 217, "left", 480, 480);
    assert.equal(fix.w, 217);
    assert.deepEqual(problems({ItemList:[{...box, ...fix}]}), []);
  }
});
