package com.applytrack.jobextraction.application;
import com.applytrack.jobextraction.domain.SaraminPostingUrl;
public final class ExtractionService implements ExtractPosting {
    private final PostingLookup lookup;
    public ExtractionService(PostingLookup lookup) {
        this.lookup=lookup;
    }
    public ExtractionCandidate extract(String sourceUrl) {
        SaraminPostingUrl posting;
        try {
            posting=SaraminPostingUrl.parse(sourceUrl);
        }
        catch(IllegalArgumentException e) {
            throw new ExtractionFailure(ExtractionFailure.Code.INVALID_SOURCE_URL);
        }
        return lookup.lookup(posting);
    }
}
