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
        /// <summary>On the workbench until this shop day begins.</summary>
        public int ReadyDay;
        public bool Cleaned;
    }

    /// <summary>A pledge in the vault. It belongs to the customer until the loan is forfeited.</summary>
    public sealed class Loan
    {
        public OwnedItem Item; public string Customer; public long Principal; public int RateBp; public int DueDay; public int Extensions;
        [Newtonsoft.Json.JsonIgnore] public long Fee { get { return Math.Max(1, MathUtil.MulBp(Principal, RateBp)); } }
    }

    /// <summary>Progress in this week's special event.</summary>
    public sealed class EventState { public int Week; public long Progress; public List<int> Claimed = new List<int>(); }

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
        public int EncountersThisDay; public long LastTs; public long BoostUntil; public int Branch;
        public Dictionary<string, OwnedItem> Items = new Dictionary<string, OwnedItem>();
        public Dictionary<string, Loan> Loans = new Dictionary<string, Loan>();
        /// <summary>Best rarity ever owned per product, as an index into the rarity order.</summary>
        public Dictionary<string, int> Collection = new Dictionary<string, int>();
        public EventState Event = new EventState();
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
            GemExchange = "gem_exchange",
            LoanGiven = "loan_given", LoanRepaid = "loan_repaid", LoanExtended = "loan_extended", LoanForfeited = "loan_forfeited",
            ItemRestored = "item_restored", EventClaimed = "event_claimed", BranchOpened = "branch_opened";
    }

    /// <summary>One economic operation. Flat and optional-field based so C#, Python and SQL all read it the same way.</summary>
    public sealed class Op
    {
        public string Id; public string Type; public long Ts;
        /// <summary>Subject of the operation: upgrade, tool, mission, achievement, ad placement or customer id.</summary>
        public string Ref;
        public string Uid; public string ProductId; public int? Condition; public string Rarity; public bool? Authentic; public List<string> Defects;
        public long? Price; public string Result; public int? Inspections; public int? DefectsFound; public string Nonce; public int? Rate;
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
        public static readonly string[] RarityOrder = { "common", "uncommon", "rare", "epic", "legendary" };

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

        public static long MissionCash(GameConfig cfg, LedgerState s, MissionConfig m) { return LevelCash(cfg, s, m.Cash); }

        /// <summary>Cash rewards grow with the player's level.</summary>
        public static long LevelCash(GameConfig cfg, LedgerState s, long cash) { return MathUtil.MulBp(cash, MathUtil.Bp + (long)cfg.Missions.LevelCashBp * (s.Level - 1)); }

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

        /// <summary>Weeks since 1970, starting on Monday (UTC). Everyone has the same special event in the same week.</summary>
        public static int Week(long ts) { return (int)((ts / 86400 + 3) / 7); }
        public static EventConfig EventFor(GameConfig cfg, int week) { return cfg.Events.Pool[week % cfg.Events.Pool.Length]; }

        /// <summary>Items on the workbench tonight.</summary>
        public static int AtBench(LedgerState s)
        {
            int n = 0;
            foreach (OwnedItem i in s.Items.Values) if (i.ReadyDay > s.Day) n++;
            return n;
        }

        /// <summary>Cost and new value of cleaning ("clean") or of repairing one defect. Returns why it is not possible, or null.</summary>
        public static string Restoration(GameConfig cfg, LedgerState s, OwnedItem item, string what, out long cost, out long value)
        {
            cost = 0; value = item.Value;
            int condition = item.Condition, share, bench = 0;
            var defects = new List<string>(item.Defects);
            if (what == "clean")
            {
                if (item.Cleaned) return "already_cleaned";
                if (item.Condition >= cfg.Restore.CleanCap) return "nothing_to_clean";
                condition = Math.Min(cfg.Restore.CleanCap, item.Condition + cfg.Restore.CleanPoints);
                share = cfg.Restore.CleanBp;
            }
            else
            {
                if (what == null || !defects.Remove(what)) return "unknown_defect";
                DefectConfig d = cfg.Defects[what];
                if (d.RepairBench <= 0) return "not_repairable";
                share = d.RepairBp;
                bench = d.RepairBench;
            }
            value = ItemValue(cfg, cfg.Product(item.ProductId), condition, item.Rarity, defects);
            cost = Math.Max(1, MathUtil.MulBp(value - item.Value, share));
            return s.UpgradeLevel("bench") < bench ? "bench_too_low" : null;
        }

        /// <summary>Applies the operation or returns a machine-readable error and leaves the state unchanged (bar the clock rolling forward).</summary>
        public static string Apply(GameConfig cfg, LedgerState s, Op op)
        {
            long ts = Math.Max(op.Ts, s.LastTs);
            string date = MathUtil.UtcDate(ts);
            s.LastTs = ts;
            if (s.Today.Date != date) s.Today = new TodayState { Date = date };
            int week = Week(ts);
            if (s.Event.Week != week) s.Event = new EventState { Week = week };

            switch (op.Type)
            {
                case OpType.ItemBought: return Buy(cfg, s, op, ts);
                case OpType.ItemSold: return Sell(cfg, s, op, ts);
                case OpType.ItemScrapped:
                {
                    if (op.Uid == null || !s.Items.TryGetValue(op.Uid, out OwnedItem item)) return "unknown_item";
                    if (item.ReadyDay > s.Day) return "at_bench";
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
                    AddStat(cfg, s, "fakes_exposed", 1);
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
                    AddStat(cfg, s, "upgrades", 1);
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
                    if (s.Items.Count == 0 && s.Loans.Count == 0 && s.Cash < cfg.Day.BailoutThreshold) s.Cash = cfg.Day.BailoutCash;
                    AddStat(cfg, s, "days", 1);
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
                case OpType.LoanGiven: return Lend(cfg, s, op, ts);
                case OpType.LoanRepaid: case OpType.LoanExtended: case OpType.LoanForfeited: return SettleLoan(cfg, s, op, ts);
                case OpType.ItemRestored:
                {
                    if (op.Uid == null || !s.Items.TryGetValue(op.Uid, out OwnedItem item)) return "unknown_item";
                    if (item.ReadyDay > s.Day) return "at_bench";
                    string error = Restoration(cfg, s, item, op.Ref, out long cost, out long value);
                    if (error != null) return error;
                    if (AtBench(s) >= cfg.Restore.Slots[s.UpgradeLevel("bench")]) return "bench_full";
                    if (s.Cash < cost) return "insufficient_cash";
                    s.Cash -= cost;
                    if (op.Ref == "clean") { item.Cleaned = true; item.Condition = Math.Min(cfg.Restore.CleanCap, item.Condition + cfg.Restore.CleanPoints); }
                    else item.Defects.Remove(op.Ref);
                    item.Value = value;
                    item.Cost += cost;
                    item.ReadyDay = s.Day + 1;
                    AddStat(cfg, s, "restored", 1);
                    AddXp(cfg, s, cfg.Xp.Restore, ts);
                    return null;
                }
                case OpType.EventClaimed:
                {
                    EventTierConfig[] tiers = EventFor(cfg, week).Tiers;
                    if (!int.TryParse(op.Ref, System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out int tier) || tier >= tiers.Length) return "unknown_event";
                    if (s.Event.Claimed.Contains(tier)) return "already_claimed";
                    if (s.Event.Progress < tiers[tier].Target) return "not_completed";
                    s.Event.Claimed.Add(tier);
                    s.Cash += LevelCash(cfg, s, tiers[tier].Cash);
                    s.Gems += tiers[tier].Gems;
                    return null;
                }
                case OpType.BranchOpened:
                    if (s.Branch >= cfg.Branch.Max) return "max_level";
                    if (s.Level < cfg.Branch.MinLevel) return "level_too_low";
                    // A fresh start in the next town. Gems, tools, reputation, goals and everything that was paid for stay.
                    s.Branch++;
                    s.Cash = MathUtil.MulBp(cfg.Start.Cash, MathUtil.Bp + (long)cfg.Branch.CashBp * s.Branch);
                    s.Gems += cfg.Branch.Gems;
                    s.Level = 1; s.Xp = 0; s.EncountersThisDay = 0; s.LastSale = null;
                    s.Items.Clear(); s.Loans.Clear(); s.Upgrades.Clear();
                    AddStat(cfg, s, "branches", 1);
                    return null;
                default: return "unknown_op";
            }
        }

        /// <summary>Shared by buying and lending: is this an item that a customer could have brought?</summary>
        private static string Examine(GameConfig cfg, LedgerState s, Op op, out OwnedItem item)
        {
            item = null;
            ProductConfig p = cfg.Product(op.ProductId);
            if (p == null) return "unknown_product";
            if (string.IsNullOrEmpty(op.Uid) || op.Price == null || op.Condition == null || op.Authentic == null) return "malformed";
            if (s.Items.ContainsKey(op.Uid) || s.Loans.ContainsKey(op.Uid)) return "duplicate_item";
            if (s.Level < p.MinLevel) return "level_too_low";
            if (op.Condition < 1 || op.Condition > 100) return "bad_condition";
            if (op.Rarity == null || !cfg.RarityTables[p.RarityTable].TryGetValue(op.Rarity, out int weight) || weight <= 0) return "bad_rarity";
            var defects = op.Defects ?? new List<string>();
            var seen = new HashSet<string>();
            foreach (string d in defects)
                if (!cfg.Defects.TryGetValue(d, out DefectConfig dc) || Array.IndexOf(p.Checks, dc.Check) < 0 || !seen.Add(d)) return "bad_defect";
            item = new OwnedItem
            {
                ProductId = p.Id, Condition = op.Condition.Value, Rarity = op.Rarity, Authentic = op.Authentic.Value,
                Defects = new List<string>(defects), Value = ItemValue(cfg, p, op.Condition.Value, op.Rarity, defects), Cost = op.Price.Value,
            };
            return null;
        }

        /// <summary>The shop owns something new: it counts for the collection.</summary>
        private static void Collect(GameConfig cfg, LedgerState s, OwnedItem item)
        {
            int rarity = Array.IndexOf(RarityOrder, item.Rarity);
            if (!s.Collection.TryGetValue(item.ProductId, out int best)) { s.Collection[item.ProductId] = rarity; AddStat(cfg, s, "collected", 1); }
            else if (rarity > best) s.Collection[item.ProductId] = rarity;
        }

        private static string Lend(GameConfig cfg, LedgerState s, Op op, long ts)
        {
            string error = Examine(cfg, s, op, out OwnedItem item);
            if (error != null) return error;
            LoanRateConfig rate = Array.Find(cfg.Loans.Rates, r => r.Bp == op.Rate);
            if (rate == null) return "bad_rate";
            if (s.Loans.Count >= s.UpgradeValue(cfg, "vault")) return "vault_full";
            if (item.Cost < MathUtil.MulBp(item.Value, cfg.Negotiation.MinBuyBp)) return "price_too_low";
            // Defects and fakes may be missed, so the limit is what the pledge would be worth without them.
            if (item.Cost > MathUtil.MulBp(ItemValue(cfg, cfg.Product(item.ProductId), item.Condition, item.Rarity, null), cfg.Loans.MaxBp)) return "price_too_high";
            if (item.Cost > s.Cash) return "insufficient_cash";
            s.Cash -= item.Cost;
            s.Loans[op.Uid] = new Loan { Item = item, Customer = op.Ref, Principal = item.Cost, RateBp = rate.Bp, DueDay = s.Day + cfg.Loans.TermDays };
            AddStat(cfg, s, "loans", 1);
            AddReputation(cfg, s, cfg.Reputation.Deal);
            AddXp(cfg, s, cfg.Xp.Loan, ts);
            return null;
        }

        private static string SettleLoan(GameConfig cfg, LedgerState s, Op op, long ts)
        {
            if (op.Uid == null || !s.Loans.TryGetValue(op.Uid, out Loan loan)) return "unknown_item";
            if (s.Day < loan.DueDay) return "not_due";
            if (op.Type == OpType.LoanForfeited)
            {
                s.Loans.Remove(op.Uid);
                s.Items[op.Uid] = loan.Item; // even into a full storage: the pledge is already in the building
                AddStat(cfg, s, "forfeited", 1);
                Collect(cfg, s, loan.Item);
                return null;
            }
            bool repaid = op.Type == OpType.LoanRepaid;
            if (!repaid && loan.Extensions >= cfg.Loans.MaxExtensions) return "max_extensions";
            long fee = loan.Fee;
            s.Cash += repaid ? loan.Principal + fee : fee;
            if (repaid) s.Loans.Remove(op.Uid); else { loan.Extensions++; loan.DueDay = s.Day + cfg.Loans.TermDays; }
            AddStat(cfg, s, repaid ? "loans_repaid" : "loans_extended", 1);
            AddStat(cfg, s, "interest", fee);
            AddStat(cfg, s, "profit", fee);
            AddReputation(cfg, s, cfg.Reputation.Deal + (repaid ? cfg.Reputation.GoodDeal : 0));
            AddXp(cfg, s, (repaid ? cfg.Xp.Loan : 0) + MathUtil.Isqrt(fee), ts);
            return null;
        }

        private static string Buy(GameConfig cfg, LedgerState s, Op op, long ts)
        {
            string error = Examine(cfg, s, op, out OwnedItem item);
            if (error != null) return error;
            if (s.Items.Count >= s.UpgradeValue(cfg, "storage")) return "storage_full";
            if (item.Cost < MathUtil.MulBp(item.Value, cfg.Negotiation.MinBuyBp)) return "price_too_low";
            if (item.Cost > s.Cash) return "insufficient_cash";

            s.Cash -= item.Cost;
            s.Items[op.Uid] = item;
            AddStat(cfg, s, "bought", 1);
            AddStat(cfg, s, "bought_" + cfg.Product(item.ProductId).Category, 1);
            Collect(cfg, s, item);
            int rarity = Array.IndexOf(RarityOrder, op.Rarity);
            if (rarity >= 2) AddStat(cfg, s, "bought_rare", 1);
            if (rarity >= 4) AddStat(cfg, s, "bought_legendary", 1);
            AddReputation(cfg, s, cfg.Reputation.Deal);
            AddXp(cfg, s, cfg.Xp.Buy, ts);
            return null;
        }

        private static string Sell(GameConfig cfg, LedgerState s, Op op, long ts)
        {
            if (op.Uid == null || !s.Items.TryGetValue(op.Uid, out OwnedItem item)) return "unknown_item";
            if (op.Price == null || op.Price <= 0) return "malformed";
            if (item.ReadyDay > s.Day) return "at_bench";
            long price = op.Price.Value;
            if (price > MathUtil.MulBp(item.Value, cfg.Negotiation.MaxSellBp) + 1) return "price_too_high";
            long profit = Math.Max(0, price - item.Cost);
            s.Cash += price;
            s.Items.Remove(op.Uid);
            s.LastSale = new LastSale { Uid = op.Uid, Profit = profit };
            AddStat(cfg, s, "sold", 1);
            AddStat(cfg, s, "sold_" + cfg.Product(item.ProductId).Category, 1);
            AddStat(cfg, s, "profit", profit);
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
                    AddStat(cfg, s, "fakes_called", 1);
                    AddXp(cfg, s, cfg.Xp.FakeCalled, ts);
                    break;
                default: return "malformed";
            }
            s.EncountersThisDay++;
            AddStat(cfg, s, "encounters", 1);
            if (inspections > 0) AddStat(cfg, s, "inspections", inspections);
            if (found > 0) AddStat(cfg, s, "defects_found", found);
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
            AddStat(cfg, s, "ads", 1);
            return null;
        }

        private static void AddStat(GameConfig cfg, LedgerState s, string key, long amount)
        {
            s.Stats[key] = s.Stat(key) + amount;
            s.Today.Stats[key] = s.TodayStat(key) + amount;
            if (EventFor(cfg, s.Event.Week).Stat == key) s.Event.Progress += amount;
        }

        private static void AddReputation(GameConfig cfg, LedgerState s, int delta)
        {
            s.Reputation = Math.Max(0, Math.Min(cfg.Reputation.Max, s.Reputation + delta));
        }

        private static void AddXp(GameConfig cfg, LedgerState s, long xp, long ts)
        {
            if (s.Branch > 0) xp = MathUtil.MulBp(xp, MathUtil.Bp + (long)cfg.Branch.XpBp * s.Branch);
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
