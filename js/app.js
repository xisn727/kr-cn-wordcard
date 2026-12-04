/**
 * 韩中单词卡 · 主逻辑 / 한중 단어 카드 · 메인 로직
 */
(function () {
  "use strict";

  const STORE_KEY = "kr-cn-wordcard-v1";
  const QUIZ_LENGTH = 10;
  const RING_C = 2 * Math.PI * 52;

  /* ---------------- 데이터 / 数据 ---------------- */
  const emptyState = () => ({
    known: [],
    unknown: [],
    history: {},          // { "2026-12-04": { known: 3, unknown: 1 } }
    quiz: { correct: 0, total: 0 }
  });

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw);
      return Object.assign(emptyState(), parsed, {
        known: parsed.known || [],
        unknown: parsed.unknown || [],
        history: parsed.history || {},
        quiz: parsed.quiz || { correct: 0, total: 0 }
      });
    } catch (err) {
      console.warn("读取本地记录失败，已重置 / 저장된 기록을 읽지 못해 초기화했습니다.", err);
      return emptyState();
    }
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("保存失败 / 저장 실패", err);
    }
  }

  function todayKey(dateObj) {
    const d = dateObj || new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }

  function recordAnswer(isKnown) {
    const key = todayKey();
    if (!state.history[key]) state.history[key] = { known: 0, unknown: 0 };
    const word = currentWord();
    state.history[key][isKnown ? "known" : "unknown"] += 1;

    const bucket = isKnown ? "known" : "unknown";
    const other = isKnown ? "unknown" : "known";
    if (word) {
      if (!state[other].includes(word.ko)) {
        if (!state[bucket].includes(word.ko)) state[bucket].push(word.ko);
      }
    }
    save();
    renderHome();
  }

  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  /* ---------------- 화면 전환 / 屏幕切换 ---------------- */
  const screens = ["home", "study", "quiz", "stats"];
  const tabs = Array.from(document.querySelectorAll(".tab"));

  function switchScreen(name) {
    if (!screens.includes(name)) name = "home";
    screens.forEach((s) => {
      const el = document.getElementById("screen-" + s);
      if (el) el.classList.toggle("active", s === name);
    });
    tabs.forEach((t) => t.classList.toggle("active", t.dataset.screen === name));
    if (name === "home") renderHome();
    if (name === "study") renderStudy();
    if (name === "quiz") renderQuiz();
    if (name === "stats") renderStats();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  tabs.forEach((t) => t.addEventListener("click", () => switchScreen(t.dataset.screen)));
  document.querySelectorAll("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => switchScreen(btn.dataset.goto));
  });

  /* ---------------- 홈 / 首页 ---------------- */
  function streakDays() {
    let streak = 0;
    const cursor = new Date();
    // 오늘 기록이 없으면 어제부터 계산 / 今天还没学就从昨天开始算
    if (!state.history[todayKey(cursor)] || totalOf(state.history[todayKey(cursor)]) === 0) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (true) {
      const rec = state.history[todayKey(cursor)];
      if (rec && totalOf(rec) > 0) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }

  const totalOf = (rec) => (rec ? rec.known + rec.unknown : 0);

  function accuracy() {
    if (!state.quiz.total) return null;
    return Math.round((state.quiz.correct / state.quiz.total) * 100);
  }

  function renderHome() {
    const today = state.history[todayKey()] || { known: 0, unknown: 0 };
    setText("home-today", totalOf(today));
    setText("home-known", state.known.length);
    setText("home-streak", streakDays());
    const acc = accuracy();
    setText("home-accuracy", acc === null ? "—" : acc);
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  /* ---------------- 학습 / 学习 ---------------- */
  let queue = [];
  let queueIndex = 0;
  let flipped = false;

  function buildQueue() {
    // 모르는 단어를 앞으로 / 不认识的词优先
    const unknownWords = WORDS.filter((w) => state.unknown.includes(w.ko));
    const rest = WORDS.filter((w) => !state.unknown.includes(w.ko));
    queue = shuffle(unknownWords).concat(shuffle(rest));
    queueIndex = 0;
  }

  function currentWord() {
    return queue[queueIndex] || null;
  }

  function renderStudy() {
    if (!queue.length) buildQueue();
    const word = currentWord();
    const card = document.getElementById("flashcard");
    const done = document.getElementById("study-done");
    const actions = document.querySelector(".study-actions");

    setText("study-progress", `${Math.min(queueIndex, queue.length)} / ${queue.length}`);

    if (!word) {
      if (card) card.style.visibility = "hidden";
      if (done) done.hidden = false;
      if (actions) actions.style.visibility = "hidden";
      return;
    }

    if (card) {
      card.style.visibility = "visible";
      card.classList.remove("flipped");
    }
    flipped = false;
    if (done) done.hidden = true;
    if (actions) actions.style.visibility = "visible";

    setText("card-ko", word.ko);
    setText("card-zh", word.zh);
    setText("card-rom", word.rom);
  }

  function flipCard() {
    const card = document.getElementById("flashcard");
    if (!card || !currentWord()) return;
    flipped = !flipped;
    card.classList.toggle("flipped", flipped);
  }

  function advance(isKnown) {
    if (!currentWord()) return;
    recordAnswer(isKnown);
    queueIndex += 1;
    renderStudy();
  }

  const flashcard = document.getElementById("flashcard");
  if (flashcard) {
    flashcard.addEventListener("click", flipCard);
    flashcard.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        flipCard();
      }
    });
  }

  const btnKnown = document.getElementById("btn-known");
  const btnUnknown = document.getElementById("btn-unknown");
  if (btnKnown) btnKnown.addEventListener("click", () => advance(true));
  if (btnUnknown) btnUnknown.addEventListener("click", () => advance(false));

  const btnShuffle = document.getElementById("study-shuffle");
  if (btnShuffle) {
    btnShuffle.addEventListener("click", () => {
      buildQueue();
      renderStudy();
    });
  }

  /* ---------------- 퀴즈 / 测验 ---------------- */
  let quizItems = [];
  let quizCursor = 0;
  let quizScore = 0;
  let quizAnswered = false;

  function buildQuiz() {
    quizItems = shuffle(WORDS).slice(0, QUIZ_LENGTH);
    quizCursor = 0;
    quizScore = 0;
    quizAnswered = false;
  }

  function renderQuiz() {
    if (!quizItems.length) buildQuiz();
    const item = quizItems[quizCursor];
    const feedback = document.getElementById("quiz-feedback");
    const nextBtn = document.getElementById("quiz-next");
    const optionsBox = document.getElementById("quiz-options");

    setText("quiz-total", quizItems.length);
    setText("quiz-score", quizScore);

    if (!item) {
      // 결과 화면 / 结果页
      setText("quiz-index", quizItems.length);
      setText("quiz-word", "测验结束 / 퀴즈 종료");
      setText("quiz-feedback", `你答对了 ${quizScore} / ${quizItems.length} 题 · ${quizItems.length} 문제 중 ${quizScore}개 정답`);
      if (feedback) feedback.className = "feedback ok";
      if (optionsBox) optionsBox.innerHTML = "";
      if (nextBtn) {
        nextBtn.disabled = false;
        nextBtn.innerHTML = '再来一轮 <span class="kr">다시 도전</span>';
        nextBtn.onclick = () => {
          buildQuiz();
          renderQuiz();
        };
      }
      return;
    }

    setText("quiz-index", quizCursor + 1);
    setText("quiz-word", item.zh);
    if (feedback) {
      feedback.textContent = "";
      feedback.className = "feedback";
    }

    const distractors = shuffle(WORDS.filter((w) => w.ko !== item.ko)).slice(0, 3);
    const choices = shuffle([item].concat(distractors));

    if (optionsBox) {
      optionsBox.innerHTML = "";
      choices.forEach((choice) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "option";
        btn.textContent = choice.ko;
        btn.addEventListener("click", () => answerQuiz(btn, choice, item));
        optionsBox.appendChild(btn);
      });
    }

    if (nextBtn) {
      nextBtn.disabled = true;
      nextBtn.innerHTML = '下一题 <span class="kr">다음 문제</span>';
      nextBtn.onclick = () => {
        quizCursor += 1;
        quizAnswered = false;
        renderQuiz();
      };
    }
  }

  function answerQuiz(btn, choice, item) {
    if (quizAnswered) return;
    quizAnswered = true;

    const isRight = choice.ko === item.ko;
    state.quiz.total += 1;
    if (isRight) {
      quizScore += 1;
      state.quiz.correct += 1;
    }
    save();

    const optionsBox = document.getElementById("quiz-options");
    Array.from(optionsBox.querySelectorAll(".option")).forEach((el) => {
      el.disabled = true;
      if (el.textContent === item.ko) el.classList.add("correct");
    });
    if (!isRight) btn.classList.add("wrong");

    const feedback = document.getElementById("quiz-feedback");
    if (feedback) {
      feedback.className = "feedback " + (isRight ? "ok" : "no");
      feedback.textContent = isRight
        ? `答对了！${item.ko} = ${item.zh} / 정답입니다!`
        : `答错了，正确答案是「${item.ko}」= ${item.zh} / 틀렸습니다. 정답은 「${item.ko}」입니다.`;
    }

    setText("quiz-score", quizScore);
    const nextBtn = document.getElementById("quiz-next");
    if (nextBtn) nextBtn.disabled = false;
    renderHome();
  }

  /* ---------------- 통계 / 统计 ---------------- */
  function renderStats() {
    const acc = accuracy();
    const ring = document.getElementById("ring-fg");
    if (ring) {
      const ratio = acc === null ? 0 : acc / 100;
      ring.style.strokeDasharray = String(RING_C);
      ring.style.strokeDashoffset = String(RING_C * (1 - ratio));
    }
    setText("ring-value", acc === null ? "—" : acc + "%");

    renderChart();
    renderTable();
  }

  function lastNDays(n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      out.push({ key: todayKey(d), date: d });
    }
    return out;
  }

  function renderChart() {
    const box = document.getElementById("chart-7");
    if (!box) return;
    box.innerHTML = "";

    const days = lastNDays(7);
    const values = days.map((d) => state.history[d.key] || { known: 0, unknown: 0 });
    const max = Math.max(1, ...values.map((v) => v.known + v.unknown));

    days.forEach((day, i) => {
      const rec = values[i];
      const col = document.createElement("div");
      col.className = "chart-col";

      const stack = document.createElement("div");
      stack.className = "chart-stack";

      const unknownBar = document.createElement("div");
      unknownBar.className = "chart-bar unknown";
      unknownBar.style.height = (rec.unknown / max) * 100 + "%";
      unknownBar.title = `不认识 ${rec.unknown} 个 / 몰라요 ${rec.unknown}개`;

      const knownBar = document.createElement("div");
      knownBar.className = "chart-bar known";
      knownBar.style.height = (rec.known / max) * 100 + "%";
      knownBar.title = `认识 ${rec.known} 个 / 알아요 ${rec.known}개`;

      if (rec.known) stack.appendChild(knownBar);
      if (rec.unknown) stack.appendChild(unknownBar);

      const label = document.createElement("span");
      label.className = "chart-label";
      label.textContent = (day.date.getMonth() + 1) + "/" + day.date.getDate();

      col.appendChild(stack);
      col.appendChild(label);
      box.appendChild(col);
    });
  }

  function renderTable() {
    const body = document.getElementById("history-body");
    const empty = document.getElementById("history-empty");
    if (!body) return;

    const keys = Object.keys(state.history)
      .filter((k) => totalOf(state.history[k]) > 0)
      .sort()
      .reverse()
      .slice(0, 14);

    body.innerHTML = "";
    if (!keys.length) {
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    keys.forEach((key) => {
      const rec = state.history[key];
      const total = rec.known + rec.unknown;
      const rate = total ? Math.round((rec.known / total) * 100) + "%" : "—";
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${key}</td><td>${rec.known}</td><td>${rec.unknown}</td><td>${rate}</td>`;
      body.appendChild(tr);
    });
  }

  /* ---------------- 기록 삭제 / 清空记录 ---------------- */
  const btnReset = document.getElementById("btn-reset");
  if (btnReset) {
    btnReset.addEventListener("click", () => {
      const ok = window.confirm(
        "确定要清空所有学习记录吗？此操作不可撤销。\n모든 학습 기록을 삭제할까요? 되돌릴 수 없습니다."
      );
      if (!ok) return;
      state = emptyState();
      save();
      buildQueue();
      buildQuiz();
      renderHome();
      renderStats();
    });
  }

  /* ---------------- 시작 / 启动 ---------------- */
  buildQueue();
  buildQuiz();
  renderHome();
  switchScreen("home");

  // 디버그용 전역 노출 / 供测试使用的全局入口
  window.__wordcard = { state: () => state, switchScreen, renderStats, renderQuiz };
})();
