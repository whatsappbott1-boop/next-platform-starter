using System;
using System.Collections.Generic;

namespace PawnShopEmpire.Core
{
    /// <summary>CustomerPawns: wants a loan against the item. CustomerReturns: comes back for a pledge, to pay or to ask for more time.</summary>
    public enum EncounterKind { CustomerSells, CustomerBuys, CustomerPawns, CustomerReturns }
    public enum ClueKind { Clean, Genuine, Suspicious, Defect }

    public sealed class Clue { public string Check; public ClueKind Kind; public string Defect; }

    /// <summary>What the player knows about an item. Never sent to the backend as fact; truth lives in <see cref="OwnedItem"/>.</summary>
    public sealed class ItemKnowledge
    {
        public List<Clue> Clues = new List<Clue>();
        public bool Appraised;
        public bool KnownFake;
        /// <summary>Per-item appraisal error, -10000..10000, scaled by the market guide spread.</summary>
        public int NoiseBp;
        public bool HasChecked(string check) { return Clues.Exists(c => c.Check == check); }
        public List<string> KnownDefects()
        {
            var list = new List<string>();
            foreach (Clue c in Clues) if (c.Defect != null) list.Add(c.Defect);
            return list;
        }
    }

    public sealed class Encounter
    {
        public EncounterKind Kind; public string CustomerId; public string Uid; public OwnedItem Item; public ItemKnowledge Knowledge;
        public Negotiation Negotiation; public int Inspections; public int DefectsFound; public int FreeInspections;
        public List<string> DefectsArgued = new List<string>();
        public bool Finished; public string Result;
        /// <summary>Interest per term, for a loan.</summary>
        public int RateBp;
        /// <summary>The customer can only pay the interest and asks for another term.</summary>
        public bool WantsTime;
        /// <summary>The customer ordered this item, or is happy with the price on the tag.</summary>
        public bool Ordered, AtTag;
        /// <summary>The player hands over cash: a purchase or a loan.</summary>
        public bool PlayerPays { get { return Kind == EncounterKind.CustomerSells || Kind == EncounterKind.CustomerPawns; } }
    }

    /// <summary>Creates customers and their items from the saved RNG.</summary>
    public sealed class EncounterFactory
    {
        private readonly GameConfig _cfg;
        private readonly Rng _rng;
        public EncounterFactory(GameConfig cfg, Rng rng) { _cfg = cfg; _rng = rng; }

        public CustomerConfig PickCustomer(List<string> recent)
        {
            var options = new List<CustomerConfig>();
            foreach (CustomerConfig c in _cfg.Customers) if (!recent.Contains(c.Id)) options.Add(c);
            return options[_rng.Range(0, options.Count - 1)];
        }

        /// <param name="favoured">Category of this week's special event, or null.</param>
        /// <param name="recent">Goods of the last visits, which do not come again at once.</param>
        public OwnedItem CreateItem(LedgerState s, CustomerConfig customer, string favoured, List<string> recent)
        {
            PersonalityConfig who = _cfg.Personality(customer.Personality);
            int signage = s.UpgradeValue(_cfg, "signage");
            var weights = new List<int>();
            var products = new List<ProductConfig>();
            foreach (ProductConfig p in _cfg.Products)
            {
                if (p.MinLevel > s.Level || recent.Contains(p.Id)) continue;
                int w = p.Weight * (Array.IndexOf(customer.Likes, p.Category) >= 0 ? 25 : 10);
                // Better signage and recent unlocks pull the mix towards newer, more valuable stock.
                w = w * (10 + Math.Min(10, p.MinLevel) + signage * Math.Min(p.MinLevel, 8) / 4) / 10;
                if (p.Category == favoured) w = (int)MathUtil.MulBp(w, _cfg.Events.CategoryWeightBp);
                products.Add(p);
                weights.Add(w);
            }
            ProductConfig product = products[Weighted(weights)];

            var rarities = new List<string>();
            var rw = new List<int>();
            int bonus = s.Reputation * _cfg.Reputation.RarityBonusBpPer100 / 100 + signage * 800;
            foreach (KeyValuePair<string, int> kv in _cfg.RarityTables[product.RarityTable])
            {
                if (kv.Value <= 0) continue;
                rarities.Add(kv.Key);
                bool scarce = kv.Key != "common" && kv.Key != "uncommon";
                rw.Add(scarce ? kv.Value * (10000 + bonus) / 100 : kv.Value * 100);
            }
            string rarity = rarities[Weighted(rw)];
            int condition = (_rng.Range(20, 100) + _rng.Range(35, 100)) / 2;

            var defects = new List<string>();
            foreach (KeyValuePair<string, DefectConfig> d in _cfg.Defects)
                if (defects.Count < 2 && Array.IndexOf(product.Checks, d.Value.Check) >= 0 && _rng.Chance(_cfg.DefectChanceBp)) defects.Add(d.Key);

            bool fake = _rng.Chance(MathUtil.MulBp(product.FakeBp, who.FakeMultBp));
            return new OwnedItem
            {
                ProductId = product.Id, Condition = condition, Rarity = rarity, Authentic = !fake, Defects = defects,
                Value = Ledger.ItemValue(_cfg, product, condition, rarity, defects),
            };
        }

        public Negotiation CreateNegotiation(EncounterKind kind, CustomerConfig customer, long believedValue, LedgerState s, int relationship)
        {
            PersonalityConfig p = _cfg.Personality(customer.Personality);
            int patience = _rng.Range(p.Patience[0], p.Patience[1]) + (s.UpgradeValue(_cfg, "lounge") + 1) / 2;
            int relBp = relationship / 10 * _cfg.Negotiation.RelationshipReserveBpPer10;
            long open, reserve;
            if (kind != EncounterKind.CustomerBuys)
            {
                open = MathUtil.MulBp(believedValue, _rng.Range(p.AskBp[0], p.AskBp[1]));
                reserve = MathUtil.MulBp(MathUtil.MulBp(believedValue, _rng.Range(p.ReserveBp[0], p.ReserveBp[1])), MathUtil.Bp - relBp);
                if (kind == EncounterKind.CustomerPawns) { open = MathUtil.MulBp(open, _cfg.Loans.AskBp); reserve = MathUtil.MulBp(reserve, _cfg.Loans.ReserveBp); }
            }
            else
            {
                open = MathUtil.MulBp(believedValue, _rng.Range(p.OpenBp[0], p.OpenBp[1]));
                reserve = MathUtil.MulBp(MathUtil.MulBp(believedValue, _rng.Range(p.BuyMaxBp[0], p.BuyMaxBp[1])), MathUtil.Bp + relBp / 2);
            }
            return new Negotiation(kind, p, MathUtil.NicePrice(open), Math.Max(1, reserve), patience, _rng);
        }

        /// <summary>A buyer for one particular item. A price tag is an anchor and a ceiling: cheap goods go at once, dear ones are haggled over.</summary>
        public Negotiation CreateSale(CustomerConfig customer, OwnedItem item, long marketValue, long tag, bool ordered, LedgerState s, int relationship, out bool atTag)
        {
            PersonalityConfig p = _cfg.Personality(customer.Personality);
            int patience = _rng.Range(p.Patience[0], p.Patience[1]) + (s.UpgradeValue(_cfg, "lounge") + 1) / 2;
            int relBp = relationship / 10 * _cfg.Negotiation.RelationshipReserveBpPer10;
            long open = MathUtil.MulBp(marketValue, _rng.Range(p.OpenBp[0], p.OpenBp[1]));
            long reserve = MathUtil.MulBp(MathUtil.MulBp(marketValue, _rng.Range(p.BuyMaxBp[0], p.BuyMaxBp[1])), MathUtil.Bp + relBp / 2 + (ordered ? _cfg.Orders.BonusBp : 0));
            if (ordered) open = MathUtil.MulBp(open, MathUtil.Bp + _cfg.Orders.BonusBp / 2);
            atTag = false;
            if (tag > 0)
            {
                long above = Math.Min(3000, Math.Max(0, tag * MathUtil.Bp / Math.Max(1, marketValue) - MathUtil.Bp));
                reserve = MathUtil.MulBp(reserve, MathUtil.Bp + MathUtil.MulBp(above, _cfg.Tags.AnchorBp));
                atTag = tag <= reserve && _rng.Chance(_cfg.Tags.TakeBp);
                reserve = Math.Min(reserve, tag);
                open = atTag ? tag : Math.Min(open, tag);
            }
            // The ledger refuses prices beyond this, so nobody may offer one.
            reserve = Math.Min(reserve, MathUtil.MulBp(item.Value, _cfg.Negotiation.MaxSellBp));
            open = Math.Min(atTag ? open : MathUtil.NicePrice(open), reserve);
            return new Negotiation(EncounterKind.CustomerBuys, p, Math.Max(1, open), Math.Max(1, reserve), patience, _rng);
        }

        private int Weighted(List<int> weights)
        {
            int total = 0;
            foreach (int w in weights) total += w;
            int roll = _rng.Range(0, total - 1);
            for (int i = 0; i < weights.Count; i++) { roll -= weights[i]; if (roll < 0) return i; }
            return weights.Count - 1;
        }
    }

    public static class Inspector
    {
        public static int Accuracy(GameConfig cfg, LedgerState s, string tool)
        {
            return Math.Min(cfg.Inspection.MaxAccuracyBp, cfg.Tool(tool).AccuracyBp + s.UpgradeValue(cfg, "bench") * cfg.Inspection.BenchAccuracyBonusBp);
        }

        /// <summary>One check with one tool. Fakes can slip past a poor bench, and genuine items occasionally look wrong.</summary>
        public static Clue Check(GameConfig cfg, LedgerState s, OwnedItem item, ItemKnowledge known, string checkId, Rng rng)
        {
            CheckConfig check = cfg.Checks[checkId];
            int accuracy = Accuracy(cfg, s, check.Tool);
            var clue = new Clue { Check = checkId, Kind = ClueKind.Clean };
            if (check.Authenticity)
            {
                bool suspicious = item.Authentic ? rng.Chance(cfg.Inspection.FalseAlarmBp * (MathUtil.Bp - accuracy) / 3000) : rng.Chance(accuracy);
                clue.Kind = suspicious ? ClueKind.Suspicious : ClueKind.Genuine;
            }
            if (check.Defects && clue.Kind != ClueKind.Suspicious)
                foreach (string d in item.Defects)
                    if (cfg.Defects[d].Check == checkId && rng.Chance(accuracy)) { clue.Kind = ClueKind.Defect; clue.Defect = d; break; }
            known.Clues.Add(clue);
            return clue;
        }

        /// <summary>Expert appraisal: complete and always right.</summary>
        public static void Appraise(GameConfig cfg, OwnedItem item, ItemKnowledge known)
        {
            known.Clues.Clear();
            foreach (string checkId in cfg.Product(item.ProductId).Checks)
            {
                CheckConfig check = cfg.Checks[checkId];
                string defect = item.Defects.Find(d => cfg.Defects[d].Check == checkId);
                var clue = new Clue { Check = checkId, Kind = check.Authenticity ? (item.Authentic ? ClueKind.Genuine : ClueKind.Suspicious) : ClueKind.Clean };
                if (defect != null) { clue.Defect = defect; if (item.Authentic || !check.Authenticity) clue.Kind = ClueKind.Defect; }
                known.Clues.Add(clue);
            }
            known.Appraised = true;
            known.KnownFake = !item.Authentic;
        }

        /// <summary>After a repair the old clue no longer holds.</summary>
        public static void Repaired(ItemKnowledge known, string defect)
        {
            foreach (Clue c in known.Clues) if (c.Defect == defect) { c.Defect = null; c.Kind = ClueKind.Clean; }
        }

        /// <summary>Estimated resale range from what the player knows. Undiscovered defects make it optimistic, by design.</summary>
        public static void Estimate(GameConfig cfg, LedgerState s, OwnedItem item, ItemKnowledge known, int trendBp, out long low, out long high)
        {
            if (known.KnownFake) { low = high = Ledger.ScrapValue(cfg, item); return; }
            long v = Ledger.ItemValue(cfg, cfg.Product(item.ProductId), item.Condition, item.Rarity, known.KnownDefects());
            v = MathUtil.MulBp(v, trendBp);
            int spread = known.Appraised ? 300 : cfg.Valuation.EstimateSpreadBp[s.UpgradeValue(cfg, "market_guide")];
            long centre = MathUtil.MulBp(v, MathUtil.Bp + (known.Appraised ? 0 : (long)known.NoiseBp * spread / 20000));
            low = MathUtil.NicePrice(MathUtil.MulBp(centre, MathUtil.Bp - spread / 2));
            high = MathUtil.NicePrice(MathUtil.MulBp(centre, MathUtil.Bp + spread / 2));
        }
    }

    /// <summary>Category price trends: slow, bounded and shared by everyone who plays the same shop day with the same seed.</summary>
    public static class Market
    {
        public static int TrendBp(GameConfig cfg, ulong seed, int day, string category)
        {
            int min = cfg.Valuation.TrendMinBp, max = cfg.Valuation.TrendMaxBp;
            const int period = 5;
            int a = day / period, t = day % period;
            return Key(seed, a, category, min, max) + (Key(seed, a + 1, category, min, max) - Key(seed, a, category, min, max)) * t / period;
        }

        private static int Key(ulong seed, int k, string category, int min, int max)
        {
            return min + (int)(MathUtil.Fnv1a(seed.ToString(System.Globalization.CultureInfo.InvariantCulture) + ":" + category + ":" + k) % (uint)(max - min + 1));
        }
    }
}
