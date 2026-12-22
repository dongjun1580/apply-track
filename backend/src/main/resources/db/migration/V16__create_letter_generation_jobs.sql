ALTER TABLE content_extraction
    ADD CONSTRAINT content_extraction_exact_source_identity
    UNIQUE (id, owner_id, document_id, document_version_id, file_asset_id);

CREATE TABLE letter_generation_job (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    request_id UUID NOT NULL,
    creation_fingerprint VARCHAR(64) NOT NULL CHECK (creation_fingerprint ~ '^[0-9a-f]{64}$'),
    application_revision BIGINT NOT NULL CHECK (application_revision >= 0),
    preparation_revision BIGINT NOT NULL CHECK (preparation_revision >= 0),
    policy_version VARCHAR(32) NOT NULL CHECK (policy_version = 'letter-generation-v1'),
    incomplete_source_acknowledged BOOLEAN NOT NULL CHECK (incomplete_source_acknowledged),
    external_transmission_confirmed BOOLEAN NOT NULL CHECK (external_transmission_confirmed),
    possible_duplicate_cost_acknowledged BOOLEAN NOT NULL,
    retry_of UUID,
    status VARCHAR(24) NOT NULL CHECK (status IN (
        'QUEUED', 'RUNNING', 'DISPATCHED', 'SUCCEEDED', 'FAILED', 'OUTCOME_UNKNOWN'
    )),
    provider_name VARCHAR(64) NOT NULL,
    model_name VARCHAR(64) NOT NULL,
    failure_code VARCHAR(40),
    candidate_warnings TEXT,
    company_name VARCHAR(200) NOT NULL,
    posting_title VARCHAR(300) NOT NULL,
    source_url VARCHAR(4096),
    job_description TEXT,
    qualifications TEXT,
    claim_token UUID,
    claim_generation BIGINT NOT NULL DEFAULT 0 CHECK (claim_generation >= 0),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0 AND attempt_count <= 3),
    lease_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMPTZ,
    dispatched_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    FOREIGN KEY (application_id, owner_id) REFERENCES job_application(id, owner_id),
    UNIQUE (owner_id, request_id),
    UNIQUE (id, owner_id),
    UNIQUE (id, application_id, owner_id),
    FOREIGN KEY (retry_of, application_id, owner_id)
        REFERENCES letter_generation_job(id, application_id, owner_id),
    CHECK (retry_of IS NULL OR retry_of <> id),
    CHECK (
        (status = 'QUEUED' AND claim_token IS NULL AND lease_until IS NULL AND dispatched_at IS NULL
            AND finished_at IS NULL AND failure_code IS NULL AND candidate_warnings IS NULL)
        OR (status = 'RUNNING' AND claim_token IS NOT NULL AND lease_until IS NOT NULL
            AND dispatched_at IS NULL AND finished_at IS NULL AND failure_code IS NULL
            AND candidate_warnings IS NULL)
        OR (status = 'DISPATCHED' AND claim_token IS NOT NULL AND lease_until IS NOT NULL
            AND dispatched_at IS NOT NULL AND finished_at IS NULL AND failure_code IS NULL
            AND candidate_warnings IS NULL)
        OR (status = 'SUCCEEDED' AND claim_token IS NULL AND lease_until IS NULL
            AND dispatched_at IS NOT NULL AND finished_at IS NOT NULL AND failure_code IS NULL
            AND candidate_warnings IS NOT NULL)
        OR (status = 'FAILED' AND claim_token IS NULL AND lease_until IS NULL
            AND finished_at IS NOT NULL AND failure_code IS NOT NULL AND candidate_warnings IS NULL)
        OR (status = 'OUTCOME_UNKNOWN' AND claim_token IS NULL AND lease_until IS NULL
            AND dispatched_at IS NOT NULL AND finished_at IS NOT NULL AND failure_code IS NULL
            AND candidate_warnings IS NULL)
    ),
    CHECK (failure_code IS NULL OR failure_code IN (
        'OUTPUT_INVALID', 'OUTPUT_LIMIT_EXCEEDED', 'LIMIT_EXCEEDED',
        'PROVIDER_ERROR', 'TIMEOUT', 'WORKER_INTERRUPTED'
    ))
);

CREATE TABLE letter_generation_input (
    job_id UUID NOT NULL,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('RESUME', 'COVER_LETTER')),
    document_id UUID NOT NULL,
    document_version_id UUID NOT NULL,
    file_asset_id UUID NOT NULL,
    version_no INTEGER NOT NULL CHECK (version_no > 0),
    document_title VARCHAR(200) NOT NULL,
    extraction_id UUID NOT NULL,
    review_revision BIGINT NOT NULL CHECK (review_revision >= 1),
    PRIMARY KEY (job_id, kind),
    UNIQUE (job_id, extraction_id),
    FOREIGN KEY (job_id, application_id, owner_id)
        REFERENCES letter_generation_job(id, application_id, owner_id),
    FOREIGN KEY (document_id, owner_id, kind) REFERENCES document(id, owner_id, kind),
    FOREIGN KEY (document_version_id, document_id, owner_id)
        REFERENCES document_version(id, document_id, owner_id),
    FOREIGN KEY (document_version_id, document_id, owner_id, file_asset_id)
        REFERENCES document_version(id, document_id, owner_id, file_asset_id),
    FOREIGN KEY (extraction_id, owner_id, document_id, document_version_id, file_asset_id)
        REFERENCES content_extraction(id, owner_id, document_id, document_version_id, file_asset_id)
);

CREATE TABLE letter_generation_question (
    job_id UUID NOT NULL,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    question_id UUID NOT NULL,
    position INTEGER NOT NULL CHECK (position > 0),
    prompt VARCHAR(5000) NOT NULL,
    limit_value INTEGER CHECK (limit_value BETWEEN 1 AND 100000),
    limit_unit VARCHAR(16) NOT NULL CHECK (limit_unit IN ('CHARACTERS', 'BYTES', 'UNKNOWN')),
    space_policy VARCHAR(16) NOT NULL CHECK (space_policy IN ('INCLUDED', 'EXCLUDED', 'UNKNOWN')),
    PRIMARY KEY (job_id, question_id),
    UNIQUE (job_id, position),
    FOREIGN KEY (job_id, application_id, owner_id)
        REFERENCES letter_generation_job(id, application_id, owner_id),
    FOREIGN KEY (question_id, application_id, owner_id)
        REFERENCES question(id, application_id, owner_id),
    CHECK ((limit_value IS NULL AND limit_unit = 'UNKNOWN')
        OR (limit_value IS NOT NULL AND limit_unit <> 'UNKNOWN'))
);

CREATE TABLE letter_generation_answer (
    job_id UUID NOT NULL,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    question_id UUID NOT NULL,
    position INTEGER NOT NULL CHECK (position > 0),
    prompt VARCHAR(5000) NOT NULL,
    limit_value INTEGER CHECK (limit_value BETWEEN 1 AND 100000),
    limit_unit VARCHAR(16) NOT NULL CHECK (limit_unit IN ('CHARACTERS', 'BYTES', 'UNKNOWN')),
    space_policy VARCHAR(16) NOT NULL CHECK (space_policy IN ('INCLUDED', 'EXCLUDED', 'UNKNOWN')),
    text TEXT NOT NULL CHECK (length(text) <= 20000),
    used_source_kinds TEXT NOT NULL,
    PRIMARY KEY (job_id, question_id),
    UNIQUE (job_id, position),
    FOREIGN KEY (job_id, question_id)
        REFERENCES letter_generation_question(job_id, question_id),
    FOREIGN KEY (job_id, application_id, owner_id)
        REFERENCES letter_generation_job(id, application_id, owner_id),
    CHECK ((limit_value IS NULL AND limit_unit = 'UNKNOWN')
        OR (limit_value IS NOT NULL AND limit_unit <> 'UNKNOWN'))
);

CREATE UNIQUE INDEX letter_generation_one_active_application
    ON letter_generation_job(application_id)
    WHERE status IN ('QUEUED', 'RUNNING', 'DISPATCHED');
CREATE UNIQUE INDEX letter_generation_one_active_owner
    ON letter_generation_job(owner_id)
    WHERE status IN ('QUEUED', 'RUNNING', 'DISPATCHED');
CREATE INDEX letter_generation_application_order
    ON letter_generation_job(application_id, created_at DESC, id);
CREATE INDEX letter_generation_pending
    ON letter_generation_job(created_at, id) WHERE status = 'QUEUED';
CREATE INDEX letter_generation_expired_running
    ON letter_generation_job(lease_until, id) WHERE status = 'RUNNING';
CREATE INDEX letter_generation_expired_dispatched
    ON letter_generation_job(lease_until, id) WHERE status = 'DISPATCHED';

ALTER TABLE letter_version DROP CONSTRAINT letter_version_origin_check;
ALTER TABLE letter_version ADD COLUMN generation_job_id UUID;
ALTER TABLE letter_version ADD CONSTRAINT letter_version_origin_check
    CHECK (origin IN ('MANUAL', 'AI'));
ALTER TABLE letter_version ADD CONSTRAINT letter_version_generation_origin_check
    CHECK (
        (origin = 'MANUAL' AND generation_job_id IS NULL)
        OR (origin = 'AI' AND generation_job_id IS NOT NULL)
    );
ALTER TABLE letter_version ADD CONSTRAINT letter_version_generation_job_identity
    FOREIGN KEY (generation_job_id, application_id, owner_id)
        REFERENCES letter_generation_job(id, application_id, owner_id);
CREATE UNIQUE INDEX letter_version_generation_job_unique
    ON letter_version(generation_job_id)
    WHERE generation_job_id IS NOT NULL AND parent_letter_id IS NULL;
