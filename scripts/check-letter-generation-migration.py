"""Emit a rollback-only V15 -> V16 preservation/constraint probe for psql.

Run from the repository root and pipe stdout to psql with ON_ERROR_STOP=1.
This does not connect to a database or read environment/credential files.
"""
from pathlib import Path
import re
import sys


def main():
    folder = Path(__file__).resolve().parents[1] / 'backend/src/main/resources/db/migration'
    files = sorted(folder.glob('V*__*.sql'), key=lambda p: int(re.match(r'V(\d+)', p.name)[1]))
    versions = {int(re.match(r'V(\d+)', p.name)[1]): p for p in files}
    if any(version not in versions for version in range(1, 17)):
        raise SystemExit('Probe requires migrations V1 through V16.')
    parts = ['BEGIN; CREATE SCHEMA letter_generation_migration_probe; SET LOCAL search_path TO letter_generation_migration_probe;']
    parts.extend(versions[v].read_text(encoding='utf-8-sig') for v in range(1, 16))
    parts.append(FIXTURE)
    parts.append(versions[16].read_text(encoding='utf-8-sig'))
    parts.append(ASSERTIONS)
    parts.append('ROLLBACK;')
    sys.stdout.buffer.write(('\n'.join(parts) + '\n').encode('utf-8'))


FIXTURE = """
INSERT INTO app_user(id) VALUES('00000000-0000-0000-0000-000000000001');
INSERT INTO job_application(id,owner_id,request_id,company_name,posting_title,deadline_kind,submission_status)
VALUES('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','Synthetic','Preservation','UNKNOWN','PREPARING');
INSERT INTO letter_version(id,application_id,owner_id,request_id,preparation_revision,origin,status,company_name,posting_title)
VALUES('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003',0,'MANUAL','DRAFT','Synthetic','Draft');
INSERT INTO letter_version(id,application_id,owner_id,request_id,preparation_revision,origin,status,confirmed_at,company_name,posting_title)
VALUES('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004',0,'MANUAL','CONFIRMED',now(),'Synthetic','Confirmed');
INSERT INTO submitted_document(id,application_id,owner_id,kind,letter_version_id,request_id,request_fingerprint)
VALUES('00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','COVER_LETTER','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000005',repeat('a',64));
CREATE TEMP TABLE before_letters AS SELECT id,to_jsonb(v) snapshot FROM letter_version v;
CREATE TEMP TABLE before_submitted AS SELECT id,to_jsonb(v) snapshot FROM submitted_document v;
INSERT INTO file_asset(id,owner_id,request_id,original_name,storage_key,status,size_bytes,media_type,sha256,ready_at)
VALUES('00000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000006','synthetic.pdf','generation-migration', 'READY',128,'application/pdf',repeat('a',64),now());
INSERT INTO document(id,owner_id,request_id,kind,title,creation_fingerprint)
VALUES('00000000-0000-0000-0000-000000000007','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000007','RESUME','Synthetic',repeat('a',64));
INSERT INTO document_version(id,document_id,owner_id,file_asset_id,version_no,request_id)
VALUES('00000000-0000-0000-0000-000000000008','00000000-0000-0000-0000-000000000007','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000006',1,'00000000-0000-0000-0000-000000000008');
INSERT INTO content_extraction(id,owner_id,document_id,document_version_id,file_asset_id,version_no,original_name,media_type,file_size,file_created_at,request_id,creation_fingerprint,status,engine,extracted_text,char_count,page_count,completeness,reviewed,reviewed_at,revision,started_at,finished_at)
VALUES('00000000-0000-0000-0000-000000000009','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000007','00000000-0000-0000-0000-000000000008','00000000-0000-0000-0000-000000000006',1,'synthetic.pdf','application/pdf',128,now(),'00000000-0000-0000-0000-000000000009',repeat('a',64),'SUCCEEDED','pdfbox-3.0.8','hello',5,1,'UNVERIFIED',true,now(),1,now(),now());
CREATE TEMP TABLE before_extraction AS SELECT id,to_jsonb(v) snapshot FROM content_extraction v;
"""

ASSERTIONS = """
DO $$ BEGIN
 IF (SELECT count(*) FROM letter_version) <> 2 THEN RAISE EXCEPTION 'existing letters lost'; END IF;
 IF EXISTS (SELECT 1 FROM before_letters b JOIN letter_version v USING(id)
 WHERE NOT to_jsonb(v) @> b.snapshot) THEN RAISE EXCEPTION 'existing letter fields changed'; END IF;
 IF EXISTS (SELECT 1 FROM before_submitted b JOIN submitted_document v USING(id)
 WHERE to_jsonb(v) <> b.snapshot) THEN RAISE EXCEPTION 'submitted reference changed'; END IF;
END $$;
SELECT 'PASS manual draft / confirmed letter / submitted reference preserved';
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM before_extraction b JOIN content_extraction v USING(id)
 WHERE to_jsonb(v) <> b.snapshot) THEN RAISE EXCEPTION 'reviewed extraction changed'; END IF;
END $$;
SELECT 'PASS reviewed extraction preserved';
INSERT INTO letter_generation_job(id,application_id,owner_id,request_id,creation_fingerprint,application_revision,preparation_revision,policy_version,incomplete_source_acknowledged,external_transmission_confirmed,possible_duplicate_cost_acknowledged,status,provider_name,model_name,company_name,posting_title)
VALUES('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000010',repeat('b',64),0,0,'letter-generation-v1',true,true,false,'QUEUED','test-only','synthetic-model','Synthetic','Generation');
INSERT INTO letter_generation_input(job_id,application_id,owner_id,kind,document_id,document_version_id,file_asset_id,version_no,document_title,extraction_id,review_revision)
VALUES('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','RESUME','00000000-0000-0000-0000-000000000007','00000000-0000-0000-0000-000000000008','00000000-0000-0000-0000-000000000006',1,'Synthetic','00000000-0000-0000-0000-000000000009',1);
DO $$ BEGIN
 BEGIN
 UPDATE letter_generation_input SET extraction_id='00000000-0000-0000-0000-000000000008';
 RAISE EXCEPTION 'missing extraction FK';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN
 UPDATE letter_generation_input SET file_asset_id='00000000-0000-0000-0000-000000000008';
 RAISE EXCEPTION 'missing exact file FK';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN
 INSERT INTO letter_generation_job(id,application_id,owner_id,request_id,creation_fingerprint,application_revision,preparation_revision,policy_version,incomplete_source_acknowledged,external_transmission_confirmed,possible_duplicate_cost_acknowledged,status,provider_name,model_name,company_name,posting_title)
 VALUES('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011',repeat('b',64),0,0,'letter-generation-v1',true,true,false,'QUEUED','test-only','synthetic-model','Synthetic','Generation');
 RAISE EXCEPTION 'missing active job uniqueness';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
 UPDATE letter_generation_job SET status='DISPATCHED';
 RAISE EXCEPTION 'missing dispatched state check';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SELECT 'PASS exact extraction/file FK / active quota uniqueness / dispatched state check';
INSERT INTO letter_version(id,application_id,owner_id,request_id,preparation_revision,origin,status,company_name,posting_title,generation_job_id)
VALUES('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000012',0,'AI','DRAFT','Synthetic','AI import','00000000-0000-0000-0000-000000000010');
INSERT INTO letter_version(id,application_id,owner_id,request_id,preparation_revision,origin,status,company_name,posting_title,generation_job_id,parent_letter_id)
VALUES('00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000013',0,'AI','DRAFT','Synthetic','AI fork','00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000012');
DO $$ BEGIN
 BEGIN
 UPDATE letter_version SET generation_job_id=NULL WHERE id='00000000-0000-0000-0000-000000000012';
 RAISE EXCEPTION 'AI provenance nullable';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
 INSERT INTO letter_version(id,application_id,owner_id,request_id,preparation_revision,origin,status,company_name,posting_title,generation_job_id)
 VALUES('00000000-0000-0000-0000-000000000014','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000014',0,'AI','DRAFT','Synthetic','Duplicate import','00000000-0000-0000-0000-000000000010');
 RAISE EXCEPTION 'duplicate AI import allowed';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
 UPDATE letter_version SET generation_job_id='00000000-0000-0000-0000-000000000010' WHERE id='00000000-0000-0000-0000-000000000003';
 RAISE EXCEPTION 'manual AI provenance allowed';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SELECT 'PASS AI provenance required / root import unique / fork lineage retained / manual provenance rejected';
"""


if __name__ == '__main__':
    main()
