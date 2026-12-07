const DEFAULT_EXAM_SETTINGS = {
  title: "University Online Exam",
  durationMinutes: 15,
  shuffleQuestions: true,
  shuffleOptions: true
};

const ADMIN_PASSCODE = "exam123";
const STORAGE_KEYS = {
  QUESTIONS: "acode_exam_questions_v1",
  RESULTS: "acode_exam_results_v1",
  STUDENTS: "acode_exam_students_db_v1",
  SETTINGS: "acode_exam_settings_v1"
};

const SUPABASE_CONFIG = {
  url: "https://dbjkvhhowknislekabcgf.supabase.co",
  anonKey: "sb_publishable_Tw4ly3qBpomzov-nyO5Sfg_rvWdOa2b"
};

function isSupabaseConfigured() {
  return Boolean(
    SUPABASE_CONFIG.url &&
      SUPABASE_CONFIG.anonKey &&
      !SUPABASE_CONFIG.url.includes("YOUR_PROJECT_REF") &&
      !SUPABASE_CONFIG.anonKey.includes("YOUR_PUBLISHABLE_KEY_HERE") &&
      !SUPABASE_CONFIG.anonKey.includes("YOUR_ANON_KEY")
  );
}

async function sbRequest(table, { method = "GET", query = "", body = null, prefer = "" } = {}) {
  if (!isSupabaseConfigured()) return null;
  const baseUrl = SUPABASE_CONFIG.url.replace(/\/+$/, "");
  const endpoint = `${baseUrl}/rest/v1/${table}${query ? `?${query}` : ""}`;
  const headers = {
    apikey: SUPABASE_CONFIG.anonKey,
    Authorization: `Bearer ${SUPABASE_CONFIG.anonKey}`,
    "Content-Type": "application/json"
  };
  if (prefer) {
    headers.Prefer = prefer;
  }

  const res = await fetch(endpoint, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Supabase ${method} ${table} failed (${res.status}): ${errText}`);
  }

  if (res.status === 204) return [];
  const text = await res.text();
  return text ? JSON.parse(text) : [];
}

// Safe storage fallback when localStorage is blocked (e.g., sandboxed preview)
const memoryStorage = {};

function safeGetItem(key) {
  try {
    if (window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Fallback to memoryStorage
  }
  return Object.prototype.hasOwnProperty.call(memoryStorage, key)
    ? memoryStorage[key]
    : null;
}

function safeSetItem(key, value) {
  const strValue = String(value);
  memoryStorage[key] = strValue;
  try {
    if (window.localStorage) {
      window.localStorage.setItem(key, strValue);
    }
  } catch {
    // Ignore storage restriction error
  }
}

const DEFAULT_STUDENTS_DB = [
  { id: "UGR/1001/16", name: "Abebe Bikila", section: "CS - Sec 1" },
  { id: "UGR/1002/16", name: "Selamawit Kebede", section: "CS - Sec 1" },
  { id: "UGR/1003/16", name: "Dawit Tadesse", section: "IT - Sec 2" }
];

const DEFAULT_QUESTIONS = [
  {
    id: 1,
    question: "Which HTML tag is used to link an external CSS stylesheet?",
    options: ["<script>", "<link>", "<style>", "<css>"],
    correctIndex: 1
  },
  {
    id: 2,
    question: "Which CSS property controls the text size?",
    options: ["font-style", "text-size", "font-size", "size"],
    correctIndex: 2
  },
  {
    id: 3,
    question: "Which method converts a JSON string into a JavaScript object?",
    options: ["JSON.stringify()", "JSON.parse()", "JSON.toObject()", "JSON.read()"],
    correctIndex: 1
  },
  {
    id: 4,
    question: "Which HTTP status code means 'Not Found'?",
    options: ["200", "301", "404", "500"],
    correctIndex: 2
  },
  {
    id: 5,
    question: "Where does browser localStorage store data?",
    options: [
      "On the remote SQL server only",
      "Locally in the user's browser",
      "Inside CSS files",
      "In the CPU cache"
    ],
    correctIndex: 1
  }
];

function loadSettings() {
  const saved = safeGetItem(STORAGE_KEYS.SETTINGS);
  if (!saved) {
    safeSetItem(STORAGE_KEYS.SETTINGS, JSON.stringify(DEFAULT_EXAM_SETTINGS));
    return { ...DEFAULT_EXAM_SETTINGS };
  }
  try {
    const parsed = JSON.parse(saved);
    return {
      title: String(parsed.title || DEFAULT_EXAM_SETTINGS.title).trim() || DEFAULT_EXAM_SETTINGS.title,
      durationMinutes: Math.max(1, Math.min(300, Number(parsed.durationMinutes) || 15)),
      shuffleQuestions: parsed.shuffleQuestions !== false,
      shuffleOptions: parsed.shuffleOptions !== false
    };
  } catch {
    return { ...DEFAULT_EXAM_SETTINGS };
  }
}

function saveSettings(settings) {
  safeSetItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
}

function loadStudentsDb() {
  const saved = safeGetItem(STORAGE_KEYS.STUDENTS);
  if (!saved) {
    safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(DEFAULT_STUDENTS_DB));
    return [...DEFAULT_STUDENTS_DB];
  }
  try {
    return JSON.parse(saved);
  } catch {
    return [...DEFAULT_STUDENTS_DB];
  }
}

function saveStudentsDb(students) {
  safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
}

function loadQuestions() {
  const saved = safeGetItem(STORAGE_KEYS.QUESTIONS);
  if (!saved) {
    safeSetItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(DEFAULT_QUESTIONS));
    return [...DEFAULT_QUESTIONS];
  }
  try {
    return JSON.parse(saved);
  } catch {
    return [...DEFAULT_QUESTIONS];
  }
}

function saveQuestions(questions) {
  safeSetItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(questions));
}

function loadResults() {
  try {
    return JSON.parse(safeGetItem(STORAGE_KEYS.RESULTS) || "[]");
  } catch {
    return [];
  }
}

function saveResults(results) {
  safeSetItem(STORAGE_KEYS.RESULTS, JSON.stringify(results));
}

function normalizeId(id) {
  return String(id || "").trim().toUpperCase();
}

function findStudentById(studentId) {
  const target = normalizeId(studentId);
  if (!target) return null;
  return loadStudentsDb().find((s) => normalizeId(s.id) === target) || null;
}

function hasAlreadyTakenExam(studentId) {
  const target = normalizeId(studentId);
  return loadResults().some((r) => normalizeId(r.id) === target);
}

async function syncStudentsToCloud(students) {
  if (!isSupabaseConfigured()) return;
  try {
    const payload = students.map((s) => ({
      id: normalizeId(s.id),
      name: s.name,
      section: s.section || ""
    }));
    await sbRequest("students", {
      method: "POST",
      query: "on_conflict=id",
      body: payload,
      prefer: "resolution=merge-duplicates,return=minimal"
    });
  } catch (err) {
    console.warn("Student cloud sync failed:", err);
  }
}

async function deleteStudentFromCloud(studentId) {
  if (!isSupabaseConfigured()) return;
  try {
    const encodedId = encodeURIComponent(normalizeId(studentId));
    await sbRequest("students", {
      method: "DELETE",
      query: `id=eq.${encodedId}`,
      prefer: "return=minimal"
    });
  } catch (err) {
    console.warn("Student cloud delete failed:", err);
  }
}

async function clearStudentsInCloud() {
  if (!isSupabaseConfigured()) return;
  try {
    await sbRequest("students", {
      method: "DELETE",
      query: "id=neq.",
      prefer: "return=minimal"
    });
  } catch (err) {
    console.warn("Clear students cloud failed:", err);
  }
}

async function syncQuestionsToCloud(questionList) {
  if (!isSupabaseConfigured()) return;
  try {
    const payload = questionList.map((q) => ({
      id: Number(q.id),
      question: q.question,
      options: q.options,
      correct_index: Number(q.correctIndex)
    }));
    await sbRequest("questions", {
      method: "POST",
      query: "on_conflict=id",
      body: payload,
      prefer: "resolution=merge-duplicates,return=minimal"
    });
  } catch (err) {
    console.warn("Question cloud sync failed:", err);
  }
}

async function deleteQuestionFromCloud(questionId) {
  if (!isSupabaseConfigured()) return;
  try {
    await sbRequest("questions", {
      method: "DELETE",
      query: `id=eq.${Number(questionId)}`,
      prefer: "return=minimal"
    });
  } catch (err) {
    console.warn("Question cloud delete failed:", err);
  }
}

async function saveResultToCloud(resultItem) {
  if (!isSupabaseConfigured()) return;
  try {
    await sbRequest("results", {
      method: "POST",
      body: {
        exam_title: resultItem.examTitle,
        student_id: resultItem.id,
        student_name: resultItem.name,
        section: resultItem.section || "",
        score: Number(resultItem.score),
        total: Number(resultItem.total),
        percentage: Number(resultItem.percentage),
        submitted_at: resultItem.submittedAt
      },
      prefer: "return=minimal"
    });
  } catch (err) {
    console.warn("Result cloud save failed:", err);
  }
}

async function clearResultsInCloud() {
  if (!isSupabaseConfigured()) return;
  try {
    await sbRequest("results", {
      method: "DELETE",
      query: "id=gt.0",
      prefer: "return=minimal"
    });
  } catch (err) {
    console.warn("Clear results cloud failed:", err);
  }
}

async function hydrateFromCloud() {
  if (!isSupabaseConfigured()) return;
  try {
    const [cloudStudents, cloudQuestions, cloudResults] = await Promise.all([
      sbRequest("students", { query: "select=id,name,section&order=created_at.desc" }),
      sbRequest("questions", { query: "select=id,question,options,correct_index&order=id.asc" }),
      sbRequest("results", { query: "select=*&order=created_at.desc" })
    ]);

    if (Array.isArray(cloudStudents) && cloudStudents.length > 0) {
      saveStudentsDb(
        cloudStudents.map((s) => ({
          id: normalizeId(s.id),
          name: s.name,
          section: s.section || ""
        }))
      );
    }

    if (Array.isArray(cloudQuestions) && cloudQuestions.length > 0) {
      const mappedQ = cloudQuestions.map((q) => ({
        id: Number(q.id),
        question: q.question,
        options: Array.isArray(q.options) ? q.options : [],
        correctIndex: Number(q.correct_index)
      }));
      questions = mappedQ;
      saveQuestions(mappedQ);
    }

    if (Array.isArray(cloudResults)) {
      saveResults(
        cloudResults.map((r) => ({
          examTitle: r.exam_title || examSettings.title,
          name: r.student_name,
          id: normalizeId(r.student_id),
          section: r.section || "",
          score: Number(r.score),
          total: Number(r.total),
          percentage: Number(r.percentage),
          submittedAt: r.submitted_at || ""
        }))
      );
    }

    applySettingsToUI();
    if (!adminDashboard.classList.contains("hidden")) {
      renderAdminData();
    }
  } catch (err) {
    console.warn("Initial cloud hydration skipped/failed:", err);
  }
}

// Fisher-Yates shuffle helper
function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Prepare per-student exam session with optional question & option shuffling
function buildExamQuestions(bank, settings) {
  const baseQuestions = settings.shuffleQuestions ? shuffleArray(bank) : [...bank];
  return baseQuestions.map((q) => {
    const indexedOptions = q.options.map((text, origIdx) => ({
      text,
      isCorrect: origIdx === q.correctIndex
    }));
    const orderedOptions = settings.shuffleOptions
      ? shuffleArray(indexedOptions)
      : indexedOptions;
    const newCorrectIndex = orderedOptions.findIndex((item) => item.isCorrect);

    return {
      id: q.id,
      question: q.question,
      options: orderedOptions.map((item) => item.text),
      correctIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0
    };
  });
}

let examSettings = loadSettings();
let questions = loadQuestions();
let activeExamQuestions = [];
let currentStudent = null;
let currentIndex = 0;
let userAnswers = [];
let remainingSeconds = examSettings.durationMinutes * 60;
let timerInterval = null;

// Navigation & Sections
const tabStudentBtn = document.getElementById("tabStudentBtn");
const tabAdminBtn = document.getElementById("tabAdminBtn");
const studentSection = document.getElementById("studentSection");
const adminSection = document.getElementById("adminSection");

// Header & Settings Elements
const portalTitle = document.getElementById("portalTitle");
const portalSubtitle = document.getElementById("portalSubtitle");
const loginExamTitle = document.getElementById("loginExamTitle");
const loginExamMeta = document.getElementById("loginExamMeta");
const activeExamTitle = document.getElementById("activeExamTitle");

const examSettingsForm = document.getElementById("examSettingsForm");
const settingExamTitle = document.getElementById("settingExamTitle");
const settingDurationMin = document.getElementById("settingDurationMin");
const settingShuffleQuestions = document.getElementById("settingShuffleQuestions");
const settingShuffleOptions = document.getElementById("settingShuffleOptions");

// Student Exam Elements
const studentLoginCard = document.getElementById("studentLoginCard");
const studentLoginForm = document.getElementById("studentLoginForm");
const studentIdInput = document.getElementById("studentId");
const verifiedStudentPreview = document.getElementById("verifiedStudentPreview");
const previewStudentName = document.getElementById("previewStudentName");
const previewStudentMeta = document.getElementById("previewStudentMeta");

const examScreen = document.getElementById("examScreen");
const resultScreen = document.getElementById("resultScreen");
const activeStudentInfo = document.getElementById("activeStudentInfo");
const questionCounter = document.getElementById("questionCounter");
const timerBox = document.getElementById("timerBox");
const timerDisplay = document.getElementById("timerDisplay");
const progressFill = document.getElementById("progressFill");
const questionBox = document.getElementById("questionBox");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const submitExamBtn = document.getElementById("submitExamBtn");
const resultSummary = document.getElementById("resultSummary");
const reviewList = document.getElementById("reviewList");
const retakeBtn = document.getElementById("retakeBtn");

// Admin Elements
const adminLoginCard = document.getElementById("adminLoginCard");
const adminLoginForm = document.getElementById("adminLoginForm");
const adminDashboard = document.getElementById("adminDashboard");
const adminLogoutBtn = document.getElementById("adminLogoutBtn");

const addStudentForm = document.getElementById("addStudentForm");
const bulkStudentsInput = document.getElementById("bulkStudentsInput");
const bulkImportStudentsBtn = document.getElementById("bulkImportStudentsBtn");
const registeredCount = document.getElementById("registeredCount");
const registeredStudentsList = document.getElementById("registeredStudentsList");
const clearStudentsBtn = document.getElementById("clearStudentsBtn");

const addQuestionForm = document.getElementById("addQuestionForm");
const qCount = document.getElementById("qCount");
const questionBankList = document.getElementById("questionBankList");

const scoreCount = document.getElementById("scoreCount");
const resultsList = document.getElementById("resultsList");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const clearScoresBtn = document.getElementById("clearScoresBtn");

// Mobile Search Link Elements
const searchStudentInput = document.getElementById("searchStudentInput");
const studentLinkBox = document.getElementById("studentLinkBox");
const generatedSearchLink = document.getElementById("generatedSearchLink");
const copySearchLinkBtn = document.getElementById("copySearchLinkBtn");
const openSearchLinkBtn = document.getElementById("openSearchLinkBtn");

function applySettingsToUI() {
  examSettings = loadSettings();
  const dbMode = isSupabaseConfigured() ? "Supabase Cloud" : "Local Storage";
  document.title = `${examSettings.title} — Online Exam Portal`;
  portalTitle.textContent = examSettings.title;
  portalSubtitle.textContent = `Duration: ${examSettings.durationMinutes} min • Shuffle: ${
    examSettings.shuffleQuestions || examSettings.shuffleOptions ? "ON" : "OFF"
  } • ${dbMode}`;
  loginExamTitle.textContent = `${examSettings.title} — Student Login`;
  loginExamMeta.textContent = `Enter your registered Student ID to start the ${examSettings.durationMinutes}-minute exam.`;
  activeExamTitle.textContent = examSettings.title;

  settingExamTitle.value = examSettings.title;
  settingDurationMin.value = examSettings.durationMinutes;
  settingShuffleQuestions.checked = examSettings.shuffleQuestions;
  settingShuffleOptions.checked = examSettings.shuffleOptions;
}

examSettingsForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = settingExamTitle.value.trim() || DEFAULT_EXAM_SETTINGS.title;
  const durationMinutes = Math.max(1, Math.min(300, Number(settingDurationMin.value) || 15));

  examSettings = {
    title,
    durationMinutes,
    shuffleQuestions: settingShuffleQuestions.checked,
    shuffleOptions: settingShuffleOptions.checked
  };
  saveSettings(examSettings);
  applySettingsToUI();
  alert("Exam settings saved.");
});

// Tab Switching
tabStudentBtn.addEventListener("click", () => {
  tabStudentBtn.classList.add("active");
  tabAdminBtn.classList.remove("active");
  studentSection.classList.add("active");
  adminSection.classList.remove("active");
  applySettingsToUI();
});

tabAdminBtn.addEventListener("click", () => {
  tabAdminBtn.classList.add("active");
  tabStudentBtn.classList.remove("active");
  adminSection.classList.add("active");
  studentSection.classList.remove("active");
  applySettingsToUI();
  renderAdminData();
});

// Live Student ID Preview
studentIdInput.addEventListener("input", () => {
  const found = findStudentById(studentIdInput.value);
  if (found) {
    previewStudentName.textContent = found.name;
    previewStudentMeta.textContent = found.section ? `(${found.section})` : "";
    verifiedStudentPreview.classList.remove("hidden");
  } else {
    verifiedStudentPreview.classList.add("hidden");
  }
});

// Verify & Start Exam
studentLoginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  examSettings = loadSettings();
  applySettingsToUI();

  questions = loadQuestions();
  if (questions.length === 0) {
    alert("No exam questions available. Please ask the instructor to add questions.");
    return;
  }

  const matchedStudent = findStudentById(studentIdInput.value);
  if (!matchedStudent) {
    alert("Access Denied: This Student ID is not registered in the exam database by the admin.");
    return;
  }

  if (hasAlreadyTakenExam(matchedStudent.id)) {
    alert(`Student ${matchedStudent.name} (${matchedStudent.id}) has already submitted this exam.`);
    return;
  }

  activeExamQuestions = buildExamQuestions(questions, examSettings);
  currentStudent = {
    name: matchedStudent.name,
    id: matchedStudent.id,
    section: matchedStudent.section || ""
  };
  currentIndex = 0;
  userAnswers = new Array(activeExamQuestions.length).fill(null);
  remainingSeconds = examSettings.durationMinutes * 60;

  studentLoginCard.classList.add("hidden");
  resultScreen.classList.add("hidden");
  examScreen.classList.remove("hidden");

  activeStudentInfo.textContent = `${currentStudent.name} (${currentStudent.id})`;
  startTimer();
  renderQuestion();
});

function startTimer() {
  clearInterval(timerInterval);
  updateTimerUI();
  timerInterval = setInterval(() => {
    remainingSeconds--;
    updateTimerUI();
    if (remainingSeconds <= 0) {
      clearInterval(timerInterval);
      finishExam(true);
    }
  }, 1000);
}

function updateTimerUI() {
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  timerDisplay.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  timerBox.classList.toggle("low-time", remainingSeconds <= 120);
}

function renderQuestion() {
  const q = activeExamQuestions[currentIndex];
  questionCounter.textContent = `Question ${currentIndex + 1} of ${activeExamQuestions.length}`;
  progressFill.style.width = `${((currentIndex + 1) / activeExamQuestions.length) * 100}%`;

  const optionsHtml = q.options
    .map((opt, idx) => {
      const checked = userAnswers[currentIndex] === idx ? "checked" : "";
      const selectedClass = userAnswers[currentIndex] === idx ? "selected" : "";
      return `
        <label class="option-item ${selectedClass}">
          <input type="radio" name="currentOption" value="${idx}" ${checked} />
          <span>${escapeHtml(opt)}</span>
        </label>
      `;
    })
    .join("");

  questionBox.innerHTML = `
    <h3>${currentIndex + 1}. ${escapeHtml(q.question)}</h3>
    <div>${optionsHtml}</div>
  `;

  questionBox.querySelectorAll('input[name="currentOption"]').forEach((radio) => {
    radio.addEventListener("change", (ev) => {
      userAnswers[currentIndex] = Number(ev.target.value);
      renderQuestion();
    });
  });

  prevBtn.disabled = currentIndex === 0;
  nextBtn.disabled = currentIndex === activeExamQuestions.length - 1;
}

prevBtn.addEventListener("click", () => {
  if (currentIndex > 0) {
    currentIndex--;
    renderQuestion();
  }
});

nextBtn.addEventListener("click", () => {
  if (currentIndex < activeExamQuestions.length - 1) {
    currentIndex++;
    renderQuestion();
  }
});

submitExamBtn.addEventListener("click", () => {
  const unanswered = userAnswers.filter((a) => a === null).length;
  const msg = unanswered > 0
    ? `You have ${unanswered} unanswered question(s). Submit exam anyway?`
    : "Are you sure you want to submit your exam?";
  if (confirm(msg)) {
    clearInterval(timerInterval);
    finishExam(false);
  }
});

function finishExam(autoSubmitted) {
  let score = 0;
  const reviewHtml = activeExamQuestions
    .map((q, idx) => {
      const chosen = userAnswers[idx];
      const isCorrect = chosen === q.correctIndex;
      if (isCorrect) score++;
      const chosenText = chosen !== null ? q.options[chosen] : "Not answered";
      const correctText = q.options[q.correctIndex];
      return `
        <div class="review-item ${isCorrect ? "correct" : "wrong"}">
          <strong>Q${idx + 1}: ${escapeHtml(q.question)}</strong><br />
          Your answer: <span>${escapeHtml(chosenText)}</span><br />
          Correct answer: <strong>${escapeHtml(correctText)}</strong>
        </div>
      `;
    })
    .join("");

  const total = activeExamQuestions.length;
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

  const newResult = {
    examTitle: examSettings.title,
    name: currentStudent.name,
    id: currentStudent.id,
    section: currentStudent.section || "",
    score,
    total,
    percentage,
    submittedAt: new Date().toLocaleString()
  };

  const results = loadResults();
  results.unshift(newResult);
  saveResults(results);
  saveResultToCloud(newResult);

  examScreen.classList.add("hidden");
  resultScreen.classList.remove("hidden");

  resultSummary.innerHTML = `
    ${autoSubmitted ? `<p class="muted"><strong>Time expired:</strong> Exam was auto-submitted.</p>` : ""}
    <p><strong>Exam:</strong> ${escapeHtml(examSettings.title)}</p>
    <p><strong>Student:</strong> ${escapeHtml(currentStudent.name)} (${escapeHtml(currentStudent.id)})</p>
    <p><strong>Score:</strong> ${score} / ${total} (${percentage}%)</p>
  `;
  reviewList.innerHTML = reviewHtml;
}

retakeBtn.addEventListener("click", () => {
  resultScreen.classList.add("hidden");
  studentLoginCard.classList.remove("hidden");
  verifiedStudentPreview.classList.add("hidden");
  studentLoginForm.reset();
});

// Admin Login & Logout
adminLoginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const pass = document.getElementById("adminPassword").value;
  if (pass === ADMIN_PASSCODE) {
    adminLoginCard.classList.add("hidden");
    adminDashboard.classList.remove("hidden");
    adminLoginForm.reset();
    applySettingsToUI();
    renderAdminData();
  } else {
    alert("Invalid admin password.");
  }
});

adminLogoutBtn.addEventListener("click", () => {
  adminDashboard.classList.add("hidden");
  adminLoginCard.classList.remove("hidden");
});

// Admin Student List Database Management (Single & Bulk)
function upsertStudentRecord(db, rawId, rawName, rawSection) {
  const id = normalizeId(rawId);
  const name = String(rawName || "").trim();
  const section = String(rawSection || "").trim();
  if (!id || !name) return false;

  const idx = db.findIndex((s) => normalizeId(s.id) === id);
  if (idx >= 0) {
    db[idx] = { id, name, section };
  } else {
    db.unshift({ id, name, section });
  }
  return true;
}

addStudentForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const id = normalizeId(document.getElementById("regStudentId").value);
  const name = document.getElementById("regStudentName").value.trim();
  const section = document.getElementById("regStudentDept").value.trim();
  if (!id || !name) return;

  const db = loadStudentsDb();
  const existed = db.some((s) => normalizeId(s.id) === id);
  upsertStudentRecord(db, id, name, section);
  saveStudentsDb(db);
  syncStudentsToCloud([{ id, name, section }]);
  addStudentForm.reset();
  renderAdminData();
  if (existed) {
    alert(`Updated student record for ID: ${id}`);
  }
});

bulkImportStudentsBtn.addEventListener("click", () => {
  const rawText = bulkStudentsInput.value || "";
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    alert("Please paste at least one student line (ID, Full Name, Section).");
    return;
  }

  const db = loadStudentsDb();
  const touchedStudents = [];
  let importedCount = 0;

  lines.forEach((line) => {
    const parts = line.split(/[,\t|;]+/).map((p) => p.trim());
    if (parts.length >= 2) {
      const id = normalizeId(parts[0]);
      const name = parts[1];
      const section = parts[2] || "";
      const ok = upsertStudentRecord(db, id, name, section);
      if (ok) {
        importedCount++;
        touchedStudents.push({ id, name, section });
      }
    }
  });

  if (importedCount === 0) {
    alert("Could not parse lines. Use format: ID, Full Name, Section");
    return;
  }

  saveStudentsDb(db);
  syncStudentsToCloud(touchedStudents);
  bulkStudentsInput.value = "";
  renderAdminData();
  alert(`Imported/updated ${importedCount} student(s) in the database.`);
});

window.deleteRegisteredStudent = function (id) {
  const target = normalizeId(id);
  const updated = loadStudentsDb().filter((s) => normalizeId(s.id) !== target);
  saveStudentsDb(updated);
  deleteStudentFromCloud(target);
  renderAdminData();
};

clearStudentsBtn.addEventListener("click", () => {
  if (confirm("Remove all students from the registered exam database?")) {
    saveStudentsDb([]);
    clearStudentsInCloud();
    renderAdminData();
  }
});

// Add & Delete Questions
addQuestionForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const qText = document.getElementById("qText").value.trim();
  const opts = [
    document.getElementById("opt0").value.trim(),
    document.getElementById("opt1").value.trim(),
    document.getElementById("opt2").value.trim(),
    document.getElementById("opt3").value.trim()
  ];
  const correctIndex = Number(document.getElementById("correctAns").value);

  const newQ = {
    id: Date.now(),
    question: qText,
    options: opts,
    correctIndex
  };

  questions = loadQuestions();
  questions.push(newQ);
  saveQuestions(questions);
  syncQuestionsToCloud([newQ]);
  addQuestionForm.reset();
  renderAdminData();
});

window.deleteQuestion = function (id) {
  questions = loadQuestions().filter((q) => q.id !== id);
  saveQuestions(questions);
  deleteQuestionFromCloud(id);
  renderAdminData();
};

// Export Student Results to CSV
function escapeCsvField(val) {
  const str = String(val ?? "");
  return `"${str.replaceAll('"', '""')}"`;
}

exportCsvBtn.addEventListener("click", () => {
  const filterText = (searchStudentInput.value || "").trim().toLowerCase();
  const allResults = loadResults();
  const rowsToExport = filterText
    ? allResults.filter(
        (r) =>
          r.name.toLowerCase().includes(filterText) ||
          r.id.toLowerCase().includes(filterText)
      )
    : allResults;

  if (rowsToExport.length === 0) {
    alert("No student results available to export.");
    return;
  }

  const headers = ["Student ID", "Full Name", "Section", "Exam Title", "Score", "Total", "Percentage (%)", "Submitted At"];
  const csvLines = [
    headers.map(escapeCsvField).join(","),
    ...rowsToExport.map((r) =>
      [
        r.id,
        r.name,
        r.section || "",
        r.examTitle || examSettings.title,
        r.score,
        r.total,
        r.percentage,
        r.submittedAt
      ]
        .map(escapeCsvField)
        .join(",")
    )
  ];

  const csvContent = "\uFEFF" + csvLines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const safeSlug = (examSettings.title || "exam_results")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

  link.href = url;
  link.download = `${safeSlug || "exam_results"}_scores.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

clearScoresBtn.addEventListener("click", () => {
  if (confirm("Clear all saved student scores?")) {
    saveResults([]);
    clearResultsInCloud();
    renderAdminData();
  }
});

// Mobile Search Link Builder
function buildStudentSearchUrl(queryValue) {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set("tab", "admin");
  if (queryValue && queryValue.trim()) {
    params.set("studentId", queryValue.trim());
  }
  return `${baseUrl}?${params.toString()}`;
}

function updateSearchLinkUI(queryValue) {
  const clean = (queryValue || "").trim();
  if (!clean) {
    studentLinkBox.classList.add("hidden");
    return;
  }
  const url = buildStudentSearchUrl(clean);
  generatedSearchLink.textContent = url;
  openSearchLinkBtn.href = url;
  studentLinkBox.classList.remove("hidden");
}

searchStudentInput.addEventListener("input", () => {
  updateSearchLinkUI(searchStudentInput.value);
  renderAdminData();
});

copySearchLinkBtn.addEventListener("click", async () => {
  const linkText = generatedSearchLink.textContent;
  if (!linkText) return;
  try {
    await navigator.clipboard.writeText(linkText);
    copySearchLinkBtn.textContent = "Copied!";
    setTimeout(() => {
      copySearchLinkBtn.textContent = "Copy Link";
    }, 1500);
  } catch {
    prompt("Copy this link:", linkText);
  }
});

function renderAdminData() {
  const db = loadStudentsDb();
  questions = loadQuestions();
  const results = loadResults();

  registeredCount.textContent = db.length;
  registeredStudentsList.innerHTML = db.length
    ? db
        .map(
          (s) => `
        <div class="list-item">
          <div>
            <strong>${escapeHtml(s.id)}</strong> — ${escapeHtml(s.name)}
            ${s.section ? `<br /><span class="muted">${escapeHtml(s.section)}</span>` : ""}
          </div>
          <button type="button" class="btn danger small" onclick="deleteRegisteredStudent('${escapeHtml(s.id)}')">Remove</button>
        </div>
      `
        )
        .join("")
    : `<p class="muted">No students registered yet. Add student IDs above.</p>`;

  qCount.textContent = questions.length;
  questionBankList.innerHTML = questions.length
    ? questions
        .map(
          (q, i) => `
        <div class="list-item">
          <div>
            <strong>${i + 1}. ${escapeHtml(q.question)}</strong>
            <div class="muted" style="margin:4px 0 0;">Answer: ${escapeHtml(q.options[q.correctIndex])}</div>
          </div>
          <button type="button" class="btn danger small" onclick="deleteQuestion(${q.id})">Delete</button>
        </div>
      `
        )
        .join("")
    : `<p class="muted">No questions yet.</p>`;

  const filterText = (searchStudentInput.value || "").trim().toLowerCase();
  const filteredResults = filterText
    ? results.filter(
        (r) =>
          r.name.toLowerCase().includes(filterText) ||
          r.id.toLowerCase().includes(filterText)
      )
    : results;

  scoreCount.textContent = filteredResults.length;
  resultsList.innerHTML = filteredResults.length
    ? filteredResults
        .map(
          (r) => `
        <div class="list-item">
          <div>
            <strong>${escapeHtml(r.name)}</strong> (${escapeHtml(r.id)})<br />
            <span class="muted">${escapeHtml(r.submittedAt)}</span>
          </div>
          <div style="text-align: right;">
            <strong>${r.score}/${r.total} (${r.percentage}%)</strong><br />
            <a href="${escapeHtml(buildStudentSearchUrl(r.id))}" style="font-size: 0.84rem; color: #1d4ed8;">Direct Link</a>
          </div>
        </div>
      `
        )
        .join("")
    : `<p class="muted">No matching student submissions found.</p>`;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Initialize UI & URL Search Parameters
applySettingsToUI();

(function applyUrlSearchParams() {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get("tab");
  const studentQuery = params.get("studentId") || "";

  if (tab === "admin" || studentQuery) {
    tabAdminBtn.classList.add("active");
    tabStudentBtn.classList.remove("active");
    adminSection.classList.add("active");
    studentSection.classList.remove("active");
    renderAdminData();
  }

  if (studentQuery) {
    searchStudentInput.value = studentQuery;
    updateSearchLinkUI(studentQuery);
    renderAdminData();
  }
})();

hydrateFromCloud();