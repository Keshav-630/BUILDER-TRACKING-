-- Data protection enforced by the database itself, not just the app.
-- 1) Business rows can never be hard-deleted. The app "deletes" by setting deletedAt.
--    A maintenance DBA can bypass with: SET LOCAL app.allow_hard_delete = 'on';
-- 2) The audit log is append-only: no UPDATE, no DELETE.

CREATE OR REPLACE FUNCTION bt_block_delete() RETURNS trigger AS $$
BEGIN
  IF coalesce(current_setting('app.allow_hard_delete', true), '') = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Hard delete is not allowed on %. Use the recycle bin (deletedAt).', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION bt_audit_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only';
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'User','Site','PaymentStage','ClientPayment','ExtraWork','Expense','PettyCash',
    'LabourTeam','Worker','TeamAssignment','Attendance','LabourPayment','Vendor',
    'Purchase','VendorPayment','MaterialTransfer','DailyUpdate','Photo','Task'
  ] LOOP
    EXECUTE format('CREATE TRIGGER bt_no_delete BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION bt_block_delete()', t);
  END LOOP;
END $$;

CREATE TRIGGER bt_audit_no_update BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION bt_audit_append_only();
