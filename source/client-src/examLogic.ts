// 模拟考试计分规则（正规考试口径）：
// 科目一 100 题 / 45 分钟 / 每题 1 分 / 满分 100 分 / 90 分合格；
// 科目四 50 题 / 30 分钟 / 每题 2 分 / 满分 100 分 / 90 分合格。
// 答错扣对应分值；已扣分超过 10 分，即使后面全对也达不到 90 分合格线，
// 触发不合格提示。
export function examRules(subject: number) {
  return subject === 1
    ? { total: 100, minutes: 45, perQuestion: 1, fullScore: 100, passScore: 90 }
    : { total: 50, minutes: 30, perQuestion: 2, fullScore: 100, passScore: 90 };
}

export interface ExamLiveStats {
  answered: number;
  correct: number;
  wrong: number;
  deducted: number;
  currentScore: number;
  /** 已扣分超过可扣上限，即使后面全对也达不到合格线 */
  impossibleToPass: boolean;
}

/** 根据每道已答题的对错实时算扣分。results 只含已答题，true=答对。 */
export function examLiveStats(subject: number, results: boolean[]): ExamLiveStats {
  const { perQuestion, fullScore, passScore } = examRules(subject);
  const correct = results.filter(Boolean).length;
  const wrong = results.length - correct;
  const deducted = wrong * perQuestion;
  return {
    answered: results.length,
    correct,
    wrong,
    deducted,
    currentScore: fullScore - deducted,
    impossibleToPass: deducted > fullScore - passScore,
  };
}

export interface ExamGrade {
  band: "excellent" | "passed" | "close" | "far";
  title: string;
  message: string;
}

/** 按分数段给鼓励性评价（以满分百分比划分）。 */
export function examGrade(subject: number, score: number): ExamGrade {
  const { fullScore, passScore } = examRules(subject);
  const ratio = fullScore ? score / fullScore : 0;
  if (ratio >= 0.95)
    return {
      band: "excellent",
      title: "优秀！这个状态去考场稳了",
      message: "发挥非常出色，知识点掌握得很扎实。考前把本场错题扫一眼，保持手感就可以自信上考场了。",
    };
  if (score >= passScore)
    return {
      band: "passed",
      title: "合格！已经达到考试标准",
      message: "恭喜过线！再把错题复盘一遍、把薄弱知识点补牢，正式考试会更稳。",
    };
  if (ratio >= 0.8)
    return {
      band: "close",
      title: "接近合格，就差临门一脚",
      message: `只差 ${passScore - score} 分，别灰心——把本场错题和下面的薄弱知识点攻克掉，下一套很有希望过线。`,
    };
  return {
    band: "far",
    title: "这次没过线，但找到了努力方向",
    message: "分数不代表能力，只说明还有知识点没补齐。先刷高频核心、把错题本清掉，再回来考一套，进步会很明显。",
  };
}

export interface TopicExamStat {
  topic: string;
  total: number;
  correct: number;
  wrong: number;
  accuracy: number;
  deducted: number;
}

/** 从本场逐题结果统计各知识点表现，弱的排前面（错题多、正确率低优先）。 */
export function examTopicStats(
  subject: number,
  items: Array<{ topic: string; correct: boolean }>,
): TopicExamStat[] {
  const { perQuestion } = examRules(subject);
  const map = new Map<string, TopicExamStat>();
  for (const item of items) {
    const entry =
      map.get(item.topic) ??
      { topic: item.topic, total: 0, correct: 0, wrong: 0, accuracy: 100, deducted: 0 };
    entry.total += 1;
    if (item.correct) entry.correct += 1;
    else {
      entry.wrong += 1;
      entry.deducted += perQuestion;
    }
    entry.accuracy = Math.round((entry.correct / entry.total) * 100);
    map.set(item.topic, entry);
  }
  return [...map.values()].sort(
    (a, b) => b.wrong - a.wrong || a.accuracy - b.accuracy || b.total - a.total,
  );
}

export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s} 秒`;
  return s ? `${m} 分 ${s} 秒` : `${m} 分钟`;
}
