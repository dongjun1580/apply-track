ALTER TABLE document_version ADD CONSTRAINT document_version_exact_file_identity
    UNIQUE (id, document_id, owner_id, file_asset_id);

CREATE TABLE content_extraction (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL,
    kind VARCHAR(24) NOT NULL DEFAULT 'DOCUMENT_TEXT' CHECK (kind = 'DOCUMENT_TEXT'),
    document_id UUID NOT NULL,
    document_version_id UUID NOT NULL,
    file_asset_id UUID NOT NULL,
    version_no INTEGER NOT NULL CHECK (version_no > 0),
    original_name VARCHAR(255) NOT NULL,
    media_type VARCHAR(100) NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size > 0 AND file_size <= 10485760),
    file_created_at TIMESTAMPTZ NOT NULL,
    request_id UUID NOT NULL,
    creation_fingerprint VARCHAR(64) NOT NULL CHECK (creation_fingerprint ~ '^[0-9a-f]{64}$'),
    retry_of UUID,
    status VARCHAR(16) NOT NULL CHECK (status IN ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED')),
    engine VARCHAR(64) NOT NULL,
    pipeline_version VARCHAR(32) NOT NULL DEFAULT 'doc-text-v1' CHECK (pipeline_version = 'doc-text-v1'),
    extracted_text TEXT,
    char_count INTEGER CHECK (char_count > 0 AND char_count <= 100000),
    page_count INTEGER CHECK (page_count > 0 AND page_count <= 100),
    completeness VARCHAR(16) CHECK (completeness = 'UNVERIFIED'),
    warnings TEXT NOT NULL DEFAULT '[]',
    failure_code VARCHAR(40),
    reviewed BOOLEAN NOT NULL DEFAULT FALSE,
    revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
    reviewed_at TIMESTAMPTZ,
    claim_token UUID,
    claim_generation BIGINT NOT NULL DEFAULT 0 CHECK (claim_generation >= 0),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0 AND attempt_count <= 3),
    lease_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    FOREIGN KEY (document_version_id, document_id, owner_id, file_asset_id)
        REFERENCES document_version(id, document_id, owner_id, file_asset_id),
    UNIQUE (owner_id, kind, request_id),
    UNIQUE (id, owner_id, document_version_id),
    FOREIGN KEY (retry_of, owner_id, document_version_id)
        REFERENCES content_extraction(id, owner_id, document_version_id),
    CHECK (retry_of IS NULL OR retry_of <> id),
    CHECK (reviewed = (reviewed_at IS NOT NULL)),
    CHECK (NOT reviewed OR status = 'SUCCEEDED'),
    CHECK ((status = 'RUNNING' AND claim_token IS NOT NULL AND lease_until IS NOT NULL)
        OR (status <> 'RUNNING' AND claim_token IS NULL AND lease_until IS NULL)),
    CHECK ((status IN ('SUCCEEDED', 'FAILED')) = (finished_at IS NOT NULL)),
    CHECK ((status = 'FAILED') = (failure_code IS NOT NULL)),
    CHECK ((status = 'SUCCEEDED' AND extracted_text IS NOT NULL AND char_count IS NOT NULL AND completeness IS NOT NULL)
        OR (status <> 'SUCCEEDED' AND extracted_text IS NULL AND char_count IS NULL AND page_count IS NULL AND completeness IS NULL))
);
CREATE UNIQUE INDEX content_extraction_one_active_version ON content_extraction(owner_id, document_version_id)
    WHERE status IN ('QUEUED', 'RUNNING');
CREATE INDEX content_extraction_version_order ON content_extraction(owner_id, document_version_id, created_at DESC, id);
CREATE INDEX content_extraction_pending ON content_extraction(created_at, id) WHERE status = 'QUEUED';
CREATE INDEX content_extraction_expired ON content_extraction(lease_until, id) WHERE status = 'RUNNING';
