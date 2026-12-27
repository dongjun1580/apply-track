ALTER TABLE letter_generation_job ADD COLUMN reviewed_transmission_text TEXT;
ALTER TABLE letter_generation_job ADD CONSTRAINT reviewed_transmission_length_check CHECK (
    reviewed_transmission_text IS NULL OR char_length(reviewed_transmission_text) BETWEEN 1 AND 60000);
ALTER TABLE letter_generation_job ADD CONSTRAINT reviewed_transmission_policy_check CHECK (
    policy_version <> 'gemini-free-v1' OR reviewed_transmission_text IS NOT NULL);
ALTER TABLE letter_generation_job DROP CONSTRAINT letter_generation_job_failure_code_check;
ALTER TABLE letter_generation_job ADD CONSTRAINT letter_generation_job_failure_code_check CHECK (
    failure_code IS NULL OR failure_code IN ('OUTPUT_INVALID', 'OUTPUT_LIMIT_EXCEEDED', 'LIMIT_EXCEEDED',
    'BUDGET_EXCEEDED', 'PROVIDER_ERROR', 'TIMEOUT', 'WORKER_INTERRUPTED', 'QUOTA_EXCEEDED'));
CREATE FUNCTION protect_reviewed_generation_transmission() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.reviewed_transmission_text IS DISTINCT FROM OLD.reviewed_transmission_text THEN
        RAISE EXCEPTION 'Reviewed transmission is immutable';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER reviewed_generation_transmission_immutable BEFORE UPDATE ON letter_generation_job
FOR EACH ROW EXECUTE FUNCTION protect_reviewed_generation_transmission();
