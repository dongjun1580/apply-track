import { presentDeadline, type DeadlineValue } from "@/lib/deadline-presentation";

export default function DeadlineLabel({ deadline, nowMs }: { deadline: DeadlineValue; nowMs: number | null }) {
  const presentation = presentDeadline(deadline, nowMs);
  return <p className={`deadline deadline-${presentation.tone}`}>마감: {presentation.text}</p>;
}
