ALTER TABLE job_application ADD COLUMN preparation_revision BIGINT NOT NULL DEFAULT 0 CHECK (preparation_revision >= 0);

CREATE TABLE question_capture (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    file_asset_id UUID NOT NULL,
    request_id UUID NOT NULL,
    position INTEGER NOT NULL CHECK (position > 0),
    removed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id, owner_id) REFERENCES job_application(id, owner_id),
    FOREIGN KEY (file_asset_id, owner_id) REFERENCES file_asset(id, owner_id),
    UNIQUE (application_id, request_id),
    UNIQUE (application_id, file_asset_id),
    UNIQUE (application_id, position)
);

CREATE TABLE question (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    position INTEGER NOT NULL CHECK (position > 0),
    prompt VARCHAR(5000) NOT NULL CHECK (length(trim(prompt)) > 0),
    limit_value INTEGER CHECK (limit_value BETWEEN 1 AND 100000),
    limit_unit VARCHAR(16) NOT NULL CHECK (limit_unit IN ('CHARACTERS', 'BYTES', 'UNKNOWN')),
    space_policy VARCHAR(16) NOT NULL CHECK (space_policy IN ('INCLUDED', 'EXCLUDED', 'UNKNOWN')),
    confirmed BOOLEAN NOT NULL,
    removed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id, owner_id) REFERENCES job_application(id, owner_id),
    UNIQUE (id, application_id, owner_id),
    CHECK ((limit_value IS NULL AND limit_unit = 'UNKNOWN') OR (limit_value IS NOT NULL AND limit_unit <> 'UNKNOWN'))
);

CREATE UNIQUE INDEX question_active_position ON question(application_id, position) WHERE removed_at IS NULL;
