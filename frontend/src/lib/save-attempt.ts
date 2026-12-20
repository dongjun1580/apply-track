export type SaveAttempt = { body: string; id: string };

export function saveAttempt(previous: SaveAttempt | null, body: string, createId: () => string): SaveAttempt {
  return previous?.body === body ? previous : { body, id: createId() };
}
