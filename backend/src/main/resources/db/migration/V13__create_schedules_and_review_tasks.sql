CREATE TABLE application_schedule (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    request_id UUID NOT NULL,
    creation_fingerprint VARCHAR(64) NOT NULL CHECK (creation_fingerprint ~ '^[0-9a-f]{64}$'),
    stage_id UUID,
    title VARCHAR(200) NOT NULL CHECK (length(title) > 0),
    starts_at TIMESTAMPTZ NOT NULL CHECK (starts_at >= TIMESTAMPTZ '0001-01-01 00:00:00+00' AND starts_at < TIMESTAMPTZ '10000-01-01 00:00:00+00'),
    time_zone VARCHAR(32) NOT NULL CHECK (time_zone = 'Asia/Seoul'),
    location VARCHAR(2000) NOT NULL DEFAULT '',
    join_url VARCHAR(2000) NOT NULL DEFAULT '',
    materials VARCHAR(2000) NOT NULL DEFAULT '',
    notes VARCHAR(4000) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL CHECK (status IN ('PLANNED', 'COMPLETED', 'CANCELLED')),
    completed_at TIMESTAMPTZ,
    revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    hidden_at TIMESTAMPTZ,
    FOREIGN KEY (application_id, owner_id) REFERENCES job_application(id, owner_id),
    FOREIGN KEY (stage_id, application_id, owner_id) REFERENCES application_stage(id, application_id, owner_id),
    UNIQUE (application_id, request_id),
    UNIQUE (id, application_id, owner_id),
    CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL))
);
CREATE INDEX application_schedule_upcoming ON application_schedule(owner_id, starts_at, id) WHERE hidden_at IS NULL AND status = 'PLANNED';
CREATE INDEX application_schedule_active_order ON application_schedule(application_id, starts_at, id) WHERE hidden_at IS NULL;

CREATE TABLE review_task (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    request_id UUID NOT NULL,
    creation_fingerprint VARCHAR(64) NOT NULL CHECK (creation_fingerprint ~ '^[0-9a-f]{64}$'),
    title VARCHAR(200) NOT NULL CHECK (length(title) > 0),
    link_url VARCHAR(2000) NOT NULL DEFAULT '',
    notes VARCHAR(4000) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL CHECK (status IN ('OPEN', 'COMPLETED')),
    completed_at TIMESTAMPTZ,
    revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    hidden_at TIMESTAMPTZ,
    FOREIGN KEY (application_id, owner_id) REFERENCES job_application(id, owner_id),
    UNIQUE (application_id, request_id),
    UNIQUE (id, application_id, owner_id),
    CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL))
);
CREATE INDEX review_task_active_order ON review_task(application_id, created_at, id) WHERE hidden_at IS NULL;
