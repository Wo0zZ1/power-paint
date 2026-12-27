CREATE TABLE notebooks.version_job (
    page_id TEXT PRIMARY KEY REFERENCES notebooks.notebook_page(id) ON DELETE CASCADE ON UPDATE CASCADE,
    sequence BIGINT NOT NULL DEFAULT 0,
    first_change TIMESTAMPTZ(3),
    last_change TIMESTAMPTZ(3),
    next_change TIMESTAMPTZ(3),
    available_at TIMESTAMPTZ(3),
    ignore_before TIMESTAMPTZ(3),
    user_id TEXT,
    lease TEXT,
    attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX version_job_available_at_idx ON notebooks.version_job (available_at);
