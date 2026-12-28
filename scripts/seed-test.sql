-- Sample data for a TEST database (docs/TEST-DB.md). Never run it on the live one: it stops if any real user exists.
-- The same story as the design board J0-Data: today = the day it is run. Invented names only, no customer data.
--   psql "$TEST_DB" -v ON_ERROR_STOP=1 -v pw='a password for the four accounts' -f scripts/seed-test.sql
-- Running it again starts the sample project over.
\set ON_ERROR_STOP 1
begin;
select set_config('seed.pw', :'pw', true);
do $$ begin
  if exists (select 1 from auth.users where email not like '%@qc.test') then raise exception 'this database has real users: not a test database'; end if;
end $$;

-- people: PM, two inspectors, foreman
create temp table who(id uuid, email text, name text, base text, rank text) on commit drop;
insert into who values
  ('11111111-0000-4000-8000-000000000001','pm@qc.test','คุณสมศักดิ์','pm','pm'),
  ('11111111-0000-4000-8000-000000000002','inspector@qc.test','วิศวกรสมชาย','foreman','qc'),
  ('11111111-0000-4000-8000-000000000003','inspector2@qc.test','วิศวกรอำนาจ','foreman','qc'),
  ('11111111-0000-4000-8000-000000000004','foreman@qc.test','โฟร์แมนวิชัย','foreman','foreman');
delete from inspection_requests where project_id = 'prj_test';
delete from inspections where project_id = 'prj_test';
delete from projects where id = 'prj_test';
insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new)
select '00000000-0000-0000-0000-000000000000',id,'authenticated','authenticated',email,extensions.crypt(current_setting('seed.pw'),extensions.gen_salt('bf')),now(),
       '{"provider":"email","providers":["email"]}',jsonb_build_object('full_name',name),now(),now(),'','','','' from who
on conflict (id) do update set encrypted_password = excluded.encrypted_password;
insert into auth.identities(id,user_id,provider_id,provider,identity_data,created_at,updated_at)
select id,id,id::text,'email',jsonb_build_object('sub',id::text,'email',email),now(),now() from who on conflict do nothing;
update profiles p set display_name = w.name, joined = true from who w where w.id = p.id;

insert into projects(id,name,site,created_by,zones,categories,calendar) values
  ('prj_test','อาคารพักอาศัย 8 ชั้น','กรุงเทพฯ',(select id from who where base='pm'),'{}',array['เหล็กเสริม','แบบหล่อ / นั่งร้าน','คอนกรีต','งานไฟฟ้า','งานก่ออิฐ'],
   '{"work":[1,2,3,4,5,6],"th":true,"feat":{}}');
update who set base='inspector' where rank='qc' and public.qc_schema() >= 34;
insert into project_members(project_id,user_id,role) select 'prj_test',id,base from who on conflict do nothing;
insert into member_roles(project_id,user_id,role_id) select 'prj_test',id,rank from who on conflict do nothing;

-- sub-items: structure and services on floors 1–8, masonry on floors 1–8
insert into channels(id,project_id,name,category,kind,position,hold) values
  ('ch_test_ann','prj_test','ประกาศ','ทั่วไป','announce',-1,null),('ch_test_room','prj_test','ห้องรวม','แชท','topic',100,null);
insert into channels(id,project_id,name,category,kind,position,hold)
select 'ch_test_s'||n,'prj_test','เสา-คาน-พื้น ชั้น '||n,'งานโครงสร้าง','zone',n,'H' from generate_series(1,8) n union all
select 'ch_test_m'||n,'prj_test','ไฟฟ้า-สุขาภิบาล ชั้น '||n,'งานระบบ','zone',20+n,'W' from generate_series(1,8) n union all
select 'ch_test_a'||n,'prj_test','ก่ออิฐ ชั้น '||n,'งานสถาปัตย์','zone',40+n,null from generate_series(1,8) n;
-- the foreman looks after floors 2–3 only
insert into channel_access(channel_id,role_id,see) select id,'foreman','deny' from channels
  where project_id='prj_test' and kind='zone' and name !~ 'ชั้น [23]$';

insert into contractors(id,project_id,name) values ('ct_test_ksd','prj_test','บจก. ก่อสร้างดี'),('ct_test_el','prj_test','หจก. ไฟฟ้ารุ่งเรือง'),('ct_test_sm','prj_test','ร้านช่างสีมานะ');
do $$ begin   -- contact details exist from migration 032
  if public.qc_schema() >= 32 then
    execute $q$update contractors c set contact=v.a, phone=v.b, trades=v.c from (values
      ('ct_test_ksd','คุณบุญมี','081-234-5678',array['งานโครงสร้าง']),('ct_test_el','คุณวิทยา','089-111-2222',array['งานระบบ']),('ct_test_sm','คุณมานะ','086-333-4444',array['งานสถาปัตย์'])) v(id,a,b,c) where v.id=c.id$q$;
  end if;
end $$;

-- plan: work group › sub-item › steps
insert into plan_tasks(id,project_id,name,lvl,position,start,dur,pct,channel_id,cat,preds) values
  ('pt_test_g1','prj_test','งานโครงสร้าง',0,0,current_date-30,60,0,null,null,'[]'),
  ('pt_test_s2','prj_test','เสา-คาน-พื้น ชั้น 2',1,1,current_date-6,12,0,'ch_test_s2',null,'[]'),
  ('pt_test_fw2','prj_test','แบบหล่อคาน-พื้น ชั้น 2',2,2,current_date-6,5,100,'ch_test_s2','แบบหล่อ / นั่งร้าน','[]'),
  ('pt_test_rb2','prj_test','เหล็กคาน-พื้น ชั้น 2',2,3,current_date-3,4,80,'ch_test_s2','เหล็กเสริม','[]'),
  ('pt_test_co2','prj_test','เทคอนกรีตคาน-พื้น ชั้น 2',2,4,current_date+3,1,0,'ch_test_s2','คอนกรีต','[]'),
  ('pt_test_s3','prj_test','เสา-คาน-พื้น ชั้น 3',1,5,current_date-5,16,0,'ch_test_s3',null,'[]'),
  ('pt_test_rc3','prj_test','เหล็กเสา ชั้น 3',2,6,current_date-5,4,90,'ch_test_s3','เหล็กเสริม','[]'),
  ('pt_test_sh3','prj_test','ค้ำยันคาน-พื้น ชั้น 3',2,7,current_date-2,2,60,'ch_test_s3','แบบหล่อ / นั่งร้าน','[]'),
  ('pt_test_fw3','prj_test','แบบหล่อคาน-พื้น ชั้น 3',2,8,current_date,4,10,'ch_test_s3','แบบหล่อ / นั่งร้าน','[]'),
  ('pt_test_g2','prj_test','งานระบบ',0,9,current_date-10,40,0,null,null,'[]'),
  ('pt_test_m1','prj_test','ไฟฟ้า-สุขาภิบาล ชั้น 1',1,10,current_date-10,10,70,'ch_test_m1','งานไฟฟ้า','[]');
update plan_tasks set hold_channel_id='ch_test_s2' where id='pt_test_co2';

-- reports. The inspector signed them; the checks that need a fix belong to a contractor
insert into inspections(id,project_id,owner_id,docno,insp_date,site,work,meta,sign,extra,created_by) 
select r.id,'prj_test',u.id,r.docno,current_date-r.ago,'กรุงเทพฯ',r.work,
  jsonb_build_object('project','อาคารพักอาศัย 8 ชั้น','docno',r.docno,'date',(current_date-r.ago)::text,'site','กรุงเทพฯ','work',r.work,'inspector',u.name,'contractor',r.ctr,'weather',''),
  jsonb_build_object('inspector',jsonb_build_object('name',u.name,'date',(current_date-r.ago)::text,'lic','สย. 12345','lt','สามัญวิศวกร')),
  jsonb_build_object('v',2,'ntf',r.ntf),u.id
from (values
  ('i_test_fw2','QC-2F-FW-002',1,'แบบหล่อคาน-พื้น ชั้น 2','บจก. ก่อสร้างดี','{}'::jsonb),
  ('i_test_rb2','QC-2F-RB-001',0,'เหล็กคาน-พื้น ชั้น 2','บจก. ก่อสร้างดี','{"b23":{"n":"แจ้ง-2F-011","ct":"ct_test_ksd"},"s205":{"n":"แจ้ง-2F-011","ct":"ct_test_ksd"}}'),
  ('i_test_rc3','QC-3F-RB-004',3,'เหล็กเสา ชั้น 3','บจก. ก่อสร้างดี','{"c31":{"n":"แจ้ง-3F-010","ct":"ct_test_ksd"},"c32":{"n":"แจ้ง-3F-010","ct":"ct_test_ksd"}}'),
  ('i_test_el1','QC-1F-EL-003',1,'ไฟฟ้า-สุขาภิบาล ชั้น 1','หจก. ไฟฟ้ารุ่งเรือง','{}')) r(id,docno,ago,work,ctr,ntf), who u where u.email='inspector@qc.test';
update inspections set extra = jsonb_set(extra,'{ntf}',(select coalesce(jsonb_object_agg(k,v||jsonb_build_object('at',now()-(current_date-insp_date)*interval '1 day','by',owner_id)),'{}') from jsonb_each(extra->'ntf') e(k,v))) where project_id='prj_test';
select set_config('request.jwt.claim.sub',(select id::text from who where base='pm'),true);   -- only a PM may mark a check critical
insert into inspection_items(id,inspection_id,project_id,ord,loc,chk,res,note,cat,severity,due_date,contractor_id) values
  ('i_test_fw2.a','i_test_fw2','prj_test',0,'เสา-คาน-พื้น ชั้น 2','แนวและระดับแบบหล่อ','ok','','แบบหล่อ / นั่งร้าน','',null,null),
  ('i_test_rb2.a','i_test_rb2','prj_test',0,'เสา-คาน-พื้น ชั้น 2 · B2-1','จำนวนและขนาดเหล็กคาน','ok','','เหล็กเสริม','',null,null),
  ('i_test_rb2.b23','i_test_rb2','prj_test',1,'เสา-คาน-พื้น ชั้น 2 · B2-3','ระยะหุ้มคอนกรีตคาน','fix','วัด 2.0 ซม. · แบบ 2.5 ซม.','เหล็กเสริม','major',current_date+3,'ct_test_ksd'),
  ('i_test_rb2.s205','i_test_rb2','prj_test',2,'เสา-คาน-พื้น ชั้น 2 · S2-05','ระยะทาบเหล็กพื้น','fix','วัด 0.40 ม. · แบบ 0.48 ม. (40 เท่า)','เหล็กเสริม','major',current_date+3,'ct_test_ksd'),
  ('i_test_rc3.c31','i_test_rc3','prj_test',0,'เสา-คาน-พื้น ชั้น 3 · C3-1','เหล็กยืนเสา','bad','เหล็กยืนขาด 1 เส้น (พบ 7-DB20 · แบบ 8-DB20)','เหล็กเสริม','critical',current_date-1,'ct_test_ksd'),
  ('i_test_rc3.c32','i_test_rc3','prj_test',1,'เสา-คาน-พื้น ชั้น 3 · C3-2','แนวแบบหล่อเสา','fix','แนวเอียง','แบบหล่อ / นั่งร้าน','major',current_date-1,'ct_test_ksd'),
  ('i_test_el1.a','i_test_el1','prj_test',0,'ไฟฟ้า-สุขาภิบาล ชั้น 1 · ห้อง 101','ระยะท่อร้อยสายไฟ','fix','ท่อชิดท่อน้ำ','งานไฟฟ้า','major',current_date+2,'ct_test_el'),
  ('i_test_el1.b','i_test_el1','prj_test',1,'ไฟฟ้า-สุขาภิบาล ชั้น 1 · ห้อง 102','กล่องต่อสาย','fix','ไม่มีฝาปิด','งานไฟฟ้า','minor',current_date+2,'ct_test_el'),
  ('i_test_el1.c','i_test_el1','prj_test',2,'ไฟฟ้า-สุขาภิบาล ชั้น 1 · ทางเดิน','จุดยึดท่อ','fix','ระยะยึดเกิน','งานไฟฟ้า','minor',current_date+2,'ct_test_el');
select set_config('request.jwt.claim.sub','',true);
-- C3-1 and C3-2 are the foreman's to fix; C3-2 is reported fixed
update inspection_items set assignee_id=(select id from who where rank='foreman') where id in ('i_test_rc3.c31','i_test_rc3.c32');
update inspection_items set contractor_id='ct_test_ksd' where id in ('i_test_rc3.c31','i_test_rc3.c32');
update inspection_items set status='fixed',fixed_note='ปรับแนวแล้ว',fixed_by=(select id from who where rank='foreman') where id='i_test_rc3.c32';

insert into inspection_requests(id,project_id,title,loc,cat,hold,next_step,task_id,requested_by,inspector_id,scheduled_at,status)
select v.id,'prj_test',v.title,v.loc,v.cat,v.hold,v.nxt,v.task,a.id,b.id,(current_date+v.d+v.t) at time zone 'Asia/Bangkok',v.st from (values
  ('req_test_rc3','เหล็กเสา ชั้น 3','เสา-คาน-พื้น ชั้น 3','เหล็กเสริม',true,'','pt_test_rc3','pm@qc.test','inspector@qc.test',0,time '13:00','accepted'),
  ('req_test_sh3','ค้ำยันคาน-พื้น ชั้น 3','เสา-คาน-พื้น ชั้น 3','แบบหล่อ / นั่งร้าน',false,'','pt_test_sh3','pm@qc.test','inspector@qc.test',-1,time '15:00','accepted'),
  ('req_test_fw3','แบบหล่อคาน-พื้น ชั้น 3','เสา-คาน-พื้น ชั้น 3','แบบหล่อ / นั่งร้าน',false,'','pt_test_fw3','foreman@qc.test','inspector@qc.test',1,time '13:00','requested')
) v(id,title,loc,cat,hold,nxt,task,rq,ins,d,t,st) join who a on a.email=v.rq join who b on b.email=v.ins;
do $$ begin   -- from migration 036 on a signature is a row of its own, and the licence belongs to the account
  if public.qc_schema() >= 36 then
    execute $q$update profiles set license_no='สย. 12345', license_type='สามัญวิศวกร', license_expires=current_date+400 where id=(select id from who where email='inspector@qc.test')$q$;
    execute $q$update profiles set license_confirmed_at=now(), license_confirmed_by=(select id from who where base='pm') where id=(select id from who where email='inspector@qc.test')$q$;
    execute $q$insert into inspection_signatures(inspection_id,role,mode,signer_id,recorded_by,signer_name_snap,license_no_snap,license_ok,sig_img,server_at,content_sha256)
      select id,'inspector','self',owner_id,owner_id,'วิศวกรสมชาย','สย. 12345',true,'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',created_at,public.inspection_sha(id) from inspections where project_id='prj_test'$q$;
    execute $q$update inspections set signed_at=now() where project_id='prj_test'$q$;
  end if;
end $$;
insert into messages(client_id,project_id,channel_id,author,body) select 'seed-1','prj_test','ch_test_s2',id,'เหล็กคาน-พื้น ชั้น 2 พบ 2 จุดต้องแก้ ก่อสร้างดีจะแก้เสร็จวันที่ 25' from who where email='inspector@qc.test';
delete from notifications where project_id='prj_test';
commit;
