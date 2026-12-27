"""Emit a rollback-only V17 -> V18 legacy preservation/privacy snapshot probe."""
from pathlib import Path
import re
import runpy
import sys


def main():
    root = Path(__file__).resolve().parents[1]
    fixture = runpy.run_path(str(root / 'scripts/check-letter-generation-migration.py'))
    versions = {
        int(re.match(r'V(\d+)', path.name)[1]): path
        for path in (root / 'backend/src/main/resources/db/migration').glob('V*__*.sql')
    }
    if any(v not in versions for v in range(1, 19)):
        raise SystemExit('Probe requires V1 through V18.')
    parts = ['BEGIN; CREATE SCHEMA reviewed_transmission_probe; SET LOCAL search_path TO reviewed_transmission_probe;']
    parts.extend(versions[v].read_text(encoding='utf-8-sig') for v in range(1, 16))
    parts.extend([fixture['FIXTURE'], versions[16].read_text(encoding='utf-8-sig'), fixture['ASSERTIONS'], versions[17].read_text(encoding='utf-8-sig')])
    parts.append("""
UPDATE letter_generation_job SET status='FAILED',failure_code='WORKER_INTERRUPTED',finished_at=now()
 WHERE id='00000000-0000-0000-0000-000000000010';
CREATE TEMP TABLE legacy_snapshots(table_name text, rows jsonb);
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='reviewed_transmission_probe' LOOP
  EXECUTE format('INSERT INTO legacy_snapshots SELECT %L, coalesce(jsonb_agg(to_jsonb(v)), ''[]''::jsonb) FROM %I v',t.tablename,t.tablename);
 END LOOP;
END $$;
""")
    parts.extend([versions[18].read_text(encoding='utf-8-sig'), ASSERTIONS, 'ROLLBACK;'])
    sys.stdout.buffer.write(('\n'.join(parts) + '\n').encode('utf-8'))


ASSERTIONS = """
DO $$ DECLARE t record; actual jsonb; BEGIN
 FOR t IN SELECT * FROM legacy_snapshots LOOP
  EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(v)), ''[]''::jsonb) FROM %I v',t.table_name) INTO actual;
  IF jsonb_array_length(actual) <> jsonb_array_length(t.rows) OR NOT actual @> t.rows
  THEN RAISE EXCEPTION 'Legacy data changed: %',t.table_name; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM letter_generation_job WHERE reviewed_transmission_text IS NOT NULL)
 THEN RAISE EXCEPTION 'Legacy payload invented'; END IF;
END $$;
SELECT 'PASS V18 preserves all legacy rows and leaves original jobs without invented text';
INSERT INTO letter_generation_job(id,application_id,owner_id,request_id,creation_fingerprint,
 application_revision,preparation_revision,policy_version,incomplete_source_acknowledged,
 external_transmission_confirmed,possible_duplicate_cost_acknowledged,status,provider_name,
 model_name,company_name,posting_title,reviewed_transmission_text)
VALUES('00000000-0000-0000-0000-000000000088','00000000-0000-0000-0000-000000000002',
 '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000088',
 repeat('c',64),0,0,'gemini-free-v1',true,true,false,'QUEUED','Google Gemini',
 'gemini-3.5-flash-lite','Synthetic','Synthetic','Reviewed synthetic context');
DO $$ BEGIN
 BEGIN
  UPDATE letter_generation_job SET reviewed_transmission_text='changed'
   WHERE id='00000000-0000-0000-0000-000000000088';
  RAISE EXCEPTION 'Reviewed text mutation accepted';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM='Reviewed text mutation accepted' THEN RAISE; END IF;
 END;
 BEGIN
  INSERT INTO letter_generation_job(id,application_id,owner_id,request_id,creation_fingerprint,
   application_revision,preparation_revision,policy_version,incomplete_source_acknowledged,
   external_transmission_confirmed,possible_duplicate_cost_acknowledged,status,provider_name,
   model_name,company_name,posting_title,failure_code,finished_at)
  VALUES('00000000-0000-0000-0000-000000000089','00000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000089',
   repeat('d',64),0,0,'gemini-free-v1',true,true,false,'FAILED','Google Gemini',
   'gemini-3.5-flash-lite','Synthetic','Synthetic','PROVIDER_ERROR',now());
  RAISE EXCEPTION 'Missing privacy text accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SELECT 'PASS reviewed transmission is immutable and Gemini requires approved text';
"""


if __name__ == '__main__':
    main()
