import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookX,
  Check,
  ChevronRight,
  Crosshair,
  Flag,
  Flame,
  Lightbulb,
  ListOrdered,
  NotebookPen,
  RotateCcw,
  Search,
  Shuffle,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import { api, type ExamResult, type Home, type Question } from "./api";
import {
  examGrade,
  examLiveStats,
  examRules,
  formatDuration,
} from "./examLogic";

type QueueMode = "highfreq" | "order" | "random" | "wrong" | "topic" | "exam";

interface QueueState {
  ids: string[];
  mode: string;
  label: string;
  startIndex: number;
}

const LETTERS = ["A", "B", "C", "D"];
const subjectName = (s: number) => (s === 1 ? "科目一" : "科目四");
const qtypeName = (t: string) =>
  t === "judge" ? "判断题" : t === "multiple" ? "多选题" : "单选题";

export function App() {
  const [subject, setSubject] = useState(1);
  const [view, setView] = useState<"home" | "practice" | "exam" | "wrong">("home");
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [examIds, setExamIds] = useState<string[]>([]);
  const [examRun, setExamRun] = useState(0);
  const [notice, setNotice] = useState("");

  const home = useQuery({ queryKey: ["home"], queryFn: () => api.getHome({}) });

  const startQueue = useMutation({
    mutationFn: async (args: { mode: QueueMode; topic?: string; label: string }) => {
      const res = await api.getQueue({
        subject,
        mode: args.mode,
        topic: args.topic,
        limit: 3000,
      });
      return { ...res, label: args.label, mode: args.mode };
    },
    onSuccess: (res) => {
      if (res.ids.length === 0) {
        setNotice(
          res.mode === "wrong"
            ? "错题本是空的——先去刷题，答错的题会自动收进来。"
            : "这个队列暂时没有题目。",
        );
        return;
      }
      setNotice("");
      if (res.mode === "exam") {
        setExamIds(res.ids);
        setExamRun((n) => n + 1);
        setView("exam");
      } else {
        setQueue({ ids: res.ids, mode: res.mode, label: res.label, startIndex: 0 });
        setView("practice");
      }
    },
    onError: () => setNotice("加载题目失败，检查网络后重试。"),
  });

  const openQueue = (ids: string[], label: string, startIndex = 0) => {
    if (ids.length === 0) return;
    setQueue({ ids, mode: "custom", label, startIndex });
    setView("practice");
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <main className="mx-auto w-full max-w-3xl px-4 pb-10">
        {view === "home" && (
          <HomeView
            home={home.data}
            loading={home.isPending}
            error={home.isError}
            subject={subject}
            setSubject={setSubject}
            notice={notice}
            starting={startQueue.isPending}
            onStart={(mode, label, topic) => startQueue.mutate({ mode, label, topic })}
            onWrongBook={() => setView("wrong")}
            onOpenQueue={openQueue}
          />
        )}
        {view === "practice" && queue && (
          <PracticeView
            key={`${queue.label}-${queue.ids[0] ?? ""}-${queue.startIndex}`}
            queue={queue}
            onExit={() => setView("home")}
            onWrongBook={() => setView("wrong")}
          />
        )}
        {view === "exam" && (
          <ExamView
            key={examRun}
            subject={subject}
            ids={examIds}
            onExit={() => setView("home")}
            onReview={(ids) => openQueue(ids, "模拟考试错题复盘")}
            onRetry={() => startQueue.mutate({ mode: "exam", label: "模拟考试" })}
            onTopicPractice={(topic) =>
              startQueue.mutate({ mode: "topic", label: `${subjectName(subject)} · ${topic}`, topic })
            }
          />
        )}
        {view === "wrong" && (
          <WrongBookView
            subject={subject}
            onExit={() => setView("home")}
            onOpenQueue={openQueue}
          />
        )}
      </main>
    </div>
  );
}

// ---------------- 首页 ----------------
function HomeView(props: {
  home: Home | undefined;
  loading: boolean;
  error: boolean;
  subject: number;
  setSubject: (s: number) => void;
  notice: string;
  starting: boolean;
  onStart: (mode: QueueMode, label: string, topic?: string) => void;
  onWrongBook: () => void;
  onOpenQueue: (ids: string[], label: string, startIndex?: number) => void;
}) {
  const { home, subject } = props;
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState("");
  const [searchError, setSearchError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  const search = useMutation({
    mutationFn: (kw: string) => api.searchQuestions({ keyword: kw, subject, limit: 30 }),
  });
  const reset = useMutation({
    mutationFn: () => api.resetProgress({}),
    onSuccess: () => {
      setConfirmReset(false);
      queryClient.invalidateQueries({ queryKey: ["home"] });
    },
  });

  const stat = home?.subjects.find((s) => s.subject === subject);
  const accuracy =
    stat && stat.attempts > 0
      ? Math.round((stat.correctAttempts / stat.attempts) * 100)
      : null;
  const progress =
    stat && stat.total > 0 ? Math.round((stat.attempted / stat.total) * 100) : 0;
  const topics = (home?.topics ?? []).filter((t) => t.subject === subject);

  const doSearch = () => {
    if (!keyword.trim()) {
      setSearchError("先输入关键词，比如「应急车道」或「记12分」。");
      return;
    }
    setSearchError("");
    search.mutate(keyword.trim());
  };

  return (
    <div>
      {/* 夜行公路驾驶舱 */}
      <section className="cel mt-4 overflow-hidden rounded-2xl bg-[var(--navy)] text-white">
        <div className="px-5 pt-5">
          <div className="flex items-center gap-2 text-sm text-[#8fa6bd]">
            <Flag size={16} className="text-[var(--yellow)]" />
            小猪学车顶呱呱 · C1/C2 理论备考
          </div>
          <h1 className="mt-2 text-3xl font-black leading-tight">
            先刷高频，
            <br />
            再补全量。
          </h1>
          <p className="mt-2 text-sm text-[#b9cbdd]">
            高频核心题排最前面，答错自动进错题本并分析薄弱知识点。
          </p>

          <div
            className="mt-4 grid grid-cols-2 rounded-xl bg-white/10 p-1"
            role="tablist"
            aria-label="选择科目"
          >
            {[1, 4].map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={subject === s}
                onClick={() => props.setSubject(s)}
                className={`rounded-lg py-2.5 text-base font-bold transition ${
                  subject === s
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[#b9cbdd]"
                }`}
              >
                {subjectName(s)}
                <span className="ml-1 text-xs font-normal opacity-80">
                  {s === 1 ? "100题·45分钟" : "50题·30分钟"}
                </span>
              </button>
            ))}
          </div>

          {props.loading && <p className="py-6 text-sm text-[#b9cbdd]">正在加载题库…</p>}
          {props.error && (
            <p className="py-6 text-sm text-[#ffb4b4]">加载失败，拉一下重试或稍后再来。</p>
          )}
          {home?.seeded && stat && (
            <>
              <button
                onClick={() => props.onStart("highfreq", `${subjectName(subject)} · 高频优先`)}
                disabled={props.starting}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-4 text-lg font-black text-[var(--on-accent)] disabled:opacity-60"
              >
                <Flame size={22} />
                {props.starting ? "备题中…" : `高频精简开刷（核心 ${stat.tier1} 题打头）`}
              </button>
              <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                <HeroStat label="已刷" value={`${stat.attempted}`} sub={`/ ${stat.total}`} />
                <HeroStat label="进度" value={`${progress}%`} />
                <HeroStat label="正确率" value={accuracy === null ? "—" : `${accuracy}%`} />
                <HeroStat label="待攻克错题" value={`${stat.wrongOpen}`} alert={stat.wrongOpen > 0} />
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </>
          )}
        </div>
        <div className="road-line mt-5" aria-hidden />
        <div className="h-3 bg-[#081222]" aria-hidden />
      </section>

      {props.notice && (
        <p role="status" className="mt-3 rounded-xl bg-[var(--yellow-bg)] px-4 py-3 text-sm">
          {props.notice}
        </p>
      )}

      {home?.seeded && (
        <>
          {/* 刷题模式 */}
          <section className="mt-5 grid grid-cols-2 gap-3">
            <ModeCard
              icon={<ListOrdered size={22} />}
              title="顺序刷全量"
              desc={`${stat?.total ?? 0} 题一道不落`}
              onClick={() => props.onStart("order", `${subjectName(subject)} · 顺序全量`)}
            />
            <ModeCard
              icon={<Shuffle size={22} />}
              title="随机刷"
              desc="打乱顺序查漏补缺"
              onClick={() => props.onStart("random", `${subjectName(subject)} · 随机练习`)}
            />
            <ModeCard
              icon={<Timer size={22} />}
              title="模拟考试"
              desc={subject === 1 ? "100 题 · 45 分钟 · 每题 1 分 · 满分 100 · 90 分合格" : "50 题 · 30 分钟 · 每题 2 分 · 满分 100 · 90 分合格"}
              onClick={() => props.onStart("exam", "模拟考试")}
            />
            <ModeCard
              icon={<BookX size={22} />}
              title="错题本"
              desc={
                stat && stat.wrongOpen > 0
                  ? `${stat.wrongOpen} 道待攻克 · 含知识点分析`
                  : "答错的题自动收进来分析"
              }
              onClick={props.onWrongBook}
            />
          </section>

          {/* 薄弱知识点 */}
          <section className="cel-sm mt-5 rounded-2xl bg-[var(--surface)] p-5">
            <h2 className="flex items-center gap-2 text-lg font-black">
              <Crosshair size={20} className="text-[var(--red)]" />
              薄弱知识点
            </h2>
            {home.weakTopics.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--dim)]">
                先刷几十道题，这里会自动算出你哪类知识点最容易错，并给出记忆口诀和专项练习。
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {home.weakTopics.map((t) => (
                  <li key={t.topic}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-bold">{t.topic}</span>
                      <span className="tnum text-sm text-[var(--dim)]">
                        正确率 {t.accuracy}% · 错题 {t.wrongItems} 道
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${t.accuracy}%`,
                          background:
                            t.accuracy >= 90
                              ? "var(--accent)"
                              : t.accuracy >= 75
                                ? "var(--yellow)"
                                : "var(--red)",
                        }}
                      />
                    </div>
                    <p className="mt-1 text-sm text-[var(--dim)]">口诀：{t.mnemonic}</p>
                  </li>
                ))}
              </ul>
            )}
            {home.recentExams.length > 0 && (
              <div className="mt-4 border-t border-[var(--border)] pt-3">
                <p className="text-sm font-bold">模拟考试成绩</p>
                {home.examBest.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {home.examBest.map((b) => (
                      <span
                        key={b.subject}
                        className="tnum rounded-full bg-[var(--yellow-bg)] px-3 py-1 text-sm font-bold text-[var(--yellow)]"
                      >
                        {subjectName(b.subject)}最高 {b.best} 分 · 已考 {b.count} 套
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {home.recentExams.map((e, i) => (
                    <span
                      key={i}
                      className="tnum rounded-full bg-[var(--surface2)] px-3 py-1 text-sm"
                    >
                      {subjectName(e.subject)} {e.score} 分 · 错 {e.wrong} 道
                      {e.score >= examRules(e.subject).passScore ? " ✓合格" : ""}
                      <span className="ml-1 text-xs text-[var(--dim)]">
                        {new Date(e.createdAt).toLocaleDateString("zh-CN", {
                          month: "numeric",
                          day: "numeric",
                        })}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 知识点专项 */}
          <section className="mt-5">
            <h2 className="text-lg font-black">按知识点专项刷</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {topics.map((t) => (
                <button
                  key={t.topic}
                  onClick={() =>
                    props.onStart("topic", `${subjectName(subject)} · ${t.topic}`, t.topic)
                  }
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium"
                >
                  {t.topic}
                  <span className="tnum ml-1 text-[var(--dim)]">{t.total}</span>
                </button>
              ))}
            </div>
          </section>

          {/* 搜题 */}
          <section className="cel-sm mt-5 rounded-2xl bg-[var(--surface)] p-5">
            <h2 className="flex items-center gap-2 text-lg font-black">
              <Search size={20} />
              搜题
            </h2>
            <div className="mt-3 flex gap-2">
              <input
                aria-label="搜题关键词"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && doSearch()}
                placeholder="比如：应急车道 / 能见度 / 爆胎"
                className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-3.5 py-3 text-base outline-none"
              />
              <button
                onClick={doSearch}
                disabled={search.isPending}
                className="shrink-0 rounded-xl bg-[var(--navy)] px-5 font-bold text-white disabled:opacity-60"
              >
                {search.isPending ? "搜…" : "搜索"}
              </button>
            </div>
            {searchError && <p className="mt-2 text-sm text-[var(--red)]">{searchError}</p>}
            {search.data && (
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {search.data.items.length === 0 && (
                  <li className="py-3 text-sm text-[var(--dim)]">没搜到，换个关键词试试。</li>
                )}
                {search.data.items.map((item, i) => (
                  <li key={item.id}>
                    <button
                      onClick={() =>
                        props.onOpenQueue(
                          search.data.items.map((x) => x.id),
                          "搜题结果",
                          i,
                        )
                      }
                      className="flex w-full items-center gap-2 py-3 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{item.question}</span>
                        <span className="text-xs text-[var(--dim)]">
                          {item.topic}
                          {item.freqTier === 1 ? " · 高频" : ""}
                        </span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-[var(--dim)]" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <footer className="mt-8 text-center text-xs leading-relaxed text-[var(--dim)]">
            <p>
              题库为开源全量整理（科目一 2545 题 + 科目四 1833 题），覆盖参考驾考宝典等公开题库口径；
              高频精简层按其「精简 500 题」思路校准，答案与公安部令第 163 号记分办法等现行法规核对，
              解析口诀为自编通俗版。临考前请以公安部及当地车管所最新题库为准，地方题请另行留意。
            </p>
            {confirmReset ? (
              <p className="mt-3">
                确定清空全部刷题记录和错题本？
                <button
                  onClick={() => reset.mutate()}
                  className="ml-2 font-bold text-[var(--red)]"
                >
                  确定清空
                </button>
                <button onClick={() => setConfirmReset(false)} className="ml-3 font-bold">
                  取消
                </button>
              </p>
            ) : (
              <button onClick={() => setConfirmReset(true)} className="mt-3 underline">
                清空刷题记录
              </button>
            )}
          </footer>
        </>
      )}
    </div>
  );
}

function HeroStat(props: { label: string; value: string; sub?: string; alert?: boolean }) {
  return (
    <div className="rounded-xl bg-white/10 px-1 py-2.5">
      <div
        className={`tnum text-lg font-black ${props.alert ? "text-[#ff8a8a]" : ""}`}
      >
        {props.value}
        {props.sub && <span className="text-xs font-normal text-[#8fa6bd]">{props.sub}</span>}
      </div>
      <div className="text-xs text-[#8fa6bd]">{props.label}</div>
    </div>
  );
}

function ModeCard(props: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={props.onClick}
      className="cel-sm rounded-2xl bg-[var(--surface)] p-4 text-left active:translate-y-0.5"
    >
      <span className="text-[var(--blue)]">{props.icon}</span>
      <span className="mt-2 block text-base font-black">{props.title}</span>
      <span className="mt-0.5 block text-sm text-[var(--dim)]">{props.desc}</span>
    </button>
  );
}

// ---------------- 练习 ----------------
function PracticeView(props: {
  queue: QueueState;
  onExit: () => void;
  onWrongBook: () => void;
}) {
  const { queue } = props;
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(queue.startIndex);
  const [selected, setSelected] = useState<string[]>([]);
  const [answered, setAnswered] = useState<Record<string, { chosen: string; correct: boolean }>>(
    {},
  );
  const [finished, setFinished] = useState(false);

  const currentId = queue.ids[index] ?? "";
  const questionQuery = useQuery({
    queryKey: ["question", currentId],
    queryFn: () => api.getQuestion({ id: currentId }),
    enabled: Boolean(currentId) && !finished,
  });
  const q = questionQuery.data?.question ?? null;
  const currentAnswer = answered[currentId];

  // 预取下一题
  useEffect(() => {
    const nextId = queue.ids[index + 1];
    if (nextId) {
      void queryClient.prefetchQuery({
        queryKey: ["question", nextId],
        queryFn: () => api.getQuestion({ id: nextId }),
      });
    }
  }, [index, queue.ids, queryClient]);

  const submit = useMutation({
    mutationFn: (chosen: string) =>
      api.submitAnswer({ questionId: currentId, chosen, mode: queue.mode }),
    onSuccess: (res, chosen) => {
      setAnswered((prev) => ({ ...prev, [currentId]: { chosen, correct: res.correct } }));
      queryClient.invalidateQueries({ queryKey: ["home"] });
    },
  });

  const sessionAnswered = Object.values(answered);
  const sessionCorrect = sessionAnswered.filter((a) => a.correct).length;

  const choose = (letter: string) => {
    if (!q || currentAnswer || submit.isPending) return;
    if (q.qtype === "multiple") {
      setSelected((prev) =>
        prev.includes(letter) ? prev.filter((l) => l !== letter) : [...prev, letter].sort(),
      );
    } else {
      setSelected([letter]);
      submit.mutate(letter);
    }
  };

  const goNext = () => {
    setSelected([]);
    if (index + 1 >= queue.ids.length) {
      setFinished(true);
    } else {
      setIndex(index + 1);
      window.scrollTo({ top: 0 });
    }
  };
  const goPrev = () => {
    if (index === 0) return;
    setSelected([]);
    setIndex(index - 1);
    window.scrollTo({ top: 0 });
  };

  if (finished) {
    const total = sessionAnswered.length;
    const rate = total ? Math.round((sessionCorrect / total) * 100) : 0;
    return (
      <div className="pt-10 text-center">
        <Trophy size={48} className="mx-auto text-[var(--yellow)]" />
        <h2 className="mt-3 text-2xl font-black">这一轮刷完了</h2>
        <p className="tnum mt-2 text-[var(--dim)]">
          共答 {total} 题 · 答对 {sessionCorrect} 题 · 正确率 {rate}%
        </p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          答错的题已经自动进错题本，趁热去复盘效果最好。
        </p>
        <div className="mx-auto mt-6 flex max-w-sm flex-col gap-3">
          <button
            onClick={props.onWrongBook}
            className="rounded-xl bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)]"
          >
            去错题本复盘
          </button>
          <button
            onClick={props.onExit}
            className="rounded-xl bg-[var(--surface)] py-3.5 font-bold"
          >
            回首页
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-4">
      <div className="flex items-center gap-3">
        <button
          onClick={props.onExit}
          aria-label="返回首页"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)]"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-black">{queue.label}</p>
          <p className="tnum text-xs text-[var(--dim)]">
            第 {index + 1} / {queue.ids.length} 题 · 本轮答对 {sessionCorrect}/
            {sessionAnswered.length}
          </p>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface)]">
        <div
          className="h-full bg-[var(--accent)] transition-all"
          style={{ width: `${((index + 1) / queue.ids.length) * 100}%` }}
        />
      </div>

      {questionQuery.isPending && <p className="py-16 text-center text-[var(--dim)]">备题中…</p>}
      {questionQuery.isError && (
        <p className="py-16 text-center text-[var(--red)]">这道题加载失败，点下一题跳过。</p>
      )}

      {q && (
        <QuestionBody
          q={q}
          selected={currentAnswer ? currentAnswer.chosen.split(",") : selected}
          revealed={Boolean(currentAnswer)}
          correct={currentAnswer?.correct}
          onChoose={choose}
        />
      )}

      {q && q.qtype === "multiple" && !currentAnswer && (
        <button
          onClick={() => selected.length > 0 && submit.mutate(selected.join(","))}
          disabled={selected.length === 0 || submit.isPending}
          className="mt-4 w-full rounded-xl bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)] disabled:opacity-50"
        >
          {selected.length === 0 ? "选好后点这里确认（多选）" : `确认答案（已选 ${selected.join("")}）`}
        </button>
      )}
      {submit.isError && (
        <p className="mt-3 text-sm text-[var(--red)]">提交失败，网络恢复后再点一次选项。</p>
      )}

      {q && currentAnswer && (
        <section
          className={`cel-sm mt-4 rounded-2xl p-5 ${
            currentAnswer.correct ? "bg-[var(--surface)]" : "bg-[var(--surface)]"
          }`}
        >
          <p
            className={`flex items-center gap-2 text-lg font-black ${
              currentAnswer.correct ? "text-[var(--accent)]" : "text-[var(--red)]"
            }`}
          >
            {currentAnswer.correct ? <Check size={22} /> : <X size={22} />}
            {currentAnswer.correct
              ? "答对了"
              : `答错了，正确答案是 ${q.answer.replaceAll(",", "")}`}
          </p>
          <div className="mt-3 rounded-xl bg-[var(--yellow-bg)] px-4 py-3">
            <p className="flex items-center gap-1.5 font-black text-[var(--yellow)]">
              <Lightbulb size={18} /> 解析：为什么选这个答案
            </p>
            <p className="mt-1 font-medium leading-relaxed">{q.explain}</p>
            {q.mnemonic && (
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                <span className="font-bold">记忆口诀：</span>
                {q.mnemonic}
              </p>
            )}
          </div>

        </section>
      )}

      <div className="mt-5 flex gap-3 pb-6">
        <button
          onClick={goPrev}
          disabled={index === 0}
          className="rounded-xl bg-[var(--surface)] px-5 py-3.5 font-bold disabled:opacity-40"
        >
          上一题
        </button>
        <button
          onClick={goNext}
          className="flex-1 rounded-xl bg-[var(--navy)] py-3.5 font-black text-white"
        >
          {index + 1 >= queue.ids.length ? "完成这一轮" : currentAnswer ? "下一题" : "跳过这题"}
        </button>
      </div>
    </div>
  );
}

function QuestionBody(props: {
  q: Question;
  selected: string[];
  revealed: boolean;
  correct?: boolean;
  onChoose: (letter: string) => void;
}) {
  const { q } = props;
  const answerSet = q.answer.split(",").map((s) => s.trim());
  return (
    <section className="cel-sm mt-4 rounded-2xl bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1 font-bold">
          {subjectName(q.subject)} · {qtypeName(q.qtype)}
        </span>
        <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1">{q.topic}</span>
        {q.freqTier === 1 && (
          <span className="flex items-center gap-0.5 rounded-full bg-[var(--red)] px-2.5 py-1 font-bold text-white">
            <Flame size={12} /> 高频核心
          </span>
        )}
        {q.freqTier === 2 && (
          <span className="rounded-full bg-[var(--yellow-bg)] px-2.5 py-1 font-bold text-[var(--yellow)]">
            常见考点
          </span>
        )}
      </div>
      <h2 className="mt-3 text-lg font-bold leading-relaxed">{q.question}</h2>
      {q.imageUrl && (
        <img
          src={q.imageUrl}
          alt="题目配图（交通标志或路况示意）"
          className="mt-3 max-h-64 w-full rounded-xl bg-white object-contain"
        />
      )}
      <div className="mt-4 space-y-2.5">
        {q.options.map((option, i) => {
          const letter = LETTERS[i] ?? String(i);
          const isSelected = props.selected.includes(letter);
          const isAnswer = answerSet.includes(letter);
          let cls = "border-[var(--border)] bg-[var(--surface2)]";
          if (props.revealed && isAnswer)
            cls = "border-[var(--accent)] bg-[var(--accent)]/15";
          else if (props.revealed && isSelected && !isAnswer)
            cls = "border-[var(--red)] bg-[var(--red)]/10";
          else if (isSelected) cls = "border-[var(--blue)] bg-[var(--blue)]/10";
          return (
            <button
              key={letter}
              onClick={() => props.onChoose(letter)}
              aria-label={`选项 ${letter}：${option}`}
              className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition ${cls}`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-black ${
                  props.revealed && isAnswer
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : props.revealed && isSelected
                      ? "bg-[var(--red)] text-white"
                      : isSelected
                        ? "bg-[var(--blue)] text-white"
                        : "bg-[var(--surface)]"
                }`}
              >
                {props.revealed && isAnswer ? (
                  <Check size={16} />
                ) : props.revealed && isSelected ? (
                  <X size={16} />
                ) : (
                  letter
                )}
              </span>
              <span className="flex-1 leading-relaxed">{option}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ---------------- 模拟考试 ----------------
function ExamView(props: {
  subject: number;
  ids: string[];
  onExit: () => void;
  onReview: (ids: string[]) => void;
  onRetry: () => void;
  onTopicPractice: (topic: string) => void;
}) {
  const rules = examRules(props.subject);
  const totalMinutes = rules.minutes;
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [locked, setLocked] = useState<Record<string, { chosen: string; correct: boolean }>>({});
  const [secondsLeft, setSecondsLeft] = useState(totalMinutes * 60);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const [showFailModal, setShowFailModal] = useState(false);
  const [failWarned, setFailWarned] = useState(false);
  const startedAt = useRef(Date.now());
  const submittedRef = useRef(false);
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryClient = useQueryClient();

  const currentId = props.ids[index] ?? "";
  const questionQuery = useQuery({
    queryKey: ["question", currentId],
    queryFn: () => api.getQuestion({ id: currentId }),
    enabled: Boolean(currentId),
  });
  const q = questionQuery.data?.question ?? null;
  const currentLocked = locked[currentId];

  // 预取下一题
  useEffect(() => {
    const nextId = props.ids[index + 1];
    if (nextId) {
      void queryClient.prefetchQuery({
        queryKey: ["question", nextId],
        queryFn: () => api.getQuestion({ id: nextId }),
      });
    }
  }, [index, props.ids, queryClient]);

  const stats = examLiveStats(
    props.subject,
    props.ids.filter((id) => locked[id]).map((id) => locked[id]!.correct),
  );
  const unanswered = props.ids.length - stats.answered;

  const submitExam = useMutation({
    mutationFn: (snapshot: {
      durationSec: number;
      answers: Array<{ questionId: string; chosen: string }>;
    }) =>
      api.submitExam({
        subject: props.subject,
        durationSec: snapshot.durationSec,
        answers: snapshot.answers,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["home"] }),
    onError: () => {
      submittedRef.current = false;
    },
  });

  const doSubmit = () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    setShowFailModal(false);
    submitExam.mutate({
      durationSec: Math.min(
        totalMinutes * 60,
        Math.round((Date.now() - startedAt.current) / 1000),
      ),
      answers: props.ids.map((id) => ({
        questionId: id,
        chosen: lockedRef.current[id]?.chosen ?? "",
      })),
    });
  };
  const doSubmitRef = useRef(doSubmit);
  doSubmitRef.current = doSubmit;

  // 倒计时，超时自动交卷
  useEffect(() => {
    if (submitExam.data) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(timer);
          doSubmitRef.current();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [submitExam.data]);

  useEffect(
    () => () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
    },
    [],
  );

  const lockAnswer = (chosenLetters: string[]) => {
    if (!q || currentLocked) return;
    const chosen = [...chosenLetters].sort().join(",");
    const correct = chosen === q.answer.split(",").map((x) => x.trim()).sort().join(",");
    const nextLocked = { ...locked, [currentId]: { chosen, correct } };
    setLocked(nextLocked);
    setSelected((prev) => ({ ...prev, [currentId]: chosenLetters }));
    const nextStats = examLiveStats(
      props.subject,
      props.ids.filter((id) => nextLocked[id]).map((id) => nextLocked[id]!.correct),
    );
    if (nextStats.impossibleToPass && !failWarned) {
      // 首次越过合格线：弹窗让用户选继续考完还是提前交卷，只弹这一次
      setFailWarned(true);
      setShowFailModal(true);
      return;
    }
    if (correct && index + 1 < props.ids.length) {
      // 答对短暂停留看反馈后自动下一题；答错停留看解析，手动下一题
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      advanceTimer.current = setTimeout(() => {
        setIndex((i) => Math.min(i + 1, props.ids.length - 1));
        window.scrollTo({ top: 0 });
      }, 900);
    }
  };

  const choose = (letter: string) => {
    if (!q || currentLocked || showFailModal) return;
    if (q.qtype === "multiple") {
      setSelected((prev) => {
        const cur = prev[currentId] ?? [];
        const next = cur.includes(letter)
          ? cur.filter((l) => l !== letter)
          : [...cur, letter].sort();
        return { ...prev, [currentId]: next };
      });
    } else {
      lockAnswer([letter]);
    }
  };

  const goTo = (i: number) => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    setIndex(Math.max(0, Math.min(i, props.ids.length - 1)));
    setShowCard(false);
    window.scrollTo({ top: 0 });
  };

  const requestSubmit = () => {
    if (unanswered > 0 && !confirmSubmit) {
      setConfirmSubmit(true);
      return;
    }
    doSubmit();
  };

  if (submitExam.data) {
    return (
      <ExamResultView
        subject={props.subject}
        result={submitExam.data}
        onExit={props.onExit}
        onReview={props.onReview}
        onRetry={props.onRetry}
        onTopicPractice={props.onTopicPractice}
      />
    );
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="pt-4">
      <div className="flex items-center gap-3">
        <button
          onClick={props.onExit}
          aria-label="退出模拟考试"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)]"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <p className="font-black">
            {subjectName(props.subject)}模拟考试
            {stats.impossibleToPass && (
              <span className="ml-2 rounded-full bg-[var(--red)] px-2 py-0.5 text-xs font-bold text-white">
                已低于合格线
              </span>
            )}
          </p>
          <p className="text-xs text-[var(--dim)]">
            {rules.total} 题 · {totalMinutes} 分钟 · 每题 {rules.perQuestion} 分 · 满分{" "}
            {rules.fullScore} · {rules.passScore} 分合格
          </p>
        </div>
        <span
          className={`tnum flex items-center gap-1 rounded-full px-3 py-1.5 font-black ${
            secondsLeft < 300 ? "bg-[var(--red)] text-white" : "bg-[var(--surface)]"
          }`}
        >
          <Timer size={16} /> {mm}:{ss}
        </span>
      </div>

      {/* 实时扣分统计 */}
      <section
        aria-label="实时成绩"
        className="cel-sm mt-3 grid grid-cols-4 gap-2 rounded-2xl bg-[var(--navy)] p-3 text-center text-white"
      >
        <div>
          <p className="tnum text-xl font-black">
            {stats.answered}
            <span className="text-sm font-bold text-[#8fa6bd]">/{props.ids.length}</span>
          </p>
          <p className="text-xs text-[#8fa6bd]">已答题数</p>
        </div>
        <div>
          <p className={`tnum text-xl font-black ${stats.wrong > 0 ? "text-[#ff8a8a]" : ""}`}>
            {stats.wrong} 道
          </p>
          <p className="text-xs text-[#8fa6bd]">已答错</p>
        </div>
        <div>
          <p className={`tnum text-xl font-black ${stats.deducted > 0 ? "text-[#ff8a8a]" : ""}`}>
            -{stats.deducted} 分
          </p>
          <p className="text-xs text-[#8fa6bd]">已扣分</p>
        </div>
        <div>
          <p
            className={`tnum text-xl font-black ${
              stats.impossibleToPass ? "text-[#ff8a8a]" : "text-[var(--accent)]"
            }`}
          >
            {stats.currentScore} 分
          </p>
          <p className="text-xs text-[#8fa6bd]">当前得分</p>
        </div>
      </section>

      <button
        onClick={() => setShowCard(!showCard)}
        className="mt-3 w-full rounded-xl bg-[var(--surface)] py-2.5 text-sm font-bold"
      >
        {showCard ? "收起答题卡" : `答题卡（未答 ${unanswered} 题）`}
      </button>
      {showCard && (
        <div className="mt-2 grid grid-cols-8 gap-1.5 rounded-2xl bg-[var(--surface)] p-3 sm:grid-cols-10">
          {props.ids.map((id, i) => {
            const state = locked[id];
            return (
              <button
                key={id}
                aria-label={`跳到第 ${i + 1} 题${state ? (state.correct ? "（答对）" : "（答错）") : "（未答）"}`}
                onClick={() => goTo(i)}
                className={`tnum rounded-lg py-2 text-sm font-bold ${
                  i === index
                    ? "bg-[var(--blue)] text-white"
                    : state?.correct
                      ? "bg-[var(--accent)]/25"
                      : state
                        ? "bg-[var(--red)]/25 text-[var(--red)]"
                        : "bg-[var(--surface2)] text-[var(--dim)]"
                }`}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      )}

      <p className="tnum mt-4 text-sm text-[var(--dim)]">
        第 {index + 1} / {props.ids.length} 题 · 本题 {rules.perQuestion} 分
        {q?.qtype === "multiple" ? " · 多选题，选完点确认" : ""}
        {currentLocked ? " · 已作答，不能更改" : ""}
      </p>
      {questionQuery.isPending && <p className="py-16 text-center text-[var(--dim)]">备题中…</p>}
      {q && (
        <QuestionBody
          q={q}
          selected={
            currentLocked ? currentLocked.chosen.split(",") : (selected[currentId] ?? [])
          }
          revealed={Boolean(currentLocked)}
          correct={currentLocked?.correct}
          onChoose={choose}
        />
      )}

      {q && q.qtype === "multiple" && !currentLocked && (
        <button
          onClick={() => lockAnswer(selected[currentId] ?? [])}
          disabled={(selected[currentId] ?? []).length === 0}
          className="mt-4 w-full rounded-xl bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)] disabled:opacity-50"
        >
          {(selected[currentId] ?? []).length === 0
            ? "选好后点这里确认（多选）"
            : `确认答案（已选 ${(selected[currentId] ?? []).join("")}）`}
        </button>
      )}

      {q && currentLocked && (
        <section className="cel-sm mt-4 rounded-2xl bg-[var(--surface)] p-5">
          <p
            className={`flex items-center gap-2 text-lg font-black ${
              currentLocked.correct ? "text-[var(--accent)]" : "text-[var(--red)]"
            }`}
          >
            {currentLocked.correct ? <Check size={22} /> : <X size={22} />}
            {currentLocked.correct
              ? `答对了，得 ${rules.perQuestion} 分`
              : `答错了，扣 ${rules.perQuestion} 分，正确答案是 ${q.answer.replaceAll(",", "")}`}
          </p>
          <div className="mt-3 rounded-xl bg-[var(--yellow-bg)] px-4 py-3">
            <p className="flex items-center gap-1.5 font-black text-[var(--yellow)]">
              <Lightbulb size={18} /> 解析：为什么选这个答案
            </p>
            <p className="mt-1 font-medium leading-relaxed">{q.explain}</p>
            {q.mnemonic && (
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                <span className="font-bold">记忆口诀：</span>
                {q.mnemonic}
              </p>
            )}
          </div>
        </section>
      )}

      <div className="mt-5 flex gap-3">
        <button
          onClick={() => goTo(index - 1)}
          disabled={index === 0}
          className="rounded-xl bg-[var(--surface)] px-5 py-3.5 font-bold disabled:opacity-40"
        >
          上一题
        </button>
        {index + 1 < props.ids.length ? (
          <button
            onClick={() => goTo(index + 1)}
            className="flex-1 rounded-xl bg-[var(--navy)] py-3.5 font-black text-white"
          >
            {currentLocked ? "下一题" : "跳过这题"}
          </button>
        ) : (
          <button
            onClick={requestSubmit}
            disabled={submitExam.isPending}
            className={`flex-1 rounded-xl py-3.5 font-black disabled:opacity-60 ${
              confirmSubmit
                ? "bg-[var(--red)] text-white"
                : "bg-[var(--accent)] text-[var(--on-accent)]"
            }`}
          >
            {submitExam.isPending
              ? "交卷中…"
              : confirmSubmit
                ? `确认交卷（未答 ${unanswered} 题，未答按答错扣分）`
                : "交卷看评价"}
          </button>
        )}
      </div>
      {index + 1 < props.ids.length && (
        <button
          onClick={requestSubmit}
          disabled={submitExam.isPending}
          className="mt-3 w-full py-2 text-sm font-bold text-[var(--dim)] disabled:opacity-60"
        >
          {confirmSubmit
            ? `确认提前交卷（未答 ${unanswered} 题，未答按答错扣分）`
            : "提前交卷看评价"}
        </button>
      )}
      {submitExam.isError && (
        <p className="mt-2 text-center text-sm text-[var(--red)]">
          交卷失败，答案还在，点交卷重试。
        </p>
      )}

      {/* 不合格提示：首次越过合格线时弹一次 */}
      {showFailModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
          role="dialog"
          aria-modal="true"
          aria-label="不合格提示"
        >
          <div className="cel-sm w-full max-w-sm rounded-2xl bg-[var(--surface)] p-6 text-center">
            <p className="text-xl font-black text-[var(--red)]">已达不到合格线了</p>
            <p className="tnum mt-3 leading-relaxed">
              已扣 {stats.deducted} 分，错了 {stats.wrong} 道，即使后面全对也达不到{" "}
              {rules.passScore} 分合格线。
            </p>
            <p className="mt-2 text-sm text-[var(--dim)]">
              别气馁，考完能看到完整评价和薄弱知识点；也可以提前交卷，复盘完再战。
            </p>
            <div className="mt-5 flex flex-col gap-3">
              <button
                onClick={() => setShowFailModal(false)}
                className="rounded-xl bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)]"
              >
                继续考完
              </button>
              <button
                onClick={doSubmit}
                disabled={submitExam.isPending}
                className="rounded-xl bg-[var(--navy)] py-3.5 font-black text-white disabled:opacity-60"
              >
                提前交卷看评价
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- 考试评价页 ----------------
function ExamResultView(props: {
  subject: number;
  result: ExamResult;
  onExit: () => void;
  onReview: (ids: string[]) => void;
  onRetry: () => void;
  onTopicPractice: (topic: string) => void;
}) {
  const r = props.result;
  const rules = examRules(props.subject);
  const grade = examGrade(props.subject, r.score);
  const weakTopics = r.byTopic.filter((t) => t.wrong > 0).slice(0, 5);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="pt-8">
      <div className="cel rounded-2xl bg-[var(--navy)] p-6 text-center text-white">
        <p className="text-sm text-[#8fa6bd]">
          {subjectName(props.subject)}模拟考试 · {rules.total} 题 · 每题 {rules.perQuestion} 分
        </p>
        <p className="tnum mt-2 text-6xl font-black">
          {r.score}
          <span className="text-2xl font-bold text-[#8fa6bd]"> / {rules.fullScore} 分</span>
        </p>
        <p
          className={`mt-2 text-lg font-black ${r.passed ? "text-[var(--accent)]" : "text-[#ff8a8a]"}`}
        >
          {r.passed ? "✓ 合格" : "✗ 不合格"} · {grade.title}
        </p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#b9cbdd]">
          {grade.message}
        </p>
        <div className="tnum mt-4 grid grid-cols-4 gap-2 text-center">
          <div className="rounded-xl bg-white/10 px-1 py-2.5">
            <p className="text-lg font-black">{r.correct} 道</p>
            <p className="text-xs text-[#8fa6bd]">答对</p>
          </div>
          <div className="rounded-xl bg-white/10 px-1 py-2.5">
            <p className="text-lg font-black">{r.wrong} 道</p>
            <p className="text-xs text-[#8fa6bd]">答错</p>
          </div>
          <div className="rounded-xl bg-white/10 px-1 py-2.5">
            <p className="text-lg font-black">-{r.deducted} 分</p>
            <p className="text-xs text-[#8fa6bd]">共扣分</p>
          </div>
          <div className="rounded-xl bg-white/10 px-1 py-2.5">
            <p className="text-lg font-black">{formatDuration(r.durationSec)}</p>
            <p className="text-xs text-[#8fa6bd]">用时</p>
          </div>
        </div>
        <div className="road-line mt-5" aria-hidden />
      </div>

      {/* 不足分析 */}
      <section className="cel-sm mt-4 rounded-2xl bg-[var(--surface)] p-5">
        <h2 className="flex items-center gap-2 font-black">
          <Crosshair size={20} className="text-[var(--red)]" />
          不足分析：本场薄弱知识点
        </h2>
        {weakTopics.length === 0 ? (
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            本场没有错题，各个知识点都掌握得很好，继续保持这个状态！
          </p>
        ) : (
          <>
            <ul className="mt-3 space-y-3">
              {weakTopics.map((t) => (
                <li key={t.topic}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold">{t.topic}</span>
                    <span className="tnum text-sm text-[var(--dim)]">
                      错 {t.wrong}/{t.total} 道 · 正确率 {t.accuracy}% · 扣 {t.deducted} 分
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${t.accuracy}%`,
                        background:
                          t.accuracy >= 90
                            ? "var(--accent)"
                            : t.accuracy >= 70
                              ? "var(--yellow)"
                              : "var(--red)",
                      }}
                    />
                  </div>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    建议：先刷高频核心里的「{t.topic}」，再去错题本把这类错题攻克到连对两次。
                    <button
                      onClick={() => props.onTopicPractice(t.topic)}
                      className="ml-1 font-bold text-[var(--blue)] underline"
                    >
                      专项刷这类题
                    </button>
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              复习顺序建议：先复盘下面 {r.wrong} 道本场错题，再专项补最弱的知识点，最后再考一套验证。
            </p>
          </>
        )}
      </section>

      {/* 本场错题清单 */}
      {r.wrongDetails.length > 0 && (
        <section className="cel-sm mt-4 rounded-2xl bg-[var(--surface)] p-5">
          <h2 className="flex items-center gap-2 font-black">
            <BookX size={20} className="text-[var(--red)]" />
            本场错题（{r.wrongDetails.length} 道）
          </h2>
          <ul className="mt-3 space-y-3">
            {r.wrongDetails.map((w, i) => {
              const expanded = expandedId === w.id;
              const answerSet = w.answer.split(",").map((x) => x.trim());
              const chosenSet = w.chosen ? w.chosen.split(",").map((x) => x.trim()) : [];
              return (
                <li key={w.id} className="rounded-xl bg-[var(--surface2)] p-4">
                  <button
                    onClick={() => setExpandedId(expanded ? null : w.id)}
                    aria-expanded={expanded}
                    className="w-full text-left"
                  >
                    <span className="flex items-start gap-2">
                      <span className="tnum shrink-0 font-black text-[var(--red)]">{i + 1}.</span>
                      <span className="min-w-0 flex-1 leading-relaxed">{w.question}</span>
                      <ChevronRight
                        size={18}
                        className={`mt-0.5 shrink-0 text-[var(--dim)] transition ${expanded ? "rotate-90" : ""}`}
                      />
                    </span>
                    <span className="tnum mt-1 block pl-6 text-sm text-[var(--dim)]">
                      {w.topic} · {qtypeName(w.qtype)} · 你选{" "}
                      {chosenSet.length ? chosenSet.join("") : "未答"} · 正确{" "}
                      {answerSet.join("")} · 扣 {r.perQuestion} 分
                    </span>
                  </button>
                  {expanded && (
                    <div className="mt-3 pl-6">
                      {w.imageUrl && (
                        <img
                          src={w.imageUrl}
                          alt="题目配图（交通标志或路况示意）"
                          className="mb-3 max-h-56 w-full rounded-xl bg-white object-contain"
                        />
                      )}
                      <ul className="space-y-1.5">
                        {w.options.map((option, oi) => {
                          const letter = LETTERS[oi] ?? String(oi);
                          const isAnswer = answerSet.includes(letter);
                          const isChosen = chosenSet.includes(letter);
                          return (
                            <li
                              key={letter}
                              className={`rounded-lg px-3 py-2 text-sm leading-relaxed ${
                                isAnswer
                                  ? "bg-[var(--accent)]/15 font-bold"
                                  : isChosen
                                    ? "bg-[var(--red)]/10"
                                    : ""
                              }`}
                            >
                              {letter}. {option}
                              {isAnswer ? " ✓ 正确答案" : isChosen ? " ✗ 你选的" : ""}
                            </li>
                          );
                        })}
                      </ul>
                      <div className="mt-3 rounded-xl bg-[var(--yellow-bg)] px-4 py-3">
                        <p className="flex items-center gap-1.5 font-black text-[var(--yellow)]">
                          <Lightbulb size={18} /> 解析
                        </p>
                        <p className="mt-1 text-sm font-medium leading-relaxed">{w.explain}</p>
                        {w.mnemonic && (
                          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                            <span className="font-bold">记忆口诀：</span>
                            {w.mnemonic}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 操作按钮 */}
      <div className="mt-5 flex flex-col gap-3 pb-6">
        {!r.passed ? (
          <>
            <button
              onClick={props.onRetry}
              className="flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-4 text-lg font-black text-[var(--on-accent)]"
            >
              <RotateCcw size={20} /> 再考一套
            </button>
            {r.wrongIds.length > 0 && (
              <button
                onClick={() => props.onReview(r.wrongIds)}
                className="rounded-xl bg-[var(--navy)] py-4 text-lg font-black text-white"
              >
                复习本场 {r.wrongIds.length} 道错题
              </button>
            )}
          </>
        ) : (
          <>
            {r.wrongIds.length > 0 && (
              <button
                onClick={() => props.onReview(r.wrongIds)}
                className="rounded-xl bg-[var(--accent)] py-4 text-lg font-black text-[var(--on-accent)]"
              >
                复习本场 {r.wrongIds.length} 道错题
              </button>
            )}
            <button
              onClick={props.onRetry}
              className="flex items-center justify-center gap-2 rounded-xl bg-[var(--surface)] py-3.5 font-bold"
            >
              <RotateCcw size={18} /> 再考一套
            </button>
          </>
        )}
        <button onClick={props.onExit} className="py-2 font-bold text-[var(--dim)]">
          回首页
        </button>
      </div>
    </div>
  );
}

// ---------------- 错题本 ----------------
function WrongBookView(props: {
  subject: number;
  onExit: () => void;
  onOpenQueue: (ids: string[], label: string, startIndex?: number) => void;
}) {
  const queryClient = useQueryClient();
  const [filterSubject, setFilterSubject] = useState<number | undefined>(props.subject);
  const [includeMastered, setIncludeMastered] = useState(false);
  const [topicFilter, setTopicFilter] = useState<string | undefined>(undefined);

  const wrong = useQuery({
    queryKey: ["wrongbook", filterSubject, topicFilter, includeMastered],
    queryFn: () =>
      api.getWrongBook({
        subject: filterSubject,
        topic: topicFilter,
        includeMastered,
      }),
  });

  const setMastered = useMutation({
    mutationFn: (args: { questionId: string; action: "master" | "remove" | "reopen" }) =>
      api.setWrongMastered(args),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wrongbook"] });
      queryClient.invalidateQueries({ queryKey: ["home"] });
    },
  });

  const data = wrong.data;
  const openItems = useMemo(
    () => (data?.items ?? []).filter((i) => !i.mastered),
    [data],
  );

  return (
    <div className="pt-4">
      <div className="flex items-center gap-3">
        <button
          onClick={props.onExit}
          aria-label="返回首页"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)]"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex items-center gap-2 text-xl font-black">
          <NotebookPen size={22} className="text-[var(--red)]" /> 错题本
        </h1>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {[
          { label: "全部", value: undefined },
          { label: "科目一", value: 1 },
          { label: "科目四", value: 4 },
        ].map((opt) => (
          <button
            key={opt.label}
            onClick={() => setFilterSubject(opt.value)}
            className={`rounded-full px-4 py-2 font-bold ${
              filterSubject === opt.value
                ? "bg-[var(--navy)] text-white"
                : "bg-[var(--surface)]"
            }`}
          >
            {opt.label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            aria-label="显示已掌握的错题"
            checked={includeMastered}
            onChange={(e) => setIncludeMastered(e.target.checked)}
            className="h-4 w-4"
          />
          显示已掌握
        </label>
      </div>

      {wrong.isPending && <p className="py-16 text-center text-[var(--dim)]">整理错题中…</p>}
      {wrong.isError && (
        <p className="py-16 text-center text-[var(--red)]">错题本加载失败，稍后重试。</p>
      )}

      {data && (
        <>
          <section className="cel mt-4 rounded-2xl bg-[var(--navy)] p-5 text-white">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm text-[#8fa6bd]">待攻克错题</p>
                <p className="tnum text-5xl font-black">
                  {data.totalOpen}
                  <span className="text-lg font-bold text-[#8fa6bd]"> 道</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm text-[#8fa6bd]">已攻克</p>
                <p className="tnum text-3xl font-black text-[var(--accent)]">
                  {data.totalMastered}
                </p>
              </div>
            </div>
            <p className="mt-2 text-sm text-[#b9cbdd]">
              重练时连续答对 2 次，错题自动移出待攻克。先攻下面分析里最薄弱的知识点。
            </p>
            {openItems.length > 0 && (
              <button
                onClick={() =>
                  props.onOpenQueue(
                    openItems.map((i) => i.questionId),
                    "错题重练",
                  )
                }
                className="mt-4 w-full rounded-xl bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)]"
              >
                开始重练全部 {openItems.length} 道错题
              </button>
            )}
            <div className="road-line mt-4" aria-hidden />
          </section>

          {/* 知识点归纳分析 */}
          <section className="mt-5">
            <h2 className="text-lg font-black">知识点归纳：哪里最不清楚</h2>
            {data.analysis.length === 0 ? (
              <p className="cel-sm mt-3 rounded-2xl bg-[var(--surface)] p-5 text-sm leading-relaxed text-[var(--dim)]">
                还没有答题记录。先去刷一轮高频题，这里会按知识点统计你的正确率和错题数，
                告诉你哪类题最需要加深理解，并附上对应的记忆口诀。
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {data.analysis.map((t, rank) => (
                  <article key={t.topic} className="cel-sm rounded-2xl bg-[var(--surface)] p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-black">
                        {rank < 3 && t.wrongItems > 0 && (
                          <span className="mr-1.5 rounded bg-[var(--red)] px-1.5 py-0.5 text-xs font-bold text-white">
                            优先攻克
                          </span>
                        )}
                        {t.topic}
                      </h3>
                      <span className="tnum shrink-0 text-sm text-[var(--dim)]">
                        正确率 {t.accuracy}% · 答 {t.attempts} 题 · 错题 {t.wrongItems} 道
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${t.accuracy}%`,
                          background:
                            t.accuracy >= 90
                              ? "var(--accent)"
                              : t.accuracy >= 75
                                ? "var(--yellow)"
                                : "var(--red)",
                        }}
                      />
                    </div>
                    <p className="mt-2.5 flex items-start gap-1.5 text-sm font-medium">
                      <Lightbulb size={16} className="mt-0.5 shrink-0 text-[var(--yellow)]" />
                      {t.mnemonic}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{t.tip}</p>
                    <div className="mt-3 flex gap-2">
                      {t.wrongItems > 0 && (
                        <button
                          onClick={() => {
                            const ids = (data.items ?? [])
                              .filter((i) => i.topic === t.topic && !i.mastered)
                              .map((i) => i.questionId);
                            if (ids.length > 0)
                              props.onOpenQueue(ids, `错题重练 · ${t.topic}`);
                            else setTopicFilter(t.topic);
                          }}
                          className="rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-bold text-white"
                        >
                          重练这类错题
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setTopicFilter(topicFilter === t.topic ? undefined : t.topic)
                        }
                        className="rounded-lg bg-[var(--surface2)] px-4 py-2 text-sm font-bold"
                      >
                        {topicFilter === t.topic ? "看全部错题" : "只看这类错题"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 错题列表 */}
          <section className="mt-6">
            <h2 className="text-lg font-black">
              错题列表{topicFilter ? ` · ${topicFilter}` : ""}
              <span className="tnum ml-2 text-sm font-normal text-[var(--dim)]">
                {data.items.length} 道
              </span>
            </h2>
            {data.items.length === 0 ? (
              <p className="cel-sm mt-3 rounded-2xl bg-[var(--surface)] p-5 text-sm text-[var(--dim)]">
                这里空空的——要么还没开始刷，要么错题都攻克了。保持这个状态！
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {data.items.map((item, i) => (
                  <li key={item.questionId} className="cel-sm rounded-2xl bg-[var(--surface)] p-4">
                    <button
                      onClick={() =>
                        props.onOpenQueue(
                          data.items.map((x) => x.questionId),
                          "错题复盘",
                          i,
                        )
                      }
                      className="w-full text-left"
                    >
                      <span className="flex flex-wrap gap-1.5 text-xs">
                        <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5 font-bold">
                          {subjectName(item.subject)} · {qtypeName(item.qtype)}
                        </span>
                        <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5">
                          {item.topic}
                        </span>
                        <span className="rounded-full bg-[var(--red)]/15 px-2 py-0.5 font-bold text-[var(--red)]">
                          错过 {item.wrongCount} 次
                        </span>
                        {item.mastered && (
                          <span className="rounded-full bg-[var(--accent)]/20 px-2 py-0.5 font-bold text-[var(--accent)]">
                            已掌握
                          </span>
                        )}
                        {!item.mastered && item.streak > 0 && (
                          <span className="rounded-full bg-[var(--yellow-bg)] px-2 py-0.5 font-bold text-[var(--yellow)]">
                            已连对 {item.streak} 次，再对 1 次攻克
                          </span>
                        )}
                      </span>
                      <span className="mt-2 block leading-relaxed">{item.question}</span>
                    </button>
                    <div className="mt-2.5 flex gap-4 text-sm font-bold">
                      {item.mastered ? (
                        <button
                          onClick={() =>
                            setMastered.mutate({ questionId: item.questionId, action: "reopen" })
                          }
                          className="text-[var(--blue)]"
                        >
                          重新加入待攻克
                        </button>
                      ) : (
                        <button
                          onClick={() =>
                            setMastered.mutate({ questionId: item.questionId, action: "master" })
                          }
                          className="text-[var(--accent)]"
                        >
                          我已掌握
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setMastered.mutate({ questionId: item.questionId, action: "remove" })
                        }
                        className="text-[var(--dim)]"
                      >
                        移出错题本
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
