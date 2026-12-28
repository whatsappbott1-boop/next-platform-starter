using System;
using System.Collections.Generic;

namespace PawnShopEmpire.Core
{
    public sealed class DisplaySlot { public string Uid; public int Slot; }

    /// <summary>Non-economic client state. Backed up to the server as an opaque blob.</summary>
    public sealed class LocalState
    {
        public ulong RngState; public ulong MarketSeed; public int CustomersLeft; public int TutorialStep; public bool TutorialDone;
        public List<string> RecentCustomers = new List<string>();
        public Dictionary<string, int> Relationships = new Dictionary<string, int>();
        public Dictionary<string, ItemKnowledge> Knowledge = new Dictionary<string, ItemKnowledge>();
        public List<DisplaySlot> Displayed = new List<DisplaySlot>();
        public long DayStartCash; public int DayDeals; public long DayProfit; public int DayWalkouts;
        public int FreeInspections;
        public long LastInterstitial; public string InterstitialDate = ""; public int InterstitialsToday;
    }

    public sealed class SaveData
    {
        public int Version = 1;
        public LedgerState Ledger; public LocalState Local;
        public List<Op> Pending = new List<Op>();
        public long Revision;
        public List<PendingPurchase> Purchases = new List<PendingPurchase>();
        public List<AnalyticsEvent> Analytics = new List<AnalyticsEvent>();
    }

    public sealed class DaySummary { public int Day; public int Deals; public long Profit; public int Walkouts; public long Rent; public long CashChange; public bool Bailout; }

    /// <summary>
    /// The whole game behind one object. The Unity layer renders it and forwards input; the tests and the balance bot drive it headless.
    /// </summary>
    public sealed class GameSession
    {
        private readonly IClock _clock;
        private readonly Rng _rng;
        private readonly EncounterFactory _factory;
        private int _seq;

        public GameConfig Cfg { get; }
        public SaveData Save { get; }
        public LedgerState Ledger { get { return Save.Ledger; } }
        public LocalState Local { get { return Save.Local; } }
        public Encounter Current { get; private set; }
        public AnalyticsLog Analytics { get; }

        public event Action<Op> OperationApplied;
        public event Action<int> LeveledUp;

        public GameSession(GameConfig cfg, SaveData save, IClock clock)
        {
            Cfg = cfg; Save = save; _clock = clock;
            _rng = new Rng(save.Local.RngState);
            _factory = new EncounterFactory(cfg, _rng);
            Analytics = new AnalyticsLog(save.Analytics, clock);
        }

        public static SaveData NewSave(GameConfig cfg, ulong seed)
        {
            var save = new SaveData { Ledger = LedgerState.New(cfg), Local = new LocalState { RngState = seed, MarketSeed = seed } };
            save.Local.CustomersLeft = CustomersPerDay(cfg, save.Ledger);
            save.Local.DayStartCash = save.Ledger.Cash;
            return save;
        }

        public static int CustomersPerDay(GameConfig cfg, LedgerState s) { return cfg.Day.CustomersBase + s.UpgradeValue(cfg, "signage") * cfg.Day.CustomersPerSignage; }

        // ---------------------------------------------------------------- queries

        public int DisplayCapacity { get { return Ledger.UpgradeValue(Cfg, "cabinets"); } }
        public int StorageCapacity { get { return Ledger.UpgradeValue(Cfg, "storage"); } }
        public bool StorageFull { get { return Ledger.Items.Count >= StorageCapacity; } }
        public bool DayOver { get { return Current == null && Local.CustomersLeft <= 0; } }
        public string Today { get { return MathUtil.UtcDate(Now); } }
        public long Now { get { return Math.Max(_clock.UnixNow, Ledger.LastTs); } }
        public int Trend(string category) { return Market.TrendBp(Cfg, Local.MarketSeed, Ledger.Day, category); }
        public int Relationship(string customer) { return Local.Relationships.TryGetValue(customer, out int v) ? v : 0; }
        public bool IsDisplayed(string uid) { return Local.Displayed.Exists(d => d.Uid == uid); }
        public ItemKnowledge Knowledge(string uid)
        {
            if (Current != null && Current.Uid == uid) return Current.Knowledge;
            if (!Local.Knowledge.TryGetValue(uid, out ItemKnowledge k)) Local.Knowledge[uid] = k = new ItemKnowledge();
            return k;
        }
        public OwnedItem Item(string uid) { return Current != null && Current.Uid == uid ? Current.Item : Ledger.Items.TryGetValue(uid, out OwnedItem i) ? i : null; }
        public void Estimate(string uid, out long low, out long high)
        {
            OwnedItem item = Item(uid);
            Inspector.Estimate(Cfg, Ledger, item, Knowledge(uid), Trend(Cfg.Product(item.ProductId).Category), out low, out high);
        }
        public bool DailyAvailable { get { return string.CompareOrdinal(Today, Ledger.Daily.LastDate) > 0; } }
        public List<MissionConfig> Missions { get { return Core.Ledger.MissionsFor(Cfg, Today); } }
        public long MissionProgress(MissionConfig m) { return Ledger.Today.Date == Today ? Math.Min(m.Target, Ledger.TodayStat(m.Stat)) : 0; }
        public bool MissionClaimed(MissionConfig m) { return Ledger.Today.Date == Today && Ledger.Today.Missions.Contains(m.Id); }
        public int AdsLeft(string placement) { return Cfg.Ads.Rewarded[placement].DailyCap - (Ledger.Today.Date == Today ? Ledger.AdsToday(placement) : 0); }

        // ---------------------------------------------------------------- operations

        private string Commit(Op op)
        {
            op.Id = Guid.NewGuid().ToString("N");
            op.Ts = Now;
            int level = Ledger.Level;
            string error = Core.Ledger.Apply(Cfg, Ledger, op);
            Local.RngState = _rng.State;
            if (error != null) return error;
            Save.Pending.Add(op);
            OperationApplied?.Invoke(op);
            if (Ledger.Level > level)
            {
                Analytics.Log("level_up", "level", Ledger.Level);
                LeveledUp?.Invoke(Ledger.Level);
            }
            return null;
        }

        /// <summary>Brings in the next customer, or returns null when the day is done.</summary>
        public Encounter NextCustomer()
        {
            if (Current != null) throw new InvalidOperationException("A customer is already at the counter");
            if (Local.CustomersLeft <= 0) return null;
            Local.CustomersLeft--;
            CustomerConfig customer = _factory.PickCustomer(Local.RecentCustomers);
            Local.RecentCustomers.Add(customer.Id);
            if (Local.RecentCustomers.Count > 3) Local.RecentCustomers.RemoveAt(0);

            int shown = Local.Displayed.Count;
            bool buys = shown > 0 && (StorageFull || _rng.Chance(Math.Min(6500, 3000 + shown * 500)));
            var e = new Encounter { Kind = buys ? EncounterKind.CustomerBuys : EncounterKind.CustomerSells, CustomerId = customer.Id, FreeInspections = 2 };
            if (buys)
            {
                e.Uid = PickDisplayed(customer);
                e.Item = Ledger.Items[e.Uid];
                e.Knowledge = Knowledge(e.Uid);
                long value = MathUtil.MulBp(e.Item.Value, Trend(Cfg.Product(e.Item.ProductId).Category));
                e.Negotiation = _factory.CreateNegotiation(e.Kind, customer, value, Ledger, Relationship(customer.Id));
            }
            else
            {
                e.Uid = Guid.NewGuid().ToString("N").Substring(0, 16) + (_seq++ % 10);
                e.Item = _factory.CreateItem(Ledger, customer);
                e.Knowledge = new ItemKnowledge { NoiseBp = _rng.Range(-10000, 10000) };
                // The seller talks as if the item were flawless; hidden defects are the player's to find.
                long claimed = Core.Ledger.ItemValue(Cfg, Cfg.Product(e.Item.ProductId), e.Item.Condition, e.Item.Rarity, null);
                e.Negotiation = _factory.CreateNegotiation(e.Kind, customer, claimed, Ledger, Relationship(customer.Id));
            }
            Current = e;
            Local.RngState = _rng.State;
            Analytics.Log("customer_interaction", "kind", buys ? "buyer" : "seller", "customer", customer.Id, "product", e.Item.ProductId);
            return e;
        }

        private string PickDisplayed(CustomerConfig customer)
        {
            var preferred = Local.Displayed.FindAll(d => Array.IndexOf(customer.Likes, Cfg.Product(Ledger.Items[d.Uid].ProductId).Category) >= 0);
            List<DisplaySlot> from = preferred.Count > 0 && _rng.Chance(7000) ? preferred : Local.Displayed;
            return from[_rng.Range(0, from.Count - 1)].Uid;
        }

        /// <summary>Why a check cannot be done right now, or null.</summary>
        public string CheckBlocked(string uid, string checkId)
        {
            if (!Ledger.Tools.Contains(Cfg.Checks[checkId].Tool)) return "tool_missing";
            if (Knowledge(uid).HasChecked(checkId)) return "already_checked";
            if (Current != null && Current.Uid == uid && Current.Inspections >= Core.Ledger.MaxInspectionsPerEncounter) return "too_many";
            return null;
        }

        public Clue Inspect(string uid, string checkId)
        {
            string blocked = CheckBlocked(uid, checkId);
            if (blocked != null) throw new InvalidOperationException(blocked);
            Clue clue = Inspector.Check(Cfg, Ledger, Item(uid), Knowledge(uid), checkId, _rng);
            if (Current != null && Current.Uid == uid)
            {
                Current.Inspections++;
                if (clue.Defect != null) Current.DefectsFound++;
                if (Current.Inspections > Current.FreeInspections) Current.Negotiation.Wait();
            }
            Local.RngState = _rng.State;
            return clue;
        }

        /// <summary>Full appraisal, paid with gems or with a free inspection earned from a rewarded ad.</summary>
        public string Appraise(string uid)
        {
            if (Knowledge(uid).Appraised) return "already_checked";
            if (Local.FreeInspections > 0) Local.FreeInspections--;
            else
            {
                string error = Commit(new Op { Type = OpType.ExpertInspection });
                if (error != null) return error;
            }
            Inspector.Appraise(Cfg, Item(uid), Knowledge(uid));
            return null;
        }

        public Reply Offer(long price)
        {
            Encounter e = Active();
            if (e.Kind == EncounterKind.CustomerSells)
            {
                if (price > Ledger.Cash) throw new InvalidOperationException("insufficient_cash");
                if (StorageFull) throw new InvalidOperationException("storage_full");
            }
            return AfterReply(e.Negotiation.Offer(price));
        }

        public Reply AcceptPrice()
        {
            Encounter e = Active();
            if (e.Kind == EncounterKind.CustomerSells)
            {
                if (e.Negotiation.CustomerPrice > Ledger.Cash) throw new InvalidOperationException("insufficient_cash");
                if (StorageFull) throw new InvalidOperationException("storage_full");
            }
            return AfterReply(e.Negotiation.Accept());
        }

        public List<string> ArguableDefects()
        {
            Encounter e = Active();
            var list = new List<string>();
            if (e.Kind == EncounterKind.CustomerSells && e.Negotiation.State == NegotiationState.Open)
                foreach (string d in e.Knowledge.KnownDefects()) if (!e.DefectsArgued.Contains(d)) list.Add(d);
            return list;
        }

        public Reply ArgueDefect(string defect)
        {
            Encounter e = Active();
            if (!ArguableDefects().Contains(defect)) throw new InvalidOperationException("no_evidence");
            e.DefectsArgued.Add(defect);
            return AfterReply(e.Negotiation.ArgueDefect(Cfg.Defects[defect].PenaltyBp, Cfg.Negotiation.TacticDefectBp));
        }

        public Reply SmallTalk() { return AfterReply(Active().Negotiation.SmallTalk(Cfg.Negotiation.SmalltalkPatience)); }
        public Reply Bluff() { return AfterReply(Active().Negotiation.Bluff(Cfg.Negotiation.WalkawaySuccessBp)); }
        public Reply Praise() { Encounter e = Active(); return AfterReply(e.Negotiation.Praise(e.Item.Condition)); }

        /// <summary>Politely ends the encounter.</summary>
        public void Decline() { Finish("declined"); }

        /// <summary>Accuse the seller of passing a fake. Right: reputation and XP. Wrong: a lasting reputation hit.</summary>
        public bool CallFake()
        {
            Encounter e = Active();
            if (e.Kind != EncounterKind.CustomerSells) throw new InvalidOperationException("not_a_seller");
            bool correct = !e.Item.Authentic;
            if (!correct) ChangeRelationship(e.CustomerId, -4 * Cfg.Negotiation.RelationshipStep);
            Finish(correct ? "fake_called" : "false_accusation");
            return correct;
        }

        private Encounter Active()
        {
            if (Current == null || Current.Finished) throw new InvalidOperationException("No active customer");
            return Current;
        }

        private Reply AfterReply(Reply r)
        {
            Encounter e = Current;
            Local.RngState = _rng.State;
            if (e.Negotiation.State == NegotiationState.WalkedOut) Finish("walkout");
            else if (e.Negotiation.State == NegotiationState.Agreed) Close(e, r.Price);
            return r;
        }

        private void Close(Encounter e, long price)
        {
            string error;
            if (e.Kind == EncounterKind.CustomerSells)
            {
                error = Commit(new Op
                {
                    Type = OpType.ItemBought, Ref = e.CustomerId, Uid = e.Uid, ProductId = e.Item.ProductId, Condition = e.Item.Condition, Rarity = e.Item.Rarity,
                    Authentic = e.Item.Authentic, Defects = e.Item.Defects, Price = price,
                });
                if (error != null) { Void(e, error); return; }
                Local.Knowledge[e.Uid] = e.Knowledge;
                Analytics.Log("product_purchased", "product", e.Item.ProductId, "price", price, "rarity", e.Item.Rarity);
                Finish("deal");
                return;
            }

            // A buyer may spot what the player missed.
            if (!e.Item.Authentic && _rng.Chance(Cfg.Negotiation.FakeDetectBp))
            {
                error = Commit(new Op { Type = OpType.FakeExposed, Ref = e.CustomerId, Uid = e.Uid });
                if (error != null) { Void(e, error); return; }
                RemoveLocal(e.Uid);
                ChangeRelationship(e.CustomerId, -6 * Cfg.Negotiation.RelationshipStep);
                Analytics.Log("fake_exposed", "product", e.Item.ProductId);
                Finish("walkout");
                e.Result = "fake_exposed";
                return;
            }
            error = Commit(new Op { Type = OpType.ItemSold, Ref = e.CustomerId, Uid = e.Uid, Price = price });
            if (error != null) { Void(e, error); return; }
            RemoveLocal(e.Uid);
            Local.DayProfit += price - e.Item.Cost;
            Analytics.Log("product_sold", "product", e.Item.ProductId, "price", price, "profit", price - e.Item.Cost);
            Finish("deal");
        }

        /// <summary>A purchase grant can swap in the server's ledger mid-talk; if that invalidated this deal, end it without a penalty.</summary>
        private void Void(Encounter e, string error)
        {
            Analytics.Log("deal_voided", "error", error);
            Finish("declined");
            e.Result = "voided";
        }

        private void Finish(string result)
        {
            Encounter e = Active();
            e.Finished = true;
            e.Result = result;
            string error = Commit(new Op { Type = OpType.Encounter, Ref = e.CustomerId, Result = result, Inspections = e.Inspections, DefectsFound = e.DefectsFound });
            if (error != null) throw new InvalidOperationException("Encounter rejected: " + error);
            if (result == "deal") { Local.DayDeals++; ChangeRelationship(e.CustomerId, Cfg.Negotiation.RelationshipStep); }
            if (result == "walkout") { Local.DayWalkouts++; ChangeRelationship(e.CustomerId, -Cfg.Negotiation.RelationshipStep); }
            Analytics.Log(result == "deal" ? "negotiation_success" : "negotiation_failure", "result", result, "rounds", e.Negotiation.Round, "product", e.Item.ProductId);
        }

        /// <summary>Called once the customer has left the shop so the next one can enter.</summary>
        public void ClearEncounter()
        {
            if (Current != null && !Current.Finished) throw new InvalidOperationException("Encounter still open");
            Current = null;
        }

        private void ChangeRelationship(string customer, int delta)
        {
            Local.Relationships[customer] = Math.Max(0, Math.Min(Cfg.Negotiation.RelationshipMax, Relationship(customer) + delta));
        }

        private void RemoveLocal(string uid) { Local.Displayed.RemoveAll(d => d.Uid == uid); Local.Knowledge.Remove(uid); }

        // ---------------------------------------------------------------- stock & shop

        /// <summary>Puts an item in the first free cabinet slot.</summary>
        public string Display(string uid)
        {
            if (!Ledger.Items.ContainsKey(uid)) return "unknown_item";
            if (IsDisplayed(uid)) return "already_displayed";
            if (Knowledge(uid).KnownFake) return "known_fake";
            for (int slot = 0; slot < DisplayCapacity; slot++)
                if (!Local.Displayed.Exists(d => d.Slot == slot)) { Local.Displayed.Add(new DisplaySlot { Uid = uid, Slot = slot }); return null; }
            return "display_full";
        }

        public string Undisplay(string uid)
        {
            if (Current != null && !Current.Finished && Current.Uid == uid) return "in_negotiation";
            return Local.Displayed.RemoveAll(d => d.Uid == uid) > 0 ? null : "not_displayed";
        }

        public string Scrap(string uid)
        {
            if (Current != null && !Current.Finished && Current.Uid == uid) return "in_negotiation";
            string error = Commit(new Op { Type = OpType.ItemScrapped, Uid = uid });
            if (error == null) RemoveLocal(uid);
            return error;
        }

        public string BuyUpgrade(string id)
        {
            string error = Commit(new Op { Type = OpType.Upgrade, Ref = id });
            if (error == null) Analytics.Log("shop_upgrade", "upgrade", id, "level", Ledger.UpgradeLevel(id));
            return error;
        }

        public string BuyTool(string id)
        {
            string error = Commit(new Op { Type = OpType.ToolBought, Ref = id });
            if (error == null) Analytics.Log("tool_bought", "tool", id);
            return error;
        }

        public string ExchangeGems(string pack) { return Commit(new Op { Type = OpType.GemExchange, Ref = pack }); }
        public string ClaimMission(string id) { return Commit(new Op { Type = OpType.MissionClaimed, Ref = id }); }
        public string ClaimAchievement(string id) { return Commit(new Op { Type = OpType.AchievementClaimed, Ref = id }); }
        public string ClaimDaily() { return Commit(new Op { Type = OpType.DailyClaimed }); }

        /// <summary>Call only from the ad SDK's earned-reward callback. The nonce ties the claim to AdMob server-side verification.</summary>
        public string GrantAdReward(string placement, string nonce)
        {
            string error = Commit(new Op { Type = OpType.AdReward, Ref = placement, Nonce = nonce });
            if (error != null) return error;
            if (placement == "free_inspection") Local.FreeInspections++;
            if (placement == "extra_customer") Local.CustomersLeft++;
            Analytics.Log("rewarded_ad_completed", "placement", placement);
            return null;
        }

        public string EndDay(out DaySummary summary)
        {
            summary = null;
            if (Current != null) return "customer_waiting";
            long rent = Core.Ledger.Rent(Cfg, Ledger);
            long before = Ledger.Cash;
            var result = new DaySummary { Day = Ledger.Day, Deals = Local.DayDeals, Profit = Local.DayProfit, Walkouts = Local.DayWalkouts, Rent = Math.Min(rent, before) };
            string error = Commit(new Op { Type = OpType.DayEnded });
            if (error != null) return error;
            result.Bailout = Ledger.Cash > before - result.Rent;
            result.CashChange = Ledger.Cash - Local.DayStartCash;
            Local.DayStartCash = Ledger.Cash; Local.DayDeals = 0; Local.DayProfit = 0; Local.DayWalkouts = 0;
            Local.CustomersLeft = CustomersPerDay(Cfg, Ledger);
            Analytics.Log("day_ended", "day", result.Day, "cash", Ledger.Cash, "level", Ledger.Level);
            summary = result;
            return null;
        }

        /// <summary>
        /// Adopts the server's ledger and re-applies whatever it has not seen yet. Local-only state is pruned to match.
        /// </summary>
        public void Reconcile(LedgerState server, HashSet<string> acknowledged, long revision)
        {
            Save.Pending.RemoveAll(o => acknowledged.Contains(o.Id));
            Save.Ledger = server;
            Save.Revision = revision;
            Save.Pending.RemoveAll(o => Core.Ledger.Apply(Cfg, server, o) != null);
            Local.Displayed.RemoveAll(d => !server.Items.ContainsKey(d.Uid));
            foreach (string uid in new List<string>(Local.Knowledge.Keys)) if (!server.Items.ContainsKey(uid)) Local.Knowledge.Remove(uid);
        }
    }
}
