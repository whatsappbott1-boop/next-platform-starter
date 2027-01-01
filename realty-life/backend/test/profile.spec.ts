import type { AuthTokens } from '../src/auth/auth.service.js';
import { TestApp } from './app.js';

let app: TestApp;
beforeAll(async () => {
  app = await TestApp.start();
});
afterAll(() => app.stop());

it('starts every player with the catalog defaults', async () => {
  const player = await app.signUp();
  const profile = await app.getProfile(player.accessToken).expect(200);
  expect(profile.body).toEqual({
    userId: expect.any(String),
    version: 1,
    displayName: player.displayName,
    settings: { cameraSensitivity: 100, cameraInvertY: false },
    character: { bodyType: 'body_a', skinTone: 'tone_3', hairStyle: 'short', outfit: 'casual' },
  });
});

it('keeps saved changes across sign-out and sign-in', async () => {
  const player = await app.signUp();
  const saved = await app
    .patchProfile(player.accessToken, {
      version: 1,
      settings: { cameraSensitivity: 140 },
      character: { outfit: 'business', hairStyle: 'curly' },
    })
    .expect(200);
  await app.http.post('/v1/auth/logout').set('Authorization', `Bearer ${player.accessToken}`).expect(204);

  const { accessToken } = (await app.login(player.email).expect(200)).body as AuthTokens;
  const reloaded = await app.getProfile(accessToken).expect(200);
  expect(reloaded.body).toEqual(saved.body);
  expect(reloaded.body).toMatchObject({
    version: 2,
    displayName: player.displayName,
    settings: { cameraSensitivity: 140, cameraInvertY: false },
    character: { bodyType: 'body_a', skinTone: 'tone_3', hairStyle: 'curly', outfit: 'business' },
  });
});

it('reports a stale version with the current profile so the client can recover', async () => {
  const { accessToken } = await app.signUp();
  await app.patchProfile(accessToken, { version: 1, character: { outfit: 'smart' } }).expect(200);
  const conflict = await app
    .patchProfile(accessToken, { version: 1, character: { outfit: 'sport' } })
    .expect(409);
  expect(conflict.body.error.code).toBe('PROFILE_VERSION_CONFLICT');
  expect(conflict.body.error.details).toMatchObject({ version: 2, character: { outfit: 'smart' } });
});

it('applies exactly one of several simultaneous updates', async () => {
  const { accessToken } = await app.signUp();
  const outfits = ['smart', 'business', 'sport'];
  const responses = await Promise.all(
    outfits.map((outfit) => app.patchProfile(accessToken, { version: 1, character: { outfit } })),
  );
  expect(responses.filter((response) => response.status === 409)).toHaveLength(2);
  const winner = responses.find((response) => response.status === 200)!;
  expect((await app.getProfile(accessToken)).body).toEqual(winner.body);
});

it.each([
  ['an unknown outfit', { character: { outfit: 'crown' } }],
  ['an out-of-range setting', { settings: { cameraSensitivity: 9000 } }],
  ['a field the server owns', { reputation: 100 }],
  ['another player id', { userId: crypto.randomUUID() }],
])('rejects %s and changes nothing', async (_, change) => {
  const { accessToken } = await app.signUp();
  const before = (await app.getProfile(accessToken)).body;
  await app.patchProfile(accessToken, { version: 1, ...change }).expect(422);
  expect((await app.getProfile(accessToken)).body).toEqual(before);
});

it('rolls the whole update back when the new display name is taken', async () => {
  const other = await app.signUp();
  const { accessToken } = await app.signUp();
  const before = (await app.getProfile(accessToken)).body;
  const response = await app
    .patchProfile(accessToken, {
      version: 1,
      displayName: other.displayName,
      character: { outfit: 'sport' },
    })
    .expect(409);
  expect(response.body.error.code).toBe('DISPLAY_NAME_TAKEN');
  expect((await app.getProfile(accessToken)).body).toEqual(before);
});

it('publishes the character catalog without authentication', async () => {
  const response = await app.http.get('/v1/character-catalog').expect(200);
  expect(response.body.outfit).toEqual({
    default: 'casual',
    options: ['casual', 'smart', 'business', 'sport'],
  });
});
