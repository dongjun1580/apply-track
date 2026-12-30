package com.applytrack.gmail.application;

import java.util.regex.Pattern;

final class GmailResultClassifier {
    private static final Pattern PASS = Pattern.compile(
            "(?:^| )합격하셨습니다(?=[.!。]| |$)"
                    + "|(?:^| )합격하신 것을 축하 ?드립니다(?=[.!。]| |$)"
                    + "|(?:최종|전형).{0,16}합격을 축하 ?드립니다(?=[.!。]| |$)");
    private static final Pattern FAIL = Pattern.compile(
            "(?:^| )불합격하셨습니다(?=[.!。]| |$)|(?:^| )불합격입니다(?=[.!。]| |$)");
    private static final Pattern RECRUIT = Pattern.compile("전형|서류|면접|최종|채용|코딩");
    private static final Pattern LOOKUP = Pattern.compile("결과.{0,40}(?:사이트|홈페이지|페이지).{0,32}확인");
    private static final Pattern UNCERTAIN = Pattern.compile(
            "운전면허|자격증|당첨|정정|오발송|취소|예시|템플릿|경우|여부|만약|가정|하시면|한다면|라면|다면"
                    + "|아닙|아니|않|미 ?합격|불 합격|[?＞>“”‘’「」『』'\"{}]|○○");

    private GmailResultClassifier() {}

    static GmailInbox.Result classify(GmailInbox.Sample sample) {
        String text = ((sample.subject() == null ? "" : sample.subject()) + ". "
                + (sample.snippet() == null ? "" : sample.snippet())).strip().replaceAll("\\s+", " ");
        boolean lookup = LOOKUP.matcher(text).find();
        boolean recruit = RECRUIT.matcher(text).find();
        boolean pass = recruit && PASS.matcher(text).find();
        boolean fail = recruit && FAIL.matcher(text).find();
        if (UNCERTAIN.matcher(text).find() || pass && fail || lookup && (pass || fail)) {
            return GmailInbox.Result.UNKNOWN;
        }
        if (lookup) return GmailInbox.Result.LOOKUP;
        if (pass) return text.contains("불합격") ? GmailInbox.Result.UNKNOWN : GmailInbox.Result.PASSED;
        return fail ? GmailInbox.Result.FAILED : GmailInbox.Result.UNKNOWN;
    }
}
