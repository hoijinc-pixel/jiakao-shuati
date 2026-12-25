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
import { api, type Home, type Question } from "./api";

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
            subject={subject}
            ids={examIds}
            onExit={() => setView("home")}
            onReview={(ids) => openQueue(ids, "模拟考试错题复盘")}
            onRetry={() => startQueue.mutate({ mode: "exam", label: "模拟考试" })}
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
              desc={subject === 1 ? "100 题 · 45 分钟 · 90 分合格" : "50 题 · 30 分钟 · 90 分合格"}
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
                <p className="text-sm font-bold">最近模拟</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {home.recentExams.map((e, i) => (
                    <span
                      key={i}
                      className="tnum rounded-full bg-[var(--surface2)] px-3 py-1 text-sm"
                    >
                      {subjectName(e.subject)} {e.score} 分{e.score >= 90 ? " ✓" : ""}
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
              <Lightbulb size={18} /> 通俗解析 · 记忆口诀
            </p>
            <p className="mt-1 font-medium leading-relaxed">{q.mnemonic}</p>
            {q.topicTip && (
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{q.topicTip}</p>
            )}
          </div>
          {q.explain && (
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              <span className="font-bold">题库要点：</span>
              {q.explain}
            </p>
          )}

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
}) {
  const totalMinutes = props.subject === 1 ? 45 : 30; // 科一100题45分钟；科四50题30分钟
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [secondsLeft, setSecondsLeft] = useState(totalMinutes * 60);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const startedAt = useRef(Date.now());
  const submittedRef = useRef(false);

  const currentId = props.ids[index] ?? "";
  const questionQuery = useQuery({
    queryKey: ["question", currentId],
    queryFn: () => api.getQuestion({ id: currentId }),
    enabled: Boolean(currentId),
  });
  const q = questionQuery.data?.question ?? null;

  const submitExam = useMutation({
    mutationFn: () =>
      api.submitExam({
        subject: props.subject,
        durationSec: Math.round((Date.now() - startedAt.current) / 1000),
        answers: props.ids.map((id) => ({
          questionId: id,
          chosen: (answers[id] ?? []).join(","),
        })),
      }),
  });

  const doSubmit = () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    submitExam.mutate();
  };

  useEffect(() => {
    if (submitExam.data) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(timer);
          doSubmit();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitExam.data]);

  const answeredCount = props.ids.filter((id) => (answers[id] ?? []).length > 0).length;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  const choose = (letter: string) => {
    if (!q) return;
    setAnswers((prev) => {
      const cur = prev[currentId] ?? [];
      const next =
        q.qtype === "multiple"
          ? cur.includes(letter)
            ? cur.filter((l) => l !== letter)
            : [...cur, letter].sort()
          : [letter];
      return { ...prev, [currentId]: next };
    });
    if (q.qtype !== "multiple" && index + 1 < props.ids.length) {
      setTimeout(() => setIndex(index + 1), 250);
    }
  };

  if (submitExam.data) {
    const r = submitExam.data;
    return (
      <div className="pt-8">
        <div className="cel rounded-2xl bg-[var(--navy)] p-6 text-center text-white">
          <p className="text-sm text-[#8fa6bd]">
            {subjectName(props.subject)}模拟考试{totalMinutes}分钟卷
          </p>
          <p className="tnum mt-2 text-6xl font-black">
            {r.score}
            <span className="text-2xl font-bold text-[#8fa6bd]"> 分</span>
          </p>
          <p className={`mt-2 text-lg font-black ${r.passed ? "text-[var(--accent)]" : "text-[#ff8a8a]"}`}>
            {r.passed ? "合格！这个状态去考场稳了" : "还没到 90 分，错题复盘完再战"}
          </p>
          <p className="tnum mt-1 text-sm text-[#b9cbdd]">
            答对 {r.correct} / {r.total} 题
          </p>
          <div className="road-line mt-5" aria-hidden />
        </div>

        <section className="cel-sm mt-4 rounded-2xl bg-[var(--surface)] p-5">
          <h2 className="font-black">按知识点看丢分</h2>
          <ul className="mt-3 space-y-2.5">
            {r.byTopic.map((t) => (
              <li key={t.topic} className="flex items-center gap-3">
                <span className="w-32 shrink-0 truncate text-sm font-medium">{t.topic}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface2)]">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${t.total ? ((t.total - t.wrong) / t.total) * 100 : 100}%`,
                      background: t.wrong === 0 ? "var(--accent)" : "var(--red)",
                    }}
                  />
                </span>
                <span className="tnum w-16 shrink-0 text-right text-sm text-[var(--dim)]">
                  错 {t.wrong}/{t.total}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-5 flex flex-col gap-3">
          {r.wrongIds.length > 0 && (
            <button
              onClick={() => props.onReview(r.wrongIds)}
              className="rounded-xl bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)]"
            >
              复盘这 {r.wrongIds.length} 道错题（带解析口诀）
            </button>
          )}
          <button
            onClick={props.onRetry}
            className="flex items-center justify-center gap-2 rounded-xl bg-[var(--surface)] py-3.5 font-bold"
          >
            <RotateCcw size={18} /> 再考一套
          </button>
          <button onClick={props.onExit} className="py-2 font-bold text-[var(--dim)]">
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
          aria-label="退出模拟考试"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)]"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <p className="font-black">
            {subjectName(props.subject)}模拟考试
            <span className="tnum ml-2 text-sm font-normal text-[var(--dim)]">
              已答 {answeredCount}/{props.ids.length}
            </span>
          </p>
        </div>
        <span
          className={`tnum flex items-center gap-1 rounded-full px-3 py-1.5 font-black ${
            secondsLeft < 300
              ? "bg-[var(--red)] text-white"
              : "bg-[var(--surface)]"
          }`}
        >
          <Timer size={16} /> {mm}:{ss}
        </span>
      </div>

      <button
        onClick={() => setShowCard(!showCard)}
        className="mt-3 w-full rounded-xl bg-[var(--surface)] py-2.5 text-sm font-bold"
      >
        {showCard ? "收起答题卡" : `答题卡（未答 ${props.ids.length - answeredCount} 题）`}
      </button>
      {showCard && (
        <div className="mt-2 grid grid-cols-8 gap-1.5 rounded-2xl bg-[var(--surface)] p-3 sm:grid-cols-10">
          {props.ids.map((id, i) => {
            const done = (answers[id] ?? []).length > 0;
            return (
              <button
                key={id}
                aria-label={`跳到第 ${i + 1} 题${done ? "（已答）" : "（未答）"}`}
                onClick={() => {
                  setIndex(i);
                  setShowCard(false);
                }}
                className={`tnum rounded-lg py-2 text-sm font-bold ${
                  i === index
                    ? "bg-[var(--blue)] text-white"
                    : done
                      ? "bg-[var(--accent)]/25"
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
        第 {index + 1} / {props.ids.length} 题
        {q?.qtype === "multiple" ? " · 多选题，选完点下一题" : ""}
      </p>
      {questionQuery.isPending && <p className="py-16 text-center text-[var(--dim)]">备题中…</p>}
      {q && (
        <QuestionBody
          q={q}
          selected={answers[currentId] ?? []}
          revealed={false}
          onChoose={choose}
        />
      )}

      <div className="mt-5 flex gap-3">
        <button
          onClick={() => setIndex(Math.max(0, index - 1))}
          disabled={index === 0}
          className="rounded-xl bg-[var(--surface)] px-5 py-3.5 font-bold disabled:opacity-40"
        >
          上一题
        </button>
        {index + 1 < props.ids.length ? (
          <button
            onClick={() => setIndex(index + 1)}
            className="flex-1 rounded-xl bg-[var(--navy)] py-3.5 font-black text-white"
          >
            下一题
          </button>
        ) : confirmSubmit ? (
          <button
            onClick={doSubmit}
            disabled={submitExam.isPending}
            className="flex-1 rounded-xl bg-[var(--red)] py-3.5 font-black text-white disabled:opacity-60"
          >
            {submitExam.isPending
              ? "交卷中…"
              : `确认交卷（未答 ${props.ids.length - answeredCount} 题）`}
          </button>
        ) : (
          <button
            onClick={() => setConfirmSubmit(true)}
            className="flex-1 rounded-xl bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)]"
          >
            交卷
          </button>
        )}
      </div>
      {index + 1 < props.ids.length && (
        <button
          onClick={() => (confirmSubmit ? doSubmit() : setConfirmSubmit(true))}
          className="mt-3 w-full py-2 text-sm font-bold text-[var(--dim)]"
        >
          {confirmSubmit
            ? `确认提前交卷（未答 ${props.ids.length - answeredCount} 题）`
            : "提前交卷"}
        </button>
      )}
      {submitExam.isError && (
        <p className="mt-2 text-center text-sm text-[var(--red)]">
          交卷失败，答案还在，点交卷重试。
        </p>
      )}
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
