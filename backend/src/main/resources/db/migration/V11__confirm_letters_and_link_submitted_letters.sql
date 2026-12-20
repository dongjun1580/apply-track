ALTER TABLE letter_version DROP CONSTRAINT letter_version_status_check;
ALTER TABLE letter_version ADD COLUMN confirmed_at TIMESTAMPTZ;
ALTER TABLE letter_version ADD COLUMN parent_letter_id UUID;
ALTER TABLE letter_version ADD CONSTRAINT letter_version_status_check CHECK (status IN ('DRAFT', 'CONFIRMED'));
ALTER TABLE letter_version ADD CONSTRAINT letter_version_confirmation_check
    CHECK ((status = 'DRAFT' AND confirmed_at IS NULL) OR (status = 'CONFIRMED' AND confirmed_at IS NOT NULL));
ALTER TABLE letter_version ADD CONSTRAINT letter_version_parent_identity
    FOREIGN KEY (parent_letter_id, application_id, owner_id) REFERENCES letter_version(id, application_id, owner_id);
ALTER TABLE letter_version ADD CONSTRAINT letter_version_parent_not_self CHECK (parent_letter_id IS NULL OR parent_letter_id <> id);

ALTER TABLE submitted_document ALTER COLUMN document_id DROP NOT NULL;
ALTER TABLE submitted_document ALTER COLUMN document_version_id DROP NOT NULL;
ALTER TABLE submitted_document ADD COLUMN letter_version_id UUID;
ALTER TABLE submitted_document ADD CONSTRAINT submitted_document_letter_identity
    FOREIGN KEY (letter_version_id, application_id, owner_id) REFERENCES letter_version(id, application_id, owner_id);
ALTER TABLE submitted_document ADD CONSTRAINT submitted_document_exact_source CHECK (
    (document_id IS NOT NULL AND document_version_id IS NOT NULL AND letter_version_id IS NULL)
    OR (document_id IS NULL AND document_version_id IS NULL AND letter_version_id IS NOT NULL AND kind = 'COVER_LETTER')
);
