# Test report

As of 1 January 2027. All results come from runs on the build machine of this project or on GitHub, none are estimates.

## The most important sentence first

**The game has not run inside Unity or on a real phone yet.** (The preview app without Unity has run in an Android emulator, see below.) This machine had no Unity licence, no graphics card, no Android SDK and no Mac. What could be
tested without them was tested thoroughly. What could not is listed below under [Not tested](#not-tested).

## Passed

| What | How | Result |
| --- | --- | --- |
| Game rules | 51 tests: trade, haggling, fakes, loans, repairs, price tags, events, wanted list, new towns, missions, levels, saving, limits, and that no setting in the file is ignored | passed |
| Same rules in C# and Python | Recorded games played back in both languages, compared field by field | identical |
| Pace of the game | Six computer players up to level 20 | level 5 after 11-15 shop days, level 20 after 206-266 (25-31 hours), nobody went broke |
| Game code against a running server | 8 tests: offline play, lost replies, edited saves, two devices, expired sign-in, unverified purchases, new settings | passed |
| Server | 48 tests with real PostgreSQL 17 and Redis 7: sign-in, accounts, sync, loans, purchases, ads, limits, dashboard, legal pages | passed |
| Sign-in with Google and Apple | Wrong signature, wrong app, old or foreign answers, guessed codes, two phones, deleted accounts | passed, against **imitated** providers with real signatures |
| Purchase check | Forged, refunded, foreign, repeated and pending receipts | passed, against **imitated** Google and Apple servers with real signatures |
| Interface logic | 44 tests drive the real pages: tutorial, deals, loans, bench, tags, store, settings, sign-in, reminders, and a player who taps at random for days | passed |
| Interface layout | 253 pages in three languages, both orientations, 11 screen shapes: overflow, cut-off text, touch areas below 38 px | no findings |
| Unity code | Compiled against the real assemblies of Unity 6000.3.28f1, URP 17.3, IAP 4.15.1, AdMob 11.8 as editor, Android, iOS, and without the ad and store packages | no errors, no warnings |
| Editor scripts and play-mode tests | Compiled the same way | no errors, no warnings |
| Preview app in a browser | Played by touches in a phone-sized Chromium, both orientations, three languages: buying, inspecting, haggling, selling, a whole shop day, all pages and views, restart with the save. Also the fully upgraded shop with 24 goods | no errors |
| Preview app on Android | Android 15 in GitHub's emulator, touches through Android itself: install, three deals, inspection, back key, turning, leaving and coming back, asking for, planning, showing and opening a reminder, full restart with the save | passed. Emulator without a graphics card, so this says nothing about speed |
| Installation on a server | Fresh start, HTTPS with a self-signed certificate, pages, backup, restore, monitoring, in Docker | passed |
| Database | Migration compared with the models | no difference |
| Models | 47 goods, 10 customers, shop exported and read back: size, names, materials, movements, second UV layer | passed |
| Light | Views redrawn from the baked files only and compared with reference pictures by eye | match, no seams or blotches visible |
| Sounds | 40 files: level, clipping, silence, loop ends | no findings, but nobody has listened |
| Store texts | Length limits of both stores | passed |
| All tests on a clean GitHub machine | Workflow *Pawn Shop Empire - tests* | passed |

## Found and fixed on the way

- The preview app began every start with the best picture quality, even on a phone that had proved too slow for it before. In the emulator it did not
  react for over a minute after each start, so leaving it then planned no reminder. It now begins with the quality the phone could keep up with.
- The page check sometimes measured before the typeface was loaded and missed German words that were too long for narrow screens. It waits now;
  nine pages were corrected.
- Two settings had no effect because their names were spelled differently in the file and in the code: better prices for friends, and rarer goods
  for a good reputation. A test now fails when the game ignores a setting.
- When a phone took the graphics memory away from the preview in the background, reflections were gone afterwards and metal looked black. They are now rebuilt.
- The exported shop and its light map used slightly different layouts, because Blender packs differently on every run. The layout is now saved
  once and shared, and the export stops if it does not fit.
- The first light maps were grainy; they are now denoised.
- A test expected game settings version 1 and failed once the dashboard tests had raised it.
- The data export lacked the play statistics. It now contains them.
- On a phone slower than 4 pictures a second (preview: 2) the automatic picture quality never went down, because every slow picture was taken for a
  pause. Found when one emulator run got stuck in slow motion. Fixed in the preview and in the Unity code; the Unity side is compiled, not yet run.

## Not tested

| What | Why | What to do |
| --- | --- | --- |
| Import into Unity, **Set Up Project**, play-mode tests | No Unity licence | [DEPLOYMENT.md](DEPLOYMENT.md#3-builds), on your computer or on GitHub |
| Android and iOS builds | Same, and no Mac | Same workflow |
| Frame rate, memory, heat, battery | No phone | Release checklist, *Devices* |
| How the 3D shop really looks in Unity | No Unity | The redrawn views use the same sums as URP, but only Unity shows the truth |
| Real purchases and refunds | No store accounts | Test accounts of both stores |
| Real ads, consent form, AdMob callback | No AdMob account. The callback was tested with our own keys | Google's test ads, then your own units |
| Installation on your VPS, Let's Encrypt certificate | No access data | `scripts/check-vps.sh`, then `deploy.sh` |
| The build workflow on GitHub | Needs your Unity licence as a secret | Start with *tests only* |
| Many players at once | No load test was made | Before a large campaign |
| German and Turkish by native speakers, legal texts by a lawyer | People needed | Release checklist |

Expect a few corrections at the first Unity import: import settings, shader variants and touch behaviour are typical candidates.

## Run them yourself

    cd core-tests/Tests && dotnet test                                  # add PSE_BACKEND_URL=http://127.0.0.1:8099 for the server tests
    cd ui-tests/Tests && dotnet test && cd ../.. && python3 ui-tests/preview.py
    cd backend && docker compose -f docker-compose.test.yml up -d --wait && python -m pytest
    cd preview-app && node play.cjs dist/shots portrait tr              # after build.py; device.cjs does the same on a phone or emulator
    compile-check/all.sh                                                # needs Unity's assemblies, see its README
    python3 tools/metas.py --check && python3 store/check.py
