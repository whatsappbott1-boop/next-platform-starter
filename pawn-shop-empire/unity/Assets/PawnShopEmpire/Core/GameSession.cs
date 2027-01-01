using System;
using System.Collections.Generic;

namespace PawnShopEmpire.Core
{
    /// <summary>Tag is the asking price the player has set, or 0 to let customers make an offer.</summary>
    public sealed class DisplaySlot { public string Uid; public int Slot; public long Tag; }
    /// <summary>A customer who will come in today for their pledge.</summary>
    public sealed class ReturnVisit { public string Uid; public bool WantsTime; }
    /// <summary>A regular is looking for something and pays extra for it.</summary>
    public sealed class WantedOrder { public string Customer; public string ProductId; public int DueDay; }

    /// <summary>Non-economic client state. Backed up to the server as an opaque blob.</summary>
    public sealed class LocalState
    {
        public ulong RngState; public ulong MarketSeed; public int CustomersLeft; public int TutorialStep; public bool TutorialDone;
        public List<string> RecentCustomers = new List<string>();
        public List<string> RecentProducts = new List<string>();
        public Dictionary<string, int> Relationships = new Dictionary<string, int>();
        public Dictionary<string, ItemKnowledge> Knowledge = new Dictionary<string, ItemKnowledge>();
        public List<DisplaySlot> Displayed = new List<DisplaySlot>();
        public List<ReturnVisit> Returns = new List<ReturnVisit>();
        public List<WantedOrder> Orders = new List<WantedOrder>();
        public bool LoanExplained;
        /// <summary>Price tag for goods that go on display, as a share of the estimate in basis points; 0: no tag.</summary>
        public int TagShare;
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

    public sealed class DaySummary { public int Day; public int Deals; public long Profit; public int Walkouts; public long Rent; public long CashChange; public bool Bailout;
        /// <summary>Products whose owners never came back: they belong to the shop now.</summary>
        public List<string> Kept = new List<string>();
        public WantedOrder NewOrder;
    }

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

        public static int CustomersPerDay(GameConfig cfg, LedgerState s) { return cfg.Day.CustomersBase + s.UpgradeValue(cfg, "signage") * cfg.Day.CustomersPerSignage + s.Branch * cfg.Branch.Customers; }

        // ---------------------------------------------------------------- queries

        public int DisplayCapacity { get { return Ledger.UpgradeValue(Cfg, "cabinets"); } }
        public int StorageCapacity { get { return Ledger.UpgradeValue(Cfg, "storage"); } }
        public bool StorageFull { get { return Ledger.Items.Count >= StorageCapacity; } }
        public bool DayOver { get { return Current == null && Local.CustomersLeft <= 0; } }
        public string Today { get { return MathUtil.UtcDate(Now); } }
        public long Now { get { return Math.Max(_clock.UnixNow, Ledger.LastTs); } }
        public int VaultCapacity { get { return Ledger.UpgradeValue(Cfg, "vault"); } }
        public int BenchSlots { get { return Cfg.Restore.Slots[Ledger.UpgradeLevel("bench")]; } }
        public int Trend(string category) { return Market.TrendBp(Cfg, Local.MarketSeed, Ledger.Day, category) + (Event.Category == category ? Event.TrendBp : 0); }
        /// <summary>This week's special event and how far the player is in it.</summary>
        public EventConfig Event { get { return Core.Ledger.EventFor(Cfg, Core.Ledger.Week(Now)); } }
        public long EventProgress { get { return Ledger.Event.Week == Core.Ledger.Week(Now) ? Ledger.Event.Progress : 0; } }
        public bool EventClaimed(int tier) { return Ledger.Event.Week == Core.Ledger.Week(Now) && Ledger.Event.Claimed.Contains(tier); }
        public long EventSecondsLeft { get { return (Core.Ledger.Week(Now) + 1) * 7L * 86400 - 3 * 86400 - Now; } }
        public bool AtBench(string uid) { return Ledger.Items.TryGetValue(uid, out OwnedItem i) && i.ReadyDay > Ledger.Day; }
        public long Tag(string uid) { DisplaySlot d = Local.Displayed.Find(x => x.Uid == uid); return d == null ? 0 : d.Tag; }
        public int Relationship(string customer) { return Local.Relationships.TryGetValue(customer, out int v) ? v : 0; }
        public bool IsDisplayed(string uid) { return Local.Displayed.Exists(d => d.Uid == uid); }
        public ItemKnowledge Knowledge(string uid)
        {
            if (Current != null && Current.Uid == uid) return Current.Knowledge;
            if (!Local.Knowledge.TryGetValue(uid, out ItemKnowledge k)) Local.Knowledge[uid] = k = new ItemKnowledge();
            return k;
        }
        public OwnedItem Item(string uid) { return Current != null && Current.Uid == uid ? Current.Item : Ledger.Items.TryGetValue(uid, out OwnedItem i) ? i : Ledger.Loans.TryGetValue(uid, out Loan l) ? l.Item : null; }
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
            Encounter e = Returning() ?? Ordering() ?? WalkIn(Meet());
            Current = e;
            Local.RngState = _rng.State;
            Analytics.Log("customer_interaction", "kind", Kinds[(int)e.Kind], "customer", e.CustomerId, "product", e.Item.ProductId);
            return e;
        }

        private static readonly string[] Kinds = { "seller", "buyer", "pawn", "return" };

        private CustomerConfig Meet()
        {
            CustomerConfig customer = _factory.PickCustomer(Local.RecentCustomers);
            Local.RecentCustomers.Add(customer.Id);
            if (Local.RecentCustomers.Count > 3) Local.RecentCustomers.RemoveAt(0);
            return customer;
        }

        /// <summary>Somebody whose loan is due today. They come at any time of the day, but never after closing.</summary>
        private Encounter Returning()
        {
            Local.Returns.RemoveAll(r => !Ledger.Loans.ContainsKey(r.Uid));
            if (Local.Returns.Count == 0 || (Local.CustomersLeft >= Local.Returns.Count && !_rng.Chance(3500))) return null;
            ReturnVisit visit = Local.Returns[0];
            Local.Returns.RemoveAt(0);
            Loan loan = Ledger.Loans[visit.Uid];
            CustomerConfig who = Cfg.Customer(loan.Customer) ?? Cfg.Customers[0];
            long pays = visit.WantsTime ? loan.Fee : loan.Principal + loan.Fee;
            return new Encounter
            {
                Kind = EncounterKind.CustomerReturns, CustomerId = who.Id, Uid = visit.Uid, Item = loan.Item, Knowledge = Knowledge(visit.Uid), RateBp = loan.RateBp, WantsTime = visit.WantsTime,
                Negotiation = new Negotiation(EncounterKind.CustomerReturns, Cfg.Personality(who.Personality), pays, pays, 3, _rng),
            };
        }

        /// <summary>A regular who has heard that the shop has what they were looking for.</summary>
        private Encounter Ordering()
        {
            foreach (WantedOrder order in Local.Orders)
            {
                string uid = InStock(order.ProductId);
                if (uid == null || !_rng.Chance(Cfg.Orders.VisitBp)) continue;
                Local.Orders.Remove(order);
                return Sale(Cfg.Customer(order.Customer), uid, true);
            }
            return null;
        }

        /// <summary>The best sellable piece of a product, or null.</summary>
        public string InStock(string productId)
        {
            string best = null;
            foreach (KeyValuePair<string, OwnedItem> i in Ledger.Items)
                if (i.Value.ProductId == productId && i.Value.ReadyDay <= Ledger.Day && !Knowledge(i.Key).KnownFake && (best == null || i.Value.Value > Ledger.Items[best].Value)) best = i.Key;
            return best;
        }

        private Encounter Sale(CustomerConfig customer, string uid, bool ordered)
        {
            OwnedItem item = Ledger.Items[uid];
            long value = MathUtil.MulBp(item.Value, Trend(Cfg.Product(item.ProductId).Category));
            Negotiation n = _factory.CreateSale(customer, item, value, ordered ? 0 : Tag(uid), ordered, Ledger, Relationship(customer.Id), out bool atTag);
            return new Encounter { Kind = EncounterKind.CustomerBuys, CustomerId = customer.Id, FreeInspections = 2, Uid = uid, Item = item, Knowledge = Knowledge(uid), Negotiation = n, Ordered = ordered, AtTag = atTag };
        }

        private Encounter WalkIn(CustomerConfig customer)
        {
            int shown = Local.Displayed.Count;
            if (shown > 0 && (StorageFull || _rng.Chance(Math.Min(6500, 3000 + shown * 500))))
            {
                string uid = PickDisplayed(customer);
                // A tag far above the market puts people off before they say a word.
                if (StorageFull || _rng.Chance(MathUtil.Bp - Math.Max(0, TagRatio(uid) - MathUtil.Bp) * 14 / 10)) return Sale(customer, uid, false);
            }
            else if (shown > 0)
            {
                // A bargain in the window brings people in.
                DisplaySlot bargain = Local.Displayed.Find(d => d.Tag > 0 && TagRatio(d.Uid) <= 9200);
                if (bargain != null && _rng.Chance(4500)) return Sale(customer, bargain.Uid, false);
            }

            bool pawns = Ledger.Day >= Cfg.Loans.FromDay && Ledger.Loans.Count < VaultCapacity && _rng.Chance(Cfg.Loans.ChanceBp);
            var e = new Encounter
            {
                Kind = pawns ? EncounterKind.CustomerPawns : EncounterKind.CustomerSells, CustomerId = customer.Id, FreeInspections = 2,
                Uid = Guid.NewGuid().ToString("N").Substring(0, 16) + (_seq++ % 10), Item = _factory.CreateItem(Ledger, customer, Event.Category, Local.RecentProducts),
            };
            // The very first item must be honest and something the player can examine with bare eyes, or the lesson has nothing to show.
            if (!Local.TutorialDone && Ledger.Stat("encounters") == 0)
                for (int i = 0; i < 50 && !(e.Item.Authentic && Array.Exists(Cfg.Product(e.Item.ProductId).Checks, c => Ledger.Tools.Contains(Cfg.Checks[c].Tool))); i++)
                    e.Item = _factory.CreateItem(Ledger, customer, Event.Category, Local.RecentProducts);
            Local.RecentProducts.Add(e.Item.ProductId);
            if (Local.RecentProducts.Count > 5) Local.RecentProducts.RemoveAt(0);
            e.Knowledge = new ItemKnowledge { NoiseBp = _rng.Range(-10000, 10000) };
            // The customer talks as if the item were flawless; hidden defects are the player's to find.
            long claimed = Core.Ledger.ItemValue(Cfg, Cfg.Product(e.Item.ProductId), e.Item.Condition, e.Item.Rarity, null);
            e.Negotiation = _factory.CreateNegotiation(e.Kind, customer, claimed, Ledger, Relationship(customer.Id));
            if (pawns) { LoanRateConfig rate = DefaultRate; e.RateBp = rate.Bp; e.Negotiation.Cap = MathUtil.MulBp(claimed, Cfg.Loans.MaxBp); e.Negotiation.SetTerms(rate.AmountBp); }
            return e;
        }

        /// <summary>The rate at which customers ask for exactly what they want: the middle one.</summary>
        private LoanRateConfig DefaultRate { get { return Cfg.Loans.Rates[Cfg.Loans.Rates.Length / 2]; } }

        /// <summary>Price tag as a share of the market value; the market value itself for goods without a tag.</summary>
        private long TagRatio(string uid)
        {
            long tag = Tag(uid);
            OwnedItem i = Ledger.Items[uid];
            return tag == 0 ? MathUtil.Bp : tag * MathUtil.Bp / Math.Max(1, MathUtil.MulBp(i.Value, Trend(Cfg.Product(i.ProductId).Category)));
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
            if (e.Kind == EncounterKind.CustomerReturns) throw new InvalidOperationException("not_a_seller");
            CanPay(e, price);
            return AfterReply(e.Negotiation.Offer(price));
        }

        public Reply AcceptPrice()
        {
            Encounter e = Active();
            CanPay(e, e.Negotiation.CustomerPrice);
            return AfterReply(e.Negotiation.Accept());
        }

        private void CanPay(Encounter e, long price)
        {
            if (!e.PlayerPays) return;
            if (price > Ledger.Cash) throw new InvalidOperationException("insufficient_cash");
            if (e.Kind == EncounterKind.CustomerSells && StorageFull) throw new InvalidOperationException("storage_full");
        }

        /// <summary>Chooses the interest rate of the loan on the table.</summary>
        public void SetRate(int bp)
        {
            Encounter e = Active();
            LoanRateConfig rate = Array.Find(Cfg.Loans.Rates, r => r.Bp == bp);
            if (e.Kind != EncounterKind.CustomerPawns || rate == null) throw new InvalidOperationException("bad_rate");
            if (e.Negotiation.State != NegotiationState.Open) return;
            e.RateBp = bp;
            e.Negotiation.SetTerms(rate.AmountBp);
        }

        /// <summary>Chance that the owner comes back for the pledge. Needs the true value, so it stays inside the simulation.</summary>
        private long ReturnChance(Loan loan)
        {
            CustomerConfig who = Cfg.Customer(loan.Customer);
            long worth = loan.Item.Authentic ? MathUtil.MulBp(loan.Item.Value, Trend(Cfg.Product(loan.Item.ProductId).Category)) : ScrapValue(loan.Item);
            return ReturnChance(who, loan.RateBp, loan.Principal, worth, loan.Item.Authentic);
        }

        private long ScrapValue(OwnedItem i) { return Core.Ledger.ScrapValue(Cfg, i); }

        private long ReturnChance(CustomerConfig who, int rateBp, long principal, long worth, bool authentic)
        {
            LoanRateConfig rate = Array.Find(Cfg.Loans.Rates, r => r.Bp == rateBp);
            long chance = (who == null ? 7000 : Cfg.Personality(who.Personality).ReturnBp) + (rate == null ? 0 : rate.ReturnBp);
            long ltv = principal * MathUtil.Bp / Math.Max(1, worth);
            chance -= MathUtil.MulBp(Math.Max(0, ltv - Cfg.Loans.SafeBp), Cfg.Loans.RiskBp);
            if (!authentic) chance = MathUtil.MulBp(chance, Cfg.Loans.FakeReturnBp);
            return Math.Max(300, Math.Min(9700, chance));
        }

        /// <summary>The same chance as the player can judge it: from the estimate, not from the truth.</summary>
        public long ExpectedReturn(long principal)
        {
            Encounter e = Active();
            Estimate(e.Uid, out long low, out long high);
            return ReturnChance(Cfg.Customer(e.CustomerId), e.RateBp, principal, (low + high) / 2, !e.Knowledge.KnownFake);
        }

        public List<string> ArguableDefects()
        {
            Encounter e = Active();
            var list = new List<string>();
            if (e.PlayerPays && e.Negotiation.State == NegotiationState.Open)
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
        public void Decline()
        {
            Encounter e = Active();
            if (e.Kind != EncounterKind.CustomerReturns) { Finish("declined"); return; }
            if (!e.WantsTime) { AcceptPrice(); return; } // a repaid pledge must be handed over
            string error = Commit(new Op { Type = OpType.LoanForfeited, Ref = e.CustomerId, Uid = e.Uid });
            if (error != null) { Void(e, error); return; }
            ChangeRelationship(e.CustomerId, -2 * Cfg.Negotiation.RelationshipStep);
            Analytics.Log("loan_forfeited", "product", e.Item.ProductId, "refused", true);
            Finish("declined");
            e.Result = "kept";
        }

        /// <summary>Accuse the seller of passing a fake. Right: reputation and XP. Wrong: a lasting reputation hit.</summary>
        public bool CallFake()
        {
            Encounter e = Active();
            if (!e.PlayerPays) throw new InvalidOperationException("not_a_seller");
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
            if (e.Kind == EncounterKind.CustomerReturns)
            {
                error = Commit(new Op { Type = e.WantsTime ? OpType.LoanExtended : OpType.LoanRepaid, Ref = e.CustomerId, Uid = e.Uid });
                if (error != null) { Void(e, error); return; }
                long fee = e.WantsTime ? price : price - e.Item.Cost;
                Local.DayProfit += fee;
                Analytics.Log(e.WantsTime ? "loan_extended" : "loan_repaid", "product", e.Item.ProductId, "interest", fee);
                if (!e.WantsTime) RemoveLocal(e.Uid);
                Finish("deal");
                return;
            }
            if (e.Kind == EncounterKind.CustomerPawns)
            {
                error = Commit(new Op
                {
                    Type = OpType.LoanGiven, Ref = e.CustomerId, Uid = e.Uid, ProductId = e.Item.ProductId, Condition = e.Item.Condition, Rarity = e.Item.Rarity,
                    Authentic = e.Item.Authentic, Defects = e.Item.Defects, Price = price, Rate = e.RateBp,
                });
                if (error != null) { Void(e, error); return; }
                Local.Knowledge[e.Uid] = e.Knowledge;
                Analytics.Log("loan_given", "product", e.Item.ProductId, "amount", price, "rate", e.RateBp);
                Finish("deal");
                return;
            }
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
            if (AtBench(uid)) return "at_bench";
            for (int slot = 0; slot < DisplayCapacity; slot++)
                if (!Local.Displayed.Exists(d => d.Slot == slot)) { Local.Displayed.Add(new DisplaySlot { Uid = uid, Slot = slot, Tag = PriceFor(uid, Local.TagShare) }); return null; }
            return "display_full";
        }

        public string Undisplay(string uid)
        {
            if (Current != null && !Current.Finished && Current.Uid == uid) return "in_negotiation";
            return Local.Displayed.RemoveAll(d => d.Uid == uid) > 0 ? null : "not_displayed";
        }

        /// <summary>Sets the asking price of a displayed item; 0 takes the tag off.</summary>
        public string SetTag(string uid, long price)
        {
            DisplaySlot d = Local.Displayed.Find(x => x.Uid == uid);
            if (d == null) return "not_displayed";
            if (Current != null && !Current.Finished && Current.Uid == uid) return "in_negotiation";
            d.Tag = Math.Max(0, price);
            return null;
        }

        /// <summary>An asking price as a share of what the player thinks the item is worth.</summary>
        public long PriceFor(string uid, int shareBp)
        {
            Estimate(uid, out long low, out long high);
            return shareBp <= 0 ? 0 : Math.Max(1, MathUtil.NicePrice(MathUtil.MulBp(Math.Max(1, (low + high) / 2), shareBp)));
        }

        /// <summary>The same kind of price tag on everything that is displayed now or later. Returns how many were written.</summary>
        public int TagAll(int shareBp)
        {
            Local.TagShare = Math.Max(0, shareBp);
            int n = 0;
            foreach (DisplaySlot d in Local.Displayed) if (SetTag(d.Uid, PriceFor(d.Uid, shareBp)) == null) n++;
            return n;
        }

        /// <summary>Cleans an item ("clean") or repairs a known defect. It stays on the workbench until the next shop day.</summary>
        public string RestoreItem(string uid, string what)
        {
            if (Current != null && !Current.Finished && Current.Uid == uid) return "in_negotiation";
            if (what != "clean" && !Knowledge(uid).KnownDefects().Contains(what)) return "unknown_defect";
            string error = Commit(new Op { Type = OpType.ItemRestored, Uid = uid, Ref = what });
            if (error != null) return error;
            Local.Displayed.RemoveAll(d => d.Uid == uid);
            Inspector.Repaired(Knowledge(uid), what);
            Analytics.Log("item_restored", "product", Ledger.Items[uid].ProductId, "what", what);
            return null;
        }

        /// <summary>What cleaning or a repair adds to the value, as far as the player can know it.</summary>
        public long RestoreGain(string uid, string what)
        {
            OwnedItem i = Item(uid);
            ProductConfig p = Cfg.Product(i.ProductId);
            List<string> known = Knowledge(uid).KnownDefects(), left = new List<string>(known);
            left.Remove(what);
            int condition = what == "clean" ? Math.Min(Cfg.Restore.CleanCap, i.Condition + Cfg.Restore.CleanPoints) : i.Condition;
            return MathUtil.MulBp(Core.Ledger.ItemValue(Cfg, p, condition, i.Rarity, left) - Core.Ledger.ItemValue(Cfg, p, i.Condition, i.Rarity, known), Trend(p.Category));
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
        public string ClaimEvent(int tier)
        {
            string error = Commit(new Op { Type = OpType.EventClaimed, Ref = tier.ToString(System.Globalization.CultureInfo.InvariantCulture) });
            if (error == null) Analytics.Log("event_claimed", "event", Event.Id, "tier", tier);
            return error;
        }

        /// <summary>Moves to the next town: a new shop with a lasting bonus. Stock, cash, loans and shop upgrades stay behind.</summary>
        public string OpenBranch()
        {
            if (Current != null) return "customer_waiting";
            string error = Commit(new Op { Type = OpType.BranchOpened });
            if (error != null) return error;
            Local.Displayed.Clear(); Local.Knowledge.Clear(); Local.Returns.Clear(); Local.Orders.Clear();
            Local.CustomersLeft = CustomersPerDay(Cfg, Ledger);
            Local.DayStartCash = Ledger.Cash; Local.DayDeals = 0; Local.DayProfit = 0; Local.DayWalkouts = 0;
            Analytics.Log("branch_opened", "branch", Ledger.Branch);
            return null;
        }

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
            SettlePledges(result);
            PlaceOrder(result);
            Local.CustomersLeft = CustomersPerDay(Cfg, Ledger) + Local.Returns.Count;
            Analytics.Log("day_ended", "day", result.Day, "cash", Ledger.Cash, "level", Ledger.Level);
            summary = result;
            return null;
        }

        /// <summary>Pledges nobody came for become stock, and today's visitors are decided.</summary>
        private void SettlePledges(DaySummary result)
        {
            foreach (string uid in new List<string>(Ledger.Loans.Keys))
            {
                Loan loan = Ledger.Loans[uid];
                if (loan.DueDay > Ledger.Day || Local.Returns.Exists(r => r.Uid == uid)) continue;
                if (loan.DueDay < Ledger.Day)
                {
                    if (Commit(new Op { Type = OpType.LoanForfeited, Ref = loan.Customer, Uid = uid }) != null) continue;
                    result.Kept.Add(loan.Item.ProductId);
                    Analytics.Log("loan_forfeited", "product", loan.Item.ProductId, "refused", false);
                }
                else if (_rng.Chance(ReturnChance(loan)))
                    Local.Returns.Add(new ReturnVisit { Uid = uid, WantsTime = loan.Extensions < Cfg.Loans.MaxExtensions && _rng.Chance(Cfg.Loans.ExtendBp) });
            }
            Local.RngState = _rng.State;
        }

        private void PlaceOrder(DaySummary result)
        {
            Local.Orders.RemoveAll(o => o.DueDay < Ledger.Day);
            if (Local.Orders.Count >= Cfg.Orders.Max || !_rng.Chance(Cfg.Orders.ChanceBp)) return;
            CustomerConfig who = Cfg.Customers[_rng.Range(0, Cfg.Customers.Length - 1)];
            ProductConfig[] wanted = Array.FindAll(Cfg.Products, p => p.MinLevel <= Ledger.Level && Array.IndexOf(who.Likes, p.Category) >= 0 && InStock(p.Id) == null);
            if (wanted.Length == 0 || Local.Orders.Exists(o => o.Customer == who.Id)) return;
            result.NewOrder = new WantedOrder { Customer = who.Id, ProductId = wanted[_rng.Range(0, wanted.Length - 1)].Id, DueDay = Ledger.Day + Cfg.Orders.Days };
            Local.Orders.Add(result.NewOrder);
            Local.RngState = _rng.State;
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
            Local.Displayed.RemoveAll(d => !server.Items.ContainsKey(d.Uid) || AtBench(d.Uid));
            Local.Returns.RemoveAll(r => !server.Loans.ContainsKey(r.Uid));
            foreach (string uid in new List<string>(Local.Knowledge.Keys)) if (!server.Items.ContainsKey(uid) && !server.Loans.ContainsKey(uid)) Local.Knowledge.Remove(uid);
        }
    }
}
