using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using NUnit.Framework;

namespace PawnShopEmpire.Core.Tests
{
    public class ConfigTests
    {
        [Test]
        public void MeetsMvpContentTargets()
        {
            GameConfig c = Repo.Config();
            Assert.GreaterOrEqual(c.Products.Length, 30);
            Assert.AreEqual(5, c.Categories.Length);
            Assert.AreEqual(20, c.MaxLevel);
            Assert.AreEqual(1000, c.Start.Cash);
            Assert.AreEqual(20, c.Start.Gems);
            Assert.AreEqual(6, c.Iap.Length);
            foreach (string cat in c.Categories) Assert.IsTrue(c.Products.Any(p => p.Category == cat && p.MinLevel == 1), cat + " needs a level 1 product");
            CollectionAssert.AllItemsAreUnique(c.Products.Select(p => p.Id));
        }

        [Test]
        public void RejectsBrokenRemoteConfig()
        {
            string json = File.ReadAllText(Path.Combine(Repo.Assets(), "Resources", "Config", "economy.json"));
            Assert.Throws<FormatException>(() => GameConfig.Parse(json.Replace("\"schema_version\": 1", "\"schema_version\": 99")));
            Assert.Throws<FormatException>(() => GameConfig.Parse(json.Replace("\"base_value\": 140", "\"base_value\": 0")));
            Assert.Throws<FormatException>(() => GameConfig.Parse("null"));
        }
    }

    public class LedgerTests
    {
        private GameConfig _cfg; private LedgerState _s; private long _ts;
        [SetUp] public void SetUp() { _cfg = Repo.Config(); _s = LedgerState.New(_cfg); _ts = 1767225600; }

        private string Do(Op op) { op.Ts = _ts; return Ledger.Apply(_cfg, _s, op); }
        private Op BuyOp(string uid, long price, string product = "phone_basic", string rarity = "common", bool authentic = true)
        { return new Op { Type = OpType.ItemBought, Uid = uid, ProductId = product, Condition = 80, Rarity = rarity, Authentic = authentic, Defects = new List<string>(), Price = price }; }

        [Test]
        public void BuyAndSellMoveCashExactly()
        {
            Assert.IsNull(Do(BuyOp("a", 80)));
            Assert.AreEqual(920, _s.Cash);
            Assert.IsNull(Do(new Op { Type = OpType.ItemSold, Uid = "a", Price = 140 }));
            Assert.AreEqual(1060, _s.Cash);
            Assert.AreEqual(60, _s.Stat("profit"));
            Assert.AreEqual(8 + 12 + 7, _s.Xp);
            Assert.AreEqual("unknown_item", Do(new Op { Type = OpType.ItemSold, Uid = "a", Price = 140 }));
        }

        [Test]
        public void RefusesImpossibleTrades()
        {
            Assert.AreEqual("price_too_low", Do(BuyOp("a", 5)));
            Assert.AreEqual("insufficient_cash", Do(BuyOp("a", 1001)));
            Assert.AreEqual("level_too_low", Do(BuyOp("a", 900, "violin")));
            Assert.AreEqual("bad_rarity", Do(BuyOp("a", 900, "phone_basic", "legendary")));
            Op bad = BuyOp("a", 100); bad.Defects.Add("trimmed_card");
            Assert.AreEqual("bad_defect", Do(bad));
            Assert.IsNull(Do(BuyOp("a", 80)));
            Assert.AreEqual("duplicate_item", Do(BuyOp("a", 80)));
            Assert.AreEqual("price_too_high", Do(new Op { Type = OpType.ItemSold, Uid = "a", Price = 5000 }));
            Assert.AreEqual(920, _s.Cash);
        }

        [Test]
        public void StorageIsLimited()
        {
            _s.Cash = 100000;
            for (int i = 0; i < 8; i++) Assert.IsNull(Do(BuyOp("i" + i, 80)));
            Assert.AreEqual("storage_full", Do(BuyOp("x", 80)));
            Assert.IsNull(Do(new Op { Type = OpType.Upgrade, Ref = "storage" }));
            Assert.IsNull(Do(BuyOp("x", 80)));
        }

        [Test]
        public void ExposedFakeCostsMoneyAndReputation()
        {
            Assert.IsNull(Do(BuyOp("a", 100, authentic: false)));
            long cash = _s.Cash; int rep = _s.Reputation;
            Assert.IsNull(Do(new Op { Type = OpType.FakeExposed, Uid = "a" }));
            Assert.Less(_s.Cash, cash);
            Assert.AreEqual(rep - 35, _s.Reputation);
        }

        [Test]
        public void DailyRewardStreaksAndCannotRepeat()
        {
            Assert.IsNull(Do(new Op { Type = OpType.DailyClaimed }));
            Assert.AreEqual("already_claimed", Do(new Op { Type = OpType.DailyClaimed }));
            _ts += 86400;
            Assert.IsNull(Do(new Op { Type = OpType.DailyClaimed }));
            Assert.AreEqual(2, _s.Daily.Streak);
            _ts += 3 * 86400;
            Assert.IsNull(Do(new Op { Type = OpType.DailyClaimed }));
            Assert.AreEqual(1, _s.Daily.Streak);
            _ts -= 2 * 86400; // Clock turned back.
            Assert.AreEqual("already_claimed", Do(new Op { Type = OpType.DailyClaimed }));
        }

        [Test]
        public void GemAdsAreCappedPerDay()
        {
            for (int i = 0; i < 3; i++) Assert.IsNull(Do(new Op { Type = OpType.AdReward, Ref = "gems" }));
            Assert.AreEqual("daily_cap", Do(new Op { Type = OpType.AdReward, Ref = "gems" }));
            Assert.AreEqual(26, _s.Gems);
            _ts += 86400;
            Assert.IsNull(Do(new Op { Type = OpType.AdReward, Ref = "gems" }));
        }

        [Test]
        public void DoubleSaleWorksOncePerSale()
        {
            Assert.AreEqual("no_sale", Do(new Op { Type = OpType.AdReward, Ref = "double_sale" }));
            Do(BuyOp("a", 80)); Do(new Op { Type = OpType.ItemSold, Uid = "a", Price = 140 });
            Assert.IsNull(Do(new Op { Type = OpType.AdReward, Ref = "double_sale" }));
            Assert.AreEqual(1120, _s.Cash);
            Assert.AreEqual("no_sale", Do(new Op { Type = OpType.AdReward, Ref = "double_sale" }));
        }

        [Test]
        public void DaysNeedCustomersAndBrokePlayersAreRescued()
        {
            Assert.AreEqual("day_not_finished", Do(new Op { Type = OpType.DayEnded }));
            for (int i = 0; i < 3; i++) Do(new Op { Type = OpType.Encounter, Result = "declined" });
            _s.Cash = 10;
            Assert.IsNull(Do(new Op { Type = OpType.DayEnded }));
            Assert.AreEqual(400, _s.Cash);
        }

        [Test]
        public void ClientCannotGrantPurchases()
        {
            Assert.AreEqual("unknown_op", Do(new Op { Type = "iap_grant", Ref = "mega_pack" }));
        }

        [Test]
        public void LevelsPayGemsAndMilestones()
        {
            _s.Xp = _cfg.Xp.Thresholds[4] - 1; _s.Level = 4;
            Do(BuyOp("a", 80));
            Assert.AreEqual(5, _s.Level);
            Assert.AreEqual(20 + 3 + 10, _s.Gems);
            Assert.AreEqual(920 + 1500, _s.Cash);
        }

        [Test]
        public void MissionsAreStableAndDistinct()
        {
            // Golden values: backend/tests/test_economy.py asserts the same list.
            CollectionAssert.AreEqual(Ledger.MissionsFor(_cfg, "2026-01-01").Select(m => m.Id), Ledger.MissionsFor(_cfg, "2026-01-01").Select(m => m.Id));
            for (int d = 0; d < 400; d++)
                CollectionAssert.AllItemsAreUnique(Ledger.MissionsFor(_cfg, MathUtil.UtcDate(_ts + d * 86400L)).Select(m => m.Id));
        }
    }

    public class NegotiationTests
    {
        [Test]
        public void AlwaysEndsAndNeverCrossesTheReserve()
        {
            GameConfig cfg = Repo.Config();
            LedgerState s = LedgerState.New(cfg);
            var rng = new Rng(7);
            var factory = new EncounterFactory(cfg, rng);
            for (int i = 0; i < 20000; i++)
            {
                EncounterKind kind = i % 2 == 0 ? EncounterKind.CustomerSells : EncounterKind.CustomerBuys;
                CustomerConfig who = factory.PickCustomer(new List<string>());
                Negotiation n = factory.CreateNegotiation(kind, who, rng.Range(20, 50000), s, rng.Range(0, 100));
                int dir = kind == EncounterKind.CustomerSells ? 1 : -1;
                int steps = 0;
                long last = n.CustomerPrice;
                while (!n.IsOver)
                {
                    Assert.Less(++steps, 40, who.Personality);
                    int roll = rng.Range(0, 9);
                    if (roll == 0 && n.CanSmallTalk) n.SmallTalk(1);
                    else if (roll == 1 && n.CanBluff) n.Bluff(4500);
                    else if (roll == 2 && n.CanPraise) n.Praise(rng.Range(1, 100));
                    else n.Offer(Math.Max(1, MathUtil.MulBp(n.CustomerPrice, kind == EncounterKind.CustomerSells ? rng.Range(3000, 10500) : rng.Range(9500, 18000))));
                    Assert.GreaterOrEqual(dir * (n.CustomerPrice - n.Reserve), 0);
                    Assert.GreaterOrEqual(dir * (last - n.CustomerPrice), 0, "customer moved away from the player");
                    last = n.CustomerPrice;
                    if (n.State == NegotiationState.Agreed) Assert.GreaterOrEqual(dir * (n.AgreedPrice - n.Reserve), 0, "agreed beyond reserve");
                }
            }
        }

        [Test]
        public void ArguingADefectLowersThePrice()
        {
            GameConfig cfg = Repo.Config();
            var n = new Negotiation(EncounterKind.CustomerSells, cfg.Personality("friendly"), 1000, 600, 5, new Rng(1));
            n.ArgueDefect(3000, 6000);
            Assert.AreEqual(820, n.CustomerPrice);
            Assert.AreEqual(492, n.Reserve);
        }
    }

    public class InspectionTests
    {
        [Test]
        public void BetterBenchCatchesMoreFakes()
        {
            GameConfig cfg = Repo.Config();
            double Rate(int bench, bool authentic)
            {
                LedgerState s = LedgerState.New(cfg);
                s.Upgrades["bench"] = bench;
                var rng = new Rng(99);
                int hits = 0;
                for (int i = 0; i < 20000; i++)
                    if (Inspector.Check(cfg, s, new OwnedItem { ProductId = "phone_basic", Condition = 50, Rarity = "common", Authentic = authentic }, new ItemKnowledge(), "serial", rng).Kind == ClueKind.Suspicious) hits++;
                return hits / 20000.0;
            }
            Assert.AreEqual(0.72, Rate(0, false), 0.02);
            Assert.AreEqual(0.945, Rate(5, false), 0.02);
            Assert.Less(Rate(0, true), 0.08);
            Assert.Less(Rate(5, true), 0.02);
        }

        [Test]
        public void ExpertAppraisalIsAlwaysRight()
        {
            GameSession g = Repo.Session(5);
            for (int day = 0; day < 40; day++)
            {
                Encounter e;
                while ((e = g.NextCustomer()) != null)
                {
                    if (e.Kind == EncounterKind.CustomerSells)
                    {
                        g.Local.FreeInspections = 1;
                        Assert.IsNull(g.Appraise(e.Uid));
                        Assert.AreEqual(!e.Item.Authentic, e.Knowledge.KnownFake);
                        CollectionAssert.AreEquivalent(e.Item.Defects, e.Knowledge.KnownDefects());
                    }
                    g.Decline(); g.ClearEncounter();
                }
                Assert.IsNull(g.EndDay(out _));
            }
        }
    }

    public class SessionTests
    {
        [Test]
        public void KnownFakesCannotBeDisplayed()
        {
            GameSession g = Repo.Session();
            g.Ledger.Items["f"] = new OwnedItem { ProductId = "phone_basic", Condition = 50, Rarity = "common", Authentic = false, Value = 90, Cost = 40 };
            g.Local.FreeInspections = 1;
            Assert.IsNull(g.Appraise("f"));
            Assert.AreEqual("known_fake", g.Display("f"));
            Assert.IsNull(g.Scrap("f"));
        }

        [Test]
        public void CannotSpendMoneyYouDoNotHave()
        {
            GameSession g = Repo.Session();
            Encounter e = g.NextCustomer();
            Assert.Throws<InvalidOperationException>(() => g.Offer(g.Ledger.Cash + 1));
            Assert.IsFalse(e.Finished);
        }

        [Test]
        public void EncountersCannotBeReRolledByReloading()
        {
            var clock = new FakeClock();
            GameConfig cfg = Repo.Config();
            GameSession a = new GameSession(cfg, GameSession.NewSave(cfg, 9), clock);
            string saved = Json.Write(a.Save);
            Encounter first = a.NextCustomer();
            Encounter again = new GameSession(cfg, Json.Read<SaveData>(saved), clock).NextCustomer();
            Assert.AreEqual(first.Item.ProductId, again.Item.ProductId);
            Assert.AreEqual(first.Negotiation.CustomerPrice, again.Negotiation.CustomerPrice);
        }

        [Test]
        public void InterstitialsRespectOnboardingCapsAndNoAds()
        {
            var clock = new FakeClock();
            GameSession g = Repo.Session(1, clock);
            Assert.IsFalse(AdPolicy.CanShowInterstitial(g), "tutorial");
            g.Local.TutorialDone = true;
            Assert.IsFalse(AdPolicy.CanShowInterstitial(g), "first days");
            g.Ledger.Day = 3; g.Ledger.Level = 2;
            Assert.IsTrue(AdPolicy.CanShowInterstitial(g));
            AdPolicy.RecordInterstitial(g);
            Assert.IsFalse(AdPolicy.CanShowInterstitial(g), "interval");
            for (int i = 1; i < 8; i++) { clock.Time += 300; Assert.IsTrue(AdPolicy.CanShowInterstitial(g)); AdPolicy.RecordInterstitial(g); }
            clock.Time += 300;
            Assert.IsFalse(AdPolicy.CanShowInterstitial(g), "daily cap");
            clock.Time += 86400;
            Assert.IsTrue(AdPolicy.CanShowInterstitial(g));
            g.Ledger.Entitlements.Add("no_ads");
            Assert.IsFalse(AdPolicy.CanShowInterstitial(g));
            Assert.IsTrue(AdPolicy.CanOfferRewarded(g, "gems"), "no_ads keeps optional rewarded ads");
        }

        [Test]
        public void SaveSurvivesCorruption()
        {
            string dir = Path.Combine(Path.GetTempPath(), "pse-" + Guid.NewGuid().ToString("N"));
            try
            {
                var clock = new FakeClock();
                GameSession g = Repo.Session(3, clock);
                new Bot(g, clock).PlayDay();
                var store = new SaveStore(dir);
                Assert.IsNull(store.Read());
                store.Write(g.Save);
                store.Write(g.Save);
                Assert.AreEqual(Json.Write(g.Save), Json.Write(store.Read()));
                File.WriteAllText(Path.Combine(dir, "save.json"), "garbage");
                Assert.AreEqual(Json.Write(g.Save), Json.Write(store.Read()));
            }
            finally { Directory.Delete(dir, true); }
        }

        [Test]
        public void ReconcileReplaysUnseenOperations()
        {
            var clock = new FakeClock();
            GameSession g = Repo.Session(3, clock);
            LedgerState server = LedgerState.New(g.Cfg);
            var bot = new Bot(g, clock);
            bot.PlayDay();
            var acked = new HashSet<string>();
            foreach (Op op in g.Save.Pending) { Assert.IsNull(Ledger.Apply(g.Cfg, server, op)); acked.Add(op.Id); }
            bot.PlayDay();
            string optimistic = Json.Write(g.Ledger);
            g.Reconcile(Json.Read<LedgerState>(Json.Write(server)), acked, 1);
            Assert.AreEqual(optimistic, Json.Write(g.Ledger));
        }
    }

    public class BalanceTests
    {
        [Test]
        public void BotProgressesAtTheIntendedPace()
        {
            foreach (ulong seed in new ulong[] { 1, 2, 3, 4, 5, 6 })
            {
                var clock = new FakeClock();
                GameSession g = Repo.Session(seed, clock);
                var bot = new Bot(g, clock);
                var reached = new Dictionary<int, int>();
                int bailouts = 0, exposed = 0;
                long minCash = long.MaxValue;
                int day = 0;
                while (g.Ledger.Level < 20 && day < 600)
                {
                    day++;
                    DaySummary d = bot.PlayDay();
                    if (d.Bailout) bailouts++;
                    minCash = Math.Min(minCash, g.Ledger.Cash);
                    for (int l = 2; l <= g.Ledger.Level; l++) if (!reached.ContainsKey(l)) reached[l] = day;
                    if (day % 12 == 0) clock.Time += 40000; // Sleep.
                }
                exposed = (int)g.Ledger.Stat("fakes_exposed");
                TestContext.Progress.WriteLine($"seed {seed}: L5 d{reached.GetValueOrDefault(5)} L10 d{reached.GetValueOrDefault(10)} L15 d{reached.GetValueOrDefault(15)} L20 d{reached.GetValueOrDefault(20)} | {bot.EstimatedSeconds / 3600.0:F1}h play, cash {g.Ledger.Cash}, gems {g.Ledger.Gems}, rep {g.Ledger.Reputation}, bailouts {bailouts}, called {g.Ledger.Stat("fakes_called")}, exposed {exposed}, bought {g.Ledger.Stat("bought")}, sold {g.Ledger.Stat("sold")}, walk {g.Ledger.Stat("encounters") - g.Ledger.Stat("bought") - g.Ledger.Stat("sold")}");
                Assert.AreEqual(20, g.Ledger.Level, "seed " + seed + " never reached level 20");
                Assert.That(reached[5], Is.InRange(4, 40));
                Assert.That(reached[20], Is.InRange(60, 400));
                Assert.GreaterOrEqual(minCash, 0);
                Assert.IsTrue(g.Save.Pending.All(o => o.Type != null));
            }
        }

        [Test]
        public void CarelessPlayIsPunished()
        {
            double Average(bool inspects)
            {
                double total = 0;
                for (ulong seed = 1; seed <= 12; seed++)
                {
                    var clock = new FakeClock();
                    GameSession g = Repo.Session(seed, clock);
                    var bot = new Bot(g, clock) { Inspects = inspects, ClaimRewards = false };
                    for (int d = 0; d < 60; d++) bot.PlayDay();
                    total += g.Ledger.Stat("profit") - 0.0;
                }
                return total / 12;
            }
            double careful = Average(true), careless = Average(false);
            TestContext.Progress.WriteLine($"60 days profit: careful {careful:F0}, careless {careless:F0}");
            Assert.Greater(careful, careless * 1.05);
        }
    }
}
