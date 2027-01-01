# Release checklist

Ticked means done **and** tested here. Everything else needs an account, a device or a decision that only you have.

## Game

- [x] Core loop, haggling, inspection, pawn loans, workbench, price tags, upgrades, 20 levels, missions, weekly events, collection, new towns
- [x] English, German, Turkish; portrait and landscape
- [x] Code compiles against the real Unity 6000.3 assemblies for Android and iOS
- [ ] First import into Unity and **Set Up Project** without errors
- [ ] Play-mode tests pass in Unity
- [ ] Played for an hour on a real phone, in both orientations and all languages
- [ ] Native speakers have read the German and Turkish texts
- [ ] Sound judged by ear on phone speaker and headphones

## Devices

- [ ] Cheap Android phone (3 GB memory): 30 frames per second, no crash in 30 minutes
- [ ] Mid-range Android phone and an iPhone: 60 frames per second
- [ ] Phone with notch, tablet, foldable: nothing covered or cut off
- [ ] Phone call, screen lock, app switch, no connection, full storage
- [ ] Old phone replaced by a new one: with the transfer code, with Google, with Apple
- [ ] A reminder arrives the next day, and none after it was switched off

## Server

- [x] Installation, update, backup, restore and rollback rehearsed locally with Docker
- [ ] Installed on your VPS, certificate valid, `/healthz` reachable
- [ ] Backup to a second place, restore tried once
- [ ] `monitor.sh` sends you a message when you stop the API on purpose
- [ ] Sign-in with Google **and** Apple set up, or neither (Apple refuses apps that offer only Google)
- [ ] Dashboard password set, access limited to your address if possible

## Accounts (they take days, start early)

- [ ] Google Play developer account ($25 once). New personal accounts must run a closed test with testers for some time before the first release; the Play Console shows the current rule
- [ ] Apple Developer Program ($99 a year)
- [ ] AdMob account, both apps, two ad units each, server-side verification, consent form published
- [ ] Payments profile and tax forms in Play Console, *Paid Apps* agreement in App Store Connect

## Purchases

- [ ] Six products created in both stores with the ids from [DEPLOYMENT.md](DEPLOYMENT.md#2-game-settings)
- [ ] Store credentials on the server
- [ ] Every product bought once with a test account, on both systems
- [ ] App closed during payment: purchase arrives at the next start
- [ ] *No Ads* restored on a second device
- [ ] Refund in the Play Console, balance checked

## Ads

- [ ] Real ids in `release.json`; your own phones registered as test devices
- [ ] Rewarded video gives the reward, closing early gives nothing
- [ ] Gems arrive only after AdMob's callback
- [ ] No ad before shop day 3, none during a customer
- [ ] Consent form appears for a test device in Europe, and *Ad choices* opens it again
- [ ] `https://<domain>/app-ads.txt` recognised by AdMob

## Legal

- [ ] Privacy policy, terms and account deletion page read by someone who knows the law. They were written carefully but not by a lawyer
- [ ] Operator's name and address in `.env`, pages reachable
- [ ] The name *Pawn Shop Empire* checked for other apps and trademarks in your markets
- [ ] Decided whether the source code should stay in a **public** repository

## Store pages

- [x] Texts in three languages within the length limits (`store/check.py`)
- [x] Icon and Google Play feature graphic
- [ ] Screenshots from the real app (the pictures in `store/drafts` only show the plan)
- [ ] Short video from the real app
- [ ] Forms filled in, see below

### Suggested answers for the forms

Check them against the final app before you send them.

| Question | Answer |
| --- | --- |
| Category | Games > Simulation |
| Target age (Google) | 16-17 and 18+. Not for children |
| Contains ads, in-app purchases | Yes, yes |
| Violence, sex, drugs, bad language | None |
| Gambling, paid random items | None |
| Haggling over possibly fake goods | Mention as "mild crime theme" if asked |
| Login needed for review | No |
| Account deletion | In the app, and at `https://<domain>/delete-account` |
| Encryption (Apple) | Only standard HTTPS |

**Data safety (Google) / privacy label (Apple)**

| Data | Collected | Linked to the player | Tracking | Purpose |
| --- | --- | --- | --- | --- |
| Player number; if the player links Google or Apple, a hash of that account number | yes | yes | no | App function |
| Game progress, purchase history | yes | yes | no | App function, fraud prevention |
| Usage statistics, crash logs | only with consent | yes | no | Analytics |
| Advertising id, device data, ad interactions, rough location from the IP address | yes, by AdMob | yes | yes, with permission | Advertising. Take the current wording from AdMob's help pages for both stores |

Data is encrypted on the way. Deletion is possible at any time.

## Launch

- [ ] Soft launch in one or two smaller countries for two weeks
- [ ] Watch in the dashboard: tutorial finished (goal 70 %), players back the next day (goal 30 %), crashes (below 1 % of sessions)
- [ ] Adjust prices from the dashboard, then release everywhere in steps (10 %, 50 %, 100 %)
