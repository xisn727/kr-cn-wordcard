/**
 * 功能自测 / 기능 자체 테스트  (jsdom)
 * 用法：node test.js
 */
const fs = require("fs");
const path = require("path");

// pnpm 的虚拟目录里才带齐 jsdom 的依赖，直接按 .pnpm 深层路径加载
function loadJSDOM() {
  const store = path.join(__dirname, "node_modules", ".pnpm");
  const dir = fs.readdirSync(store).find((d) => d.startsWith("jsdom@"));
  if (!dir) throw new Error("找不到 jsdom，请先 pnpm add jsdom");
  return require(path.join(store, dir, "node_modules", "jsdom"));
}
const { JSDOM } = loadJSDOM();

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const dataJs = fs.readFileSync(path.join(root, "js", "data.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "js", "app.js"), "utf8");

const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "https://wordcard.test/",
  pretendToBeVisual: true
});
const { window } = dom;
const { document } = window;
window.confirm = () => true;
window.scrollTo = () => {};

// 浏览器里两个 classic script 共享全局词法作用域，这里合并后一次执行
window.eval(dataJs + "\n" + appJs + "\nwindow.__WORDS = WORDS;");
const WORDS = window.__WORDS;

let passed = 0;
let failed = 0;

function check(name, condition, extra) {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${extra ? "  ->  " + extra : ""}`);
  }
}

const $ = (sel) => document.querySelector(sel);
const all = (sel) => Array.from(document.querySelectorAll(sel));
const text = (sel) => ($(sel) ? $(sel).textContent.trim() : null);
const click = (el) => el.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));

// ---------- 1. 初始状态 ----------
check("四个标签页存在", all(".tab").length === 4, String(all(".tab").length));
check("首页为默认屏幕", $("#screen-home").classList.contains("active"));
check("首页统计已渲染", text("#home-known") === "0" && text("#home-streak") === "0");
check("双语文本存在（韩语）", document.body.textContent.includes("한중 단어 카드"));
check("双语文本存在（中文）", document.body.textContent.includes("韩中单词卡"));

// ---------- 2. 学习卡片 ----------
click(all(".tab")[1]);
check("切换到学习屏幕", $("#screen-study").classList.contains("active"));
const firstKo = text("#card-ko");
check("卡片显示韩语单词", !!firstKo && firstKo !== "—", String(firstKo));

click($("#flashcard"));
check("卡片可翻面", $("#flashcard").classList.contains("flipped"));
const backZh = text("#card-zh");
check("背面显示中文与罗马音", !!backZh && backZh !== "—" && text("#card-rom") !== "—");

click($("#btn-known"));
check("点击「认识」后进度前进", text("#study-progress").startsWith("1 /"), text("#study-progress"));
check("首页掌握数 +1", text("#home-known") === "1", text("#home-known"));

click($("#flashcard"));
click($("#btn-unknown"));
check("点击「不认识」后进度再前进", text("#study-progress").startsWith("2 /"), text("#study-progress"));

const stored = JSON.parse(window.localStorage.getItem("kr-cn-wordcard-v1"));
const todayKey = Object.keys(stored.history)[0];
check("记录写入 localStorage", !!stored && !!todayKey);
check(
  "今日记录 known=1 / unknown=1",
  stored.history[todayKey].known === 1 && stored.history[todayKey].unknown === 1,
  JSON.stringify(stored.history[todayKey])
);
check("不认识词进入待复习列表", stored.unknown.length === 1, JSON.stringify(stored.unknown));

// ---------- 3. 测验 ----------
click(all(".tab")[2]);
check("切换到测验屏幕", $("#screen-quiz").classList.contains("active"));
const options = all("#quiz-options .option");
check("生成四个选项", options.length === 4, String(options.length));
const askWord = text("#quiz-word");
check("题目为中文", !!askWord && /[\u4e00-\u9fa5]/.test(askWord), String(askWord));

const quizKo = WORDS.find((w) => w.zh === askWord).ko;
const rightBtn = options.find((b) => b.textContent === quizKo);
click(rightBtn);
check("答对后提示正确", text("#quiz-feedback").includes("答对"), text("#quiz-feedback"));
check("得分变为 1", text("#quiz-score") === "1", text("#quiz-score"));
check("正确选项被标记", rightBtn.classList.contains("correct"));
check("下一题按钮解锁", $("#quiz-next").disabled === false);

click($("#quiz-next"));
check("进入第二题", text("#quiz-index") === "2", text("#quiz-index"));

const ask2 = text("#quiz-word");
const ko2 = WORDS.find((w) => w.zh === ask2).ko;
const wrongBtn = all("#quiz-options .option").find((b) => b.textContent !== ko2);
click(wrongBtn);
check("答错后提示正确答案", text("#quiz-feedback").includes("正确答案"), text("#quiz-feedback"));
check("答错不加分", text("#quiz-score") === "1", text("#quiz-score"));

// ---------- 4. 统计 ----------
click(all(".tab")[3]);
check("切换到统计屏幕", $("#screen-stats").classList.contains("active"));
check("正确率已计算", text("#ring-value") === "50%", text("#ring-value"));
check("七日图表生成 7 列", all(".chart-col").length === 7, String(all(".chart-col").length));
check("历史表格有数据行", all("#history-body tr").length >= 1, String(all("#history-body tr").length));
const row = all("#history-body tr")[0].textContent;
check("历史行包含今天日期与正确率", row.includes(todayKey) && row.includes("50%"), row);

// ---------- 5. 清空记录 ----------
click($("#btn-reset"));
check("清空后掌握数归零", text("#home-known") === "0", text("#home-known"));
check(
  "清空后 localStorage 已重置",
  JSON.parse(window.localStorage.getItem("kr-cn-wordcard-v1")).known.length === 0
);

console.log(`\n结果 / 결과: ${passed} 通过, ${failed} 失败`);
process.exit(failed === 0 ? 0 : 1);
