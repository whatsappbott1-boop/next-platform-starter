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
                i++;
            }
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
                    if (nav == "nav_stock") { h.Tap("tab_display"); h.Tap("tab_all"); ((Tap)h.Ui.Root.Query(null, "card")[3]).Invoke(); h.Check(); h.Shot(tag + "item"); h.Tap("back"); }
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
                if (h.Flow.Phase == Phase.Talking)
                {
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
                if (h.Ui.Current != null) { h.TryTap("display"); if (h.Ui.Current != null) h.Tap("back"); continue; }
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
                Assert.IsTrue(h.Game.Ledger.Cash >= 0 && h.Game.Ledger.Items.Count <= h.Game.StorageCapacity);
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
                if (glow != null && glow.name == "checks") { h.Tap(glow.All().First(e => e is Tap t && !t.Blocked && e.name.StartsWith("check_")).name); continue; }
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
    }
}
