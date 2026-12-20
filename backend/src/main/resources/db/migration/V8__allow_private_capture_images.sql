ALTER TABLE file_asset DROP CONSTRAINT file_asset_check;
ALTER TABLE file_asset ADD CONSTRAINT file_asset_ready_content CHECK (status <> 'READY' OR (
    size_bytes IS NOT NULL AND size_bytes > 0 AND size_bytes <= 10485760
    AND media_type IS NOT NULL AND media_type IN (
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'image/png',
        'image/jpeg'
    ) AND sha256 IS NOT NULL AND sha256 ~ '^[0-9a-f]{64}$' AND ready_at IS NOT NULL
));
