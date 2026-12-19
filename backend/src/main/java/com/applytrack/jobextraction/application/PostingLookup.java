package com.applytrack.jobextraction.application;
import com.applytrack.jobextraction.domain.SaraminPostingUrl;
public interface PostingLookup {
    ExtractionCandidate lookup(SaraminPostingUrl posting);
}
