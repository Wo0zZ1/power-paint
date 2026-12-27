CREATE TABLE collab.page_change_event (
    sequence BIGSERIAL PRIMARY KEY,
    page_id TEXT NOT NULL,
    user_id TEXT,
    persisted_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    available_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX page_change_event_available_at_idx ON collab.page_change_event (available_at);
CREATE INDEX page_change_event_page_id_sequence_idx ON collab.page_change_event (page_id, sequence);
