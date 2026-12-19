CREATE TABLE app_user (
    id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE external_identity (
    provider VARCHAR(32) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    user_id UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (provider, subject),
    CONSTRAINT external_identity_google CHECK (provider = 'google'),
    CONSTRAINT external_identity_subject CHECK (length(trim(subject)) > 0)
);

CREATE INDEX external_identity_user_idx ON external_identity(user_id);
