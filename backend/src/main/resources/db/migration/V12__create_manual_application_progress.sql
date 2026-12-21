ALTER TABLE job_application ADD COLUMN overall_status VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS'
    CHECK (overall_status IN ('IN_PROGRESS', 'FINAL_PASSED', 'FINAL_FAILED', 'WITHDRAWN'));
ALTER TABLE job_application ADD COLUMN overall_revision BIGINT NOT NULL DEFAULT 0 CHECK (overall_revision >= 0);
ALTER TABLE job_application ADD COLUMN overall_updated_at TIMESTAMPTZ;

CREATE TABLE application_stage (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    request_id UUID NOT NULL,
    creation_fingerprint VARCHAR(64) NOT NULL CHECK (creation_fingerprint ~ '^[0-9a-f]{64}$'),
    kind VARCHAR(16) NOT NULL CHECK (kind IN ('RECEIPT', 'DOCUMENT', 'TEST', 'INTERVIEW', 'OTHER')),
    title VARCHAR(200) NOT NULL CHECK (length(title) > 0),
    result VARCHAR(16) NOT NULL CHECK (result IN ('UNKNOWN', 'PASSED', 'FAILED')),
    position INTEGER NOT NULL CHECK (position > 0),
    revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    hidden_at TIMESTAMPTZ,
    FOREIGN KEY (application_id, owner_id) REFERENCES job_application(id, owner_id),
    UNIQUE (application_id, request_id),
    UNIQUE (application_id, position),
    UNIQUE (id, application_id, owner_id)
);
CREATE INDEX application_stage_active_order ON application_stage(application_id, position, id) WHERE hidden_at IS NULL;
