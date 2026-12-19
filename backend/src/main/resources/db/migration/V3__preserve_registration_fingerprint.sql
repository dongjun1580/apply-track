ALTER TABLE job_application
    ADD COLUMN registration_fingerprint VARCHAR(64),
    ADD CONSTRAINT job_application_fingerprint_format
        CHECK (registration_fingerprint IS NULL OR registration_fingerprint ~ '^[0-9a-f]{64}$');

-- NULL preserves rows created by the pre-fingerprint development schema.
-- New registrations always write a fingerprint. Legacy requests cannot be
-- replayed automatically because the original payload cannot be reconstructed.
