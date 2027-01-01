import { SignJWT, UnsecuredJWT } from 'jose';
import { sql } from 'kysely';
import type { AuthTokens } from '../src/auth/auth.service.js';
import { newPlayer, PASSWORD, TEST_JWT_SECRET, TestApp } from './app.js';

let app: TestApp;
beforeAll(async () => {
  app = await TestApp.start();
});
afterAll(() => app.stop());

const sessionIdOf = (refreshToken: string) => refreshToken.split('.')[0]!;
const tokensOf = (response: { body: unknown }) => response.body as AuthTokens;

describe('registration', () => {
  it('creates an account whose token opens its own profile', async () => {
    const player = newPlayer();
    const response = await app.register(player).expect(201);
    expect(response.body).toEqual({
      accessToken: expect.any(String),
      accessTokenExpiresIn: 900,
      refreshToken: expect.any(String),
    });
    const profile = await app.getProfile(tokensOf(response).accessToken).expect(200);
    expect(profile.body.displayName).toBe(player.displayName);
  });

  it('stores neither the password nor the refresh token in the clear', async () => {
    const player = await app.signUp();
    const user = await app.db
      .selectFrom('users')
      .selectAll()
      .where('email', '=', player.email)
      .executeTakeFirstOrThrow();
    expect(user.password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);

    const session = await app.db
      .selectFrom('sessions')
      .selectAll()
      .where('user_id', '=', user.id)
      .executeTakeFirstOrThrow();
    expect(session.current_token_hash).toHaveLength(32);
    expect(JSON.stringify(session)).not.toContain(player.refreshToken.split('.')[1]);
  });

  it('treats emails and display names as case-insensitive', async () => {
    const player = await app.signUp();
    const sameEmail = await app.register({ email: player.email.toUpperCase() }).expect(409);
    expect(sameEmail.body.error.code).toBe('EMAIL_TAKEN');
    const sameName = await app.register({ displayName: player.displayName.toUpperCase() }).expect(409);
    expect(sameName.body.error.code).toBe('DISPLAY_NAME_TAKEN');
    await app.login(player.email.toUpperCase()).expect(200);
  });

  it('leaves no account behind when the display name is taken', async () => {
    const existing = await app.signUp();
    const { email } = newPlayer();
    await app.register({ email, displayName: existing.displayName }).expect(409);
    await app.register({ email }).expect(201);
  });

  it('creates one account when the same registration arrives in parallel', async () => {
    const player = newPlayer();
    const statuses = (await Promise.all(Array.from({ length: 5 }, () => app.register(player)))).map(
      (response) => response.status,
    );
    expect(statuses.filter((status) => status === 201)).toHaveLength(1);
    expect(statuses.filter((status) => status === 409)).toHaveLength(4);
  });

  it.each([
    ['a malformed email', { email: 'not-an-email' }, 'email'],
    ['a short password', { password: 'short' }, 'password'],
    ['an oversized password', { password: 'x'.repeat(129) }, 'password'],
    ['a short display name', { displayName: 'ab' }, 'displayName'],
    ['a long display name', { displayName: 'a'.repeat(21) }, 'displayName'],
    ['markup in the display name', { displayName: '<b>Bob</b>' }, 'displayName'],
    ['doubled spaces in the display name', { displayName: 'Bob  Smith' }, 'displayName'],
  ])('rejects %s', async (_, overrides, field) => {
    const response = await app.register(overrides).expect(422);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
    expect(response.body.error.details[0].field).toBe(field);
  });

  it('accepts non-Latin display names', async () => {
    const suffix = crypto.randomUUID().slice(0, 6);
    await app.register({ displayName: `Çağrı Işık ${suffix}` }).expect(201);
  });

  it('rejects fields the client has no business sending', async () => {
    await app.register({ balance: 1_000_000 }).expect(422);
  });
});

describe('login', () => {
  it('does not reveal whether an email is registered', async () => {
    const player = await app.signUp();
    const wrongPassword = await app.login(player.email, 'wrong password').expect(401);
    const unknownEmail = await app.login(newPlayer().email).expect(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('opens an independent session per device', async () => {
    const phone = await app.signUp();
    const tablet = tokensOf(await app.login(phone.email).expect(200));
    await app.http.post('/v1/auth/logout').set('Authorization', `Bearer ${phone.accessToken}`).expect(204);

    await app.getProfile(phone.accessToken).expect(401);
    await app.refresh(phone.refreshToken).expect(401);
    await app.getProfile(tablet.accessToken).expect(200);
  });
});

describe('access tokens', () => {
  it('are required', async () => {
    const response = await app.http.get('/v1/profile').expect(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('are rejected when forged, unsigned, expired or meant for another audience', async () => {
    const player = await app.signUp();
    const claims = { sid: sessionIdOf(player.refreshToken) };
    const { userId } = (await app.getProfile(player.accessToken).expect(200)).body;
    const signed = (
      overrides: { secret?: string; audience?: string; expires?: string; subject?: string } = {},
    ) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(overrides.subject ?? userId)
        .setIssuer('realty-life')
        .setAudience(overrides.audience ?? 'realty-life-api')
        .setExpirationTime(overrides.expires ?? '5m')
        .sign(new TextEncoder().encode(overrides.secret ?? TEST_JWT_SECRET));

    // Proves the helper builds tokens that would pass, so each failure below has the intended cause.
    await app.getProfile(await signed()).expect(200);

    const unsigned = new UnsecuredJWT(claims)
      .setSubject(userId)
      .setIssuer('realty-life')
      .setAudience('realty-life-api')
      .setExpirationTime('5m')
      .encode();
    for (const token of [
      'garbage',
      unsigned,
      await signed({ secret: 'another-secret-another-secret-another' }),
      await signed({ expires: '-1m' }),
      await signed({ audience: 'something-else' }),
      await signed({ subject: crypto.randomUUID() }),
    ]) {
      await app.getProfile(token).expect(401);
    }
  });
});

describe('refresh', () => {
  it('rotates the refresh token', async () => {
    const first = await app.signUp();
    const second = tokensOf(await app.refresh(first.refreshToken).expect(200));
    expect(second.refreshToken).not.toBe(first.refreshToken);
    await app.getProfile(second.accessToken).expect(200);
    await app.refresh(second.refreshToken).expect(200);
  });

  it('lets a client retry after losing the response', async () => {
    const first = await app.signUp();
    await app.refresh(first.refreshToken).expect(200); // response never reaches the device
    const retried = tokensOf(await app.refresh(first.refreshToken).expect(200));
    await app.refresh(retried.refreshToken).expect(200);
  });

  it('ends the session when a spent token is replayed', async () => {
    const stolen = await app.signUp();
    const second = tokensOf(await app.refresh(stolen.refreshToken).expect(200));
    const third = tokensOf(await app.refresh(second.refreshToken).expect(200));

    await app.refresh(stolen.refreshToken).expect(401);

    await app.refresh(third.refreshToken).expect(401);
    await app.getProfile(third.accessToken).expect(401);
    const audit = await app.db
      .selectFrom('audit_logs')
      .select('details')
      .where('action', '=', 'session.token_reuse_detected')
      .execute();
    expect(audit.map(({ details }) => details)).toContainEqual({
      sessionId: sessionIdOf(stolen.refreshToken),
    });
  });

  it('ends the session when a thief used the retry allowance and the owner returns', async () => {
    const first = await app.signUp();
    const owner = tokensOf(await app.refresh(first.refreshToken).expect(200));
    const thief = tokensOf(await app.refresh(first.refreshToken).expect(200));

    await app.refresh(owner.refreshToken).expect(401);
    await app.refresh(thief.refreshToken).expect(401);
  });

  it('leaves exactly one usable token after parallel refreshes', async () => {
    const first = await app.signUp();
    const responses = await Promise.all(Array.from({ length: 4 }, () => app.refresh(first.refreshToken)));
    expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200]);

    const session = await app.db
      .selectFrom('sessions')
      .select(['current_token_hash', 'revoked_at'])
      .where('id', '=', sessionIdOf(first.refreshToken))
      .executeTakeFirstOrThrow();
    const hashes = await Promise.all(
      responses.map(async (response) => {
        const secret = tokensOf(response).refreshToken.split('.')[1]!;
        return Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
      }),
    );
    expect(session.revoked_at).toBeNull();
    expect(hashes.filter((hash) => hash.equals(session.current_token_hash))).toHaveLength(1);
  });

  it('issues nothing when the session is revoked while the refresh is in flight', async () => {
    const player = await app.signUp();
    const sessionId = sessionIdOf(player.refreshToken);
    let refreshing: Promise<{ status: number }> | undefined;

    await app.db.transaction().execute(async (tx) => {
      await tx
        .updateTable('sessions')
        .set({ revoked_at: new Date(), revoked_reason: 'logout' })
        .where('id', '=', sessionId)
        .execute();
      const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(tx);

      refreshing = app.refresh(player.refreshToken).then((response) => response);
      await vi.waitFor(async () => {
        const blocked = await sql`
          select 1 from pg_stat_activity where ${rows[0]!.pid} = any(pg_blocking_pids(pid))`.execute(app.db);
        expect(blocked.rows).toHaveLength(1);
      });
    });

    expect((await refreshing)?.status).toBe(401);
  });

  it('refuses expired sessions and malformed tokens', async () => {
    const player = await app.signUp();
    await app.db
      .updateTable('sessions')
      .set({ expires_at: new Date(Date.now() - 1000) })
      .where('id', '=', sessionIdOf(player.refreshToken))
      .execute();
    await app.refresh(player.refreshToken).expect(401);
    await app.refresh('garbage').expect(401);
    await app.refresh(`${crypto.randomUUID()}.${'a'.repeat(43)}`).expect(401);
  });
});

describe('login rate limits', () => {
  it('blocks guessing on one account without affecting others', async () => {
    const victim = await app.signUp();
    const bystander = await app.signUp();
    const guesses = await Promise.all(Array.from({ length: 15 }, () => app.login(victim.email, 'guess')));
    expect(guesses.filter((response) => response.status === 401)).toHaveLength(10);

    const blocked = await app.login(victim.email, PASSWORD).expect(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(blocked.body.error.details.retryAfterSeconds).toBeGreaterThan(0);
    await app.login(bystander.email).expect(200);
  });

  it('forgets failed attempts after a successful login', async () => {
    const player = await app.signUp();
    for (let round = 0; round < 2; round++) {
      for (let attempt = 0; attempt < 9; attempt++) await app.login(player.email, 'typo').expect(401);
      await app.login(player.email).expect(200);
    }
  });
});
