const STORAGE_KEY = "webmaster-quest-404-v2";

const { acts, diffScore, taskDefinitions } = window.WEBMASTER_QUEST_DATA;

const tasks = acts.flatMap((act) => taskDefinitions[act.id].map((task, index) => ({ ...task, id: `${act.id}-${index + 1}`, actId: act.id, index: index + 1, points: diffScore[task.difficulty] })));
const tasksById = new Map(tasks.map((task) => [task.id, task]));

const defaultState = {
  currentActId: acts[0].id,
  currentTaskId: `${acts[0].id}-1`,
  unlockedActs: [acts[0].id],
  completedIds: [],
  hintedIds: [],
  points: 0,
  streak: 0,
  startedAt: Date.now()
};
const ui = {
  actList: document.getElementById("actList"),
  taskList: document.getElementById("taskList"),
  globalProgressFill: document.getElementById("globalProgressFill"),
  globalProgressText: document.getElementById("globalProgressText"),
  globalPercentText: document.getElementById("globalPercentText"),
  pointsValue: document.getElementById("pointsValue"),
  streakValue: document.getElementById("streakValue"),
  hintsValue: document.getElementById("hintsValue"),
  timeValue: document.getElementById("timeValue"),
  actEyebrow: document.getElementById("actEyebrow"),
  actTitle: document.getElementById("actTitle"),
  actSummary: document.getElementById("actSummary"),
  actChips: document.getElementById("actChips"),
  actImage: document.getElementById("actImage"),
  taskMeta: document.getElementById("taskMeta"),
  taskTitle: document.getElementById("taskTitle"),
  difficultyPill: document.getElementById("difficultyPill"),
  rewardPill: document.getElementById("rewardPill"),
  taskStory: document.getElementById("taskStory"),
  taskPrompt: document.getElementById("taskPrompt"),
  taskCode: document.getElementById("taskCode"),
  challengeMount: document.getElementById("challengeMount"),
  feedbackText: document.getElementById("feedbackText"),
  hintBox: document.getElementById("hintBox"),
  explanationBox: document.getElementById("explanationBox"),
  submitButton: document.getElementById("submitButton"),
  nextButton: document.getElementById("nextButton"),
  hintButton: document.getElementById("hintButton"),
  zoneTitle: document.getElementById("zoneTitle"),
  zoneLore: document.getElementById("zoneLore"),
  feedLabel: document.getElementById("feedLabel"),
  feedTitle: document.getElementById("feedTitle"),
  feedText: document.getElementById("feedText"),
  mentorText: document.getElementById("mentorText"),
  loreModal: document.getElementById("loreModal"),
  finishModal: document.getElementById("finishModal"),
  finishSummary: document.getElementById("finishSummary")
};

let state = loadState();
let orderSelection = [];

// Набор чередующегося контента для нижней панели: часть записей — советы, часть — мемы.
const feedDeck = {
  tips: [
    "Сначала ищите смысл задачи, а уже потом ответ по памяти. Веб любит логику.",
    "Если сомневаетесь, спрашивайте себя: как это увидит браузер, а не человек.",
    "Хороший фронтенд почти всегда начинается с читаемой структуры, а не с эффектов.",
    "Самый быстрый способ сломать интерфейс - игнорировать состояние пустого, медленного и ошибочного сценария.",
    "Если правило сложно объяснить, значит его нужно проверить на практике или упростить.",
    "Семантика не делает страницу волшебной, но сильно помогает людям и роботам понимать ее без боли.",
    "Перед тем как трогать JavaScript, убедитесь, что HTML уже говорит правду о содержимом.",
    "В CSS сначала стройте систему, и только потом начинайте декоративную пиротехнику.",
    "В задачах про сеть чаще всего решает не магия, а аккуратный порядок шагов.",
    "В релизе ценится не героизм, а предсказуемость: тест, проверка, откат, мониторинг."
  ],
  memes: [
    "Мем дежурного веб-мастера: 'У меня все работает'. Ответ браузера: 'У меня нет'.",
    "Классика фронтенда: пять минут пишешь CSS, сорок минут ищешь, кто победил в каскаде.",
    "Каждый разработчик однажды говорит: 'Этот фикс временный', а потом встречает его через год.",
    "Event loop - это когда ты уверен, что понимаешь очередь задач, пока не откроешь еще одну вкладку с документацией.",
    "404 у страницы, 500 у сервера, а у студента после дедлайна обычно просто 0% батареи.",
    "Любимая анимация верстальщика - это плавное исчезновение бага после фразы 'я ничего не менял'.",
    "Веб-разработка учит терпению: особенно когда кнопка съехала на два пикселя, а найти причину надо срочно.",
    "Есть две стадии релиза: 'почему так долго' и 'почему так быстро'.",
    "Самый устойчивый layout - тот, который еще не открывали на старом телефоне преподавателя.",
    "Если в консоли тихо, это не всегда хорошо. Иногда скрипт просто не подключился."
  ]
};
function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return { ...defaultState };
  try {
    return { ...defaultState, ...JSON.parse(raw) };
  } catch {
    return { ...defaultState };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function normalizeText(value) {
  // Нормализация делает текстовые ответы устойчивыми к регистру и частым орфографическим вариантам.
  return value.toLowerCase().trim().replaceAll("ё", "е");
}

async function hashAnswer(value) {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isSolved(taskId) {
  return state.completedIds.includes(taskId);
}

function isHinted(taskId) {
  return state.hintedIds.includes(taskId);
}

function getTasksForAct(actId) {
  return tasks.filter((task) => task.actId === actId);
}

function getAct(actId) {
  return acts.find((act) => act.id === actId);
}

function getActProgress(actId) {
  const actTasks = getTasksForAct(actId);
  const completed = actTasks.filter((task) => isSolved(task.id)).length;
  return { completed, total: actTasks.length };
}

function getTaskFeed(task) {
  // Чередует советы и мемы по индексу задания, чтобы длинное прохождение не становилось монотонным.
  const index = task.index - 1;
  const useMeme = index % 2 === 1;
  const pool = useMeme ? feedDeck.memes : feedDeck.tips;
  return {
    label: useMeme ? "Мем смены" : "Совет смены",
    title: useMeme ? "Пауза на профдеформацию" : "Подсказка наставника",
    text: pool[index % pool.length]
  };
}

function getFirstIncompleteTaskId(actId) {
  return getTasksForAct(actId).find((task) => !isSolved(task.id))?.id || null;
}

function ensureNavigationSafety() {
  // Защищает от устаревших данных в localStorage или изменений набора миссий в будущих версиях.
  if (!state.unlockedActs.includes(state.currentActId)) {
    state.currentActId = state.unlockedActs[0];
  }
  const currentTask = tasksById.get(state.currentTaskId);
  if (!currentTask || !state.unlockedActs.includes(currentTask.actId)) {
    state.currentTaskId = getFirstIncompleteTaskId(state.currentActId) || `${state.currentActId}-1`;
  }
}

function unlockNextActIfNeeded(actId) {
  const progress = getActProgress(actId);
  if (progress.completed !== progress.total) return;
  const currentIndex = acts.findIndex((act) => act.id === actId);
  const nextAct = acts[currentIndex + 1];
  if (nextAct && !state.unlockedActs.includes(nextAct.id)) {
    state.unlockedActs.push(nextAct.id);
  }
}

function allTasksCompleted() {
  return state.completedIds.length === tasks.length;
}

function renderActList() {
  // Полностью пересобирает навигацию по актам из состояния, чтобы разблокировки и завершения всегда отображались корректно.
  ui.actList.innerHTML = acts.map((act) => {
    const progress = getActProgress(act.id);
    const unlocked = state.unlockedActs.includes(act.id);
    const classes = ["act-card", state.currentActId === act.id ? "is-active" : "", unlocked ? "" : "is-locked", progress.completed === progress.total ? "is-complete" : ""].filter(Boolean).join(" ");
    return `<button class="${classes}" data-act-id="${act.id}" ${unlocked ? "" : "disabled"}><strong>${act.name}</strong><small>${progress.completed} / ${progress.total} миссий</small></button>`;
  }).join("");

  ui.actList.querySelectorAll("[data-act-id]").forEach((button) => {
    button.addEventListener("click", () => {
      state.currentActId = button.dataset.actId;
      state.currentTaskId = getFirstIncompleteTaskId(state.currentActId) || `${state.currentActId}-1`;
      resetTransientBoxes();
      persistAndRender();
    });
  });
}

function renderTaskList() {
  // Навигация по миссиям ограничена выбранным актом, чтобы длинный список оставался управляемым.
  const actTasks = getTasksForAct(state.currentActId);
  ui.taskList.innerHTML = actTasks.map((task) => {
    const classes = ["task-chip", state.currentTaskId === task.id ? "is-active" : "", isSolved(task.id) ? "is-complete" : ""].filter(Boolean).join(" ");
    return `<button class="${classes}" data-task-id="${task.id}"><strong>${task.index}. ${task.title}</strong><small>${task.difficulty} • ${task.points} очков</small></button>`;
  }).join("");

  ui.taskList.querySelectorAll("[data-task-id]").forEach((button) => {
    button.addEventListener("click", () => {
      state.currentTaskId = button.dataset.taskId;
      resetTransientBoxes();
      persistAndRender();
    });
  });
}

function renderActPanel() {
  // Переносит метаданные текущего акта в сюжетную и информационную панели.
  const act = getAct(state.currentActId);
  const progress = getActProgress(act.id);
  ui.actEyebrow.textContent = act.eyebrow;
  ui.actTitle.textContent = `${act.name} • ${progress.completed}/${progress.total}`;
  ui.actSummary.textContent = act.summary;
  ui.zoneTitle.textContent = act.name;
  ui.zoneLore.textContent = act.lore;
  ui.mentorText.textContent = act.mentor;
  ui.actImage.src = act.art;
  ui.actImage.alt = act.name;
  ui.actChips.innerHTML = act.tags.map((tag) => `<span class="chip">${tag}</span>`).join("");
}

function buildChallengeMarkup(task) {
  // Типы заданий остаются data-driven: движок лишь подставляет нужный шаблон взаимодействия.
  if (task.type === "input") {
    return `<div class="input-shell"><input class="answer-input" id="answerInput" type="text" autocomplete="off" placeholder="Введите ответ"></div>`;
  }
  if (task.type === "single") {
    return `<div class="option-grid" id="singleGrid">${task.options.map((option) => `<button class="option-button" data-value="${escapeHtml(option)}">${escapeHtml(option)}</button>`).join("")}</div>`;
  }
  if (task.type === "multi") {
    return `<div class="multi-grid" id="multiGrid">${task.options.map((option) => `<button class="toggle-button" data-value="${escapeHtml(option)}">${escapeHtml(option)}</button>`).join("")}</div>`;
  }
  if (task.type === "order") {
    return `<div class="order-panel"><div class="order-pool" id="orderPool">${shuffle([...task.options]).map((option) => `<button class="order-item" data-value="${escapeHtml(option)}">${escapeHtml(option)}</button>`).join("")}</div><div class="order-answer" id="orderAnswer">${Array.from({ length: task.answerLength }, (_, index) => `<div class="answer-slot" data-slot="${index}">${index + 1}</div>`).join("")}</div><button class="button button--ghost" id="resetOrderButton">Сбросить порядок</button></div>`;
  }
  return "";
}

function bindChallengeControls(task) {
  if (task.type === "input") {
    const input = document.getElementById("answerInput");
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || ui.submitButton.disabled) return;
      event.preventDefault();
      handleSubmit();
    });
  }

  // Подписка на события выполняется после каждого рендера, потому что разметка задания создается заново.
  if (task.type === "single") {
    ui.challengeMount.querySelectorAll(".option-button").forEach((button) => {
      button.addEventListener("click", () => {
        ui.challengeMount.querySelectorAll(".option-button").forEach((item) => item.classList.remove("is-selected"));
        button.classList.add("is-selected");
        ui.challengeMount.dataset.answer = button.dataset.value;
      });
    });
  }

  if (task.type === "multi") {
    ui.challengeMount.querySelectorAll(".toggle-button").forEach((button) => {
      button.addEventListener("click", () => button.classList.toggle("is-selected"));
    });
  }

  if (task.type === "order") {
    const answerSlots = [...ui.challengeMount.querySelectorAll(".answer-slot")];
    ui.challengeMount.querySelectorAll(".order-item").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.classList.contains("is-used") || orderSelection.length >= task.answerLength) return;
        button.classList.add("is-used");
        orderSelection.push(button.dataset.value);
        const slot = answerSlots[orderSelection.length - 1];
        slot.textContent = button.dataset.value;
        slot.classList.add("filled");
      });
    });

    ui.challengeMount.querySelector("#resetOrderButton").addEventListener("click", () => {
      orderSelection = [];
      ui.challengeMount.querySelectorAll(".order-item").forEach((item) => item.classList.remove("is-used"));
      answerSlots.forEach((slot, index) => {
        slot.textContent = index + 1;
        slot.classList.remove("filled");
      });
    });
  }
}
function renderTaskPanel() {
  // Главный рендер задания: синхронизирует тексты, награды, блок советов/мемов и шаблон взаимодействия.
  const task = tasksById.get(state.currentTaskId);
  const solved = isSolved(task.id);
  const actTasks = getTasksForAct(task.actId);
  const feed = getTaskFeed(task);
  orderSelection = [];
  ui.taskMeta.textContent = `Миссия ${task.index} из ${actTasks.length} • ${getAct(task.actId).name}`;
  ui.taskTitle.textContent = task.title;
  ui.difficultyPill.textContent = task.difficulty;
  ui.rewardPill.textContent = `+${task.points} очков`;
  ui.taskStory.textContent = task.story;
  ui.taskPrompt.textContent = task.prompt;
  ui.feedLabel.textContent = feed.label;
  ui.feedTitle.textContent = feed.title;
  ui.feedText.textContent = feed.text;
  ui.taskCode.hidden = !task.code;
  ui.taskCode.textContent = task.code || "";
  ui.challengeMount.innerHTML = buildChallengeMarkup(task);
  bindChallengeControls(task);
  ui.submitButton.disabled = solved;
  ui.nextButton.disabled = !solved && !allTasksCompleted();
  ui.feedbackText.textContent = solved ? "Миссия уже выполнена. Можно переходить дальше или повторить теорию." : "";
  ui.feedbackText.className = `feedback ${solved ? "success" : ""}`.trim();
  ui.hintBox.hidden = !isHinted(task.id);
  ui.hintBox.textContent = isHinted(task.id) ? `Подсказка: ${task.hint}` : "";
  ui.explanationBox.hidden = !solved;
  ui.explanationBox.textContent = solved ? task.explanation : "";
}

function collectAnswer(task) {
  // Преобразует разные варианты пользовательского ввода в единый формат для проверки ответа.
  if (task.type === "input") return normalizeText(document.getElementById("answerInput").value);
  if (task.type === "single") return ui.challengeMount.dataset.answer || "";
  if (task.type === "multi") return [...ui.challengeMount.querySelectorAll(".toggle-button.is-selected")].map((button) => button.dataset.value).sort();
  if (task.type === "order") return [...orderSelection];
  return "";
}

async function validateAnswer(task, answer) {
  // ???????? ???????? ?????????????, ????? ????? ??????? ????? ???? ????????? ?????? ????? ??????.
  if (task.type === "input") return task.answerHashes.includes(await hashAnswer(answer));
  if (task.type === "single") return (await hashAnswer(answer)) === task.answerHash;
  if (task.type === "multi") {
    const answerHashes = await Promise.all(answer.map((item) => hashAnswer(item)));
    return JSON.stringify(answerHashes) === JSON.stringify(task.answerHashes);
  }
  if (task.type === "order") {
    const answerHashes = await Promise.all(answer.map((item) => hashAnswer(item)));
    return JSON.stringify(answerHashes) === JSON.stringify(task.answerHashes);
  }
  return false;
}

function setFeedback(text, ok) {
  ui.feedbackText.textContent = text;
  ui.feedbackText.className = `feedback ${ok ? "success" : "error"}`;
}

function syncStats() {
  // Глобальные метрики интерфейса пересчитываются из состояния, а не обновляются вручную по частям.
  const solved = state.completedIds.length;
  const percent = Math.round((solved / tasks.length) * 100);
  ui.globalProgressFill.style.width = `${percent}%`;
  ui.globalProgressText.textContent = `${solved} / ${tasks.length} заданий`;
  ui.globalPercentText.textContent = `${percent}%`;
  ui.pointsValue.textContent = String(state.points);
  ui.streakValue.textContent = String(state.streak);
  ui.hintsValue.textContent = String(state.hintedIds.length);
}

function updateTimer() {
  const elapsedMs = Date.now() - state.startedAt;
  const totalMinutes = Math.floor(elapsedMs / 60000);
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  ui.timeValue.textContent = `${hours}:${minutes}`;
}

function resetTransientBoxes() {
  ui.feedbackText.textContent = "";
  ui.feedbackText.className = "feedback";
  ui.hintBox.hidden = true;
  ui.explanationBox.hidden = true;
}

function showFinish() {
  const elapsedMs = Date.now() - state.startedAt;
  const totalMinutes = Math.floor(elapsedMs / 60000);
  ui.finishSummary.textContent = `Все ${tasks.length} миссий закрыты. Команда набрала ${state.points} очков, использовала ${state.hintedIds.length} подсказок и держала игру в работе ${totalMinutes} минут. Академия признает вас хранителями Нодограда.`;
  ui.finishModal.classList.add("is-open");
  ui.finishModal.setAttribute("aria-hidden", "false");
}

function persistAndRender() {
  // Центральная точка рендера: нормализует состояние, сохраняет его и затем перерисовывает все зависимые панели.
  ensureNavigationSafety();
  saveState();
  renderActList();
  renderTaskList();
  renderActPanel();
  renderTaskPanel();
  syncStats();
  updateTimer();
}

async function handleSubmit() {
  // Успешный ответ в одном месте обновляет прогресс, разблокировку актов и показ пояснения.
  const task = tasksById.get(state.currentTaskId);
  if (isSolved(task.id)) return;
  const answer = collectAnswer(task);
  const isEmpty = answer === "" || (Array.isArray(answer) && answer.length === 0);
  if (isEmpty) {
    setFeedback("Сначала сформируйте ответ для миссии.", false);
    return;
  }
  if (!await validateAnswer(task, answer)) {
    state.streak = 0;
    saveState();
    syncStats();
    setFeedback("Пока мимо. Проверьте логику решения и попробуйте еще раз.", false);
    return;
  }
  state.completedIds.push(task.id);
  state.points += task.points;
  state.streak += 1;
  unlockNextActIfNeeded(task.actId);
  saveState();
  setFeedback(`Верно. Получено ${task.points} очков.`, true);
  ui.explanationBox.hidden = false;
  ui.explanationBox.textContent = task.explanation;
  ui.submitButton.disabled = true;
  ui.nextButton.disabled = false;
  syncStats();
  renderActList();
  renderTaskList();
  if (allTasksCompleted()) showFinish();
}

function openHint() {
  const task = tasksById.get(state.currentTaskId);
  if (!isHinted(task.id)) {
    state.hintedIds.push(task.id);
    saveState();
  }
  ui.hintBox.hidden = false;
  ui.hintBox.textContent = `Подсказка: ${task.hint}`;
  syncStats();
}

function goNext() {
  // Переход дальше сначала ищет незавершенные миссии внутри текущего акта и только потом переходит в другой.
  if (allTasksCompleted()) {
    showFinish();
    return;
  }
  const currentTask = tasksById.get(state.currentTaskId);
  const currentActTasks = getTasksForAct(currentTask.actId);
  const nextInAct = currentActTasks.find((task) => !isSolved(task.id) && task.index > currentTask.index);
  let nextTask = nextInAct;
  if (!nextTask) {
    for (const act of acts) {
      if (!state.unlockedActs.includes(act.id)) continue;
      const firstOpen = getTasksForAct(act.id).find((task) => !isSolved(task.id));
      if (firstOpen) {
        nextTask = firstOpen;
        break;
      }
    }
  }
  if (!nextTask) return;
  state.currentActId = nextTask.actId;
  state.currentTaskId = nextTask.id;
  resetTransientBoxes();
  persistAndRender();
}

function resetProgress() {
  // Полный сброс сделан явно: он очищает прогресс, подсказки, серию и состояние модальных окон.
  state = { ...defaultState, startedAt: Date.now() };
  orderSelection = [];
  saveState();
  ui.finishModal.classList.remove("is-open");
  ui.loreModal.classList.remove("is-open");
  persistAndRender();
}

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function launchConfetti() {
  for (let i = 0; i < 32; i += 1) {
    const piece = document.createElement("div");
    piece.className = "confetti";
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = ["#7ef7ff", "#ffbf69", "#ff7c90", "#75f79d"][i % 4];
    piece.style.animationDelay = `${Math.random() * 250}ms`;
    document.body.append(piece);
    setTimeout(() => piece.remove(), 2600);
  }
}

document.getElementById("startQuest").addEventListener("click", () => {
  document.querySelector(".challenge-panel").scrollIntoView({ behavior: "smooth", block: "start" });
});
document.getElementById("openLore").addEventListener("click", () => {
  ui.loreModal.classList.add("is-open");
  ui.loreModal.setAttribute("aria-hidden", "false");
});
document.getElementById("closeLore").addEventListener("click", () => {
  ui.loreModal.classList.remove("is-open");
  ui.loreModal.setAttribute("aria-hidden", "true");
});
document.getElementById("resetProgress").addEventListener("click", resetProgress);
document.getElementById("submitButton").addEventListener("click", handleSubmit);
document.getElementById("hintButton").addEventListener("click", openHint);
document.getElementById("nextButton").addEventListener("click", goNext);
document.getElementById("celebrateButton").addEventListener("click", launchConfetti);
ui.loreModal.addEventListener("click", (event) => {
  if (event.target === ui.loreModal) ui.loreModal.classList.remove("is-open");
});
ui.finishModal.addEventListener("click", (event) => {
  if (event.target === ui.finishModal) ui.finishModal.classList.remove("is-open");
});

ensureNavigationSafety();
persistAndRender();
setInterval(updateTimer, 30000);
