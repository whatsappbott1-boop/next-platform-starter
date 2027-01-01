using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;
using PawnShopEmpire.Core;
using PawnShopEmpire.UI;
using UnityEngine.UIElements;

namespace PawnShopEmpire.UiTests
{
    public class UiTests
    {
        /// <summary>A shop some way into the game, so that every page has something to show.</summary>
        private static void Veteran(GameSession g)
        {
            LedgerState s = g.Ledger;
            s.Cash = g.Local.DayStartCash = 48250; s.Gems = 164; s.Xp = 5000; s.Level = 9; s.Reputation = 342; s.Day = 23;
            s.Upgrades["cabinets"] = 3; s.Upgrades["storage"] = 3; s.Upgrades["bench"] = 2; s.Upgrades["signage"] = 1; s.Upgrades["market_guide"] = 2;
            foreach (string t in new[] { "loupe", "tester", "gold_kit" }) s.Tools.Add(t);
            s.Stats["encounters"] = 140; s.Stats["bought"] = 63; s.Stats["sold"] = 51; s.Stats["profit"] = 21400; s.Stats["inspections"] = 121; s.Stats["fakes_called"] = 4; s.Stats["days"] = 22; s.Stats["upgrades"] = 11; s.Stats["bought_rare"] = 3;
            s.Achievements.AddRange(new[] { "first_deal", "first_sale" });
            s.Upgrades["vault"] = 1; s.Stats["loans"] = 6; s.Stats["interest"] = 410; s.Stats["restored"] = 4;
            g.Local.Relationships["c01"] = 85; g.Local.Relationships["c04"] = 60; g.Local.Relationships["c02"] = 35; g.Local.Relationships["c09"] = 30; g.Local.Relationships["c07"] = 5; g.Local.Relationships["c06"] = 0;
            string[] rarities = { "common", "uncommon", "rare", "epic", "legendary" };
            int i = 0;
            foreach (ProductConfig p in g.Cfg.Products.Where(p => p.MinLevel <= 9).Take(19))
            {
                string rarity = rarities[i % 5];
                if (!g.Cfg.RarityTables[p.RarityTable].TryGetValue(rarity, out int w) || w <= 0) rarity = "common";
                int condition = 45 + i * 7 % 52;
                long value = Ledger.ItemValue(g.Cfg, p, condition, rarity, null);
                string uid = "item" + i;
                s.Items[uid] = new OwnedItem { ProductId = p.Id, Condition = condition, Rarity = rarity, Authentic = i != 5, Value = value, Cost = value * 6 / 10 };
                g.Local.Knowledge[uid] = new ItemKnowledge { NoiseBp = 900 * i, KnownFake = i == 5, Appraised = i == 5 };
                if (i < 11 && i != 5) g.Local.Displayed.Add(new DisplaySlot { Uid = uid, Slot = g.Local.Displayed.Count });
                s.Collection[p.Id] = Array.IndexOf(Ledger.RarityOrder, rarity);
                i++;
            }
            s.Items["item1"].Defects.Add("deep_scratches");
            g.Local.Knowledge["item1"].Clues.Add(new Clue { Check = "surface", Defect = "deep_scratches" });
            Lend(g, "pledge1", "c02", "laptop_office", 300, 24); Lend(g, "pledge2", "c04", "ring_gold_band", 480, 25);
            g.Local.Orders.Add(new WantedOrder { Customer = "c03", ProductId = g.Cfg.Products[2].Id, DueDay = 26 });
            g.Local.LoanExplained = true;
        }

        private static void Lend(GameSession g, string uid, string who, string product, long principal, int due)
        {
            ProductConfig p = g.Cfg.Product(product);
            g.Ledger.Loans[uid] = new Loan { Item = new OwnedItem { ProductId = product, Condition = 70, Rarity = "common", Authentic = true, Value = Ledger.ItemValue(g.Cfg, p, 70, "common", null), Cost = principal }, Customer = who, Principal = principal, RateBp = 2000, DueDay = due };
            g.Local.Knowledge[uid] = new ItemKnowledge();
        }

        private static readonly string[] Navigation = { "nav_stock", "nav_upgrades", "nav_missions", "nav_achievements", "nav_store", "nav_settings" };

        [TestCase("en")] [TestCase("de")] [TestCase("tr")]
        public void EveryPageOpensInBothOrientations(string language)
        {
            foreach (bool portrait in new[] { true, false })
            {
                var h = new Harness(language, 11, true, true, Veteran);
                string tag = language + (portrait ? "_p_" : "_l_");
                if (portrait) h.Ui.Resize(400, 867, 0, 34, 0, 20); else h.Ui.Resize(867, 400, 34, 0, 34, 14);
                h.Shot(tag + "menu");
                h.Tap("play");
                h.Shot(tag + "hud");
                foreach (string nav in Navigation)
                {
                    h.Tap(nav);
                    h.Shot(tag + nav.Substring(4));
                    if (nav == "nav_achievements") { h.Tap("tab_collection"); h.Shot(tag + "collection"); h.Tap("tab_book"); h.Shot(tag + "book"); }
                    if (nav == "nav_stock") { h.Tap("tab_display"); h.Shot(tag + "display"); h.Tap("tab_vault"); h.Shot(tag + "vault"); h.Tap("tab_all"); ((Tap)h.Ui.Root.Query(null, "card")[3]).Invoke(); h.Check(); h.Shot(tag + "item"); h.Tap("back"); }
                    if (nav == "nav_settings")
                    {
                        h.Tap("link_transfer"); h.Tap("create_code"); h.Shot(tag + "transfer"); h.Tap("back");
                        h.Tap("link_privacy"); h.Shot(tag + "privacy"); h.Tap("back");
                        h.Tap("link_history"); h.Shot(tag + "history"); h.Tap("back"); h.Tap("back");
                    }
                    else h.Tap("back");
                    Assert.IsNull(h.Ui.Current, nav + " did not close");
                }
                h.Tap("next_customer"); h.Pump();
                Assert.AreEqual(Phase.Talking, h.Flow.Phase);
                h.Shot(tag + "deal");
                h.Tap("tactic_smalltalk");
                h.Tap("inspect"); h.Pump();
                foreach (string c in h.Game.Cfg.Product(h.Flow.Customer.Item.ProductId).Checks.Take(2)) h.TryTap("check_" + c);
                h.Shot(tag + "inspect");
                h.Tap("back");
                h.Tap("accept");
                h.Shot(tag + "result");
                Popups.LevelUp(h.Ui, 5);
                if (!h.TryTap("keep")) h.Tap("continue");
                h.Shot(tag + "level");
                h.Tap("continue"); h.Pump();
                PlayDay(h, new Random(3));
                Assert.IsInstanceOf<DayPage>(h.Ui.Current);
                h.Shot(tag + "day");
            }
            var first = new Harness(language, 11, false, false);
            first.Shot(language + "_p_consent");
            first.Tap("toggle_analytics"); first.Tap("accept_privacy");
            Assert.IsTrue(first.Platform.Started && first.Ui.Settings.Analytics && first.Ui.Settings.PrivacyAnswered);
            first.Tap("play"); first.Shot(language + "_p_welcome");
            first.Tap("ok"); first.Shot(language + "_p_hint");
        }

        /// <summary>Plays with random but legal taps until the day summary opens.</summary>
        private static void PlayDay(Harness h, Random r)
        {
            for (int guard = 0; guard < 4000; guard++)
            {
                h.Pump();
                h.Check();
                if (h.Ui.Current is DayPage) return;
                if (h.Ui.DialogOpen)
                {
                    foreach (string b in new[] { "display_now", "double_sale", "continue", "keep", "ok", "confirm" }) if (r.Next(3) > 0 && h.TryTap(b)) break;
                    continue;
                }
                if (h.Ui.Sheet is InspectionPage)
                {
                    List<string> checks = h.Ui.Root.All().Where(e => e is Tap t && !t.Blocked && e.name != null && e.name.StartsWith("check_")).Select(e => e.name).ToList();
                    if (checks.Count > 0 && r.Next(3) > 0) h.Tap(checks[r.Next(checks.Count)]);
                    else if (r.Next(6) == 0) h.TryTap("appraise");
                    else h.Tap("back");
                    continue;
                }
                if (h.Flow.Phase == Phase.Talking && h.Flow.Customer.Kind == EncounterKind.CustomerReturns)
                {
                    if (r.Next(3) > 0 || !h.TryTap("keep_pledge")) h.Tap("accept");
                    continue;
                }
                if (h.Flow.Phase == Phase.Talking)
                {
                    if (h.Flow.Customer.Kind == EncounterKind.CustomerPawns && r.Next(4) == 0) h.TryTap("rate_" + 1000 * r.Next(1, 4));
                    int k = r.Next(12);
                    if (k == 0) h.Tap("inspect");
                    else if (k == 1) h.TryTap("tactic_bluff");
                    else if (k == 2) h.TryTap("tactic_smalltalk");
                    else if (k == 3) h.TryTap("tactic_praise");
                    else if (k == 4) h.TryTap("tactic_fake");
                    else if (k == 5) { if (h.TryTap("tactic_defect")) { VisualElement d = h.Ui.Root.All().First(e => e.name != null && e.name.StartsWith("defect_")); h.Tap(d.name); } }
                    else if (k == 6) h.TryTap("accept");
                    else if (k == 7 && r.Next(4) == 0) h.Tap("tactic_decline");
                    else
                    {
                        if (h.Ui.Root.Q<PriceSlider>() is PriceSlider s) s.Send(new PointerDownEvent { localPosition = new UnityEngine.Vector3 { x = r.Next(0, 400) } });
                        if (!h.TryTap("offer")) if (!h.TryTap("accept")) h.Tap("tactic_decline");
                    }
                    continue;
                }
                if (h.Ui.Current != null) { h.TryTap("display"); h.TryTap("restore_clean"); foreach (string b in new[] { "tag_fair", "tag_plus", "claim_event_0", "claim_event_1" }) if (r.Next(4) == 0) h.TryTap(b); if (h.Ui.Current != null) h.Tap("back"); continue; }
                if (r.Next(5) == 0) { h.Tap(Navigation[r.Next(Navigation.Length)]); continue; }
                if (h.TryTap("next_customer") || h.TryTap("end_day")) continue;
            }
            Assert.Fail("the day never ended: " + h.Names());
        }

        [Test]
        public void RandomPlayersNeverGetStuck([Range(1, 12)] int seed)
        {
            var h = new Harness(Localizer.Languages[seed % 3], (ulong)seed, true, seed % 2 == 0);
            var r = new Random(seed);
            h.EarnReward = seed % 4 != 0;
            h.Platform.AdsWork = seed % 5 != 0;
            h.Ui.Resize(seed % 2 == 0 ? 400 : 867, seed % 2 == 0 ? 867 : 400, 0, 0, 0, 0);
            h.Tap("play");
            for (int day = 1; day <= 25; day++)
            {
                PlayDay(h, r);
                Assert.AreEqual(day + 1, h.Game.Ledger.Day);
                h.Tap("next_day");
                h.Clock.Now += 300;
                Assert.GreaterOrEqual(h.Game.Ledger.Cash, 0);
                // Pledges nobody came back for move in even when the storage is full; buying waits until there is room again.
                Assert.LessOrEqual(h.Game.Ledger.Items.Count, h.Game.StorageCapacity + h.Game.VaultCapacity, "goods on day " + day);
                AnalyticsEvent voided = h.Game.Save.Analytics.Find(x => x.Name == "deal_voided");
                Assert.IsNull(voided, voided == null ? "" : "a deal both sides wanted was called off: " + voided.Props["error"]);
            }
            Assert.IsTrue(h.Game.Local.TutorialDone, "the tutorial should finish by itself");
            if (h.Game.Ledger.Level >= h.Game.Cfg.Ads.Interstitial.MinLevel) Assert.Greater(h.Platform.Interstitials, 0);
        }

        [Test]
        public void TutorialLeadsToTheFirstSale()
        {
            var h = new Harness("en", 21, true, false);
            h.Tap("play"); h.Tap("ok");
            Assert.IsNotNull(h.Ui.Root.Q(null, "hint"));
            for (int step = 0; step < 400 && !h.Game.Local.TutorialDone; step++)
            {
                h.Pump();
                // Does exactly what the glow points at, and plays along elsewhere.
                VisualElement glow = h.Ui.Root.Q(null, "hinted");
                if (h.Ui.DialogOpen) { if (!h.TryTap("display_now") && !h.TryTap("keep")) h.TryTap("continue"); continue; }
                if (glow != null && glow.name == "offer") { h.Tap("accept"); continue; }
                if (glow != null && h.TryTap(glow.name)) continue;
                if (h.Ui.Current is DayPage) h.Tap("next_day");
                else if (h.Ui.Current != null) h.Tap("back");
                else if (!h.TryTap("next_customer")) h.TryTap("end_day");
            }
            Assert.IsTrue(h.Game.Local.TutorialDone);
            Assert.IsTrue(h.Game.Save.Analytics.Any(e => e.Name == "tutorial_started") && h.Game.Save.Analytics.Any(e => e.Name == "tutorial_completed"));
            Assert.IsTrue(h.Ui.DialogOpen, "the closing message is shown");
        }

        [Test]
        public void AdsPayOnlyWhenEarnedAndNeverInterruptATalk()
        {
            var h = new Harness("en", 5, true, true, Veteran) { EarnReward = false };
            h.Tap("play"); h.Tap("nav_store");
            long gems = h.Game.Ledger.Gems;
            h.Tap("ad_gems");
            Assert.AreEqual(gems, h.Game.Ledger.Gems);
            h.EarnReward = true; h.Tap("ad_gems");
            Assert.AreEqual(gems + h.Game.Cfg.Ads.Rewarded["gems"].Gems, h.Game.Ledger.Gems);
            h.Platform.AdsWork = false; h.Ui.RefreshAll();
            Assert.IsFalse(h.CanTap("ad_gems"));
            h.Tap("back"); h.Platform.AdsWork = true;
            PlayDay(h, new Random(9));
            Assert.AreEqual(0, h.Platform.Interstitials, "no forced ad while the day runs");
            h.Tap("next_day");
            Assert.AreEqual(1, h.Platform.Interstitials);
        }

        [Test]
        public void OnePriceTagForEverythingOnDisplay()
        {
            var h = new Harness("en", 5, true, true, Veteran);
            h.Tap("play"); h.Tap("nav_stock"); h.Tap("tab_display");
            Assert.Greater(h.Game.Local.Displayed.Count, 1);
            h.Tap("tag_all_fair");
            Assert.IsTrue(h.Game.Local.Displayed.All(d => d.Tag == h.Game.PriceFor(d.Uid, 11200) && d.Tag > 0));
            string uid = h.Game.Local.Displayed[0].Uid;
            h.Game.Undisplay(uid);
            Assert.IsNull(h.Game.Display(uid));
            Assert.Greater(h.Game.Tag(uid), 0, "goods that come later get the same kind of tag");
            h.Tap("tag_all_open");
            Assert.IsTrue(h.Game.Local.Displayed.All(d => d.Tag == 0));
        }

        [Test]
        public void TheShopBookShowsPeopleAfterTheFirstDeal()
        {
            var h = new Harness("de", 5, true, true);
            h.Tap("play"); h.Tap("nav_achievements"); h.Tap("tab_book");
            Assert.AreEqual(0, h.Ui.Root.Query(null, "face-big").ToList().Count);
            h.Tap("back");
            PlayDay(h, new Random(3)); h.Tap("next_day");
            h.Tap("nav_achievements"); h.Tap("tab_book");
            Assert.AreEqual(h.Game.Local.Relationships.Count, h.Ui.Root.Query(null, "face-big").ToList().Count);
            Assert.Greater(h.Game.Local.Relationships.Count, 0);
        }

        [Test]
        public void AnOldAppAsksOnceForTheUpdateAndStaysPlayable()
        {
            var h = new Harness("en", 5, true, true, Veteran);
            h.Platform.UpdateNeeded = true;
            h.Tap("play");
            Assert.IsTrue(h.Ui.DialogOpen);
            h.Tap("confirm");
            Assert.AreEqual(1, h.Platform.StorePages);
            PlayDay(h, new Random(2)); h.Tap("next_day");
            Assert.IsFalse(h.Ui.DialogOpen, "not again until the next start");
        }

        [Test]
        public void TheRatingWindowComesOnceAndNeverAfterAnAd()
        {
            var h = new Harness("en", 5, true, true, g => { Veteran(g); g.Ledger.Entitlements.Add("no_ads"); });
            h.Tap("play");
            for (int i = 0; i < 8; i++) { PlayDay(h, new Random(i)); h.Tap("next_day"); h.Clock.Now += 300; }
            Assert.AreEqual(1, h.Platform.Reviews);
            h = new Harness("en", 5, true, true, Veteran);
            h.Tap("play"); PlayDay(h, new Random(0)); h.Tap("next_day");
            Assert.AreEqual(1, h.Platform.Interstitials); Assert.AreEqual(0, h.Platform.Reviews);
        }

        [Test]
        public void NoAdsRemovesForcedAdsButKeepsRewardedOnes()
        {
            var h = new Harness("en", 5, true, true, g => { Veteran(g); g.Ledger.Entitlements.Add("no_ads"); });
            h.Tap("play"); PlayDay(h, new Random(2)); h.Tap("next_day");
            Assert.AreEqual(0, h.Platform.Interstitials);
            h.Tap("nav_store");
            Assert.IsTrue(h.CanTap("ad_gems")); Assert.IsFalse(h.CanTap("buy_no_ads"));
        }

        [Test]
        public void ThePageNeverPaysForAPurchaseItself()
        {
            var h = new Harness("en", 5, true, true, Veteran);
            h.Tap("play"); h.Tap("nav_store");
            long gems = h.Game.Ledger.Gems;
            foreach (BuyOutcome o in Enum.GetValues(typeof(BuyOutcome)))
            {
                h.Platform.Outcome = o;
                h.Tap("buy_value_pack");
                h.TryTap("ok");
                Assert.AreEqual(gems, h.Game.Ledger.Gems, "only the ledger returned by the backend may add gems");
            }
            h.Platform.StoreWorks = false; h.Ui.RefreshAll(); h.Check();
            Assert.IsFalse(h.CanTap("buy_value_pack"));
        }

        [Test]
        public void TurningThePhoneKeepsTheTalkGoing()
        {
            var h = new Harness("en", 11, true, true, Veteran);
            h.Tap("play"); h.Tap("next_customer"); h.Pump();
            string said = h.Flow.Line;
            h.Ui.Resize(867, 400, 0, 0, 0, 0);
            Assert.IsTrue(h.Ui.Root.ClassListContains("landscape") && h.Texts().Contains(said));
            h.Tap("inspect"); h.Ui.Resize(400, 867, 0, 0, 0, 0); h.Check();
            Assert.IsNotNull(h.World.Inspecting);
            h.Tap("back"); Assert.IsNull(h.World.Inspecting);
        }

        [Test]
        public void TappingTheShopOpensTheItem()
        {
            var h = new Harness("en", 11, true, true, Veteran);
            h.Tap("play");
            h.World.NextPick = "item:item2";
            VisualElement world = h.Find("world");
            world.Send(new PointerDownEvent { pointerId = 1, position = new UnityEngine.Vector3 { x = 100, y = 100 } });
            world.Send(new PointerUpEvent { pointerId = 1, position = new UnityEngine.Vector3 { x = 101, y = 100 } });
            Assert.IsInstanceOf<ItemPage>(h.Ui.Current);
            h.Tap("undisplay"); Assert.IsFalse(h.Game.IsDisplayed("item2"));
            h.Tap("display"); Assert.IsTrue(h.Game.IsDisplayed("item2"));
            h.Flow.WorldTapped(default); h.Tap("scrap"); h.Tap("confirm");
            Assert.IsFalse(h.Game.Ledger.Items.ContainsKey("item2"));
        }

        /// <summary>Sends customers away until one of the wanted kind stands at the counter.</summary>
        private static Encounter WaitFor(Harness h, Func<Encounter, bool> wanted)
        {
            for (int i = 0; i < 600; i++)
            {
                h.Pump();
                if (h.Ui.DialogOpen) { foreach (string b in new[] { "keep", "continue", "ok", "confirm" }) if (h.TryTap(b)) break; continue; }
                if (h.Ui.Current is DayPage) { h.Tap("next_day"); continue; }
                if (h.Ui.Current != null) { h.Tap("back"); continue; }
                if (h.Flow.Phase == Phase.Talking)
                {
                    if (wanted(h.Flow.Customer)) return h.Flow.Customer;
                    if (!h.TryTap("keep_pledge") && !h.TryTap("tactic_decline")) h.Tap("accept");
                    continue;
                }
                if (!h.TryTap("next_customer")) h.TryTap("end_day");
            }
            throw new Exception("that customer never came");
        }

        [Test]
        public void ALoanIsGivenExtendedAndPaidBack()
        {
            var h = new Harness("en", 33, true, true, g => { Veteran(g); g.Ledger.Loans.Clear(); g.Local.LoanExplained = false; });
            h.Tap("play");
            Encounter e = null;
            for (int i = 0; i < 600 && e == null; i++)
            {
                h.Pump();
                if (h.Flow.Phase == Phase.Talking && h.Flow.Customer.Kind == EncounterKind.CustomerPawns) { e = h.Flow.Customer; break; }
                if (h.Ui.DialogOpen) { foreach (string b in new[] { "keep", "continue", "ok" }) if (h.TryTap(b)) break; }
                else if (h.Ui.Current is DayPage) h.Tap("next_day");
                else if (h.Flow.Phase == Phase.Talking) h.Tap("tactic_decline");
                else if (!h.TryTap("next_customer")) h.TryTap("end_day");
            }
            Assert.IsTrue(h.Ui.DialogOpen, "loans are explained once");
            h.Tap("ok");
            h.Tap("rate_1000"); Assert.AreEqual(1000, e.RateBp);
            h.Tap("rate_2000"); Assert.AreEqual(2000, e.RateBp);
            h.Shot("en_p_loan"); h.Ui.Resize(867, 400, 34, 0, 34, 14); h.Shot("en_l_loan"); h.Ui.Resize(400, 867, 0, 34, 0, 20);
            long cash = h.Game.Ledger.Cash, price = e.Negotiation.CustomerPrice;
            h.Tap("accept");
            Assert.AreEqual(cash - price, h.Game.Ledger.Cash, "the loan was not paid out");
            Assert.IsTrue(h.Game.Ledger.Loans.ContainsKey(e.Uid) && !h.Game.Ledger.Items.ContainsKey(e.Uid));
            h.Shot("en_p_lent");
            string uid = e.Uid;
            h.TryTap("continue"); h.TryTap("keep"); h.Pump();
            h.Tap("nav_stock"); h.Tap("tab_vault"); h.Shot("en_p_vault"); h.Tap("back");

            // The same visit twice: once asking for time, once paying.
            h.Game.Local.Returns.Clear();
            h.Game.Local.Returns.Add(new ReturnVisit { Uid = uid, WantsTime = true });
            h.Game.Ledger.Loans[uid].DueDay = h.Game.Ledger.Day;
            e = WaitFor(h, x => x.Kind == EncounterKind.CustomerReturns && x.Uid == uid);
            Assert.IsTrue(e.WantsTime);
            Assert.IsNull(h.Find("tactic_bluff")); Assert.IsNull(h.Find("offer"));
            h.Ui.Back(); Assert.IsFalse(h.Ui.DialogOpen, "there is nothing to leave");
            h.Shot("en_p_more_time");
            cash = h.Game.Ledger.Cash;
            h.Tap("accept");
            Assert.Greater(h.Game.Ledger.Cash, cash);
            Assert.IsTrue(h.Game.Ledger.Loans[uid].Extensions == 1);
            h.Shot("en_p_extended"); h.TryTap("continue"); h.TryTap("keep");
            h.Game.Ledger.Loans[uid].DueDay = h.Game.Ledger.Day;
            h.Game.Local.Returns.Add(new ReturnVisit { Uid = uid });
            e = WaitFor(h, x => x.Kind == EncounterKind.CustomerReturns && x.Uid == uid);
            Assert.IsNull(h.Find("keep_pledge"), "who pays gets the item back");
            h.Shot("en_p_repay"); h.Ui.Resize(867, 400, 34, 0, 34, 14); h.Shot("en_l_repay"); h.Ui.Resize(400, 867, 0, 34, 0, 20);
            h.Tap("accept");
            Assert.IsFalse(h.Game.Ledger.Loans.ContainsKey(uid));
            h.Shot("en_p_repaid");
        }

        [Test]
        public void RefusingMoreTimeKeepsThePledge()
        {
            var h = new Harness("tr", 4, true, true, g => { Veteran(g); g.Ledger.Loans["pledge1"].DueDay = g.Ledger.Day; g.Local.Returns.Add(new ReturnVisit { Uid = "pledge1", WantsTime = true }); });
            h.Tap("play");
            WaitFor(h, x => x.Kind == EncounterKind.CustomerReturns);
            h.Tap("keep_pledge");
            Assert.IsTrue(h.Game.Ledger.Items.ContainsKey("pledge1") && !h.Game.Ledger.Loans.ContainsKey("pledge1"));
            h.Shot("tr_p_kept");
            if (h.TryTap("display_now")) Assert.IsTrue(h.Game.IsDisplayed("pledge1"));
        }

        [Test]
        public void PriceTagsAndTheWorkbench()
        {
            var h = new Harness("de", 11, true, true, Veteran);
            h.Tap("play");
            h.World.NextPick = "item:item1"; h.Flow.WorldTapped(default);
            Assert.IsInstanceOf<ItemPage>(h.Ui.Current);
            Assert.AreEqual(0, h.Game.Tag("item1"));
            h.Tap("tag_fair"); long fair = h.Game.Tag("item1");
            h.Tap("tag_plus"); Assert.Greater(h.Game.Tag("item1"), fair);
            h.Tap("tag_quick"); Assert.Less(h.Game.Tag("item1"), fair);
            for (int i = 0; i < 40; i++) h.Tap("tag_minus");
            for (int i = 0; i < 60; i++) h.Tap("tag_plus");
            Assert.Greater(h.Game.Tag("item1"), fair);
            h.Tap("tag_high"); h.Shot("de_p_tag"); h.Tap("tag_open"); Assert.AreEqual(0, h.Game.Tag("item1"));
            long cash = h.Game.Ledger.Cash;
            h.Tap("restore_deep_scratches");
            Assert.Less(h.Game.Ledger.Cash, cash);
            Assert.IsTrue(h.Game.AtBench("item1"));
            Assert.IsFalse(h.CanTap("display")); Assert.IsNull(h.Find("restore_clean"));
            h.Shot("de_p_bench");
        }

        [Test]
        public void TheTourPassesTheWorkbenchOnceThereIsSomethingToSee()
        {
            var h = new Harness("en", 3, true);
            h.Tap("play");
            List<string> Walk() { var seen = new List<string>(); do { h.Flow.NextCamera(1); seen.Add(h.World.Camera); } while (h.World.Camera != "counter" && seen.Count < 20); return seen; }
            CollectionAssert.DoesNotContain(Walk(), "bench");
            h.Game.Ledger.Items["x"] = new OwnedItem { ProductId = "radio_vintage", Condition = 50, Rarity = "common", ReadyDay = h.Game.Ledger.Day + 1 };
            CollectionAssert.Contains(Walk(), "bench");
            h.Game.Ledger.Items.Clear(); h.Game.Ledger.Upgrades["bench"] = 1;
            CollectionAssert.Contains(Walk(), "bench");
        }

        [Test]
        public void EventsPayOnceAndTheBadgeShowsIt()
        {
            var h = new Harness("en", 11, true, true, Veteran);
            h.Tap("play"); h.Tap("nav_missions");
            Assert.IsFalse(h.CanTap("claim_event_0"));
            EventConfig ev = h.Game.Event;
            h.Game.Ledger.Event.Week = Ledger.Week(h.Game.Now); h.Game.Ledger.Event.Progress = ev.Tiers[0].Target;
            h.Ui.RefreshAll(); h.Shot("en_p_event");
            long gems = h.Game.Ledger.Gems;
            h.Tap("claim_event_0");
            Assert.AreEqual(gems + ev.Tiers[0].Gems, h.Game.Ledger.Gems);
            Assert.IsNull(h.Find("claim_event_0"));
        }

        [Test]
        public void TheNextTownAsksFirstAndKeepsWhatItPromises()
        {
            var h = new Harness("tr", 11, true, true, g => { Veteran(g); g.Ledger.Level = 20; });
            h.Tap("play"); h.Tap("nav_upgrades");
            h.Tap("open_town"); h.Shot("tr_p_town_question");
            Assert.AreEqual(0, h.Game.Ledger.Branch);
            long gems = h.Game.Ledger.Gems; int known = h.Game.Ledger.Collection.Count;
            h.Tap("confirm");
            Assert.AreEqual(1, h.Game.Ledger.Branch); Assert.AreEqual(1, h.Game.Ledger.Level);
            Assert.AreEqual(gems + h.Game.Cfg.Branch.Gems, h.Game.Ledger.Gems); Assert.AreEqual(known, h.Game.Ledger.Collection.Count);
            h.Tap("ok"); h.Check();
            WaitFor(h, _ => true);
        }

        [Test]
        public void SignInNeedsTheCodeAndAsksBeforeItReplacesTheShop()
        {
            var h = new Harness("en", 11, true, true, Veteran);
            h.Tap("play"); h.Tap("nav_settings"); h.Tap("link_sign_in"); h.Shot("en_p_sign_in");
            h.Tap("sign_in_google"); Assert.AreEqual("google", h.Platform.OpenedPage);
            TextField code = h.Ui.Root.Q<TextField>();
            code.value = "bad222"; h.Tap("sign_in_confirm"); Assert.IsEmpty(h.Platform.SignIn.Linked);
            h.Shot("en_p_sign_in_code");
            h.Ui.Root.Q<TextField>().value = "good22"; h.Tap("sign_in_confirm");
            Assert.AreEqual(1, h.Platform.SignIn.Linked.Count); h.Tap("ok");
            h.Tap("unlink_google"); h.Tap("confirm"); Assert.IsEmpty(h.Platform.SignIn.Linked);
            h.Platform.Found = "another shop";
            h.Tap("sign_in_apple"); h.Ui.Root.Q<TextField>().value = "GOOD22"; h.Tap("sign_in_confirm");
            Assert.IsTrue(h.Ui.DialogOpen); h.Shot("en_p_sign_in_found");
            h.Tap("confirm"); h.Tap("ok"); h.Check();
            h.Platform.Net = false; h.Tap("nav_settings"); h.Tap("link_sign_in"); h.Check();
        }

        [Test]
        public void ADemoBuildHasNoDeadButtons()
        {
            var h = new Harness("tr", 11, true, true, Veteran);
            h.Platform.Demo = true; h.Platform.AdsWork = h.Platform.StoreWorks = h.Platform.Net = false; h.Ui.RefreshAll();
            h.Shot("tr_p_demo_menu");
            h.Tap("play");
            Assert.IsNull(h.Find("ad_customer"));
            h.Tap("nav_store"); h.Shot("tr_p_demo_store");
            Assert.IsNull(h.Find("ad_gems")); Assert.IsNull(h.Find("restore"));
            Assert.IsFalse(h.Texts().Contains(h.Loc.T("store.loading")));
            h.Tap("back"); h.Tap("nav_settings"); h.Shot("tr_p_demo_settings");
            foreach (string gone in new[] { "link_sign_in", "link_transfer", "link_history", "link_privacy" }) Assert.IsNull(h.Find(gone), gone);
            h.Tap("link_restart");
            h.Tap("confirm");
        }

        [Test]
        public void HintsNeverCoverTheTalkOrTheItem()
        {
            var h = new Harness("en", 21, true, false);
            h.Ui.Resize(400, 867, 0, 0, 0, 0);
            h.Tap("play"); h.Tap("ok");
            bool talk = false, inspect = false;
            for (int i = 0; i < 300 && !(talk && inspect); i++)
            {
                h.Pump();
                VisualElement hint = h.Ui.Root.Q(null, "hint");
                if (h.Ui.Sheet != null && hint != null)
                {
                    Assert.AreEqual("sheet-body", hint.parent.GetClasses().First(c => c == "sheet-body"), "on a side sheet the hint is part of the sheet");
                    Assert.AreEqual(1, h.Ui.Root.Query(null, "hint").Count);
                    if (h.Ui.Sheet is InspectionPage) { if (!inspect) h.Shot("en_p_hint_inspect"); inspect = true; } else { if (!talk) h.Shot("en_p_hint_talk"); talk = true; }
                }
                VisualElement glow = h.Ui.Root.Q(null, "hinted");
                if (h.Ui.DialogOpen) { if (!h.TryTap("keep")) h.TryTap("continue"); continue; }
                if (glow != null) { Assert.IsTrue(h.CanTap(glow.name), "the glow points at something that works: " + glow.name); h.Tap(glow.name); continue; }
                if (h.Ui.Current is DayPage) h.Tap("next_day"); else if (h.Ui.Sheet is InspectionPage) h.Tap("back"); else if (!h.TryTap("next_customer")) if (!h.TryTap("accept")) h.TryTap("end_day");
            }
            Assert.IsTrue(talk && inspect);
        }

        [Test]
        public void RemindersAreOfferedOnceAndOffByDefault()
        {
            var h = new Harness("en", 11, true, true, Veteran); h.Platform.CanRemind = true;
            h.Tap("play"); Assert.IsFalse(h.Ui.Settings.Reminders);
            PlayDay(h, new Random(3)); h.Tap("next_day");
            Assert.IsTrue(h.Ui.DialogOpen); h.Shot("en_p_reminders"); Assert.AreEqual(0, h.Platform.Asked);
            h.Platform.PhoneAllows = false; h.Tap("confirm");
            Assert.AreEqual(1, h.Platform.Asked); Assert.IsFalse(h.Ui.Settings.Reminders);
            PlayDay(h, new Random(4)); h.Tap("next_day"); Assert.IsFalse(h.Ui.DialogOpen, "asked only once");
            h.Platform.PhoneAllows = true; h.Tap("nav_settings"); h.Tap("toggle_reminders"); Assert.IsTrue(h.Ui.Settings.Reminders);
            h.Tap("toggle_reminders"); Assert.IsFalse(h.Ui.Settings.Reminders);
        }

        [Test]
        public void TheReminderPlanIsShortAndPolite([Range(0, 6)] int day)
        {
            var h = new Harness("en", 11, true, true, Veteran);
            h.Clock.Now += 86400 * day + 7200 * day;
            foreach (int offset in new[] { 0, 3 * 3600, -8 * 3600 })
            {
                List<Reminder> plan = ReminderPlan.For(h.Game, h.Loc, offset);
                Assert.LessOrEqual(plan.Count, 3); Assert.Greater(plan.Count, 0);
                Assert.AreEqual(plan.Count, plan.Select(p => (p.At + offset) / 86400).Distinct().Count(), "one a day at most");
                foreach (Reminder p in plan)
                {
                    Assert.Greater(p.At, h.Game.Now + 9 * 3600);
                    Assert.AreEqual(18 * 3600 + 1800, (p.At + offset) % 86400);
                    Assert.IsFalse((p.Title + p.Body).Contains("#") || (p.Title + p.Body).Contains("{"));
                }
            }
        }

        [TestCase(112)] [TestCase(125)]
        public void LargerTextStillFits(int size)
        {
            foreach (string language in new[] { "de", "tr" })
                foreach (bool portrait in new[] { true, false })
                {
                    var h = new Harness(language, 11, true, true, Veteran);
                    float w = portrait ? 400 : 867, k = Ui.ShortSide(w, portrait ? 867 : 400, size) / 400f;
                    h.Ui.Settings.TextSize = size;
                    h.Ui.Resize(w * k, (portrait ? 867 : 400) * k, 0, portrait ? 34 : 0, 0, 14);
                    string tag = language + "_" + (portrait ? "p" : "l") + size + "_";
                    h.Tap("play"); h.Shot(tag + "hud");
                    foreach (string nav in Navigation) { h.Tap(nav); h.Shot(tag + nav.Substring(4)); if (nav == "nav_stock") { h.Tap("tab_all"); ((Tap)h.Ui.Root.Query(null, "card")[1]).Invoke(); h.Shot(tag + "item"); h.Tap("back"); } h.Tap("back"); }
                    WaitFor(h, x => x.Kind == EncounterKind.CustomerSells); h.Shot(tag + "deal");
                    h.Tap("inspect"); h.Shot(tag + "inspect"); h.Tap("back");
                    WaitFor(h, x => x.Kind == EncounterKind.CustomerPawns); h.Shot(tag + "loan");
                    h.Tap("tactic_decline"); Popups.LevelUp(h.Ui, 5); h.Shot(tag + "level");
                }
        }
    }
}
