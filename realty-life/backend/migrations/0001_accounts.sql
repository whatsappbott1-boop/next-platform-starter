-- Up Migration

CREATE TABLE users (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text        NOT NULL,
  password_hash text        NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_key UNIQUE (email),
  CONSTRAINT users_email_normalized CHECK (email = lower(email) AND char_length(email) BETWEEN 3 AND 254)
);

-- One row per signed-in device. Only hashes of refresh secrets are stored.
-- previous_token_hash lets a client whose refresh response was lost retry once
-- more without being signed out; see docs/SECURITY.md.
CREATE TABLE sessions (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  current_token_hash  bytea       NOT NULL,
  previous_token_hash bytea,
  created_at          timestamptz NOT NULL DEFAULT now(),
  last_used_at        timestamptz NOT NULL DEFAULT now(),
  expires_at          timestamptz NOT NULL,
  revoked_at          timestamptz,
  revoked_reason      text,
  CONSTRAINT sessions_revocation_complete CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL)),
  CONSTRAINT sessions_revoked_reason_valid CHECK (revoked_reason IN ('logout', 'token_reuse'))
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE player_profiles (
  user_id            uuid        PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  display_name       text        NOT NULL,
  camera_sensitivity smallint    NOT NULL DEFAULT 100,
  camera_invert_y    boolean     NOT NULL DEFAULT false,
  -- Optimistic lock for the whole profile resource, character included.
  version            integer     NOT NULL DEFAULT 1,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT player_profiles_display_name_length CHECK (char_length(display_name) BETWEEN 3 AND 20),
  CONSTRAINT player_profiles_camera_sensitivity_range CHECK (camera_sensitivity BETWEEN 10 AND 300),
  CONSTRAINT player_profiles_version_positive CHECK (version > 0)
);
CREATE UNIQUE INDEX player_profiles_display_name_key ON player_profiles (lower(display_name));

-- Option ids come from config/character-catalog.json and are validated by the API.
CREATE TABLE characters (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES player_profiles (user_id) ON DELETE CASCADE,
  body_type  text        NOT NULL,
  skin_tone  text        NOT NULL,
  hair_style text        NOT NULL,
  outfit     text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT characters_user_id_key UNIQUE (user_id)
);

-- Append-only. actor_user_id deliberately has no foreign key: the record must
-- outlive the account it describes.
CREATE TABLE audit_logs (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  actor_user_id uuid,
  action        text        NOT NULL,
  ip            inet,
  details       jsonb       NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_logs_actor_idx ON audit_logs (actor_user_id, id DESC);

CREATE FUNCTION reject_audit_log_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$;
CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_log_change();

-- Down Migration

DROP TABLE audit_logs;
DROP FUNCTION reject_audit_log_change();
DROP TABLE characters;
DROP TABLE player_profiles;
DROP TABLE sessions;
DROP TABLE users;
