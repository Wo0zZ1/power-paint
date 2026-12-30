-- Колокольчик сохраняет ранее полученные уведомления. Для истории нет заданий SMTP.
INSERT INTO notifications.delivery(source, source_id, recipient_id, kind, visible_at, read_at, status)
SELECT 'boards.account_notice', id, recipient_id,
       CASE WHEN revoked THEN 'revoked' WHEN kind LIKE '%_access' THEN 'access' ELSE kind END,
       created_at AT TIME ZONE 'UTC', read_at AT TIME ZONE 'UTC', 'skipped'
FROM boards.account_notice
ON CONFLICT (source,source_id,kind) DO UPDATE SET read_at=excluded.read_at;

INSERT INTO notifications.delivery(source, source_id, recipient_id, kind, visible_at, status)
SELECT 'boards.board_invitation', id, recipient_id, 'invitation', created_at AT TIME ZONE 'UTC','skipped'
FROM boards.board_invitation
ON CONFLICT DO NOTHING;

INSERT INTO notifications.delivery(source, source_id, recipient_id, kind, visible_at, read_at, status)
SELECT 'notebooks.account_notice', id, recipient_id,
       CASE WHEN revoked THEN 'revoked' WHEN kind LIKE '%_access' THEN 'access' ELSE kind END,
       created_at AT TIME ZONE 'UTC', read_at AT TIME ZONE 'UTC', 'skipped'
FROM notebooks.account_notice
ON CONFLICT (source,source_id,kind) DO UPDATE SET read_at=excluded.read_at;

INSERT INTO notifications.delivery(source, source_id, recipient_id, kind, visible_at, status)
SELECT 'notebooks.notebook_invitation', id, recipient_id, 'invitation', created_at AT TIME ZONE 'UTC','skipped'
FROM notebooks.notebook_invitation
ON CONFLICT DO NOTHING;

INSERT INTO notifications.delivery(source,source_id,recipient_id,kind,visible_at,read_at,status)
SELECT 'notebooks.comment_notification', id,recipient_id,kind,created_at AT TIME ZONE 'UTC',
       read_at AT TIME ZONE 'UTC','skipped'
FROM notebooks.comment_notification
ON CONFLICT (source,source_id,kind) DO UPDATE SET read_at=excluded.read_at;

CREATE FUNCTION notifications.capture_inbox() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    origin TEXT := TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME;
BEGIN
    IF TG_OP='UPDATE' THEN
        UPDATE notifications.delivery SET read_at=NEW.read_at AT TIME ZONE 'UTC'
        WHERE source=origin AND source_id=NEW.id AND kind NOT IN ('board_reminder','notebook_reminder');
    ELSIF NEW.kind IN ('welcome','board_trash','notebook_trash') THEN
        INSERT INTO notifications.delivery(source,source_id,recipient_id,kind,visible_at,status)
        VALUES (origin,NEW.id,NEW.recipient_id,NEW.kind,NEW.created_at AT TIME ZONE 'UTC','skipped');
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER inbox_notice AFTER INSERT OR UPDATE OF read_at ON boards.account_notice
    FOR EACH ROW EXECUTE FUNCTION notifications.capture_inbox();
CREATE TRIGGER inbox_notice AFTER INSERT OR UPDATE OF read_at ON notebooks.account_notice
    FOR EACH ROW EXECUTE FUNCTION notifications.capture_inbox();
CREATE TRIGGER inbox_comment AFTER UPDATE OF read_at ON notebooks.comment_notification
    FOR EACH ROW EXECUTE FUNCTION notifications.capture_inbox();

CREATE INDEX delivery_unread_idx ON notifications.delivery(recipient_id,visible_at,id)
    WHERE read_at IS NULL;
