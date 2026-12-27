DO $$
DECLARE
    rec record;
BEGIN
    FOR rec IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'letter_generation_job'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%policy_version%'
    LOOP
        EXECUTE format('ALTER TABLE letter_generation_job DROP CONSTRAINT %I', rec.conname);
    END LOOP;

    FOR rec IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'letter_generation_job'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%failure_code%'
          AND pg_get_constraintdef(oid) LIKE '%WORKER_INTERRUPTED%'
    LOOP
        EXECUTE format('ALTER TABLE letter_generation_job DROP CONSTRAINT %I', rec.conname);
    END LOOP;
END $$;

ALTER TABLE letter_generation_job
    ADD CONSTRAINT letter_generation_job_policy_version_check
    CHECK (char_length(policy_version) BETWEEN 1 AND 32);

ALTER TABLE letter_generation_job
    ADD CONSTRAINT letter_generation_job_failure_code_check
    CHECK (failure_code IS NULL OR failure_code IN (
        'OUTPUT_INVALID', 'OUTPUT_LIMIT_EXCEEDED', 'LIMIT_EXCEEDED',
        'BUDGET_EXCEEDED', 'PROVIDER_ERROR', 'TIMEOUT', 'WORKER_INTERRUPTED'
    ));

CREATE TABLE generation_budget_month (
    period_start DATE PRIMARY KEY,
    spent_micros BIGINT NOT NULL DEFAULT 0 CHECK (spent_micros >= 0),
    reserved_micros BIGINT NOT NULL DEFAULT 0 CHECK (reserved_micros >= 0),
    blocked BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL,
    CHECK (period_start = (date_trunc('month', period_start::timestamp))::date)
);

CREATE TABLE generation_budget_reservation (
    id UUID PRIMARY KEY,
    job_id UUID NOT NULL,
    application_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    period_start DATE NOT NULL REFERENCES generation_budget_month(period_start),
    policy_version VARCHAR(32) NOT NULL CHECK (char_length(policy_version) BETWEEN 1 AND 32),
    provider_name VARCHAR(64) NOT NULL,
    model_name VARCHAR(64) NOT NULL,
    currency VARCHAR(3) NOT NULL CHECK (currency = 'USD'),
    monthly_limit_micros BIGINT NOT NULL CHECK (monthly_limit_micros > 0),
    per_call_limit_micros BIGINT NOT NULL CHECK (per_call_limit_micros > 0),
    input_rate_micros_per_million BIGINT NOT NULL CHECK (input_rate_micros_per_million >= 0),
    output_rate_micros_per_million BIGINT NOT NULL CHECK (output_rate_micros_per_million >= 0),
    input_tokens_upper_bound BIGINT NOT NULL CHECK (input_tokens_upper_bound >= 0),
    max_output_tokens INTEGER NOT NULL CHECK (max_output_tokens > 0),
    reserved_micros BIGINT NOT NULL CHECK (reserved_micros >= 0),
    status VARCHAR(16) NOT NULL CHECK (status IN ('RESERVED', 'HELD', 'SETTLED')),
    input_tokens BIGINT CHECK (input_tokens IS NULL OR input_tokens >= 0),
    output_tokens BIGINT CHECK (output_tokens IS NULL OR output_tokens >= 0),
    settled_micros BIGINT CHECK (settled_micros IS NULL OR settled_micros >= 0),
    created_at TIMESTAMPTZ NOT NULL,
    held_at TIMESTAMPTZ,
    settled_at TIMESTAMPTZ,
    UNIQUE (job_id),
    FOREIGN KEY (job_id, application_id, owner_id)
        REFERENCES letter_generation_job(id, application_id, owner_id),
    CHECK (
        (status = 'RESERVED' AND input_tokens IS NULL AND output_tokens IS NULL
            AND settled_micros IS NULL AND held_at IS NULL AND settled_at IS NULL)
        OR (status = 'HELD' AND input_tokens IS NULL AND output_tokens IS NULL
            AND settled_micros IS NULL AND held_at IS NOT NULL AND settled_at IS NULL)
        OR (status = 'SETTLED' AND input_tokens IS NOT NULL AND output_tokens IS NOT NULL
            AND settled_micros IS NOT NULL AND settled_at IS NOT NULL)
    )
);

CREATE INDEX generation_budget_reservation_period
    ON generation_budget_reservation(period_start, status);

CREATE FUNCTION protect_generation_budget_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.id, NEW.job_id, NEW.application_id, NEW.owner_id, NEW.period_start,
 NEW.policy_version, NEW.provider_name, NEW.model_name, NEW.currency,
 NEW.monthly_limit_micros, NEW.per_call_limit_micros, NEW.input_rate_micros_per_million,
 NEW.output_rate_micros_per_million, NEW.input_tokens_upper_bound, NEW.max_output_tokens,
 NEW.reserved_micros, NEW.created_at) IS DISTINCT FROM ROW(OLD.id, OLD.job_id,
 OLD.application_id, OLD.owner_id, OLD.period_start, OLD.policy_version, OLD.provider_name,
 OLD.model_name, OLD.currency, OLD.monthly_limit_micros, OLD.per_call_limit_micros,
 OLD.input_rate_micros_per_million, OLD.output_rate_micros_per_million,
 OLD.input_tokens_upper_bound, OLD.max_output_tokens, OLD.reserved_micros, OLD.created_at)
 THEN RAISE EXCEPTION 'Generation budget snapshot is immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER generation_budget_snapshot_immutable BEFORE UPDATE ON generation_budget_reservation
 FOR EACH ROW EXECUTE FUNCTION protect_generation_budget_snapshot();