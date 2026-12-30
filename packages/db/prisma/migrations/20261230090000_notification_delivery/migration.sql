CREATE SCHEMA notifications;

ALTER TABLE boards.account_notice ADD COLUMN revoked BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE notebooks.account_notice ADD COLUMN revoked BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE notifications.preference (
    user_id TEXT PRIMARY KEY,
    settings JSONB NOT NULL
);

CREATE TABLE notifications.delivery (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    recipient_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    visible_at TIMESTAMPTZ(3) NOT NULL,
    expires_at TIMESTAMPTZ(3),
    read_at TIMESTAMPTZ(3),
    next_attempt_at TIMESTAMPTZ(3),
    lease UUID,
    attempts INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'queued',
    UNIQUE (source, source_id, kind)
);

CREATE INDEX delivery_next_attempt_at_id_idx ON notifications.delivery(next_attempt_at, id);
CREATE INDEX delivery_recipient_id_visible_at_id_idx ON notifications.delivery(recipient_id, visible_at, id);

-- В очередь попадают только технические идентификаторы. Запись откатывается вместе с событием.
CREATE FUNCTION notifications.enqueue(
    origin TEXT, event_id TEXT, recipient TEXT, event_kind TEXT,
    due TIMESTAMPTZ DEFAULT now(), deadline TIMESTAMPTZ DEFAULT NULL
) RETURNS void LANGUAGE sql AS $$
    INSERT INTO notifications.delivery
        (source, source_id, recipient_id, kind, visible_at, expires_at, next_attempt_at)
    VALUES (origin, event_id, recipient, event_kind, due, deadline, due)
    ON CONFLICT (source, source_id, kind) DO NOTHING;
$$;

CREATE FUNCTION notifications.capture() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    origin TEXT := TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME;
    event_kind TEXT;
    deadline TIMESTAMPTZ;
BEGIN
    IF TG_OP = 'DELETE' THEN
        -- Восстановление, отзыв приглашения и каскад при удалении отменяют ожидающее задание.
        DELETE FROM notifications.delivery WHERE source = origin AND source_id = OLD.id;
        RETURN OLD;
    END IF;
    IF TG_TABLE_NAME = 'account_notice' THEN
        IF NEW.kind IN ('board_trash', 'notebook_trash') THEN
            deadline := (NEW.created_at AT TIME ZONE 'UTC') + INTERVAL '720 hours';
            event_kind := replace(NEW.kind, '_trash', '_reminder');
            PERFORM notifications.enqueue(origin, NEW.id, NEW.recipient_id, event_kind,
                deadline - INTERVAL '168 hours', deadline);
            RETURN NEW;
        ELSIF NEW.kind IN ('board_access', 'workspace_access', 'notebook_access') THEN
            event_kind := CASE WHEN NEW.revoked THEN 'revoked' ELSE 'access' END;
        ELSIF NEW.kind IN ('board_deleted', 'notebook_deleted') THEN
            event_kind := NEW.kind;
        ELSE
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'comment_notification' THEN
        event_kind := NEW.kind;
    ELSE
        event_kind := 'invitation';
    END IF;
    PERFORM notifications.enqueue(origin, NEW.id, NEW.recipient_id, event_kind);
    RETURN NEW;
END $$;

-- Срок начинается с переноса в корзину, даже при отложенной записи события.
CREATE OR REPLACE FUNCTION boards.notice_trash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO boards.account_notice(id, recipient_id, kind, trash_id, created_at)
    SELECT gen_random_uuid()::text, owner_id, 'board_trash', NEW.resource_id, NEW.deleted_at
    FROM boards.board WHERE id = NEW.resource_id;
    RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION notebooks.notice_trash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO notebooks.account_notice(id, recipient_id, kind, trash_id, created_at)
    SELECT gen_random_uuid()::text, owner_id, 'notebook_trash', NEW.resource_id, NEW.deleted_at
    FROM notebooks.notebook WHERE id = NEW.resource_id;
    RETURN NEW;
END $$;

CREATE TRIGGER mail_notice AFTER INSERT OR DELETE ON boards.account_notice
    FOR EACH ROW EXECUTE FUNCTION notifications.capture();
CREATE TRIGGER mail_notice AFTER INSERT OR DELETE ON notebooks.account_notice
    FOR EACH ROW EXECUTE FUNCTION notifications.capture();
CREATE TRIGGER mail_invitation AFTER INSERT OR DELETE ON boards.board_invitation
    FOR EACH ROW EXECUTE FUNCTION notifications.capture();
CREATE TRIGGER mail_invitation AFTER INSERT OR DELETE ON notebooks.notebook_invitation
    FOR EACH ROW EXECUTE FUNCTION notifications.capture();
CREATE TRIGGER mail_comment AFTER INSERT OR DELETE ON notebooks.comment_notification
    FOR EACH ROW EXECUTE FUNCTION notifications.capture();

CREATE FUNCTION notifications.password_changed() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    PERFORM notifications.enqueue('auth.password', gen_random_uuid()::text, NEW.id, 'password_changed');
    RETURN NEW;
END $$;

CREATE TRIGGER mail_password AFTER UPDATE OF password ON auth."user"
    FOR EACH ROW WHEN (OLD.password IS DISTINCT FROM NEW.password)
    EXECUTE FUNCTION notifications.password_changed();
