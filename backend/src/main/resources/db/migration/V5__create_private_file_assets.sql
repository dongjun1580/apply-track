CREATE TABLE file_asset (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES app_user(id),
    request_id UUID NOT NULL,
    original_name VARCHAR(255) NOT NULL CHECK (length(trim(original_name)) > 0),
    storage_key VARCHAR(80) NOT NULL UNIQUE,
    status VARCHAR(16) NOT NULL CHECK (status IN ('UPLOADING', 'READY', 'FAILED')),
    size_bytes BIGINT,
    media_type VARCHAR(100),
    sha256 VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ready_at TIMESTAMPTZ,
    UNIQUE (owner_id, request_id),
    UNIQUE (id, owner_id),
    CHECK (status <> 'READY' OR (
        size_bytes IS NOT NULL AND size_bytes > 0 AND size_bytes <= 10485760
        AND media_type IS NOT NULL AND media_type IN (
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ) AND sha256 IS NOT NULL AND sha256 ~ '^[0-9a-f]{64}$' AND ready_at IS NOT NULL
    ))
);
