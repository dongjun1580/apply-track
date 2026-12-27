"""Emit a rollback-only V16 -> V17 preservation and budget constraint probe."""
from pathlib import Path
import re
import runpy
import sys


def main():
    root = Path(__file__).resolve().parents[1]
    previous = runpy.run_path(str(root / 'scripts/check-letter-generation-migration.py'))
    versions = {
        int(re.match(r'V(\d+)', path.name)[1]): path
        for path in (root / 'backend/src/main/resources/db/migration').glob('V*__*.sql')
    }
    parts = ['BEGIN; CREATE SCHEMA openai_budget_probe; SET LOCAL search_path TO openai_budget_probe;']
    parts.extend(versions[v].read_text(encoding='utf-8-sig') for v in range(1, 16))
    parts.extend([previous['FIXTURE'], versions[16].read_text(encoding='utf-8-sig'), previous['ASSERTIONS']])
    parts.append("""
CREATE TEMP TABLE legacy_snapshots(table_name text, rows jsonb);
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='openai_budget_probe' LOOP
  EXECUTE format('INSERT INTO legacy_snapshots SELECT %L, coalesce(jsonb_agg(to_jsonb(v) ORDER BY to_jsonb(v)::text), ''[]''::jsonb) FROM %I v', t.tablename, t.tablename);
 END LOOP;
END $$;
""")
    parts.append(versions[17].read_text(encoding='utf-8-sig'))
    parts.append(ASSERTIONS)
    parts.append('ROLLBACK;')
    sys.stdout.buffer.write(('\n'.join(parts) + '\n').encode('utf-8'))


ASSERTIONS = """
DO $$ DECLARE t record; actual jsonb; BEGIN
 FOR t IN SELECT * FROM legacy_snapshots LOOP
  EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY to_jsonb(v)::text), ''[]''::jsonb) FROM %I v', t.table_name) INTO actual;
  IF actual IS DISTINCT FROM t.rows THEN RAISE EXCEPTION 'Legacy data changed: %', t.table_name; END IF;
 END LOOP;
END $$;
SELECT 'PASS V17 preserves all legacy table rows';
INSERT INTO generation_budget_month(period_start, updated_at) VALUES ('2099-01-01',now());
INSERT INTO generation_budget_reservation(id,job_id,application_id,owner_id,period_start,
 policy_version,provider_name,model_name,currency,monthly_limit_micros,per_call_limit_micros,
 input_rate_micros_per_million,output_rate_micros_per_million,input_tokens_upper_bound,
 max_output_tokens,reserved_micros,status,created_at)
SELECT '00000000-0000-0000-0000-000000000090',id,application_id,owner_id,'2099-01-01',
 policy_version,provider_name,model_name,'USD',5000000,100000,750000,4500000,2048,8000,37536,'RESERVED',now()
FROM letter_generation_job WHERE id='00000000-0000-0000-0000-000000000010';
DO $$ BEGIN
 IF (SELECT count(*) FROM generation_budget_reservation) <> 1 THEN RAISE EXCEPTION 'Missing fixture'; END IF;
 BEGIN
  INSERT INTO generation_budget_month(period_start,updated_at) VALUES('2099-01-02',now());
  RAISE EXCEPTION 'Non-month date accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  UPDATE generation_budget_reservation SET reserved_micros=reserved_micros+1;
  RAISE EXCEPTION 'Snapshot mutation accepted';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Generation budget snapshot is immutable' THEN RAISE; END IF;
 END;
 BEGIN
  UPDATE generation_budget_reservation SET status='SETTLED';
  RAISE EXCEPTION 'Settlement without usage accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  DELETE FROM letter_generation_job WHERE id='00000000-0000-0000-0000-000000000010';
  RAISE EXCEPTION 'Reserved job deletion accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN
  INSERT INTO generation_budget_reservation
   SELECT '00000000-0000-0000-0000-000000000091'::uuid,job_id,application_id,owner_id,
   period_start,policy_version,provider_name,model_name,currency,monthly_limit_micros,
   per_call_limit_micros,input_rate_micros_per_million,output_rate_micros_per_million,
   input_tokens_upper_bound,max_output_tokens,reserved_micros,status,input_tokens,
   output_tokens,settled_micros,created_at,held_at,settled_at FROM generation_budget_reservation;
  RAISE EXCEPTION 'Duplicate job reservation accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
SELECT 'PASS budget month / immutable snapshot / state / restrictive FK / unique job constraints';
"""


if __name__ == '__main__':
    main()
