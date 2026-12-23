/** API shapes shared by the web app and the mobile app. */

export type MemberRole = "OWNER" | "TEACHER" | "STUDENT";
export type LessonType = "VIDEO" | "PDF" | "TEXT";

export interface ApiError {
  error: string;
  details?: unknown;
}

export interface SessionUser {
  id: string;
  phone: string;
  name: string | null;
  isSuperAdmin: boolean;
}

export interface MembershipDTO {
  instituteId: string;
  instituteName: string;
  instituteSlug: string;
  brandColor: string;
  role: MemberRole;
}

export interface MeResponse {
  user: SessionUser;
  memberships: MembershipDTO[];
}

export interface CourseSummaryDTO {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  pricePaise: number;
  /** What the student will actually be charged (before any coupon). */
  studentPricePaise: number;
  enrolled: boolean;
  lessonCount: number;
  progressPercent: number;
}

export interface LessonDTO {
  id: string;
  title: string;
  type: LessonType;
  durationSec: number | null;
  isPreview: boolean;
  completed: boolean;
  /** Only present when the user may view the lesson. */
  url?: string | null;
  content?: string | null;
}

export interface CourseDetailDTO extends CourseSummaryDTO {
  modules: { id: string; title: string; lessons: LessonDTO[] }[];
}

export interface LiveClassDTO {
  id: string;
  title: string;
  batchName: string;
  startsAt: string;
  durationMin: number;
  status: "UPCOMING" | "LIVE" | "ENDED";
}

export interface TestSummaryDTO {
  id: string;
  title: string;
  durationMin: number;
  questionCount: number;
  totalMarks: number;
  attempt: { id: string; submitted: boolean; score: number | null } | null;
}

export interface TestQuestionDTO {
  id: string;
  text: string;
  options: string[];
}

export interface AttemptStateDTO {
  attemptId: string;
  testTitle: string;
  endsAt: string;
  questions: TestQuestionDTO[];
  answers: Record<string, number>;
}

export interface AttemptResultDTO {
  attemptId: string;
  testTitle: string;
  score: number;
  totalMarks: number;
  correct: number;
  wrong: number;
  skipped: number;
  rank: number;
  outOf: number;
  questions: (TestQuestionDTO & {
    correctIndex: number;
    chosenIndex: number | null;
    explanation: string | null;
  })[];
}
