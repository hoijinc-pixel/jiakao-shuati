// 纯静态版 API：没有后端，出题/判分/错题本/模拟考试全部在浏览器里算，
// 进度和错题存 localStorage（每个访客在自己的浏览器里，天然独立）。
// 题库是静态 JSON：data/meta.json（首页先加载，很小）+ data/bank-1.json / bank-4.json（按科目懒加载）。
// 所有路径都是相对路径，部署在 github.io/<仓库名>/ 子路径或自定义域名根目录都能用。
import { examRules, examTopicStats, type TopicExamStat } from "./examLogic";

export interface TopicStat {
  topic: string;
  attempts: number;
  wrongAttempts: number;
  accuracy: number;
  wrongItems: number;
  mastered: number;
  mnemonic: string;
  tip: string;
}

export interface Home {
  seeded: boolean;
  subjects: Array<{
    subject: number;
    total: number;
    tier1: number;
    attempted: number;
    attempts: number;
    correctAttempts: number;
    wrongOpen: number;
  }>;
  weakTopics: TopicStat[];
  recentExams: Array<{
    subject: number;
    score: number;
    total: number;
    correct: number;
    wrong: number;
    deducted: number;
    durationSec: number;
    createdAt: string;
  }>;
  examBest: Array<{
    subject: number;
    best: number;
    count: number;
    lastScore: number;
    lastWrong: number;
    lastAt: string;
  }>;
  topics: Array<{ topic: string; subject: number; total: number }>;
}

export interface Question {
  id: string;
  subject: number;
  qtype: string;
  question: string;
  options: string[];
  answer: string;
  explain: string;
  topic: string;
  freqTier: number;
  imageUrl: string | null;
  mnemonic: string;
  topicTip: string;
}

export interface ExamWrongDetail {
  id: string;
  topic: string;
  qtype: string;
  question: string;
  options: string[];
  answer: string;
  chosen: string;
  explain: string;
  mnemonic: string;
  imageUrl: string | null;
}

export interface ExamResult {
  score: number;
  total: number;
  correct: number;
  wrong: number;
  deducted: number;
  perQuestion: number;
  durationSec: number;
  passed: boolean;
  wrongIds: string[];
  wrongDetails: ExamWrongDetail[];
  byTopic: TopicExamStat[];
}

interface BankQuestion {
  id: string;
  subject: number;
  qtype: string;
  question: string;
  options: string[];
  answer: string;
  explain: string;
  image: string | null;
  topic: string;
  freqTier: number;
  freqScore: number;
  seq: number;
  mnemonic: string;
}

interface Meta {
  subjects: Array<{ subject: number; total: number; tier1: number }>;
  topics: Array<{ topic: string; subject: number; total: number }>;
  topicTips: Record<string, { mnemonic: string; tip: string }>;
}

interface Attempt {
  questionId: string;
  subject: number;
  topic: string;
  chosen: string;
  correct: number;
  mode: string;
  createdAt: number;
}

interface WrongItem {
  questionId: string;
  subject: number;
  topic: string;
  wrongCount: number;
  streak: number;
  mastered: number;
  lastWrongAt: number;
  updatedAt: number;
}

interface Progress {
  attempts: Attempt[];
  wrong: Record<string, WrongItem>;
  exams: Array<{
    subject: number;
    total: number;
    correct: number;
    // 旧版本记录没有 wrong/deducted，读取时按 total-correct 推导，兼容老数据
    wrong?: number;
    deducted?: number;
    score: number;
    durationSec: number;
    createdAt: number;
  }>;
}

// ---------- 题库加载（相对路径 + 缓存） ----------
let metaPromise: Promise<Meta> | null = null;
const bankPromises = new Map<number, Promise<BankQuestion[]>>();
const byId = new Map<string, BankQuestion>();

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`加载 ${path} 失败（${res.status}）`);
  return (await res.json()) as T;
}

function loadMeta(): Promise<Meta> {
  metaPromise ??= fetchJson<Meta>("data/meta.json");
  return metaPromise;
}

function loadBank(subject: number): Promise<BankQuestion[]> {
  let p = bankPromises.get(subject);
  if (!p) {
    p = fetchJson<{ questions: BankQuestion[] }>(`data/bank-${subject}.json`).then((data) => {
      for (const q of data.questions) byId.set(q.id, q);
      return data.questions;
    });
    bankPromises.set(subject, p);
  }
  return p;
}

async function loadAllBanks(): Promise<BankQuestion[]> {
  const [a, b] = await Promise.all([loadBank(1), loadBank(4)]);
  return [...a, ...b];
}

// ---------- 进度存储（localStorage） ----------
const STORAGE_KEY = "c1c2-driving-progress-v1";
let progressCache: Progress | null = null;

function loadProgress(): Progress {
  if (progressCache) return progressCache;
  let p: Progress = { attempts: [], wrong: {}, exams: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Progress>;
      p = {
        attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
        wrong: parsed.wrong && typeof parsed.wrong === "object" ? parsed.wrong : {},
        exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      };
    }
  } catch {
    // localStorage 不可用（隐私模式等）时退化为内存存储，本次打开内仍可用
  }
  progressCache = p;
  return p;
}

function saveProgress() {
  if (!progressCache) return;
  // 防止无限膨胀：答题记录最多保留最近 30000 条
  if (progressCache.attempts.length > 30000) {
    progressCache.attempts = progressCache.attempts.slice(-30000);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressCache));
  } catch {
    // 存不下或被禁用时静默失败，不打断刷题
  }
}

// ---------- 业务逻辑（与独立部署版服务端一致） ----------
function recordAnswer(user: Progress, row: BankQuestion, chosen: string, mode: string) {
  const norm = (s: string) =>
    s.split(",").map((x) => x.trim()).filter(Boolean).sort().join(",");
  const correct = norm(chosen) === norm(row.answer);
  const now = Date.now();
  user.attempts.push({
    questionId: row.id,
    subject: row.subject,
    topic: row.topic,
    chosen: norm(chosen),
    correct: correct ? 1 : 0,
    mode,
    createdAt: now,
  });
  const prev = user.wrong[row.id];
  if (!correct) {
    if (prev) {
      prev.wrongCount += 1;
      prev.streak = 0;
      prev.mastered = 0;
      prev.lastWrongAt = now;
      prev.updatedAt = now;
    } else {
      user.wrong[row.id] = {
        questionId: row.id,
        subject: row.subject,
        topic: row.topic,
        wrongCount: 1,
        streak: 0,
        mastered: 0,
        lastWrongAt: now,
        updatedAt: now,
      };
    }
  } else if (prev && !prev.mastered) {
    prev.streak += 1;
    if (prev.streak >= 2) prev.mastered = 1;
    prev.updatedAt = now;
  }
  saveProgress();
  return correct;
}

function topicStats(user: Progress, meta: Meta, subject?: number): TopicStat[] {
  const map = new Map<string, TopicStat>();
  const ensure = (topic: string) => {
    let e = map.get(topic);
    if (!e) {
      e = {
        topic,
        attempts: 0,
        wrongAttempts: 0,
        accuracy: 100,
        wrongItems: 0,
        mastered: 0,
        mnemonic: meta.topicTips[topic]?.mnemonic ?? "",
        tip: meta.topicTips[topic]?.tip ?? "",
      };
      map.set(topic, e);
    }
    return e;
  };
  for (const a of user.attempts) {
    if (subject && a.subject !== subject) continue;
    const e = ensure(a.topic);
    e.attempts += 1;
    if (!a.correct) e.wrongAttempts += 1;
  }
  for (const w of Object.values(user.wrong)) {
    if (subject && w.subject !== subject) continue;
    const e = ensure(w.topic);
    if (w.mastered) e.mastered += 1;
    else e.wrongItems += 1;
  }
  for (const e of map.values()) {
    e.accuracy = e.attempts
      ? Math.round(((e.attempts - e.wrongAttempts) / e.attempts) * 100)
      : 100;
  }
  return [...map.values()];
}

export const api = {
  async getHome(_args: Record<string, never>): Promise<Home> {
    const meta = await loadMeta();
    const user = loadProgress();
    const subjects = meta.subjects.map((s) => {
      const atts = user.attempts.filter((a) => a.subject === s.subject);
      return {
        subject: s.subject,
        total: s.total,
        tier1: s.tier1,
        attempted: new Set(atts.map((a) => a.questionId)).size,
        attempts: atts.length,
        correctAttempts: atts.filter((a) => a.correct).length,
        wrongOpen: Object.values(user.wrong).filter(
          (w) => w.subject === s.subject && !w.mastered,
        ).length,
      };
    });
    const weakTopics = topicStats(user, meta)
      .filter((s) => s.attempts >= 3)
      .sort((a, b) => a.accuracy - b.accuracy || b.wrongItems - a.wrongItems)
      .slice(0, 5);
    const examWrong = (e: Progress["exams"][number]) =>
      e.wrong ?? Math.max(0, e.total - e.correct);
    const recentExams = [...user.exams]
      .slice(-5)
      .reverse()
      .map((e) => ({
        subject: e.subject,
        score: e.score,
        total: e.total,
        correct: e.correct,
        wrong: examWrong(e),
        deducted: e.deducted ?? examWrong(e) * examRules(e.subject).perQuestion,
        durationSec: e.durationSec || 0,
        createdAt: new Date(e.createdAt).toISOString(),
      }));
    const examBest = [1, 4]
      .map((subject) => {
        const list = user.exams.filter((e) => e.subject === subject);
        if (list.length === 0) return null;
        const last = list[list.length - 1]!;
        return {
          subject,
          best: Math.max(...list.map((e) => e.score)),
          count: list.length,
          lastScore: last.score,
          lastWrong: examWrong(last),
          lastAt: new Date(last.createdAt).toISOString(),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return {
      seeded: meta.subjects.every((s) => s.total > 0),
      subjects,
      weakTopics,
      recentExams,
      examBest,
      topics: meta.topics,
    };
  },

  async getQueue(args: { subject: number; mode: string; topic?: string; limit: number }) {
    const subject = Number(args.subject);
    const mode = args.mode;
    const limit = Math.min(Number(args.limit) || 500, 3000);
    const user = loadProgress();
    if (mode === "wrong") {
      const rows = Object.values(user.wrong)
        .filter(
          (w) =>
            w.subject === subject && !w.mastered && (!args.topic || w.topic === args.topic),
        )
        .sort((a, b) => b.wrongCount - a.wrongCount || b.lastWrongAt - a.lastWrongAt);
      return { ids: rows.map((r) => r.questionId).slice(0, limit), total: rows.length };
    }
    const bank = await loadBank(subject);
    let rows = bank.filter((q) => mode !== "topic" || !args.topic || q.topic === args.topic);
    const total = rows.length;
    if (mode === "exam") {
      const target = subject === 1 ? 100 : 50;
      const weighted = [...rows].sort(
        (a, b) => b.freqScore + Math.random() * 60 - (a.freqScore + Math.random() * 60),
      );
      if (subject === 4) {
        // 科四组卷：前 45 题判断/单选，最后 5 题多选
        const multi = weighted.filter((r) => r.qtype === "multiple").slice(0, 5);
        const rest = weighted
          .filter((r) => r.qtype !== "multiple")
          .slice(0, target - multi.length)
          .sort(() => Math.random() - 0.5);
        const picked = [...rest, ...multi];
        return { ids: picked.map((r) => r.id), total: picked.length };
      }
      const ids = weighted
        .slice(0, target)
        .sort(() => Math.random() - 0.5)
        .map((r) => r.id);
      return { ids, total: ids.length };
    }
    if (mode === "random") {
      rows = [...rows].sort(() => Math.random() - 0.5);
    } else if (mode === "order" || mode === "topic") {
      rows = [...rows].sort((a, b) => a.seq - b.seq);
    } else {
      // 高频优先：档位优先、没刷过的靠前、同档高分优先
      const attempted = new Set(
        user.attempts.filter((a) => a.subject === subject).map((a) => a.questionId),
      );
      rows = [...rows].sort((a, b) => {
        if (a.freqTier !== b.freqTier) return a.freqTier - b.freqTier;
        const aDone = attempted.has(a.id) ? 1 : 0;
        const bDone = attempted.has(b.id) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return b.freqScore - a.freqScore || a.seq - b.seq;
      });
    }
    return { ids: rows.slice(0, limit).map((r) => r.id), total };
  },

  async getQuestion(args: { id: string }): Promise<{ question: Question | null }> {
    const meta = await loadMeta();
    if (!byId.has(args.id)) await loadAllBanks();
    const row = byId.get(args.id);
    if (!row) return { question: null };
    return {
      question: {
        id: row.id,
        subject: row.subject,
        qtype: row.qtype,
        question: row.question,
        options: row.options,
        answer: row.answer,
        explain: row.explain,
        topic: row.topic,
        freqTier: row.freqTier,
        imageUrl: row.image ? `images/${row.image}` : null,
        mnemonic: row.mnemonic,
        topicTip: meta.topicTips[row.topic]?.tip ?? "",
      },
    };
  },

  async submitAnswer(args: { questionId: string; chosen: string; mode: string }) {
    if (!byId.has(args.questionId)) await loadAllBanks();
    const row = byId.get(args.questionId);
    if (!row) throw new Error("题目不存在");
    const correct = recordAnswer(
      loadProgress(),
      row,
      String(args.chosen),
      String(args.mode || "practice"),
    );
    return { correct, answer: row.answer };
  },

  async submitExam(args: {
    subject: number;
    durationSec: number;
    answers: Array<{ questionId: string; chosen: string }>;
  }): Promise<ExamResult> {
    await loadBank(Number(args.subject));
    const user = loadProgress();
    const subject = Number(args.subject);
    const { perQuestion } = examRules(subject);
    let correctCount = 0;
    const wrongIds: string[] = [];
    const wrongDetails: ExamWrongDetail[] = [];
    const topicItems: Array<{ topic: string; correct: boolean }> = [];
    for (const ans of args.answers ?? []) {
      const row = byId.get(ans.questionId);
      if (!row) continue;
      // 未答题按答错扣分（正规考试未答不得分），同样进错题本
      const correct = ans.chosen
        ? recordAnswer(user, row, String(ans.chosen), "exam")
        : recordAnswer(user, row, "—", "exam");
      topicItems.push({ topic: row.topic, correct });
      if (correct) {
        correctCount += 1;
      } else {
        wrongIds.push(row.id);
        wrongDetails.push({
          id: row.id,
          topic: row.topic,
          qtype: row.qtype,
          question: row.question,
          options: row.options,
          answer: row.answer,
          chosen: ans.chosen || "",
          explain: row.explain,
          mnemonic: row.mnemonic,
          imageUrl: row.image ? `images/${row.image}` : null,
        });
      }
    }
    const total = topicItems.length;
    const wrong = total - correctCount;
    const deducted = wrong * perQuestion;
    const score = correctCount * perQuestion;
    const durationSec = Math.max(0, Number(args.durationSec) || 0);
    user.exams.push({
      subject,
      total,
      correct: correctCount,
      wrong,
      deducted,
      score,
      durationSec,
      createdAt: Date.now(),
    });
    saveProgress();
    return {
      score,
      total,
      correct: correctCount,
      wrong,
      deducted,
      perQuestion,
      durationSec,
      passed: score >= examRules(subject).passScore,
      wrongIds,
      wrongDetails,
      byTopic: examTopicStats(subject, topicItems),
    };
  },

  async getWrongBook(args: { subject?: number; topic?: string; includeMastered: boolean }) {
    const meta = await loadMeta();
    const user = loadProgress();
    const all = Object.values(user.wrong).sort(
      (a, b) => b.wrongCount - a.wrongCount || b.lastWrongAt - a.lastWrongAt,
    );
    const filtered = all.filter(
      (w) =>
        (!args.subject || w.subject === Number(args.subject)) &&
        (!args.topic || w.topic === args.topic) &&
        (args.includeMastered || !w.mastered),
    );
    // 只加载错题涉及科目的题库，用来显示题干
    const subjectsNeeded = [...new Set(filtered.slice(0, 200).map((w) => w.subject))];
    await Promise.all(subjectsNeeded.map((s) => loadBank(s)));
    const items = filtered.slice(0, 200).map((w) => ({
      questionId: w.questionId,
      subject: w.subject,
      topic: w.topic,
      question: byId.get(w.questionId)?.question ?? "",
      qtype: byId.get(w.questionId)?.qtype ?? "single",
      wrongCount: w.wrongCount,
      streak: w.streak,
      mastered: Boolean(w.mastered),
      lastWrongAt: new Date(w.lastWrongAt).toISOString(),
    }));
    const analysis = topicStats(user, meta, args.subject ? Number(args.subject) : undefined)
      .filter((s) => s.attempts > 0 || s.wrongItems > 0)
      .sort(
        (a, b) =>
          b.wrongItems * 3 + (100 - b.accuracy) - (a.wrongItems * 3 + (100 - a.accuracy)),
      );
    return {
      totalOpen: all.filter((w) => !w.mastered).length,
      totalMastered: all.filter((w) => w.mastered).length,
      analysis,
      items,
    };
  },

  async setWrongMastered(args: {
    questionId: string;
    action: "master" | "remove" | "reopen";
  }) {
    const user = loadProgress();
    if (args.action === "remove") {
      delete user.wrong[args.questionId];
    } else if (user.wrong[args.questionId]) {
      const w = user.wrong[args.questionId]!;
      w.mastered = args.action === "master" ? 1 : 0;
      w.streak = args.action === "master" ? 2 : 0;
      w.updatedAt = Date.now();
    }
    saveProgress();
    return { ok: true };
  },

  async searchQuestions(args: { keyword: string; subject?: number; limit: number }) {
    const kw = String(args.keyword || "").trim();
    if (!kw) return { items: [] };
    const limit = Math.min(Number(args.limit) || 30, 50);
    const pool = args.subject ? await loadBank(Number(args.subject)) : await loadAllBanks();
    const items = pool
      .filter((q) => q.question.includes(kw))
      .sort((a, b) => a.freqTier - b.freqTier || b.freqScore - a.freqScore)
      .slice(0, limit)
      .map((r) => ({
        id: r.id,
        subject: r.subject,
        topic: r.topic,
        question: r.question,
        freqTier: r.freqTier,
      }));
    return { items };
  },

  async resetProgress(_args: Record<string, never>) {
    progressCache = { attempts: [], wrong: {}, exams: [] };
    saveProgress();
    return { ok: true };
  },
};
