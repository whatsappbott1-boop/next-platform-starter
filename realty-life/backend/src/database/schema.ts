import type { ColumnType, Generated, Selectable } from 'kysely';

/** Mirrors migrations/. Update both together. */
export interface Database {
  users: UsersTable;
  sessions: SessionsTable;
  player_profiles: PlayerProfilesTable;
  characters: CharactersTable;
  audit_logs: AuditLogsTable;
}

interface UsersTable {
  id: Generated<string>;
  email: string;
  password_hash: string;
  created_at: Generated<Date>;
}

interface SessionsTable {
  id: Generated<string>;
  user_id: string;
  current_token_hash: Buffer;
  previous_token_hash: Buffer | null;
  created_at: Generated<Date>;
  last_used_at: Generated<Date>;
  expires_at: Date;
  revoked_at: Date | null;
  revoked_reason: 'logout' | 'token_reuse' | null;
}

interface PlayerProfilesTable {
  user_id: string;
  display_name: string;
  camera_sensitivity: Generated<number>;
  camera_invert_y: Generated<boolean>;
  version: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

interface CharactersTable {
  id: Generated<string>;
  user_id: string;
  body_type: string;
  skin_tone: string;
  hair_style: string;
  outfit: string;
  created_at: Generated<Date>;
}

interface AuditLogsTable {
  id: ColumnType<string, never, never>;
  occurred_at: ColumnType<Date, never, never>;
  actor_user_id: string | null;
  action: string;
  ip: string | null;
  details: ColumnType<unknown, string | undefined, never>;
}

export type Session = Selectable<SessionsTable>;
