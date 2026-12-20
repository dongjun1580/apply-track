ALTER TABLE job_application ADD CONSTRAINT job_application_owner_identity UNIQUE (id, owner_id);

CREATE TABLE document (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES app_user(id),
    request_id UUID NOT NULL,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('RESUME', 'COVER_LETTER')),
    title VARCHAR(200) NOT NULL CHECK (length(trim(title)) > 0),
    in_library BOOLEAN NOT NULL DEFAULT TRUE,
    revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
    creation_fingerprint VARCHAR(64) NOT NULL CHECK (creation_fingerprint ~ '^[0-9a-f]{64}$'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (owner_id, request_id),
    UNIQUE (id, owner_id),
    UNIQUE (id, owner_id, kind)
);

CREATE TABLE document_version (
    id UUID PRIMARY KEY,
    document_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    file_asset_id UUID NOT NULL,
    version_no INTEGER NOT NULL CHECK (version_no > 0),
    request_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (document_id, owner_id) REFERENCES document(id, owner_id),
    FOREIGN KEY (file_asset_id, owner_id) REFERENCES file_asset(id, owner_id),
    UNIQUE (document_id, version_no),
    UNIQUE (document_id, request_id),
    UNIQUE (id, document_id, owner_id)
);

CREATE TABLE submitted_document (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('RESUME', 'COVER_LETTER')),
    document_id UUID NOT NULL,
    document_version_id UUID NOT NULL,
    request_id UUID NOT NULL,
    request_fingerprint VARCHAR(64) NOT NULL CHECK (request_fingerprint ~ '^[0-9a-f]{64}$'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id, owner_id) REFERENCES job_application(id, owner_id),
    FOREIGN KEY (document_id, owner_id, kind) REFERENCES document(id, owner_id, kind),
    FOREIGN KEY (document_version_id, document_id, owner_id) REFERENCES document_version(id, document_id, owner_id),
    UNIQUE (application_id, kind),
    UNIQUE (owner_id, request_id)
);

CREATE INDEX document_library_idx ON document(owner_id, created_at DESC, id) WHERE in_library;
