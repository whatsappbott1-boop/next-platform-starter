# Project status

As of 1 January 2027.

**In one sentence:** all code, all assets, the server and the release material exist and pass every test that is possible without Unity and a phone.
The next step is the first real build, and it needs your Unity account. Until then there is an installable Android preview, made without Unity:
[`preview-app/`](DEPLOYMENT.md#preview-without-unity).

## What you need to provide

In this order. Each step works without the later ones.

1. **Unity** (free *Personal* licence is enough at first). Open the project on a computer, or put the licence into GitHub and let it build:
   [DEPLOYMENT.md, section 3](DEPLOYMENT.md#3-builds). This gives the first app on your phone.
2. **VPS and domain.** `scripts/check-vps.sh` looks at the machine without changing it, `deploy.sh --yes` installs:
   [DEPLOYMENT.md, section 1](DEPLOYMENT.md#1-server). This switches on cloud saves and statistics.
3. **Store accounts** (Google $25 once, Apple $99 a year) and **AdMob**. Start early, the checks take days. The same accounts give you the keys
   for [sign-in with Google and Apple](DEPLOYMENT.md#sign-in-with-google-and-apple) and the app number for the rating link (`apple_app_id`).
4. **Your name and address** for the privacy policy, and a look at it by someone who knows the law.
5. **A decision:** this repository is public. Anyone can read and copy the game. Make it private if you do not want that.

## Checklist

Ticked means built and tested as far as [TEST_REPORT.md](TEST_REPORT.md) says.

- [x] Game rules, economy, progress, missions, achievements
- [x] Inspection, haggling, real-or-fake
- [x] Pawn loans with a vault, cleaning and repairs, own price tags
- [x] Weekly events, wanted list, collection, shop book with the regulars, a new shop in another town after level 20
- [x] Interface: 12 required pages and more, portrait and landscape
- [x] English, German, Turkish (814 texts)
- [x] 47 goods, 10 animated customers, shop with 6 visible upgrade lines, sounds, icons: [ASSET_INVENTORY.md](ASSET_INVENTORY.md)
- [x] 3D shop, camera, light, customers, sound, quality levels: written, compiled against real Unity
- [x] Offline play and sync
- [x] New phone: transfer code, sign-in with Google or Apple (tested with imitated providers)
- [x] Reminders planned by the phone, update notice, rating window, three text sizes, less motion
- [x] Server with accounts, saves, purchases, ad checks, statistics, dashboard, backup
- [x] Ads with consent, six purchases, restore: written, compiled, server side tested with imitated stores
- [x] Automatic tests on GitHub
- [x] Privacy policy, terms, deletion page, store texts, icon, feature graphic
- [x] Android preview app without Unity: same rules, pages, models and baked light
- [ ] First import into Unity and play-mode tests
- [ ] App on a real Android phone and iPhone
- [ ] Speed on a cheap phone
- [ ] Server on your VPS
- [ ] Sign-in with the real Google and Apple
- [ ] Real purchases and ads with test accounts
- [ ] Screenshots and video from the real app
- [ ] Closed test, then release: [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md)

## Costs so far and expected

Nothing has been bought. Fixed costs until release: about $125 for the store accounts plus the VPS and domain. That leaves most of the
30,000-50,000 TRY for test phones, a lawyer's look at the texts, a native check of the German, and the first advertising.

## Known risks

| Risk | What helps |
| --- | --- |
| The first Unity import needs corrections | Planned. The tests in Unity name the place |
| Customers look a little plain next to big productions | The game keeps them at counter distance. Better hair and faces are the best single purchase |
| The name may be taken | Check stores and trademarks before you pay for anything with the name on it |
| Google changes its rules for new developer accounts | Open the account now, not at the end |
| Pace and prices are tuned with computer players | Soft launch, then change prices from the dashboard without an update |

## Later, not in the first version

Suggested order, after the first players have been watched:

1. **More customers.** Ten faces repeat after two shop days. Most noticeable, and the scripts can make them.
2. **Stolen goods and police checks.** A reason to ask for papers, and a second risk next to fakes.
3. **Employees** who run the counter or the bench. Makes the late game less repetitive.
4. **Android's own rating window** instead of the link to the store page.
5. **More languages**, then **leaderboards**. Leaderboards need stricter checks against cheating than the game has now.
