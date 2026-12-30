export type MailPreviewClass = "PASSED" | "FAILED" | "LOOKUP" | "UNKNOWN";

export const MAX_MAIL_TEXT = 5000;

const stage = String.raw`(?:^|[\s.,!:;()[\]。、])(?:서류|면접|필기|실무|인성|최종|코딩\s*테스트)\s*전형에\s*`;
const passed = new RegExp(stage + "합격하셨습니다(?=$|[.!。])");
const failed = new RegExp(stage + "불합격하셨습니다(?=$|[.!。])");
const lookup = /결과[^.!?。]{0,48}(?:홈페이지|사이트|페이지)[^.!?。]{0,48}확인(?:해\s*주세요|해\s*주시기 바랍니다|하여 주시기 바랍니다)(?=$|[.!。])/;

export function classifyMail(text: string): MailPreviewClass {
  if (!text || text.length > MAX_MAIL_TEXT) return "UNKNOWN";
  const visible = text.replace(/\s+/g, " ").trim();
  // 인용이나 정정이 섞이면 일부 문장만 추려서 판단하지 않는다.
  if (/["'“”‘’「」『』>]|만약|경우|여부|하시면|하면|라면|다면|인지|시에는|않|아니|아닙|못합니다|못 하|정정|취소|오발송/.test(visible)) {
    return "UNKNOWN";
  }
  const pass = passed.test(visible);
  const fail = failed.test(visible);
  const notice = lookup.test(visible);
  if (Number(pass) + Number(fail) + Number(notice) !== 1) return "UNKNOWN";
  if (notice) return "LOOKUP";
  return pass ? "PASSED" : "FAILED";
}
