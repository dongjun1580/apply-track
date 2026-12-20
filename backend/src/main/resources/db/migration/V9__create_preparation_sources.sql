CREATE TABLE preparation_source (
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('RESUME', 'COVER_LETTER')),
    document_id UUID NOT NULL,
    document_version_id UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (application_id, kind),
    FOREIGN KEY (application_id, owner_id) REFERENCES job_application(id, owner_id),
    FOREIGN KEY (document_id, owner_id, kind) REFERENCES document(id, owner_id, kind),
    FOREIGN KEY (document_version_id, document_id, owner_id) REFERENCES document_version(id, document_id, owner_id)
);
