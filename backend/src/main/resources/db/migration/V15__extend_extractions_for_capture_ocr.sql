ALTER TABLE question_capture
    ADD CONSTRAINT question_capture_exact_file_identity
    UNIQUE (id, application_id, owner_id, file_asset_id);

ALTER TABLE content_extraction
    ADD COLUMN application_id UUID,
    ADD COLUMN capture_id UUID;

ALTER TABLE content_extraction
    ALTER COLUMN document_id DROP NOT NULL,
    ALTER COLUMN document_version_id DROP NOT NULL,
    ALTER COLUMN version_no DROP NOT NULL;

DO $$
DECLARE
    cname text;
BEGIN
    FOR cname IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        WHERE con.conrelid = 'content_extraction'::regclass
          AND con.contype IN ('c', 'f', 'u')
          AND (
              (
                  con.contype = 'c'
                  AND (
                      pg_get_constraintdef(con.oid) ILIKE '%DOCUMENT_TEXT%'
                      OR pg_get_constraintdef(con.oid) ILIKE '%pipeline_version%'
                      OR pg_get_constraintdef(con.oid) ILIKE '%retry_of%'
                  )
              )
              OR (
                  con.contype = 'f'
                  AND (
                      pg_get_constraintdef(con.oid) ILIKE '%retry_of%'
                      OR pg_get_constraintdef(con.oid) ILIKE '%document_version_id, document_id, owner_id, file_asset_id%'
                  )
              )
              OR (
                  con.contype = 'u'
                  AND pg_get_constraintdef(con.oid) ILIKE '%document_version_id%'
                  AND pg_get_constraintdef(con.oid) NOT ILIKE '%request_id%'
              )
          )
        ORDER BY CASE con.contype WHEN 'f' THEN 0 WHEN 'c' THEN 1 ELSE 2 END
    LOOP
        EXECUTE format('ALTER TABLE content_extraction DROP CONSTRAINT %I', cname);
    END LOOP;
END $$;

ALTER TABLE content_extraction
    ADD CONSTRAINT content_extraction_kind_allowed
        CHECK (kind IN ('DOCUMENT_TEXT', 'QUESTION_CAPTURE')),
    ADD CONSTRAINT content_extraction_pipeline_by_kind
        CHECK (
            (kind = 'DOCUMENT_TEXT' AND pipeline_version = 'doc-text-v1')
            OR (kind = 'QUESTION_CAPTURE' AND pipeline_version = 'capture-ocr-v1')
        ),
    ADD CONSTRAINT content_extraction_source_xor
        CHECK (
            (
                kind = 'DOCUMENT_TEXT'
                AND document_id IS NOT NULL
                AND document_version_id IS NOT NULL
                AND version_no IS NOT NULL
                AND version_no > 0
                AND application_id IS NULL
                AND capture_id IS NULL
            )
            OR (
                kind = 'QUESTION_CAPTURE'
                AND application_id IS NOT NULL
                AND capture_id IS NOT NULL
                AND document_id IS NULL
                AND document_version_id IS NULL
                AND version_no IS NULL
            )
        ),
    ADD CONSTRAINT content_extraction_capture_page_count
        CHECK (kind <> 'QUESTION_CAPTURE' OR page_count IS NULL),
    ADD CONSTRAINT content_extraction_capture_unreviewed
        CHECK (kind <> 'QUESTION_CAPTURE' OR (reviewed = FALSE AND reviewed_at IS NULL AND revision = 0)),
    ADD CONSTRAINT content_extraction_document_source_fk
        FOREIGN KEY (document_version_id, document_id, owner_id, file_asset_id)
        REFERENCES document_version(id, document_id, owner_id, file_asset_id),
    ADD CONSTRAINT content_extraction_application_owner_fk
        FOREIGN KEY (application_id, owner_id)
        REFERENCES job_application(id, owner_id),
    ADD CONSTRAINT content_extraction_capture_source_fk
        FOREIGN KEY (capture_id, application_id, owner_id, file_asset_id)
        REFERENCES question_capture(id, application_id, owner_id, file_asset_id),
    ADD CONSTRAINT content_extraction_document_retry_identity
        UNIQUE (id, owner_id, kind, document_version_id),
    ADD CONSTRAINT content_extraction_capture_retry_identity
        UNIQUE (id, owner_id, kind, capture_id),
    ADD CONSTRAINT content_extraction_document_retry_fk
        FOREIGN KEY (retry_of, owner_id, kind, document_version_id)
        REFERENCES content_extraction(id, owner_id, kind, document_version_id),
    ADD CONSTRAINT content_extraction_capture_retry_fk
        FOREIGN KEY (retry_of, owner_id, kind, capture_id)
        REFERENCES content_extraction(id, owner_id, kind, capture_id),
    ADD CONSTRAINT content_extraction_retry_not_self
        CHECK (retry_of IS NULL OR retry_of <> id);

DROP INDEX IF EXISTS content_extraction_one_active_version;
CREATE UNIQUE INDEX content_extraction_one_active_version
    ON content_extraction(owner_id, document_version_id)
    WHERE kind = 'DOCUMENT_TEXT' AND status IN ('QUEUED', 'RUNNING');
CREATE UNIQUE INDEX content_extraction_one_active_capture
    ON content_extraction(owner_id, capture_id)
    WHERE kind = 'QUESTION_CAPTURE' AND status IN ('QUEUED', 'RUNNING');
CREATE INDEX content_extraction_capture_order
    ON content_extraction(owner_id, application_id, capture_id, created_at DESC, id)
    WHERE kind = 'QUESTION_CAPTURE';
