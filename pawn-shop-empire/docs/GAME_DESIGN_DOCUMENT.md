# Game design

All numbers come from `unity/Assets/PawnShopEmpire/Resources/Config/economy.json` and can be changed from the dashboard without an app update.

## Idea

You take over a run-down pawn shop. Knowledge makes money here: whoever recognises the real piece, the hidden fault and the nervous seller
earns more. Sessions last three to eight minutes, one shop day is a natural stop.

## Loop

1. **Day starts.** Seven customers, one more per signage level. Rent is due in the evening (25 + 18 per level).
2. **A customer comes in** with something to sell, with a wish for something you have, or in need of a loan.
3. **Inspect.** Turn the piece, tap the marked spots, use tools. Each check says fine, faulty or suspicious, with a certain reliability.
4. **Haggle.** Offer, point out a fault, make small talk, threaten to walk away (works 45 % of the time), or call the fake. Patience runs down, moods change.
5. **Stock.** Bought pieces go to storage or a display cabinet. Only displayed goods attract buyers. Clean or repair them first, and put your own price tag on them.
6. **Evening.** Summary, rent, missions, level-up, upgrades. Who is left with no goods and less than 120 cash starts again with 400.

## Goods

47 pieces in five groups: electronics (12), jewellery and watches (10), collectibles (9), antiques (9), music (7). 14 of them appear from
level 1, and none of the last five comes again at once. Value depends on

- **condition** 0-100: 25 % of the base value plus 0.85 % per point,
- **rarity**: common x1, uncommon x1.4, rare x2.2, epic x3.8, legendary x7.5,
- **hidden faults** (13 kinds, on about a third of all pieces),
- **market trend** per group, between 80 % and 125 %,
- **authenticity**: a fake is worth 4 %.

You never see the true value, only an estimate. The market guide upgrade narrows it from ±40 % to ±8 %.

## Real or fake

Every piece has its own checks out of 19 (hallmark, serial number, movement, watermark, ...). Tools: eye, loupe, tester, gold kit, UV lamp.
A check can be wrong; the workbench makes it more reliable. The expert (3 gems, or a video) is always right.

- Calling a real fake: reputation +8 and 20 XP. Accusing an honest customer: reputation -20.
- Buying a fake costs the price. Selling one is noticed 45 % of the time: a fine of 30 % and reputation -35.

## People

Ten regular customers with their own face, clothes, story and tastes. Seven temperaments (friendly, desperate, stubborn, savvy, impatient,
collector, shady) set opening price, lowest price, patience and how insulted they are by a low offer. Each customer remembers you:
a better relationship means better prices, up to 10 % at full friendship. The shop book shows who comes, how well you know them and what they like.

## Pawn loans

From the second day about three in ten visitors want money instead of a sale. You choose the amount and 10, 20 or 30 % interest; the piece goes
into the vault (2 to 14 places). After three days they pay, ask for more time (twice at most, for a fee) or never come back, and the piece is
yours. High interest and a loan above the value make them stay away more often. Lending too much on a fake is the expensive mistake.

## Workbench

Cleaning raises the condition by 15 points, up to 85. Seven of the thirteen faults can be repaired, the harder ones only on a better bench; a trimmed card
or a replaced movement stays what it is. Work takes until the next morning, one to four pieces at once. They stand on the bench meanwhile.

## Own prices

Every displayed piece can carry a tag between 50 and 160 % of its estimate, or one button tags the whole display (quick sale, fair, high).
A low tag sells almost at once, a high one draws offers from above but scares some buyers away.

## Progress

- 20 levels; every level gives 3 gems, levels 5, 10, 15 and 20 give more. New goods, tools and upgrades open up with them.
- Seven upgrade lines: cabinets (4 to 24 places), storage (8 to 48), vault (2 to 14), workbench, signage, lounge, market guide.
- Reputation 0-1000 brings rarer goods.
- Three daily missions out of thirteen, 24 achievements, a seven-day login row. Rewards grow with the level.
- **Weekly event**, one of seven in turn (jewellery, loans, electronics, antiques, repairs, music, collectors), with three steps of rewards. It raises
  the prices of its group by 12 % and brings more of these goods.
- **Wanted list:** up to two regulars ask for a certain piece and pay 25 % more if you find it within four days.
- **Collection:** every kind of goods you have owned is ticked off.
- **A new shop** from level 20, up to five times: start again at level 1 in another town with its own colours. In return there are 100 gems, 10 % more
  XP, one more customer a day and more starting money. Gems, tools, reputation, friends, collection and achievements stay.

Simulated in `CoreTests` with six different games, a player who trades sensibly reaches level 5 after 11 to 15 shop days, level 10 after
47 to 61 and level 20 after 206 to 266, which is 25 to 31 hours of play. Over 60 days careful players earn about 1.5 times as much as those
who never inspect. These are computer players; real players still have to confirm the pace.

## Money and shop

Start: 1,000 cash, 20 gems. Gems buy expert checks and cash; nothing in the game needs real money.

| Product | US price | Content |
| --- | --- | --- |
| Starter Pack (once) | $0.99 | 2,000 cash, 80 gems |
| Welcome Bundle (once) | $2.99 | 6,000 cash, 220 gems |
| Value Pack | $2.99 | 280 gems |
| Mega Pack | $9.99 | 1,100 gems |
| Ultimate Pack | $19.99 | 2,500 gems |
| No Ads (permanent) | $4.99 | no ads between days |

Every offer shows its exact content. There are no paid random items, no fake discounts and no countdowns that restart.

**Rewarded videos** (always the player's choice, daily limits): double a sale (10), free expert (8), extra customer (5), 30 minutes of
+50 % XP (3), 2 gems (3). **Interstitials** only after a shop day, from day 3 and level 2, at least four minutes apart, eight a day at most;
never during a customer. *No Ads* removes them, rewarded videos stay.

## Tutorial

It looks at the real game and points at the next useful step: call a customer, inspect, make an offer, display the piece, sell it. So it also
works for players who try things on their own or come back later. No interstitials before it is finished. It can be skipped in the settings.

## Comfort

Three text sizes, calm pictures (no camera movement), sound and music apart, haptics, two picture qualities. Reminders are off until the player
says yes: one a day at most, planned by the phone itself. Progress can be tied to a Google or Apple account, or moved with a code; neither is
needed to play. The rating window appears once, after a good day at level 6 or higher, never after an ad.
