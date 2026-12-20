CREATE TABLE letter_version (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    request_id UUID NOT NULL,
    preparation_revision BIGINT NOT NULL CHECK (preparation_revision >= 0),
    origin VARCHAR(16) NOT NULL CHECK (origin = 'MANUAL'),
    status VARCHAR(16) NOT NULL CHECK (status = 'DRAFT'),
    revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
    company_name VARCHAR(200) NOT NULL,
    posting_title VARCHAR(300) NOT NULL,
    source_url VARCHAR(4096),
    job_description TEXT,
    qualifications TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id, owner_id) REFERENCES job_application(id, owner_id),
    UNIQUE (application_id, request_id),
    UNIQUE (id, owner_id),
    UNIQUE (id, application_id, owner_id)
);

CREATE TABLE letter_input (
    letter_version_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('RESUME', 'COVER_LETTER')),
    document_id UUID NOT NULL,
    document_version_id UUID NOT NULL,
    document_title VARCHAR(200) NOT NULL,
    PRIMARY KEY (letter_version_id, kind),
    FOREIGN KEY (letter_version_id, owner_id) REFERENCES letter_version(id, owner_id),
    FOREIGN KEY (document_id, owner_id, kind) REFERENCES document(id, owner_id, kind),
    FOREIGN KEY (document_version_id, document_id, owner_id) REFERENCES document_version(id, document_id, owner_id)
);

CREATE TABLE letter_answer (
    letter_version_id UUID NOT NULL,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    question_id UUID NOT NULL,
    position INTEGER NOT NULL CHECK (position > 0),
    prompt VARCHAR(5000) NOT NULL,
    limit_value INTEGER CHECK (limit_value BETWEEN 1 AND 100000),
    limit_unit VARCHAR(16) NOT NULL CHECK (limit_unit IN ('CHARACTERS', 'BYTES', 'UNKNOWN')),
    space_policy VARCHAR(16) NOT NULL CHECK (space_policy IN ('INCLUDED', 'EXCLUDED', 'UNKNOWN')),
    text TEXT NOT NULL DEFAULT '' CHECK (length(text) <= 20000),
    PRIMARY KEY (letter_version_id, question_id),
    UNIQUE (letter_version_id, position),
    FOREIGN KEY (letter_version_id, application_id, owner_id) REFERENCES letter_version(id, application_id, owner_id),
    FOREIGN KEY (question_id, application_id, owner_id) REFERENCES question(id, application_id, owner_id),
    CHECK ((limit_value IS NULL AND limit_unit = 'UNKNOWN') OR (limit_value IS NOT NULL AND limit_unit <> 'UNKNOWN'))
);

CREATE INDEX letter_application_created ON letter_version(application_id, created_at DESC, id);
