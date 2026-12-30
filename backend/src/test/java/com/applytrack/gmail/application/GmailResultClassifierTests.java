package com.applytrack.gmail.application;

import com.applytrack.gmail.application.GmailInbox.Result;
import com.applytrack.gmail.application.GmailInbox.Sample;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class GmailResultClassifierTests {
    private static Result classify(String subject, String snippet) {
        return GmailResultClassifier.classify(new Sample("m", subject, snippet));
    }

    @Test
    void keepsExistingExplicitPassFailLookupAndUncertainty() {
        assertEquals(Result.PASSED, classify("서류", "서류 전형에 합격하셨습니다."));
        assertEquals(Result.FAILED, classify("", "면접 전형에 불합격하셨습니다."));
        assertEquals(Result.UNKNOWN, classify("결과 안내", "불 합격하셨습니다."));
        assertEquals(Result.UNKNOWN, classify("결과 안내", "미합격하셨습니다."));
        assertEquals(Result.UNKNOWN, classify("결과 안내", "‘합격하셨습니다.’"));
        assertEquals(Result.UNKNOWN, classify("결과 안내", "서류 합격하셨습니다. 면접 불합격하셨습니다."));
        assertEquals(Result.LOOKUP, classify("결과 안내", "전형 결과를 홈페이지에서 확인해 주세요."));
    }

    @Test
    void acceptsExplicitKoreanRecruitmentResults() {
        assertEquals(Result.PASSED, classify("안내", "전형에 합격하셨습니다."));
        assertEquals(Result.PASSED, classify("안내", "서류전형에 합격하신 것을 축하드립니다."));
        assertEquals(Result.PASSED, classify("안내", "최종 합격을 축하드립니다."));
        assertEquals(Result.FAILED, classify("안내", "서류전형 결과 불합격입니다."));
        assertEquals(Result.LOOKUP, classify("안내", "서류 전형 결과를 채용 사이트에서 확인해 주시기 바랍니다."));
    }

    @Test
    void rejectsContradictoryConditionalHypotheticalQuotedUnrelatedTemplateAndNegated() {
        assertEquals(Result.UNKNOWN, classify("안내", "서류전형에 합격하셨습니다. 면접 전형에 불합격하셨습니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "서류전형에 합격하셨습니다. 전형 결과를 홈페이지에서 확인해 주세요."));
        assertEquals(Result.UNKNOWN, classify("안내", "서류전형에 합격하시면 면접을 안내드립니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "서류전형에 합격할 경우 연락드립니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "만약 서류전형에 합격하셨습니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "\"서류전형에 합격하셨습니다\""));
        assertEquals(Result.UNKNOWN, classify("안내", "「면접 전형에 불합격하셨습니다」"));
        assertEquals(Result.UNKNOWN, classify("안내", "> 서류전형에 합격하셨습니다"));
        assertEquals(Result.UNKNOWN, classify("안내", "면접 일정을 안내드립니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "합격"));
        assertEquals(Result.UNKNOWN, classify("안내", "예시: 서류전형에 합격하셨습니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "{이름}님, 최종 합격을 축하드립니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "서류전형에 합격하지 않으셨습니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "서류전형에 합격하셨습니다가 아닙니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "불 합격입니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "미합격입니다."));
        assertEquals(Result.UNKNOWN, classify("안내", "합격을 축하드립니다."));
        assertEquals(Result.UNKNOWN, classify("시험 결과", "운전면허 시험에 합격하셨습니다."));
        assertEquals(Result.UNKNOWN, classify("정정 안내", "서류 전형에 합격하셨습니다."));
        assertEquals(Result.UNKNOWN, classify("채용 안내", "면접 합격 여부는 다음 주에 공지합니다."));
        assertEquals(Result.UNKNOWN, GmailResultClassifier.classify(new Sample("m", "안내", null)));
    }
}
