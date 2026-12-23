import type { AttemptResultDTO, AttemptStateDTO, TestSummaryDTO } from "@lms/shared";
import type { Prisma, Question, Test, TestAttempt, User } from "@prisma/client";
import { db } from "../db";
import { badRequest, forbidden, notFound } from "../errors";

/** Answers arriving up to this long after the timer ends are still accepted (network latency). */
const SUBMIT_GRACE_MS = 30_000;

export type Answers = Record<string, number>;

export function gradeAttempt(
  questions: Pick<Question, "id" | "correctIndex">[],
  answers: Answers,
  marksPerQuestion: number,
  negativeMarks: number,
) {
  let correct = 0;
  let wrong = 0;
  for (const q of questions) {
    const a = answers[q.id];
    if (a === undefined || a === null) continue;
    if (a === q.correctIndex) correct++;
    else wrong++;
  }
  return {
    correct,
    wrong,
    skipped: questions.length - correct - wrong,
    score: correct * marksPerQuestion - wrong * negativeMarks,
    totalMarks: questions.length * marksPerQuestion,
  };
}

export const attemptEndsAt = (attempt: Pick<TestAttempt, "startedAt">, test: Pick<Test, "durationMin">) =>
  new Date(attempt.startedAt.getTime() + test.durationMin * 60_000);

/** Which tests a student may see: open to all, by course enrolment, or by batch membership. */
function visibleTestsWhere(userId: string, instituteId: string): Prisma.TestWhereInput {
  return {
    instituteId,
    published: true,
    AND: [
      { OR: [{ courseId: null }, { course: { enrollments: { some: { userId } } } }] },
      { OR: [{ batchId: null }, { batch: { members: { some: { userId } } } }] },
    ],
  };
}

async function loadVisibleTest(user: User, testId: string) {
  const test = await db.test.findUnique({ where: { id: testId } });
  if (!test || !test.published) throw notFound("Test not found");
  const visible = await db.test.count({ where: { id: testId, ...visibleTestsWhere(user.id, test.instituteId) } });
  if (!visible) throw forbidden("This test is not available to you");
  return test;
}

export async function listTests(user: User, instituteId: string): Promise<TestSummaryDTO[]> {
  const tests = await db.test.findMany({
    where: visibleTestsWhere(user.id, instituteId),
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { questions: true } },
      attempts: { where: { userId: user.id } },
    },
  });
  return tests.map((t) => {
    const a = t.attempts[0];
    return {
      id: t.id,
      title: t.title,
      durationMin: t.durationMin,
      questionCount: t._count.questions,
      totalMarks: t._count.questions * t.marksPerQuestion,
      attempt: a ? { id: a.id, submitted: !!a.submittedAt, score: a.score } : null,
    };
  });
}

/** Starts (or resumes) the student's single attempt. Correct answers are never sent. */
export async function startAttempt(user: User, testId: string): Promise<AttemptStateDTO | { submitted: true; attemptId: string }> {
  const test = await loadVisibleTest(user, testId);
  const attempt = await db.testAttempt.upsert({
    where: { testId_userId: { testId, userId: user.id } },
    create: { testId, userId: user.id },
    update: {},
  });
  if (attempt.submittedAt) return { submitted: true, attemptId: attempt.id };
  if (Date.now() > attemptEndsAt(attempt, test).getTime() + SUBMIT_GRACE_MS) {
    await finalizeAttempt(attempt.id);
    return { submitted: true, attemptId: attempt.id };
  }
  const questions = await db.question.findMany({ where: { testId }, orderBy: { position: "asc" } });
  return {
    attemptId: attempt.id,
    testTitle: test.title,
    endsAt: attemptEndsAt(attempt, test).toISOString(),
    questions: questions.map((q) => ({ id: q.id, text: q.text, options: q.options })),
    answers: attempt.answers as Answers,
  };
}

async function loadOwnAttempt(user: User, attemptId: string) {
  const attempt = await db.testAttempt.findUnique({ where: { id: attemptId }, include: { test: true } });
  if (!attempt || attempt.userId !== user.id) throw notFound("Attempt not found");
  return attempt;
}

/** Saves all current answers (sent as a whole map to keep it simple and idempotent). */
export async function saveAnswers(user: User, attemptId: string, answers: Answers) {
  const attempt = await loadOwnAttempt(user, attemptId);
  if (attempt.submittedAt) throw badRequest("This test has already been submitted");
  if (Date.now() > attemptEndsAt(attempt, attempt.test).getTime() + SUBMIT_GRACE_MS) {
    await finalizeAttempt(attempt.id);
    throw badRequest("Time is up. Your test was submitted automatically.");
  }
  const questions = await db.question.findMany({ where: { testId: attempt.testId }, select: { id: true, options: true } });
  const clean: Answers = {};
  for (const q of questions) {
    const a = answers[q.id];
    if (Number.isInteger(a) && a >= 0 && a < q.options.length) clean[q.id] = a;
  }
  await db.testAttempt.update({ where: { id: attemptId }, data: { answers: clean } });
  return { saved: Object.keys(clean).length };
}

async function finalizeAttempt(attemptId: string) {
  const attempt = await db.testAttempt.findUniqueOrThrow({ where: { id: attemptId }, include: { test: true } });
  if (attempt.submittedAt) return attempt;
  const questions = await db.question.findMany({ where: { testId: attempt.testId } });
  const g = gradeAttempt(questions, attempt.answers as Answers, attempt.test.marksPerQuestion, attempt.test.negativeMarks);
  const end = attemptEndsAt(attempt, attempt.test);
  const submittedAt = new Date(Math.min(Date.now(), end.getTime()));
  // Guard against a double submit racing: only the first write wins.
  await db.testAttempt.updateMany({
    where: { id: attemptId, submittedAt: null },
    data: { submittedAt, score: g.score, correct: g.correct, wrong: g.wrong },
  });
  return db.testAttempt.findUniqueOrThrow({ where: { id: attemptId }, include: { test: true } });
}

export async function submitAttempt(user: User, attemptId: string, answers?: Answers) {
  const attempt = await loadOwnAttempt(user, attemptId);
  if (answers && !attempt.submittedAt) {
    try {
      await saveAnswers(user, attemptId, answers);
    } catch {
      // Late answers are ignored; we still grade what was saved in time.
    }
  }
  await finalizeAttempt(attemptId);
  return getResult(user, attemptId);
}

export async function getResult(user: User, attemptId: string): Promise<AttemptResultDTO> {
  let attempt = await loadOwnAttempt(user, attemptId);
  if (!attempt.submittedAt) {
    if (Date.now() <= attemptEndsAt(attempt, attempt.test).getTime() + SUBMIT_GRACE_MS) {
      throw badRequest("Submit the test to see your result");
    }
    attempt = await finalizeAttempt(attemptId);
  }
  const questions = await db.question.findMany({ where: { testId: attempt.testId }, orderBy: { position: "asc" } });
  const answers = attempt.answers as Answers;
  const g = gradeAttempt(questions, answers, attempt.test.marksPerQuestion, attempt.test.negativeMarks);
  const [better, outOf] = await Promise.all([
    db.testAttempt.count({ where: { testId: attempt.testId, submittedAt: { not: null }, score: { gt: attempt.score ?? 0 } } }),
    db.testAttempt.count({ where: { testId: attempt.testId, submittedAt: { not: null } } }),
  ]);
  return {
    attemptId,
    testTitle: attempt.test.title,
    score: attempt.score ?? g.score,
    totalMarks: g.totalMarks,
    correct: g.correct,
    wrong: g.wrong,
    skipped: g.skipped,
    rank: better + 1,
    outOf,
    questions: questions.map((q) => ({
      id: q.id,
      text: q.text,
      options: q.options,
      correctIndex: q.correctIndex,
      chosenIndex: answers[q.id] ?? null,
      explanation: q.explanation,
    })),
  };
}

export async function leaderboard(testId: string, limit = 50) {
  const attempts = await db.testAttempt.findMany({
    where: { testId, submittedAt: { not: null } },
    orderBy: [{ score: "desc" }, { submittedAt: "asc" }],
    take: limit,
    include: { user: { select: { name: true, phone: true } } },
  });
  return attempts.map((a, i) => ({
    rank: i + 1,
    name: a.user.name ?? `Student ${a.user.phone.slice(-4)}`,
    score: a.score ?? 0,
    correct: a.correct ?? 0,
    wrong: a.wrong ?? 0,
    timeTakenSec: Math.round(((a.submittedAt?.getTime() ?? 0) - a.startedAt.getTime()) / 1000),
  }));
}
