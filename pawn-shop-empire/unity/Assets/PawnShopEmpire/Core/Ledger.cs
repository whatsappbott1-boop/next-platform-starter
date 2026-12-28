using System;
using System.Collections.Generic;

namespace PawnShopEmpire.Core
{
    public sealed class OwnedItem
    {
        public string ProductId; public int Condition; public string Rarity; public bool Authentic;
        public List<string> Defects = new List<string>();
        /// <summary>Value if genuine, after condition, rarity and defects, before market trend.</summary>
        public long Value;
        public long Cost;
    }

    public sealed class TodayState
    {
        public string Date = "";
        public Dictionary<string, long> Stats = new Dictionary<string, long>();
        public List<string> Missions = new List<string>();
        public Dictionary<string, int> Ads = new Dictionary<string, int>();
    }

    public sealed class DailyState { public string LastDate = ""; public int Streak; }
    public sealed class LastSale { public string Uid; public long Profit; }

    /// <summary>Everything with economic meaning. Only <see cref="Ledger.Apply"/> may change it; the backend replays the same operations.</summary>
    public sealed class LedgerState
    {
        public long Cash; public long Gems; public long Xp; public int Level = 1; public int Reputation; public int Day = 1;
        public int EncountersThisDay; public long LastTs; public long BoostUntil;
        public Dictionary<string, OwnedItem> Items = new Dictionary<string, OwnedItem>();
        public Dictionary<string, int> Upgrades = new Dictionary<string, int>();
        public List<string> Tools = new List<string>();
        public Dictionary<string, long> Stats = new Dictionary<string, long>();
        public TodayState Today = new TodayState();
        public List<string> Achievements = new List<string>();
        public DailyState Daily = new DailyState();
        public List<string> Entitlements = new List<string>();
        public List<string> Purchases = new List<string>();
        public LastSale LastSale;

        public static LedgerState New(GameConfig cfg)
        {
            var s = new LedgerState { Cash = cfg.Start.Cash, Gems = cfg.Start.Gems, Reputation = cfg.Start.Reputation };
            foreach (ToolConfig t in cfg.Tools) if (t.Cost == 0) s.Tools.Add(t.Id);
            return s;
        }

        public long Stat(string key) { return Stats.TryGetValue(key, out long v) ? v : 0; }
        public long TodayStat(string key) { return Today.Stats.TryGetValue(key, out long v) ? v : 0; }
        public int UpgradeLevel(string id) { return Upgrades.TryGetValue(id, out int v) ? v : 0; }
        public int UpgradeValue(GameConfig cfg, string id) { return cfg.Upgrade(id).Values[UpgradeLevel(id)]; }
        public int AdsToday(string placement) { return Today.Ads.TryGetValue(placement, out int v) ? v : 0; }
        public bool Has(string entitlement) { return Entitlements.Contains(entitlement); }
    }

    public static class OpType
    {
        public const string ItemBought = "item_bought", ItemSold = "item_sold", ItemScrapped = "item_scrapped", FakeExposed = "fake_exposed",
            Encounter = "encounter", Upgrade = "upgrade", ToolBought = "tool_bought", ExpertInspection = "expert_inspection", DayEnded = "day_ended",
            MissionClaimed = "mission_claimed", AchievementClaimed = "achievement_claimed", DailyClaimed = "daily_claimed", AdReward = "ad_reward",
            GemExchange = "gem_exchange";
    }

    /// <summary>One economic operation. Flat and optional-field based so C#, Python and SQL all read it the same way.</summary>
    public sealed class Op
    {
        public string Id; public string Type; public long Ts;
        /// <summary>Subject of the operation: upgrade, tool, mission, achievement, ad placement or customer id.</summary>
        public string Ref;
        public string Uid; public string ProductId; public int? Condition; public string Rarity; public bool? Authentic; public List<string> Defects;
        public long? Price; public string Result; public int? Inspections; public int? DefectsFound; public string Nonce;
    }

    /// <summary>
    /// Deterministic reducer. backend/app/economy.py is a line-for-line port and core-tests/ParityTests proves they agree.
    /// Integer maths only.
    /// </summary>
    public static class Ledger
    {
        public const int MaxInspectionsPerEncounter = 6;
        public const int MinEncountersPerDay = 3;
        public const int GenuineScrapBp = 2500;
        private static readonly string[] RarityOrder = { "common", "uncommon", "rare", "epic", "legendary" };

        public static long ItemValue(GameConfig cfg, ProductConfig p, int condition, string rarity, IEnumerable<string> defects)
        {
            long v = MathUtil.MulBp(p.BaseValue, cfg.Valuation.ConditionFloorBp + (long)condition * cfg.Valuation.ConditionSlopeBp);
            v = MathUtil.MulBp(v, cfg.Valuation.RarityBp[rarity]);
            if (defects != null) foreach (string d in defects) v = MathUtil.MulBp(v, MathUtil.Bp - cfg.Defects[d].PenaltyBp);
            return Math.Max(1, v);
        }

        public static long Rent(GameConfig cfg, LedgerState s) { return cfg.Day.RentBase + cfg.Day.RentPerLevel * (s.Level - 1); }

        public static long ScrapValue(GameConfig cfg, OwnedItem item)
        {
            return MathUtil.MulBp(item.Value, item.Authentic ? GenuineScrapBp : cfg.Valuation.CounterfeitValueBp);
        }

        public static long MissionCash(GameConfig cfg, LedgerState s, MissionConfig m)
        {
            return MathUtil.MulBp(m.Cash, MathUtil.Bp + (long)cfg.Missions.LevelCashBp * (s.Level - 1));
        }

        /// <summary>Same three missions for every player on a given UTC date, so the backend can validate claims without extra state.</summary>
        public static List<MissionConfig> MissionsFor(GameConfig cfg, string date)
        {
            var pool = new List<MissionConfig>(cfg.Missions.Pool);
            var picked = new List<MissionConfig>();
            for (int i = 0; i < cfg.Missions.PerDay && pool.Count > 0; i++)
            {
                int idx = (int)(MathUtil.Fnv1a(date + ":" + i) % (uint)pool.Count);
                picked.Add(pool[idx]);
                pool.RemoveAt(idx);
            }
            return picked;
        }

        /// <summary>Applies the operation or returns a machine-readable error and leaves the state unchanged (bar the clock rolling forward).</summary>
        public static string Apply(GameConfig cfg, LedgerState s, Op op)
        {
            long ts = Math.Max(op.Ts, s.LastTs);
            string date = MathUtil.UtcDate(ts);
            s.LastTs = ts;
            if (s.Today.Date != date) s.Today = new TodayState { Date = date };

            switch (op.Type)
            {
                case OpType.ItemBought: return Buy(cfg, s, op, ts);
                case OpType.ItemSold: return Sell(cfg, s, op, ts);
                case OpType.ItemScrapped:
                {
                    if (op.Uid == null || !s.Items.TryGetValue(op.Uid, out OwnedItem item)) return "unknown_item";
                    s.Cash += ScrapValue(cfg, item);
                    s.Items.Remove(op.Uid);
                    return null;
                }
                case OpType.FakeExposed:
                {
                    if (op.Uid == null || !s.Items.TryGetValue(op.Uid, out OwnedItem item)) return "unknown_item";
                    if (item.Authentic) return "not_a_fake";
                    s.Cash = Math.Max(0, s.Cash - MathUtil.MulBp(item.Value, cfg.Reputation.FakeFineBp));
                    AddReputation(cfg, s, cfg.Reputation.FakeExposed);
                    s.Items.Remove(op.Uid);
                    AddStat(s, "fakes_exposed", 1);
                    return null;
                }
                case OpType.Encounter: return CloseEncounter(cfg, s, op, ts);
                case OpType.Upgrade:
                {
                    UpgradeConfig u = cfg.Upgrade(op.Ref);
                    if (u == null) return "unknown_upgrade";
                    int lvl = s.UpgradeLevel(u.Id);
                    if (lvl >= u.Costs.Length) return "max_level";
                    if (s.Level < u.MinLevels[lvl]) return "level_too_low";
                    if (s.Cash < u.Costs[lvl]) return "insufficient_cash";
                    s.Cash -= u.Costs[lvl];
                    s.Upgrades[u.Id] = lvl + 1;
                    AddStat(s, "upgrades", 1);
                    AddXp(cfg, s, cfg.Xp.Upgrade, ts);
                    return null;
                }
                case OpType.ToolBought:
                {
                    ToolConfig t = cfg.Tool(op.Ref);
                    if (t == null) return "unknown_tool";
                    if (s.Tools.Contains(t.Id)) return "already_owned";
                    if (s.Level < t.MinLevel) return "level_too_low";
                    if (s.Cash < t.Cost) return "insufficient_cash";
                    s.Cash -= t.Cost;
                    s.Tools.Add(t.Id);
                    return null;
                }
                case OpType.ExpertInspection:
                    if (s.Gems < cfg.Inspection.ExpertGemCost) return "insufficient_gems";
                    s.Gems -= cfg.Inspection.ExpertGemCost;
                    return null;
                case OpType.DayEnded:
                    if (s.EncountersThisDay < MinEncountersPerDay) return "day_not_finished";
                    s.EncountersThisDay = 0;
                    s.Day++;
                    s.Cash = Math.Max(0, s.Cash - Rent(cfg, s));
                    // A player with no stock and no money would be soft-locked; the landlord extends a small lifeline.
                    if (s.Items.Count == 0 && s.Cash < cfg.Day.BailoutThreshold) s.Cash = cfg.Day.BailoutCash;
                    AddStat(s, "days", 1);
                    return null;
                case OpType.MissionClaimed:
                {
                    MissionConfig m = MissionsFor(cfg, date).Find(x => x.Id == op.Ref);
                    if (m == null) return "mission_not_active";
                    if (s.Today.Missions.Contains(m.Id)) return "already_claimed";
                    if (s.TodayStat(m.Stat) < m.Target) return "not_completed";
                    s.Today.Missions.Add(m.Id);
                    s.Cash += MissionCash(cfg, s, m);
                    s.Gems += m.Gems;
                    return null;
                }
                case OpType.AchievementClaimed:
                {
                    AchievementConfig a = cfg.Achievement(op.Ref);
                    if (a == null) return "unknown_achievement";
                    if (s.Achievements.Contains(a.Id)) return "already_claimed";
                    if (s.Stat(a.Stat) < a.Target) return "not_completed";
                    s.Achievements.Add(a.Id);
                    s.Gems += a.Gems;
                    return null;
                }
                case OpType.DailyClaimed:
                {
                    if (string.CompareOrdinal(date, s.Daily.LastDate) <= 0) return "already_claimed";
                    s.Daily.Streak = MathUtil.IsNextDay(s.Daily.LastDate, date) ? s.Daily.Streak + 1 : 1;
                    s.Daily.LastDate = date;
                    RewardConfig r = cfg.DailyRewards[(s.Daily.Streak - 1) % cfg.DailyRewards.Length];
                    s.Cash += r.Cash;
                    s.Gems += r.Gems;
                    return null;
                }
                case OpType.AdReward: return AdReward(cfg, s, op, ts);
                case OpType.GemExchange:
                {
                    GemExchangeConfig g = Array.Find(cfg.GemExchange, x => x.Id == op.Ref);
                    if (g == null) return "unknown_pack";
                    if (s.Gems < g.Gems) return "insufficient_gems";
                    s.Gems -= g.Gems;
                    s.Cash += g.Cash;
                    return null;
                }
                default: return "unknown_op";
            }
        }

        private static string Buy(GameConfig cfg, LedgerState s, Op op, long ts)
        {
            ProductConfig p = cfg.Product(op.ProductId);
            if (p == null) return "unknown_product";
            if (string.IsNullOrEmpty(op.Uid) || op.Price == null || op.Condition == null || op.Authentic == null) return "malformed";
            if (s.Items.ContainsKey(op.Uid)) return "duplicate_item";
            if (s.Level < p.MinLevel) return "level_too_low";
            if (op.Condition < 1 || op.Condition > 100) return "bad_condition";
            if (op.Rarity == null || !cfg.RarityTables[p.RarityTable].TryGetValue(op.Rarity, out int weight) || weight <= 0) return "bad_rarity";
            var defects = op.Defects ?? new List<string>();
            var seen = new HashSet<string>();
            foreach (string d in defects)
                if (!cfg.Defects.TryGetValue(d, out DefectConfig dc) || Array.IndexOf(p.Checks, dc.Check) < 0 || !seen.Add(d)) return "bad_defect";
            if (s.Items.Count >= s.UpgradeValue(cfg, "storage")) return "storage_full";
            long value = ItemValue(cfg, p, op.Condition.Value, op.Rarity, defects);
            long price = op.Price.Value;
            if (price < MathUtil.MulBp(value, cfg.Negotiation.MinBuyBp)) return "price_too_low";
            if (price > s.Cash) return "insufficient_cash";

            s.Cash -= price;
            s.Items[op.Uid] = new OwnedItem
            {
                ProductId = p.Id, Condition = op.Condition.Value, Rarity = op.Rarity, Authentic = op.Authentic.Value,
                Defects = new List<string>(defects), Value = value, Cost = price,
            };
            AddStat(s, "bought", 1);
            AddStat(s, "bought_" + p.Category, 1);
            int rarity = Array.IndexOf(RarityOrder, op.Rarity);
            if (rarity >= 2) AddStat(s, "bought_rare", 1);
            if (rarity >= 4) AddStat(s, "bought_legendary", 1);
            AddReputation(cfg, s, cfg.Reputation.Deal);
            AddXp(cfg, s, cfg.Xp.Buy, ts);
            return null;
        }

        private static string Sell(GameConfig cfg, LedgerState s, Op op, long ts)
        {
            if (op.Uid == null || !s.Items.TryGetValue(op.Uid, out OwnedItem item)) return "unknown_item";
            if (op.Price == null || op.Price <= 0) return "malformed";
            long price = op.Price.Value;
            if (price > MathUtil.MulBp(item.Value, cfg.Negotiation.MaxSellBp) + 1) return "price_too_high";
            long profit = Math.Max(0, price - item.Cost);
            s.Cash += price;
            s.Items.Remove(op.Uid);
            s.LastSale = new LastSale { Uid = op.Uid, Profit = profit };
            AddStat(s, "sold", 1);
            AddStat(s, "sold_" + cfg.Product(item.ProductId).Category, 1);
            AddStat(s, "profit", profit);
            AddReputation(cfg, s, cfg.Reputation.Deal + (profit > 0 ? cfg.Reputation.GoodDeal : 0));
            AddXp(cfg, s, cfg.Xp.Sell + MathUtil.Isqrt(profit), ts);
            return null;
        }

        private static string CloseEncounter(GameConfig cfg, LedgerState s, Op op, long ts)
        {
            int inspections = op.Inspections ?? 0, found = op.DefectsFound ?? 0;
            if (inspections < 0 || inspections > MaxInspectionsPerEncounter || found < 0 || found > inspections) return "malformed";
            switch (op.Result)
            {
                case "deal": case "declined": break;
                case "walkout": AddReputation(cfg, s, cfg.Reputation.Walkout); break;
                case "false_accusation": AddReputation(cfg, s, cfg.Reputation.FalseAccusation); break;
                case "fake_called":
                    AddReputation(cfg, s, cfg.Reputation.FakeCalled);
                    AddStat(s, "fakes_called", 1);
                    AddXp(cfg, s, cfg.Xp.FakeCalled, ts);
                    break;
                default: return "malformed";
            }
            s.EncountersThisDay++;
            AddStat(s, "encounters", 1);
            if (inspections > 0) AddStat(s, "inspections", inspections);
            if (found > 0) AddStat(s, "defects_found", found);
            return null;
        }

        private static string AdReward(GameConfig cfg, LedgerState s, Op op, long ts)
        {
            if (op.Ref == null || !cfg.Ads.Rewarded.TryGetValue(op.Ref, out RewardedAdConfig ad)) return "unknown_placement";
            int used = s.AdsToday(op.Ref);
            if (used >= ad.DailyCap) return "daily_cap";
            switch (op.Ref)
            {
                case "double_sale":
                    if (s.LastSale == null) return "no_sale";
                    s.Cash += Math.Min(ad.MaxBonus, s.LastSale.Profit);
                    s.LastSale = null;
                    break;
                case "xp_boost": s.BoostUntil = ts + cfg.Xp.BoostMinutes * 60L; break;
                case "gems": s.Gems += ad.Gems; break;
            }
            s.Today.Ads[op.Ref] = used + 1;
            AddStat(s, "ads", 1);
            return null;
        }

        private static void AddStat(LedgerState s, string key, long amount)
        {
            s.Stats[key] = s.Stat(key) + amount;
            s.Today.Stats[key] = s.TodayStat(key) + amount;
        }

        private static void AddReputation(GameConfig cfg, LedgerState s, int delta)
        {
            s.Reputation = Math.Max(0, Math.Min(cfg.Reputation.Max, s.Reputation + delta));
        }

        private static void AddXp(GameConfig cfg, LedgerState s, long xp, long ts)
        {
            if (ts < s.BoostUntil) xp = MathUtil.MulBp(xp, cfg.Xp.BoostBp);
            s.Xp += xp;
            while (s.Level < cfg.MaxLevel && s.Xp >= cfg.Xp.Thresholds[s.Level])
            {
                s.Level++;
                s.Gems += cfg.LevelRewards.Gems;
                if (cfg.LevelRewards.Milestones.TryGetValue(s.Level.ToString(System.Globalization.CultureInfo.InvariantCulture), out RewardConfig m))
                {
                    s.Cash += m.Cash;
                    s.Gems += m.Gems;
                }
            }
        }
    }
}
