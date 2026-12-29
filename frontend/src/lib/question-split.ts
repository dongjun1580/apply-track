const DIGIT = "[0-9０-９]";
const MARKER_LINE = new RegExp(
  "^\\s*(?:"
  + "[*＊•●▪★※∗✱-](?![*＊])"
  + `|(?:[QqＱｑ]\\s*)?${DIGIT}{1,2}\\s*[.．。)）](?!${DIGIT})`
  + `|[(\\（]\\s*${DIGIT}{1,2}\\s*[)）]`
  + ")",
);
const LIMIT_END = new RegExp(
  "(?:"
  + "[(\\[（【]\\s*"
  + "(?:(?:공백\\s*)?(?:포함|제외)\\s*[,，]?\\s*)?"
  + `(?:${DIGIT}{1,3}(?:,${DIGIT}{3})+|${DIGIT}{1,5})`
  + "\\s*자"
  + "(?:\\s*(?:이내|이하|내외|까지|미만))?"
  + "(?:\\s*[,，]?\\s*(?:공백\\s*)?(?:포함|제외))?"
  + "\\s*[)\\]）】]"
  + `|${DIGIT}{1,5}\\s*자\\s*(?:이내|이하|내외|까지)`
  + ")\\s*[.。]?\\s*$",
);

export function splitQuestions(raw: string): string[] {
  const text = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (text.length === 0) return [];

  const lines = text.split("\n");
  const markerStarts = markerStartIndexes(lines);
  if (markerStarts.length >= 2) {
    return chunksFromStarts(lines, markerStarts);
  }

  const limitChunks = splitByLimitEndings(lines);
  if (limitChunks.length >= 2) return limitChunks;
  return [];
}

function markerStartIndexes(lines: string[]): number[] {
  const starts: number[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (MARKER_LINE.test(lines[index] ?? "")) starts.push(index);
  }
  return starts;
}

function chunksFromStarts(lines: string[], starts: number[]): string[] {
  const chunks: string[] = [];
  for (let index = 0; index < starts.length; index += 1) {
    const from = index === 0 ? 0 : starts[index] ?? 0;
    const to = index + 1 < starts.length ? starts[index + 1] ?? lines.length : lines.length;
    const chunk = lines.slice(from, to).join("\n").trim();
    if (chunk.length > 0) chunks.push(chunk);
  }
  return chunks.length >= 2 ? chunks : [];
}

function splitByLimitEndings(lines: string[]): string[] {
  const groups: string[][] = [];
  let current: string[] = [];

  for (const line of lines) {
    current.push(line);
    if (endsWithLimit(line)) {
      groups.push(current);
      current = [];
    }
  }

  if (groups.length < 2) return [];
  if (current.length > 0) {
    const last = groups[groups.length - 1];
    if (last) last.push(...current);
  }

  const chunks = groups
    .map((group) => group.join("\n").trim())
    .filter((chunk) => chunk.length > 0);
  return chunks.length >= 2 ? chunks : [];
}

function endsWithLimit(line: string): boolean {
  return LIMIT_END.test(line.trimEnd());
}

export function ocrPrompts(raw: string): string[] {
  // Some OCR engines flatten the list into one line after a character limit.
  const text = raw.trim().replace(/([)）])[^\S\n]+(?=[*＊•●▪★※∗✱])/gu, "$1\n");
  const normalized = text.replace(/^([^\n*＊•●▪★※∗✱]+?) +(?=[*＊•●▪★※∗✱])/, "$1\n");
  const parts = splitQuestions(normalized);
  if (parts.length < 2) return [raw];
  const lines = parts[0].split("\n");
  const first = lines.findIndex(line => MARKER_LINE.test(line));
  if (first > 0 && !lines.slice(0, first).some(endsWithLimit) && parts.every(part => LIMIT_END.test(part))) {
    parts[0] = lines.slice(first).join("\n");
  }
  return parts;
}
