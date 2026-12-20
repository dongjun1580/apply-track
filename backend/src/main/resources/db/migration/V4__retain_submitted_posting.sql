ALTER TABLE job_application
    ADD COLUMN submitted_company_name VARCHAR(200),
    ADD COLUMN submitted_posting_title VARCHAR(300),
    ADD COLUMN submitted_source_url VARCHAR(4096),
    ADD COLUMN submitted_job_description TEXT CHECK (length(submitted_job_description) <= 20000),
    ADD COLUMN submitted_qualifications TEXT CHECK (length(submitted_qualifications) <= 20000),
    ADD CONSTRAINT job_application_submitted_posting CHECK (
        (submitted_company_name IS NULL AND submitted_posting_title IS NULL
            AND submitted_source_url IS NULL AND submitted_job_description IS NULL
            AND submitted_qualifications IS NULL)
        OR (submission_status = 'SUBMITTED' AND submitted_company_name IS NOT NULL
            AND length(trim(submitted_company_name)) > 0 AND submitted_posting_title IS NOT NULL
            AND length(trim(submitted_posting_title)) > 0)
    );

-- Existing submitted records may have no historical snapshot. Never infer
-- their original posting from today's editable fields. New first confirmations
-- write the snapshot and status in the same transaction.
