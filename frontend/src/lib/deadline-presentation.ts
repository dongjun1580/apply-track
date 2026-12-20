export type DeadlineValue = {
  kind: string;
  date?: string | null;
  closesAt?: string | null;
};

export type DeadlineTone = "pending" | "today" | "soon" | "later" | "closed" | "open" | "unknown";

export type DeadlinePresentation = {
  text: string;
  tone: DeadlineTone;
};

const SEOUL = "Asia/Seoul";

function seoulDate(instant: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: SEOUL }).format(instant);
}

function koreanDate(ymd: string): string {
  const [year, month, day] = ymd.split("-").map(Number);
  return `${year}년 ${month}월 ${day}일`;
}

function koreanTime(instant: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: SEOUL,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const hour = parts.find(part => part.type === "hour")?.value ?? "00";
  const minute = parts.find(part => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

function calendarDaysBetween(fromYmd: string, toYmd: string): number {
  const [fromYear, fromMonth, fromDay] = fromYmd.split("-").map(Number);
  const [toYear, toMonth, toDay] = toYmd.split("-").map(Number);
  return Math.round((Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(fromYear, fromMonth - 1, fromDay)) / 86400000);
}

function datedText(deadline: DeadlineValue): { dateText: string; deadlineDate: string; closesAtMs: number | null } | null {
  if (deadline.kind === "DATE" && typeof deadline.date === "string") {
    return { dateText: koreanDate(deadline.date), deadlineDate: deadline.date, closesAtMs: null };
  }
  if (deadline.kind === "DATE_TIME" && typeof deadline.closesAt === "string") {
    const closesAtMs = Date.parse(deadline.closesAt);
    if (!Number.isFinite(closesAtMs)) return null;
    const instant = new Date(closesAtMs);
    const deadlineDate = seoulDate(instant);
    return {
      dateText: `${koreanDate(deadlineDate)} ${koreanTime(instant)}`,
      deadlineDate,
      closesAtMs,
    };
  }
  return null;
}

function relativePresentation(dateText: string, daysLeft: number, closed: boolean): DeadlinePresentation {
  if (closed) return { text: `${dateText} · 마감됨`, tone: "closed" };
  if (daysLeft === 0) return { text: `${dateText} · D-0 · 오늘 마감`, tone: "today" };
  if (daysLeft >= 1 && daysLeft <= 3) {
    return { text: `${dateText} · 마감 임박 · D-${daysLeft}`, tone: "soon" };
  }
  return { text: `${dateText} · D-${daysLeft}`, tone: "later" };
}

export function presentDeadline(deadline: DeadlineValue, nowMs: number | null): DeadlinePresentation {
  if (deadline.kind === "OPEN") return { text: "상시 채용", tone: "open" };
  if (deadline.kind === "UNKNOWN") return { text: "마감일 확인 필요", tone: "unknown" };
  const dated = datedText(deadline);
  if (!dated) return { text: "마감일 확인 필요", tone: "unknown" };
  if (nowMs === null) return { text: dated.dateText, tone: "pending" };
  const today = seoulDate(new Date(nowMs));
  const daysLeft = calendarDaysBetween(today, dated.deadlineDate);
  const closed = dated.closesAtMs === null ? daysLeft < 0 : nowMs >= dated.closesAtMs;
  return relativePresentation(dated.dateText, daysLeft, closed);
}
