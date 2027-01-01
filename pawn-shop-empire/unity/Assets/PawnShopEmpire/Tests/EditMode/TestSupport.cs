using System;
using System.IO;
using System.Runtime.CompilerServices;

namespace PawnShopEmpire.Core.Tests
{
    public sealed class FakeClock : IClock
    {
        public long Time = 1767225600; // 2026-01-01T00:00:00Z
        public long UnixNow { get { return Time; } }
    }

    public static class Repo
    {
        public static string Assets([CallerFilePath] string here = "") { return Path.GetFullPath(Path.Combine(Path.GetDirectoryName(here), "..", "..")); }
        public static string Root { get { return Path.GetFullPath(Path.Combine(Assets(), "..", "..", "..")); } }
        public static GameConfig Config() { return GameConfig.Parse(File.ReadAllText(Path.Combine(Assets(), "Resources", "Config", "economy.json"))); }
        public static GameSession Session(ulong seed = 42, FakeClock clock = null) { GameConfig c = Config(); return new GameSession(c, GameSession.NewSave(c, seed), clock ?? new FakeClock()); }
    }

    /// <summary>A competent but not perfect player. Uses only information a human would see on screen.</summary>
    public sealed class Bot
    {
        public readonly GameSession G;
        private readonly FakeClock _clock;
        public int SecondsPerAction = 6;
        public bool ClaimRewards = true, Inspects = true, Lends = true, Repairs = true;
        public long EstimatedSeconds;

        public Bot(GameSession g, FakeClock clock) { G = g; _clock = clock; }

        private void Tick(int s) { _clock.Time += s; EstimatedSeconds += s; }

        public DaySummary PlayDay()
        {
            Stock();
            while (true)
            {
                Encounter e = G.NextCustomer();
                if (e == null) break;
                Tick(8);
                switch (e.Kind)
                {
                    case EncounterKind.CustomerReturns: Tick(SecondsPerAction); G.AcceptPrice(); break;
                    case EncounterKind.CustomerBuys: SellTo(e); break;
                    case EncounterKind.CustomerPawns when !Lends: G.Decline(); break;
                    default: Buy(e); break;
                }
                Tick(4);
                G.ClearEncounter();
                Stock();
            }
            Invest();
            if (ClaimRewards) Claim();
            string error = G.EndDay(out DaySummary s);
            if (error != null) throw new Exception(error);
            return s;
        }

        private void Buy(Encounter e)
        {
            int suspicious = 0;
            string[] checks = G.Cfg.Product(e.Item.ProductId).Checks;
            if (Inspects) foreach (string c in checks)
                if (G.CheckBlocked(e.Uid, c) == null && e.Inspections < 3) { Tick(SecondsPerAction); if (G.Inspect(e.Uid, c).Kind == ClueKind.Suspicious) suspicious++; }
            int genuine = e.Knowledge.Clues.FindAll(x => x.Kind == ClueKind.Genuine).Count;
            if (suspicious >= 2 || (suspicious == 1 && G.Cfg.Customer(e.CustomerId).Personality == "shady")) { G.CallFake(); return; }
            if (suspicious == 1 && genuine == 0) { G.Decline(); return; }
            foreach (string d in G.ArguableDefects()) { Tick(SecondsPerAction); G.ArgueDefect(d); }
            G.Estimate(e.Uid, out long low, out long high);
            long mid = (low + high) / 2, max = MathUtil.MulBp(mid, e.Kind == EncounterKind.CustomerPawns ? 6500 : 7800), spendable = G.Ledger.Cash;
            if (e.Kind == EncounterKind.CustomerSells && G.StorageFull) { G.Decline(); return; }
            long offer = MathUtil.MulBp(mid, e.Kind == EncounterKind.CustomerPawns ? 4200 : 4800);
            while (!e.Finished)
            {
                Tick(SecondsPerAction);
                offer = Math.Min(offer, spendable);
                if (offer < 1) { G.Decline(); return; }
                long ask = e.Negotiation.CustomerPrice;
                if (ask <= max && ask <= spendable && (e.Negotiation.State == NegotiationState.FinalOffer || e.Negotiation.Patience <= 1)) { G.AcceptPrice(); return; }
                if (e.Negotiation.State == NegotiationState.FinalOffer) { G.Decline(); return; }
                G.Offer(offer);
                long next = Math.Min(max, offer + (e.Negotiation.CustomerPrice - offer) / 3);
                if (next <= offer && !e.Finished && e.Negotiation.CustomerPrice > max) { G.Decline(); return; }
                offer = Math.Max(offer, next);
            }
        }

        private void SellTo(Encounter e)
        {
            G.Estimate(e.Uid, out long low, out long high);
            long mid = (low + high) / 2, min = Math.Max(MathUtil.MulBp(e.Item.Cost, 10300), MathUtil.MulBp(mid, 8200)), ask = MathUtil.MulBp(mid, 13000);
            if (e.Item.Condition >= 70) { Tick(SecondsPerAction); G.Praise(); }
            while (!e.Finished)
            {
                Tick(SecondsPerAction);
                long bid = e.Negotiation.CustomerPrice;
                if (e.Negotiation.State == NegotiationState.FinalOffer || e.Negotiation.Patience <= 1) { if (bid >= min) G.AcceptPrice(); else G.Decline(); return; }
                G.Offer(Math.Max(bid, ask));
                ask = Math.Max(min, ask - (ask - e.Negotiation.CustomerPrice) / 3);
            }
        }

        private void Stock()
        {
            foreach (string uid in new System.Collections.Generic.List<string>(G.Ledger.Items.Keys))
            {
                if (G.IsDisplayed(uid)) continue;
                if (Inspects) foreach (string c in G.Cfg.Product(G.Ledger.Items[uid].ProductId).Checks) if (G.CheckBlocked(uid, c) == null) G.Inspect(uid, c);
                if (G.AtBench(uid)) continue;
                if (G.Knowledge(uid).Clues.FindAll(x => x.Kind == ClueKind.Suspicious).Count >= 2) { G.Scrap(uid); continue; }
                if (Repairs && Restore(uid)) continue;
                if (G.Display(uid) == "display_full") break;
            }
        }

        private bool Restore(string uid)
        {
            foreach (string d in G.Knowledge(uid).KnownDefects())
                if (Ledger.Restoration(G.Cfg, G.Ledger, G.Item(uid), d, out long cost, out _) == null && G.Ledger.Cash > cost * 4 && G.RestoreItem(uid, d) == null) { Tick(SecondsPerAction); return true; }
            return Ledger.Restoration(G.Cfg, G.Ledger, G.Item(uid), "clean", out long clean, out _) == null && G.Ledger.Cash > clean * 4 && G.RestoreItem(uid, "clean") == null;
        }

        private void Invest()
        {
            foreach (ToolConfig t in G.Cfg.Tools) if (!G.Ledger.Tools.Contains(t.Id) && G.Ledger.Cash > t.Cost * 5 / 2 + 400) G.BuyTool(t.Id);
            foreach (UpgradeConfig u in G.Cfg.Upgrades)
            {
                int l = G.Ledger.UpgradeLevel(u.Id);
                if (l < u.Costs.Length && G.Ledger.Cash > u.Costs[l] * 5 / 2 + 400) G.BuyUpgrade(u.Id);
            }
        }

        private void Claim()
        {
            if (G.DailyAvailable) G.ClaimDaily();
            foreach (MissionConfig m in G.Missions) if (!G.MissionClaimed(m) && G.MissionProgress(m) >= m.Target) G.ClaimMission(m.Id);
            for (int i = 0; i < G.Event.Tiers.Length; i++) if (!G.EventClaimed(i) && G.EventProgress >= G.Event.Tiers[i].Target) G.ClaimEvent(i);
            foreach (AchievementConfig a in G.Cfg.Achievements) if (!G.Ledger.Achievements.Contains(a.Id) && G.Ledger.Stat(a.Stat) >= a.Target) G.ClaimAchievement(a.Id);
        }
    }
}
