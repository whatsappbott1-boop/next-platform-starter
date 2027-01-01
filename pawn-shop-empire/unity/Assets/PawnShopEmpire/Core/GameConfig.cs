using System;
using System.Collections.Generic;
using Newtonsoft.Json;
using Newtonsoft.Json.Serialization;

namespace PawnShopEmpire.Core
{
    /// <summary>JSON conventions shared by config, saves and the backend protocol (snake_case, dictionary keys untouched).</summary>
    public static class Json
    {
        public static readonly JsonSerializerSettings Settings = new JsonSerializerSettings
        {
            ContractResolver = new DefaultContractResolver { NamingStrategy = new SnakeCaseNamingStrategy(false, false) },
            NullValueHandling = NullValueHandling.Ignore,
            DateParseHandling = DateParseHandling.None,
        };

        public static string Write(object value) { return JsonConvert.SerializeObject(value, Settings); }
        public static T Read<T>(string json) { return JsonConvert.DeserializeObject<T>(json, Settings); }
    }

    public sealed class StartConfig { public long Cash; public long Gems; public int Reputation; }

    public sealed class ValuationConfig
    {
        public int ConditionFloorBp; public int ConditionSlopeBp;
        public Dictionary<string, int> RarityBp;
        public int CounterfeitValueBp; public int TrendMinBp; public int TrendMaxBp;
        public int[] EstimateSpreadBp;
    }

    public sealed class ProductConfig
    {
        public string Id; public string Category; public long BaseValue; public int MinLevel;
        public string RarityTable; public int Weight; public int FakeBp; public string[] Checks;
    }

    public sealed class CheckConfig { public string Tool; public bool Authenticity; public bool Defects; }
    /// <summary>RepairBench is the bench level a repair needs; 0 means it cannot be repaired. RepairBp is the cost as a share of the value won back.</summary>
    public sealed class DefectConfig { public string Check; public int PenaltyBp; public int RepairBench; public int RepairBp; }
    public sealed class ToolConfig { public string Id; public long Cost; public int MinLevel; public int AccuracyBp; }
    public sealed class InspectionConfig { public int BenchAccuracyBonusBp; public int MaxAccuracyBp; public int FalseAlarmBp; public long ExpertGemCost; }
    public sealed class UpgradeConfig { public string Id; public int[] MinLevels; public long[] Costs; public int[] Values; }

    public sealed class DayConfig
    {
        public int CustomersBase; public int CustomersPerSignage; public long RentBase; public long RentPerLevel;
        public long BailoutThreshold; public long BailoutCash;
    }

    public sealed class PersonalityConfig
    {
        public string Id; public int[] AskBp; public int[] ReserveBp; public int[] BuyMaxBp; public int[] OpenBp;
        public int[] Patience; public int ConcessionBp; public int InsultBp; public int FakeMultBp;
        /// <summary>How likely this kind of person is to come back for a pledge.</summary>
        public int ReturnBp;
    }

    public sealed class CustomerConfig { public string Id; public string Name; public string Gender; public string Personality; public string[] Likes; }

    public sealed class NegotiationConfig
    {
        public int MinBuyBp; public int MaxSellBp; public int TacticDefectBp; public int SmalltalkPatience; public int WalkawaySuccessBp;
        public int RelationshipStep; public int RelationshipMax; [JsonProperty("relationship_reserve_bp_per_10")] public int RelationshipReserveBpPer10; public int BuyerShareBp; public int FakeDetectBp;
    }

    public sealed class ReputationConfig
    {
        public int Deal; public int GoodDeal; public int Walkout; public int FakeCalled; public int FalseAccusation; public int FakeExposed;
        public int Max; [JsonProperty("rarity_bonus_bp_per_100")] public int RarityBonusBpPer100; public int FakeFineBp;
    }

    public sealed class XpConfig { public long[] Thresholds; public long Buy; public long Sell; public long Loan; public long Restore; public long FakeCalled; public long Upgrade; public int BoostBp; public int BoostMinutes; }
    public sealed class RewardConfig { public long Cash; public long Gems; }
    public sealed class LevelRewardConfig { public long Gems; public Dictionary<string, RewardConfig> Milestones; }
    public sealed class MissionConfig { public string Id; public string Stat; public long Target; public long Cash; public long Gems; }
    public sealed class MissionsConfig { public int PerDay; public MissionConfig[] Pool; public int LevelCashBp; }
    public sealed class AchievementConfig { public string Id; public string Stat; public long Target; public long Gems; }
    public sealed class GemExchangeConfig { public string Id; public long Gems; public long Cash; }
    public sealed class RewardedAdConfig { public int DailyCap; public long MaxBonus; public long Gems; }
    public sealed class InterstitialConfig { public bool Enabled; public int MinIntervalSeconds; public int DailyCap; public int MinShopDay; public int MinLevel; }
    public sealed class AdsConfig { public Dictionary<string, RewardedAdConfig> Rewarded; public InterstitialConfig Interstitial; public string[] RequireSsv; }
    public sealed class IapConfig { public string Id; public string Kind; public double Usd; public long Cash; public long Gems; public bool Once; public string Entitlement; }
    public sealed class LoanRateConfig { public int Bp; public int AmountBp; public int ReturnBp; }

    /// <summary>Pawn loans: cash against a pledge, paid back with interest, or the pledge stays in the shop.</summary>
    public sealed class LoansConfig
    {
        public int FromDay; public int ChanceBp; public int TermDays; public int MaxExtensions; public int ExtendBp; public int MaxBp;
        /// <summary>Customers ask for less than a sale would bring, and overlending makes them less likely to return.</summary>
        public int AskBp; public int ReserveBp; public int SafeBp; public int RiskBp; public int FakeReturnBp;
        public LoanRateConfig[] Rates;
    }

    public sealed class RestoreConfig { public int CleanPoints; public int CleanCap; public int CleanBp; public int[] Slots; }
    public sealed class EventTierConfig { public long Target; public long Cash; public long Gems; }
    public sealed class EventConfig { public string Id; public string Category; public string Stat; public int TrendBp; public EventTierConfig[] Tiers; }
    public sealed class EventsConfig { public int CategoryWeightBp; public EventConfig[] Pool; }
    public sealed class BranchConfig { public int MinLevel; public int Max; public long Gems; public int XpBp; public int Customers; public int CashBp; }
    public sealed class OrdersConfig { public int Max; public int ChanceBp; public int Days; public int BonusBp; public int VisitBp; }
    public sealed class TagsConfig { public int MinBp; public int MaxBp; public int TakeBp; public int AnchorBp; }
    public sealed class LimitsConfig { public int MinSecondsPerDeal; public int DealBurst; public int MaxOpsPerSync; }

    /// <summary>Every balancing number in the game. The bundled copy ships in Resources; the backend can replace it at runtime.</summary>
    public sealed class GameConfig
    {
        public const int SupportedSchema = 1;

        public int SchemaVersion; public int ConfigVersion;
        public StartConfig Start; public string[] Categories; public ValuationConfig Valuation;
        public Dictionary<string, Dictionary<string, int>> RarityTables;
        public ProductConfig[] Products; public Dictionary<string, CheckConfig> Checks; public Dictionary<string, DefectConfig> Defects;
        public int DefectChanceBp; public ToolConfig[] Tools; public InspectionConfig Inspection; public UpgradeConfig[] Upgrades;
        public DayConfig Day; public PersonalityConfig[] Personalities; public CustomerConfig[] Customers; public NegotiationConfig Negotiation;
        public ReputationConfig Reputation; public XpConfig Xp; public LevelRewardConfig LevelRewards; public MissionsConfig Missions;
        public AchievementConfig[] Achievements; public RewardConfig[] DailyRewards; public GemExchangeConfig[] GemExchange;
        public AdsConfig Ads; public IapConfig[] Iap; public LimitsConfig Limits;
        public LoansConfig Loans; public RestoreConfig Restore; public EventsConfig Events; public BranchConfig Branch; public OrdersConfig Orders; public TagsConfig Tags;

        [JsonIgnore] public int MaxLevel { get { return Xp.Thresholds.Length; } }

        public ProductConfig Product(string id) { return Array.Find(Products, p => p.Id == id); }
        public ToolConfig Tool(string id) { return Array.Find(Tools, t => t.Id == id); }
        public UpgradeConfig Upgrade(string id) { return Array.Find(Upgrades, u => u.Id == id); }
        public CustomerConfig Customer(string id) { return Array.Find(Customers, c => c.Id == id); }
        public PersonalityConfig Personality(string id) { return Array.Find(Personalities, p => p.Id == id); }
        public AchievementConfig Achievement(string id) { return Array.Find(Achievements, a => a.Id == id); }
        public MissionConfig Mission(string id) { return Array.Find(Missions.Pool, m => m.Id == id); }
        public IapConfig IapProduct(string id) { return Array.Find(Iap, i => i.Id == id); }

        /// <summary>Parses a config and rejects anything that would break the simulation, so a bad remote config can never brick a client.</summary>
        public static GameConfig Parse(string json)
        {
            GameConfig c = Json.Read<GameConfig>(json);
            string error = c == null ? "empty" : c.Validate();
            if (error != null) throw new FormatException("Invalid game config: " + error);
            return c;
        }

        public string Validate()
        {
            if (SchemaVersion != SupportedSchema) return "unsupported schema_version " + SchemaVersion;
            if (Start == null || Valuation == null || Xp == null || Negotiation == null || Day == null || Limits == null || Ads == null) return "missing section";
            if (Loans?.Rates == null || Loans.Rates.Length == 0 || Loans.TermDays < 1) return "bad loans";
            if (Restore?.Slots == null || Events?.Pool == null || Events.Pool.Length == 0 || Branch == null || Orders == null || Tags == null) return "missing section";
            if (Upgrade("vault") == null || Upgrade("bench") == null || Restore.Slots.Length != Upgrade("bench").Values.Length) return "bad restore slots";
            foreach (EventConfig e in Events.Pool)
                if (e.Tiers == null || e.Tiers.Length == 0 || (e.Category != null && Array.IndexOf(Categories, e.Category) < 0)) return e.Id + ": bad event";
            if (Products == null || Products.Length == 0) return "no products";
            if (Xp.Thresholds == null || Xp.Thresholds.Length < 2 || Xp.Thresholds[0] != 0) return "bad xp thresholds";
            for (int i = 1; i < Xp.Thresholds.Length; i++) if (Xp.Thresholds[i] <= Xp.Thresholds[i - 1]) return "xp thresholds must increase";
            foreach (ProductConfig p in Products)
            {
                if (p.BaseValue <= 0 || p.Weight <= 0) return p.Id + ": bad value/weight";
                if (Array.IndexOf(Categories, p.Category) < 0) return p.Id + ": unknown category";
                if (!RarityTables.ContainsKey(p.RarityTable)) return p.Id + ": unknown rarity table";
                bool auth = false;
                foreach (string check in p.Checks)
                {
                    if (!Checks.TryGetValue(check, out CheckConfig cc)) return p.Id + ": unknown check " + check;
                    if (Tool(cc.Tool) == null) return check + ": unknown tool";
                    auth |= cc.Authenticity;
                }
                if (p.FakeBp > 0 && !auth) return p.Id + ": can be fake but has no authenticity check";
            }
            foreach (UpgradeConfig u in Upgrades)
                if (u.Costs.Length != u.MinLevels.Length || u.Values.Length != u.Costs.Length + 1) return u.Id + ": upgrade arrays mismatch";
            foreach (CustomerConfig c in Customers) if (Personality(c.Personality) == null) return c.Id + ": unknown personality";
            return null;
        }
    }
}
