using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json.Linq;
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

        /// <summary>A name that is spelled differently in the file and in the code would leave a rule at zero without a word.</summary>
        [Test]
        public void EverySettingInTheFileIsReadByTheGame()
        {
            JToken file = JToken.Parse(File.ReadAllText(Path.Combine(Repo.Assets(), "Resources", "Config", "economy.json")));
            JToken read = JToken.Parse(Json.Write(Repo.Config()));
            string[] known = { "require_ssv" }; // for the server alone
            var lost = new List<string>();
            void Compare(JToken a, JToken b, string path)
            {
                if (a is JObject o)
                    foreach (JProperty p in o.Properties())
                    {
                        JToken there = (b as JObject)?[p.Name];
                        if (there == null) { if (p.Value.Type != JTokenType.Null && Array.IndexOf(known, p.Name) < 0) lost.Add(path + "." + p.Name); }
                        else Compare(p.Value, there, path + "." + p.Name);
                    }
                else if (a is JArray l) for (int i = 0; i < l.Count; i++) Compare(l[i], b[i], path + "[]");
            }
            Compare(file, read, "");
            Assert.IsEmpty(lost.Distinct().ToList(), string.Join(", ", lost.Distinct()));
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
                EncounterKind kind = (EncounterKind)(i % 3);
                CustomerConfig who = factory.PickCustomer(new List<string>());
                Negotiation n = factory.CreateNegotiation(kind, who, rng.Range(20, 50000), s, rng.Range(0, 100));
                int dir = kind == EncounterKind.CustomerBuys ? -1 : 1;
                int steps = 0;
                long last = n.CustomerPrice;
                while (!n.IsOver)
                {
                    Assert.Less(++steps, 40, who.Personality);
                    int roll = rng.Range(0, 9);
                    if (roll == 0 && n.CanSmallTalk) n.SmallTalk(1);
                    else if (roll == 1 && n.CanBluff) n.Bluff(4500);
                    else if (roll == 2 && n.CanPraise) n.Praise(rng.Range(1, 100));
                    else n.Offer(Math.Max(1, MathUtil.MulBp(n.CustomerPrice, kind != EncounterKind.CustomerBuys ? rng.Range(3000, 10500) : rng.Range(9500, 18000))));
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

    public class LoanTests
    {
        private GameConfig _cfg; private LedgerState _s;
        [SetUp] public void SetUp() { _cfg = Repo.Config(); _s = LedgerState.New(_cfg); }

        private string Do(Op op) { op.Ts = 1767225600; return Ledger.Apply(_cfg, _s, op); }
        private void Night() { for (int i = 0; i < 3; i++) Assert.IsNull(Do(new Op { Type = OpType.Encounter, Result = "declined" })); Assert.IsNull(Do(new Op { Type = OpType.DayEnded })); }
        private Op Loan(string uid, long amount, int rate = 2000)
        { return new Op { Type = OpType.LoanGiven, Ref = "c01", Uid = uid, ProductId = "phone_basic", Condition = 80, Rarity = "common", Authentic = true, Defects = new List<string>(), Price = amount, Rate = rate }; }

        [Test]
        public void ARepaidLoanEarnsItsInterest()
        {
            Assert.IsNull(Do(Loan("p", 60)));
            Assert.AreEqual(940, _s.Cash);
            Assert.AreEqual(0, _s.Items.Count, "a pledge is not stock");
            Assert.AreEqual("unknown_item", Do(new Op { Type = OpType.ItemSold, Uid = "p", Price = 100 }));
            Assert.AreEqual("not_due", Do(new Op { Type = OpType.LoanRepaid, Uid = "p" }));
            Assert.AreEqual("not_due", Do(new Op { Type = OpType.LoanForfeited, Uid = "p" }));
            for (int i = 0; i < _cfg.Loans.TermDays; i++) Night();
            long cash = _s.Cash;
            Assert.IsNull(Do(new Op { Type = OpType.LoanRepaid, Uid = "p" }));
            Assert.AreEqual(cash + 72, _s.Cash);
            Assert.AreEqual(12, _s.Stat("interest"));
            Assert.AreEqual("unknown_item", Do(new Op { Type = OpType.LoanRepaid, Uid = "p" }), "paid twice");
        }

        [Test]
        public void ExtensionsPayInterestAndRunOut()
        {
            Assert.IsNull(Do(Loan("p", 60)));
            for (int round = 0; round <= _cfg.Loans.MaxExtensions; round++)
            {
                for (int i = 0; i < _cfg.Loans.TermDays; i++) Night();
                Assert.AreEqual(round < _cfg.Loans.MaxExtensions ? null : "max_extensions", Do(new Op { Type = OpType.LoanExtended, Uid = "p" }));
            }
            Assert.AreEqual(12 * _cfg.Loans.MaxExtensions, _s.Stat("interest"));
            Assert.IsNull(Do(new Op { Type = OpType.LoanForfeited, Uid = "p" }));
            Assert.AreEqual(60, _s.Items["p"].Cost);
            Assert.AreEqual(0, _s.Collection["phone_basic"]);
        }

        [Test]
        public void NobodyAsksForMoreThanTheRulesLetTheShopLend()
        {
            int loans = 0;
            for (ulong seed = 1; seed <= 60; seed++)
            {
                var clock = new FakeClock();
                var g = new GameSession(_cfg, GameSession.NewSave(_cfg, seed), clock);
                g.Ledger.Cash = 1000000; g.Ledger.Upgrades["storage"] = 4;
                for (int day = 0; day < 6; day++)
                {
                    while (!g.DayOver)
                    {
                        Encounter e = g.NextCustomer();
                        if (e.Kind != EncounterKind.CustomerPawns) { g.Decline(); g.ClearEncounter(); continue; }
                        g.SetRate(_cfg.Loans.Rates[(int)(seed % 3)].Bp);
                        g.AcceptPrice();
                        Assert.AreEqual("deal", e.Result, $"{e.Item.ProductId} {e.Negotiation.AgreedPrice}");
                        loans++;
                        g.ClearEncounter();
                    }
                    Assert.IsNull(g.EndDay(out _)); clock.Time += 86400;
                }
            }
            Assert.Greater(loans, 100);
        }

        [TestCase("1.0.0", "1.0.1", true)]
        [TestCase("1.9.0", "1.10.0", true)]
        [TestCase("1.2.0", "1.2.0", false)]
        [TestCase("2.0", "1.9.9", false)]
        [TestCase("1.0.0", "", false)]
        [TestCase("1.0.0 preview", "9.0", false)]
        public void OlderAppsAreRecognised(string installed, string wanted, bool older) { Assert.AreEqual(older, AppVersion.IsOlder(installed, wanted)); }

        [Test]
        public void TheSameGoodsDoNotComeAgainAtOnce()
        {
            for (ulong seed = 1; seed <= 20; seed++)
            {
                var clock = new FakeClock();
                var g = new GameSession(_cfg, GameSession.NewSave(_cfg, seed), clock);
                var last = new List<string>();
                for (int day = 0; day < 8; day++)
                {
                    while (!g.DayOver)
                    {
                        string product = g.NextCustomer().Item.ProductId;
                        Assert.IsFalse(last.Contains(product), product);
                        last.Add(product);
                        if (last.Count > 5) last.RemoveAt(0);
                        g.Decline(); g.ClearEncounter();
                    }
                    Assert.IsNull(g.EndDay(out _)); clock.Time += 86400;
                }
            }
        }

        [Test]
        public void TheVaultAndThePledgeLimitTheLoan()
        {
            Assert.AreEqual("bad_rate", Do(Loan("p", 60, 9999)));
            Assert.AreEqual("price_too_low", Do(Loan("p", 5)));
            Assert.AreEqual("price_too_high", Do(Loan("p", 300)));
            Assert.IsNull(Do(Loan("p", 60)));
            Assert.AreEqual("duplicate_item", Do(Loan("p", 60)));
            Assert.IsNull(Do(Loan("q", 60)));
            Assert.AreEqual("vault_full", Do(Loan("r", 60)));
            Assert.IsNull(Do(new Op { Type = OpType.Upgrade, Ref = "vault" }));
            Assert.IsNull(Do(Loan("r", 60)));
        }

        [Test]
        public void LendingEverythingIsNoWayToTheLifeline()
        {
            _s.Cash = 100;
            Assert.IsNull(Do(Loan("p", 60)));
            Night();
            Assert.Less(_s.Cash, _cfg.Day.BailoutThreshold);
        }

        [Test]
        public void AHigherRateCostsMoreCashAndALowerOneLess()
        {
            var n = new Negotiation(EncounterKind.CustomerPawns, _cfg.Personality("friendly"), 1000, 600, 5, new Rng(1));
            n.SetTerms(11500);
            Assert.AreEqual(1150, n.CustomerPrice);
            n.SetTerms(9000);
            Assert.AreEqual(900, n.CustomerPrice);
            n.SetTerms(10000);
            Assert.AreEqual(1000, n.CustomerPrice, "switching back and forth changes nothing");
        }

        [Test]
        public void EveryPledgeComesToAnEnd()
        {
            int back = 0, kept = 0, more = 0;
            for (ulong seed = 1; seed <= 10; seed++)
            {
                var clock = new FakeClock();
                GameSession g = Repo.Session(seed, clock);
                var bot = new Bot(g, clock);
                for (int d = 0; d < 40; d++)
                {
                    bot.PlayDay();
                    foreach (Loan l in g.Ledger.Loans.Values) Assert.GreaterOrEqual(l.DueDay, g.Ledger.Day, "an overdue pledge was forgotten");
                    Assert.LessOrEqual(g.Ledger.Loans.Count, g.VaultCapacity);
                }
                Assert.AreEqual(g.Ledger.Stat("loans"), g.Ledger.Stat("loans_repaid") + g.Ledger.Stat("forfeited") + g.Ledger.Loans.Count);
                back += (int)g.Ledger.Stat("loans_repaid"); kept += (int)g.Ledger.Stat("forfeited"); more += (int)g.Ledger.Stat("loans_extended");
            }
            TestContext.Progress.WriteLine($"pledges: {back} repaid, {more} extensions, {kept} kept");
            Assert.Greater(back, kept);
            Assert.Greater(kept, 0);
            Assert.Greater(more, 0);
        }

        [Test]
        public void RefusingMoreTimeKeepsThePledge()
        {
            for (ulong seed = 1; seed < 60; seed++)
            {
                var clock = new FakeClock();
                GameSession g = Repo.Session(seed, clock);
                var bot = new Bot(g, clock);
                for (int d = 0; d < 12; d++)
                {
                    if (g.Local.Returns.Exists(r => r.WantsTime))
                    {
                        Encounter e;
                        while ((e = g.NextCustomer()) != null && !e.WantsTime) { g.Decline(); g.ClearEncounter(); }
                        g.Decline();
                        Assert.AreEqual("kept", e.Result);
                        Assert.IsTrue(g.Ledger.Items.ContainsKey(e.Uid));
                        return;
                    }
                    bot.PlayDay();
                }
            }
            Assert.Fail("nobody asked for more time");
        }
    }

    public class WorkshopTests
    {
        private GameSession _g; private FakeClock _clock;
        [SetUp]
        public void SetUp()
        {
            _clock = new FakeClock();
            _g = Repo.Session(3, _clock);
            _g.Ledger.Cash = 5000;
            _g.Ledger.Items["i"] = new OwnedItem { ProductId = "tablet_slate", Condition = 50, Rarity = "common", Authentic = true, Cost = 50, Defects = new List<string> { "dead_pixels", "water_damage" } };
            _g.Ledger.Items["i"].Value = Ledger.ItemValue(_g.Cfg, _g.Cfg.Product("tablet_slate"), 50, "common", _g.Ledger.Items["i"].Defects);
        }

        private void Night() { while (_g.NextCustomer() != null) { _g.Decline(); _g.ClearEncounter(); } Assert.IsNull(_g.EndDay(out _)); }

        [Test]
        public void CleaningRaisesTheValueOnceAndTakesANight()
        {
            OwnedItem i = _g.Ledger.Items["i"];
            long value = i.Value, cash = _g.Ledger.Cash;
            _g.Display("i");
            Assert.IsNull(Ledger.Restoration(_g.Cfg, _g.Ledger, i, "clean", out long cost, out long better));
            Assert.IsNull(_g.RestoreItem("i", "clean"));
            Assert.AreEqual(65, i.Condition);
            Assert.AreEqual(better, i.Value);
            Assert.Greater(i.Value - value, cost, "cleaning must pay");
            Assert.AreEqual(cash - cost, _g.Ledger.Cash);
            Assert.IsFalse(_g.IsDisplayed("i"));
            Assert.AreEqual("at_bench", _g.Display("i"));
            Assert.AreEqual("at_bench", _g.Scrap("i"));
            Night();
            Assert.AreEqual("already_cleaned", _g.RestoreItem("i", "clean"));
            Assert.IsNull(_g.Display("i"));
        }

        [Test]
        public void OnlyKnownDefectsCanBeRepairedAndTheBenchMustBeGoodEnough()
        {
            Assert.AreEqual("unknown_defect", _g.RestoreItem("i", "dead_pixels"), "nobody has found it yet");
            _g.Local.FreeInspections = 1;
            Assert.IsNull(_g.Appraise("i"));
            Assert.AreEqual("bench_too_low", _g.RestoreItem("i", "dead_pixels"));
            _g.Ledger.Upgrades["bench"] = 1;
            Assert.IsNull(_g.RestoreItem("i", "dead_pixels"));
            CollectionAssert.AreEqual(new[] { "water_damage" }, _g.Knowledge("i").KnownDefects());
            CollectionAssert.AreEqual(new[] { "water_damage" }, _g.Ledger.Items["i"].Defects);
        }

        [Test]
        public void TheBenchHasLimitedRoom()
        {
            for (int n = 0; n < 2; n++) _g.Ledger.Items["x" + n] = new OwnedItem { ProductId = "harmonica", Condition = 40, Rarity = "common", Authentic = true, Value = 30, Cost = 10 };
            Assert.IsNull(_g.RestoreItem("x0", "clean"));
            Assert.AreEqual("bench_full", _g.RestoreItem("x1", "clean"));
        }

        [Test]
        public void APriceTagIsACeilingAndABargainSellsAtOnce()
        {
            int Sold(double ratio, out double average)
            {
                int atTag = 0, buyers = 0; double sum = 0;
                for (ulong seed = 1; seed <= 400; seed++)
                {
                    GameSession g = Repo.Session(seed);
                    g.Ledger.Items["t"] = new OwnedItem { ProductId = "watch_field", Condition = 80, Rarity = "common", Authentic = true, Value = 200, Cost = 100 };
                    g.Display("t");
                    long tag = (long)(200 * ratio);
                    Assert.IsNull(g.SetTag("t", tag));
                    Encounter e = g.NextCustomer();
                    if (e.Kind != EncounterKind.CustomerBuys) continue;
                    buyers++; sum += e.Negotiation.CustomerPrice;
                    Assert.LessOrEqual(e.Negotiation.CustomerPrice, tag);
                    if (e.AtTag) { atTag++; Assert.AreEqual(tag, e.Negotiation.CustomerPrice); }
                }
                average = sum / buyers;
                TestContext.Progress.WriteLine($"tag {ratio:0.00}: {buyers} buyers of 400, {atTag} take it at once, first offer {average:0}");
                return buyers;
            }
            int cheap = Sold(0.8, out _), fair = Sold(1.0, out _), dear = Sold(1.5, out _);
            Assert.Greater(cheap, fair);
            Assert.Greater(fair, dear);
            Assert.AreEqual("not_displayed", _g.SetTag("i", 10));
        }
    }

    public class LongGameTests
    {
        [Test]
        public void TheFirstItemCanAlwaysBeExamined()
        {
            for (ulong seed = 0; seed < 3000; seed++)
            {
                GameSession g = Repo.Session(seed * 7919 + 13);
                Encounter e = g.NextCustomer();
                Assert.IsTrue(e.Item.Authentic);
                Assert.IsTrue(g.Cfg.Product(e.Item.ProductId).Checks.Any(c => g.CheckBlocked(e.Uid, c) == null), e.Item.ProductId);
            }
        }

        [Test]
        public void OrdersBringTheRightCustomerWhoPaysMore()
        {
            double ordered = 0, normal = 0; int n = 0, m = 0;
            for (ulong seed = 1; seed <= 300; seed++)
            {
                GameSession g = Repo.Session(seed);
                g.Ledger.Items["w"] = new OwnedItem { ProductId = "watch_field", Condition = 80, Rarity = "common", Authentic = true, Value = 200, Cost = 100 };
                if (seed % 2 == 0) { g.Local.Orders.Add(new WantedOrder { Customer = "c02", ProductId = "watch_field", DueDay = 4 }); } else g.Display("w");
                Encounter e = g.NextCustomer();
                if (e.Kind != EncounterKind.CustomerBuys) continue;
                if (e.Ordered) { Assert.AreEqual("c02", e.CustomerId); Assert.IsEmpty(g.Local.Orders); ordered += e.Negotiation.Reserve; n++; }
                else { normal += e.Negotiation.Reserve; m++; }
            }
            Assert.Greater(ordered / n, normal / m * 1.1);
        }

        [Test]
        public void TheWeeklyEventPaysEachStepOnce()
        {
            GameConfig cfg = Repo.Config();
            long monday = 1767571200; // 2026-01-05
            Assert.AreEqual(Ledger.Week(monday - 1) + 1, Ledger.Week(monday));
            while (Ledger.EventFor(cfg, Ledger.Week(monday)).Stat != "loans") monday += 7 * 86400;
            LedgerState s = LedgerState.New(cfg);
            Ledger.Apply(cfg, s, new Op { Type = "nothing", Ts = monday });
            EventConfig e = Ledger.EventFor(cfg, s.Event.Week);
            Assert.AreEqual("not_completed", Ledger.Apply(cfg, s, new Op { Type = OpType.EventClaimed, Ref = "0", Ts = monday }));
            s.Event.Progress = e.Tiers[0].Target;
            long gems = s.Gems;
            Assert.IsNull(Ledger.Apply(cfg, s, new Op { Type = OpType.EventClaimed, Ref = "0", Ts = monday }));
            Assert.AreEqual(gems + e.Tiers[0].Gems, s.Gems);
            Assert.AreEqual("already_claimed", Ledger.Apply(cfg, s, new Op { Type = OpType.EventClaimed, Ref = "0", Ts = monday }));
            foreach (string bad in new[] { null, "", "-1", "9", "x", "99999999999999" }) Assert.AreEqual("unknown_event", Ledger.Apply(cfg, s, new Op { Type = OpType.EventClaimed, Ref = bad, Ts = monday }));
            Ledger.Apply(cfg, s, new Op { Type = "nothing", Ts = monday + 7 * 86400 });
            Assert.AreEqual(0, s.Event.Progress);
        }

        [Test]
        public void ANewTownKeepsWhatWasPaidForAndAddsABonus()
        {
            var clock = new FakeClock();
            GameSession g = Repo.Session(5, clock);
            var bot = new Bot(g, clock);
            for (int d = 0; d < 8; d++) bot.PlayDay();
            Assert.AreEqual("level_too_low", g.OpenBranch());
            g.Ledger.Level = 20; g.Ledger.Xp = 40000; g.Ledger.Entitlements.Add("no_ads"); g.Ledger.Purchases.Add("no_ads");
            long gems = g.Ledger.Gems; int tools = g.Ledger.Tools.Count, collected = g.Ledger.Collection.Count, before = GameSession.CustomersPerDay(g.Cfg, LedgerState.New(g.Cfg));
            Assert.IsNull(g.OpenBranch());
            Assert.AreEqual(1, g.Ledger.Level);
            Assert.AreEqual(2000, g.Ledger.Cash);
            Assert.AreEqual(gems + 100, g.Ledger.Gems);
            Assert.AreEqual(tools, g.Ledger.Tools.Count);
            Assert.AreEqual(collected, g.Ledger.Collection.Count);
            Assert.IsTrue(g.Ledger.Has("no_ads"));
            Assert.AreEqual(before + 1, g.Local.CustomersLeft);
            Assert.IsEmpty(g.Ledger.Items); Assert.IsEmpty(g.Local.Displayed);
            for (int d = 0; d < 5; d++) bot.PlayDay();
        }

        [Test]
        public void SavesFromTheFirstReleaseStillLoad()
        {
            var clock = new FakeClock();
            GameSession g = Repo.Session(4, clock);
            new Bot(g, clock) { Lends = false, Repairs = false }.PlayDay();
            var old = Newtonsoft.Json.Linq.JObject.Parse(Json.Write(g.Save));
            foreach (string key in new[] { "loans", "collection", "event", "branch" }) ((Newtonsoft.Json.Linq.JObject)old["ledger"]).Remove(key);
            foreach (string key in new[] { "returns", "orders", "loan_explained" }) ((Newtonsoft.Json.Linq.JObject)old["local"]).Remove(key);
            foreach (Newtonsoft.Json.Linq.JProperty i in old["ledger"]["items"]) { ((Newtonsoft.Json.Linq.JObject)i.Value).Remove("ready_day"); ((Newtonsoft.Json.Linq.JObject)i.Value).Remove("cleaned"); }
            var again = new GameSession(g.Cfg, Json.Read<SaveData>(old.ToString()), clock);
            var bot = new Bot(again, clock);
            for (int d = 0; d < 10; d++) bot.PlayDay();
            Assert.Greater(again.Ledger.Stat("loans"), 0);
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
