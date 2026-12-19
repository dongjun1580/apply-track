CREATE TABLE job_application (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES app_user(id),
    request_id UUID NOT NULL,
    company_name VARCHAR(200) NOT NULL CHECK (length(trim(company_name)) > 0),
    posting_title VARCHAR(300) NOT NULL CHECK (length(trim(posting_title)) > 0),
    source_url VARCHAR(4096),
    job_description TEXT CHECK (length(job_description) <= 20000),
    qualifications TEXT CHECK (length(qualifications) <= 20000),
    memo TEXT CHECK (length(memo) <= 10000),
    deadline_kind VARCHAR(16) NOT NULL,
    deadline_date DATE,
    deadline_closes_at TIMESTAMPTZ,
    submission_status VARCHAR(16) NOT NULL DEFAULT 'PREPARING',
    submitted_on DATE,
    revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
    trashed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT job_application_request UNIQUE (owner_id, request_id),
    CONSTRAINT job_application_deadline CHECK (
        (deadline_kind = 'DATE' AND deadline_date IS NOT NULL AND deadline_closes_at IS NULL)
        OR (deadline_kind = 'DATE_TIME' AND deadline_date IS NULL AND deadline_closes_at IS NOT NULL)
        OR (deadline_kind IN ('OPEN', 'UNKNOWN') AND deadline_date IS NULL AND deadline_closes_at IS NULL)
    ),
    CONSTRAINT job_application_submission CHECK (
        (submission_status = 'PREPARING' AND submitted_on IS NULL)
        OR (submission_status = 'SUBMITTED' AND submitted_on IS NOT NULL)
    )
);

CREATE INDEX job_application_owner_created_idx
    ON job_application(owner_id, created_at DESC, id) WHERE trashed_at IS NULL;
