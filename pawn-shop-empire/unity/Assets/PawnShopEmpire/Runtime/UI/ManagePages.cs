using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using PawnShopEmpire.Core;
using UnityEngine.UIElements;

namespace PawnShopEmpire.UI
{
    public sealed class StockPage : Page
    {
        private string _filter = "all";

        protected override VisualElement Build()
        {
            var uids = new List<string>(Game.Ledger.Items.Keys);
            if (_filter == "display") uids.RemoveAll(u => !Game.IsDisplayed(u));
            if (_filter == "storage") uids.RemoveAll(u => Game.IsDisplayed(u));
            uids.Reverse();

            if (_filter == "vault") uids.Clear();

            VisualElement strip = El.Row("strip tabs", Tab("all", Game.Ledger.Items.Count, Game.StorageCapacity), Tab("display", Game.Local.Displayed.Count, Game.DisplayCapacity), Tab("storage", Game.Ledger.Items.Count - Game.Local.Displayed.Count, -1), Tab("vault", Game.Ledger.Loans.Count, Game.VaultCapacity));
            if (_filter == "vault") return U.Frame(L.T("nav.stock"), "inventory", this, strip, Pledges());
            VisualElement grid = El.Box("grid");
            foreach (string uid in uids) grid.Add(Card(uid));
            if (uids.Count == 0) grid.Add(El.Box("empty", U.Icon("inventory", "big-icon muted"), El.Text(L.T("stock.empty"), "body muted centre")));

            VisualElement tags = null;
            if (_filter == "display" && uids.Count > 0)
            {
                VisualElement choices = El.Row("segment");
                for (int n = 0; n < ItemPage.TagNames.Length; n++)
                {
                    int share = ItemPage.TagShare[n];
                    choices.Add(new Tap(() => { int done = Game.TagAll(share); if (Flow.Do(null, "tag")) U.Toast(L.T(share == 0 ? "stock.tags_off" : "stock.tags_done", done), "toast-good"); },
                        "segment-item grow" + (Game.Local.TagShare == share ? " segment-on" : ""), El.Text(L.T("item.tag." + ItemPage.TagNames[n]), "small strong centre")).Named("tag_all_" + ItemPage.TagNames[n]));
                }
                tags = El.Box("facts tag-box", El.Row("line", U.Icon("tag", "mini accent"), El.Text(L.T("stock.tags"), "strong grow")), choices);
            }
            bool canFill = Game.Local.Displayed.Count < Game.DisplayCapacity && uids.Exists(Flow.CanDisplay);
            Tap fill = canFill ? U.Button(L.T("stock.fill"), "primary", () => Flow.FillDisplay(), "cabinet").Named("display") : null;
            return U.Frame(L.T("nav.stock"), "inventory", this, strip, tags, fill, grid);
        }

        private VisualElement Pledges()
        {
            VisualElement list = El.Box("list two");
            var uids = new List<string>(Game.Ledger.Loans.Keys);
            uids.Sort((a, b) => Game.Ledger.Loans[a].DueDay.CompareTo(Game.Ledger.Loans[b].DueDay));
            foreach (string uid in uids)
            {
                Loan loan = Game.Ledger.Loans[uid];
                CustomerConfig who = Game.Cfg.Customer(loan.Customer);
                bool today = Game.Local.Returns.Exists(r => r.Uid == uid);
                list.Add(El.Row("entry pledge", who == null ? null : U.Face(who.Id), U.Product(loan.Item.ProductId, "thumb"),
                    El.Box("grow", El.Text(L.T("product." + loan.Item.ProductId), "strong"), El.Text(L.T(today ? "stock.pledge_today" : "stock.pledge", who == null ? "-" : who.Name, loan.DueDay), "small " + (today ? "accent" : "muted")),
                        El.Text(L.T("stock.pledge_sum", L.Money(loan.Principal), L.Money(loan.Fee)), "small muted")),
                    El.Text(L.Money(loan.Principal + loan.Fee), "strong good")));
            }
            if (uids.Count == 0) return El.Box("empty", U.Icon("up_vault", "big-icon muted"), El.Text(L.T("stock.vault_empty"), "body muted centre"));
            return list;
        }

        private Tap Tab(string id, int n, int cap)
        {
            string label = L.T("stock." + id) + " " + (cap < 0 ? L.Number(n) : L.T("stock.of", n, cap));
            return new Tap(() => { U.Platform.Play("ui_tap"); _filter = id; Refresh(); }, "tab" + (_filter == id ? " tab-on" : ""), El.Text(label, "small strong")).Named("tab_" + id);
        }

        private Tap Card(string uid)
        {
            OwnedItem i = Game.Item(uid);
            ItemKnowledge k = Game.Knowledge(uid);
            Game.Estimate(uid, out long low, out long high);
            VisualElement tag = k.KnownFake ? U.Icon("warning", "corner bad") : Game.AtBench(uid) ? U.Icon("up_bench", "corner accent") : Game.Tag(uid) > 0 ? U.Icon("tag", "corner accent") : Game.IsDisplayed(uid) ? U.Icon("cabinet", "corner accent") : null;
            int rank = Array.IndexOf(Ledger.RarityOrder, i.Rarity);
            return new Tap(() => { U.Platform.Play("item_pick"); U.Open(new ItemPage(uid)); }, "card rarity-edge-" + i.Rarity,
                U.Product(i.ProductId, "card-image"), tag,
                El.Text(L.T("product." + i.ProductId), "small strong centre"),
                rank > 0 ? El.Pips(rank + 1, Ledger.RarityOrder.Length, "card-rank") : null, // rarity without relying on colour
                El.Text(k.KnownFake ? L.T("item.fake") : _filter == "display" && Game.Tag(uid) > 0 ? L.Money(Game.Tag(uid)) : L.T("inspect.range", L.MoneyShort(low), L.MoneyShort(high)), "tiny centre " + (k.KnownFake ? "bad" : "accent")));
        }
    }

    public sealed class ItemPage : Page
    {
        private readonly string _uid;
        public ItemPage(string uid) { _uid = uid; }

        protected override VisualElement Build()
        {
            OwnedItem i = Game.Item(_uid);
            if (i == null) return El.Box("");  // sold or removed by a sync while open; Back still works
            ItemKnowledge k = Game.Knowledge(_uid);
            ProductConfig p = Game.Cfg.Product(i.ProductId);
            Game.Estimate(_uid, out long low, out long high);
            bool shown = Game.IsDisplayed(_uid);
            int trend = Game.Trend(p.Category) - 10000;

            VisualElement facts = El.Box("facts",
                Fact("item.paid", L.Money(i.Cost), ""),
                Fact("item.worth", L.T("inspect.range", L.Money(low), L.Money(high)), "accent"),
                Fact("item.trend", (trend >= 0 ? "+" : "-") + L.T("inspect.percent", Math.Abs(trend) / 100), trend >= 0 ? "good" : "bad"),
                Fact("inspect.condition", L.T("inspect.percent", i.Condition), ""));
            foreach (string d in k.KnownDefects()) facts.Add(El.Row("line", U.Icon("warning", "mini bad"), El.Text(L.T("defect." + d), "grow bad")));
            if (k.KnownFake) facts.Add(El.Row("line", U.Icon("warning", "mini bad"), El.Text(L.T("item.fake_note"), "grow bad")));

            Tap place = shown
                ? U.Button(L.T("item.undisplay"), "ghost grow", () => { if (Flow.Do(Game.Undisplay(_uid), "item_pick")) Refresh(); }, "warehouse").Named("undisplay")
                : U.Button(L.T("item.display"), "primary grow", () => { if (Flow.Do(Game.Display(_uid), "item_place")) U.Close(); }, "cabinet").Named("display").Block(!Flow.CanDisplay(_uid));
            long scrap = Ledger.ScrapValue(Game.Cfg, i);
            return U.Frame(L.T("product." + i.ProductId), "tag", this, null,
                El.Box("item-page",
                    El.Box("item-hero", U.Product(i.ProductId, "hero"), El.Row("wrap", U.Rarity(i.Rarity), El.Row("chip", U.Icon("cat_" + p.Category, "mini"), El.Text(L.T("category." + p.Category), "small strong")))),
                    El.Box("item-side", facts,
                        shown ? PriceTag(low, high) : null,
                        k.KnownFake ? null : Workshop(i, k),
                        El.Row("actions", U.Button(L.T("deal.inspect"), "ghost grow", () => Flow.Inspect(_uid), "tool_loupe").Named("inspect"), place),
                        El.Row("actions", U.Button(L.T(i.Authentic || !k.KnownFake ? "item.scrap" : "item.scrap_fake", L.Money(scrap)), "danger grow", () =>
                            U.Confirm(L.T("item.scrap.title"), L.T("item.scrap.body", L.T("product." + i.ProductId), L.Money(scrap)), L.T("item.scrap.yes"), () => { U.Close(); Flow.Do(Game.Scrap(_uid), "coins"); }, true), "trash").Named("scrap")))));
        }

        internal static readonly string[] TagNames = { "open", "quick", "fair", "high" };
        internal static readonly int[] TagShare = { 0, 9000, 11200, 13000 };

        /// <summary>The player's own asking price, as a share of the estimate. Without one the buyers make an offer.</summary>
        private VisualElement PriceTag(long low, long high)
        {
            long middle = Math.Max(1, (low + high) / 2), tag = Game.Tag(_uid), share = tag * MathUtil.Bp / middle;
            int near = tag == 0 ? 0 : share <= 9700 ? 1 : share <= 12000 ? 2 : 3;
            VisualElement choices = El.Row("segment");
            for (int n = 0; n < TagNames.Length; n++)
            {
                long price = Game.PriceFor(_uid, TagShare[n]);
                choices.Add(new Tap(() => SetTag(price), "segment-item grow" + (n == near ? " segment-on" : ""), El.Text(L.T("item.tag." + TagNames[n]), "small strong centre")).Named("tag_" + TagNames[n]));
            }
            long step = Math.Max(1, middle / 20);
            VisualElement amount = tag == 0 ? null : El.Row("tag-row",
                U.IconButton("minus", () => SetTag(Math.Max(MathUtil.MulBp(middle, Game.Cfg.Tags.MinBp), tag - step)), "step").Named("tag_minus"),
                El.Text(L.Money(tag), "price grow centre").Named("tag_price"),
                U.IconButton("plus", () => SetTag(Math.Min(MathUtil.MulBp(middle, Game.Cfg.Tags.MaxBp), tag + step)), "step").Named("tag_plus"));
            return El.Box("facts tag-box", El.Row("line", U.Icon("tag", "mini accent"), El.Text(L.T("item.tag"), "strong grow")), choices, amount, El.Text(L.T("item.tag.hint." + TagNames[near]), "small muted tag-hint"));
        }

        private void SetTag(long price) { Flow.Do(Game.SetTag(_uid, price <= 0 ? 0 : Math.Max(1, MathUtil.NicePrice(price))), "ui_tap"); }

        /// <summary>Cleaning and repairs. Everything takes until the next shop day.</summary>
        private VisualElement Workshop(OwnedItem i, ItemKnowledge k)
        {
            if (Game.AtBench(_uid)) return El.Row("entry bench-busy", U.Icon("up_bench", "accent"), El.Text(L.T("item.at_bench"), "strong grow"));
            VisualElement list = El.Box("workshop");
            string error = Ledger.Restoration(Game.Cfg, Game.Ledger, i, "clean", out long cost, out _);
            int cap = Math.Min(Game.Cfg.Restore.CleanCap, i.Condition + Game.Cfg.Restore.CleanPoints);
            if (error == null) list.Add(Job("clean", "clean", L.T("item.clean"), L.T("item.clean_text", i.Condition, cap, L.Money(Game.RestoreGain(_uid, "clean"))), cost, null));
            foreach (string d in k.KnownDefects())
            {
                error = Ledger.Restoration(Game.Cfg, Game.Ledger, i, d, out cost, out _);
                string blocked = error == "not_repairable" ? L.T("item.no_repair") : error == "bench_too_low" ? L.T("item.needs_bench", Game.Cfg.Defects[d].RepairBench) : null;
                list.Add(Job(d, "repair", L.T("item.repair", L.T("defect." + d)), blocked ?? L.T("item.repair_text", L.Money(Game.RestoreGain(_uid, d))), cost, blocked));
            }
            if (list.childCount == 0) return null;
            int busy = Ledger.AtBench(Game.Ledger);
            return El.Box("", El.Text(L.T("item.workshop_use", busy, Game.BenchSlots), "section"), list);
        }

        private VisualElement Job(string what, string icon, string title, string text, long cost, string blocked)
        {
            return El.Row("entry", U.Icon(icon, blocked == null ? "accent" : "muted"), El.Box("grow", El.Text(title, "strong"), El.Text(text, "small muted")),
                blocked != null ? null : U.Button(L.Money(cost), "primary btn-small", () =>
                {
                    string name = L.T("product." + Game.Item(_uid).ProductId);
                    if (Flow.Do(Game.RestoreItem(_uid, what), "upgrade")) U.Toast(L.T("item.restored", name), "toast-good");
                }).Named("restore_" + what).Block(Game.Ledger.Cash < cost || Ledger.AtBench(Game.Ledger) >= Game.BenchSlots));
        }

        private VisualElement Fact(string key, string value, string cls) { return El.Row("line", El.Text(L.T(key), "grow muted"), El.Text(value, "strong " + cls)); }
        public override void Back() { U.Open(new StockPage()); }
    }

    public sealed class UpgradePage : Page
    {
        protected override VisualElement Build()
        {
            LedgerState s = Game.Ledger;
            VisualElement list = El.Box("list");
            foreach (UpgradeConfig u in Game.Cfg.Upgrades)
            {
                UpgradeConfig up = u;
                int lvl = s.UpgradeLevel(u.Id);
                bool max = lvl >= u.Costs.Length;
                bool locked = !max && s.Level < u.MinLevels[lvl];
                int[] slots = Game.Cfg.Restore.Slots;
                string effect = max ? L.T("upgrade." + u.Id + ".effect", u.Values[lvl], slots[Math.Min(lvl, slots.Length - 1)])
                    : L.T("upgrade." + u.Id + ".effect", u.Values[lvl] + " > " + u.Values[lvl + 1], slots[Math.Min(lvl, slots.Length - 1)] + " > " + slots[Math.Min(lvl + 1, slots.Length - 1)]);
                list.Add(Entry("up_" + u.Id, L.T("upgrade." + u.Id), effect, El.Pips(lvl, u.Costs.Length),
                    max ? Done(L.T("upgrade.max")) : locked ? Locked(u.MinLevels[lvl]) :
                    U.Button(L.MoneyShort(u.Costs[lvl]), "primary btn-small", () => { if (Flow.Do(Game.BuyUpgrade(up.Id), "upgrade")) U.Toast(L.T("upgrade.done", L.T("upgrade." + up.Id)), "toast-good"); }).Named("buy_" + u.Id).Block(s.Cash < u.Costs[lvl])));
            }
            VisualElement tools = El.Box("list");
            foreach (ToolConfig t in Game.Cfg.Tools)
            {
                ToolConfig tool = t;
                bool owned = s.Tools.Contains(t.Id);
                tools.Add(Entry("tool_" + t.Id, L.T("tool." + t.Id), L.T("tool." + t.Id + ".use"), null,
                    owned ? Done(L.T("upgrade.owned")) : s.Level < t.MinLevel ? Locked(t.MinLevel) :
                    U.Button(L.MoneyShort(t.Cost), "primary btn-small", () => { if (Flow.Do(Game.BuyTool(tool.Id), "upgrade")) U.Toast(L.T("upgrade.done", L.T("tool." + tool.Id)), "toast-good"); }).Named("buy_" + t.Id).Block(s.Cash < t.Cost)));
            }
            return U.Frame(L.T("nav.upgrades"), "upgrade", this, null, El.Text(L.T("upgrade.shop"), "section"), list, El.Text(L.T("upgrade.tools"), "section"), tools, El.Text(L.T("upgrade.town"), "section"), Town(s));
        }

        /// <summary>The goal after the last level: a new start in a bigger town, with a clear list of what stays behind.</summary>
        private VisualElement Town(LedgerState s)
        {
            BranchConfig b = Game.Cfg.Branch;
            string here = L.T("town.yours", L.T("town." + s.Branch));
            if (s.Branch >= b.Max) return Entry("town", here, L.T("town.last"), El.Pips(s.Branch, b.Max), Done(L.T("upgrade.max")));
            string next = L.T("town." + (s.Branch + 1));
            long cash = MathUtil.MulBp(Game.Cfg.Start.Cash, MathUtil.Bp + (long)b.CashBp * (s.Branch + 1));
            return Entry("town", L.T("town.next", next), L.T("town.text", b.XpBp / 100) + "\n" + here, El.Pips(s.Branch, b.Max),
                s.Level < b.MinLevel ? Locked(b.MinLevel) : U.Button(L.T("town.open"), "primary btn-small", () =>
                    U.Confirm(L.T("town.confirm", next), L.T("town.confirm_text", L.Money(cash), b.Gems), L.T("town.open"), Flow.OpenBranch, true)).Named("open_town"));
        }

        private VisualElement Entry(string icon, string title, string text, VisualElement extra, VisualElement side)
        {
            return El.Row("entry", El.Box("entry-icon", U.Icon(icon)), El.Box("grow", El.Text(title, "strong"), El.Text(text, "small muted"), extra), side);
        }

        private VisualElement Done(string text) { return El.Row("chip chip-good", U.Icon("check", "mini"), El.Text(text, "small strong")); }
        private VisualElement Locked(int level) { return El.Row("chip", U.Icon("lock", "mini"), El.Text(L.T("upgrade.level", level), "small strong")); }
    }

    public sealed class MissionsPage : Page
    {
        protected override VisualElement Build()
        {
            LedgerState s = Game.Ledger;
            VisualElement week = El.Row("week");
            int n = Game.Cfg.DailyRewards.Length;
            bool available = Game.DailyAvailable;
            bool keeps = available && MathUtil.IsNextDay(s.Daily.LastDate, Game.Today);
            int next = available ? (keeps ? s.Daily.Streak % n : 0) : (s.Daily.Streak - 1) % n;
            for (int i = 0; i < n; i++)
            {
                RewardConfig r = Game.Cfg.DailyRewards[i];
                string cls = i == next ? (available ? " day-now" : " day-done") : i < next ? " day-done" : "";
                week.Add(El.Box("day-card" + cls, El.Text(L.T("missions.day", i + 1), "tiny muted centre"), U.Picture(i == n - 1 ? "UI/Art/gem" : "UI/Art/cash", "coin-big"), El.Text(L.MoneyShort(r.Cash), "tiny strong centre"), El.Row("day-gems", U.Picture("UI/Art/gem", "coin-tiny"), El.Text(L.Number(r.Gems), "tiny strong accent"))));
            }
            Tap claim = U.Button(L.T(available ? "missions.claim_daily" : "missions.come_back"), "primary", () => Flow.Do(Game.ClaimDaily(), "reward"), "gift").Named("claim_daily").Block(!available);

            VisualElement list = El.Box("list");
            foreach (MissionConfig m in Game.Missions)
            {
                MissionConfig mission = m;
                long have = Game.MissionProgress(m);
                bool claimed = Game.MissionClaimed(m);
                VisualElement side = claimed ? El.Row("chip chip-good", U.Icon("check", "mini"))
                    : U.Button(L.T("missions.claim"), "primary btn-small", () => Flow.Do(Game.ClaimMission(mission.Id), "reward")).Named("claim_" + m.Id).Block(have < m.Target);
                list.Add(El.Row("entry",
                    El.Box("grow", El.Text(L.T("mission." + m.Id, m.Target), "strong"),
                        El.Row("wrap", U.Cash("+" + L.Money(Ledger.MissionCash(Game.Cfg, s, m)), "small-money"), U.Gems("+" + L.Number(m.Gems), "small-money")),
                        El.Row("progress", El.Bar(have / (float)m.Target, "accent-bar"), El.Text(L.T("missions.progress", have, m.Target), "tiny"))),
                    side));
            }
            bool boosted = Game.Now < s.BoostUntil;
            VisualElement boost = El.Row("entry",
                El.Box("entry-icon", U.Icon("profit")),
                El.Box("grow", El.Text(L.T("missions.boost"), "strong"), El.Text(boosted ? L.T("missions.boost_on", (s.BoostUntil - Game.Now + 59) / 60) : L.T("missions.boost_text", (Game.Cfg.Xp.BoostBp - 10000) / 100, Game.Cfg.Xp.BoostMinutes), "small muted")),
                U.Button(L.T("ads.watch"), "ad btn-small", () => Flow.Watch("xp_boost"), "ad").Named("xp_boost").Block(boosted || !Flow.CanWatch("xp_boost")));
            return U.Frame(L.T("nav.missions"), "missions", this, null,
                El.Text(L.T("missions.daily"), "section"), week, claim,
                El.Text(L.T("event.title"), "section"), Weekly(s),
                Game.Local.Orders.Count > 0 ? El.Text(L.T("orders.title"), "section") : null, Orders(),
                El.Text(L.T("missions.today"), "section"), list, U.Platform.Demo ? null : boost);
        }

        private VisualElement Weekly(LedgerState s)
        {
            EventConfig e = Game.Event;
            long have = Game.EventProgress, left = Math.Max(0, Game.EventSecondsLeft);
            string icon = e.Category != null ? "cat_" + e.Category : e.Stat == "loans" ? "up_vault" : "up_bench";
            VisualElement steps = El.Row("event-steps");
            for (int i = 0; i < e.Tiers.Length; i++)
            {
                int tier = i;
                EventTierConfig t = e.Tiers[i];
                bool claimed = Game.EventClaimed(i), ready = have >= t.Target;
                steps.Add(El.Box("event-step" + (ready ? " event-ready" : ""),
                    El.Text(L.T("event.step", Math.Min(have, t.Target), t.Target), "small strong centre"), El.Bar(have / (float)t.Target, "accent-bar event-bar"),
                    U.Cash("+" + L.MoneyShort(Ledger.LevelCash(Game.Cfg, s, t.Cash)), "small-money"), U.Gems("+" + L.Number(t.Gems), "small-money"),
                    claimed ? El.Row("chip chip-good event-done", U.Icon("check", "mini")) : U.Button(L.T("missions.claim"), "primary btn-small event-claim", () => Flow.Do(Game.ClaimEvent(tier), "reward")).Named("claim_event_" + i).Block(!ready)));
            }
            return El.Box("entry event", El.Row("", El.Box("entry-icon", U.Icon(icon)),
                El.Box("grow", El.Text(L.T("event." + e.Id), "strong"), El.Text(L.T("event." + e.Id + ".text"), "small muted")),
                El.Text(left >= 172800 ? L.T("event.ends", left / 86400) : L.T("event.ends_hours", Math.Max(1, left / 3600)), "tiny accent event-left")), steps);
        }

        private VisualElement Orders()
        {
            if (Game.Local.Orders.Count == 0) return null;
            VisualElement list = El.Box("list two");
            foreach (WantedOrder o in Game.Local.Orders)
                list.Add(El.Row("entry", U.Face(o.Customer), U.Product(o.ProductId, "thumb"),
                    El.Box("grow", El.Text(L.T("product." + o.ProductId), "strong"), El.Text(L.T("orders.text", Game.Cfg.Customer(o.Customer).Name, Game.Cfg.Orders.BonusBp / 100, o.DueDay), "small muted")),
                    Game.InStock(o.ProductId) != null ? El.Row("chip chip-good", U.Icon("check", "mini"), El.Text(L.T("orders.have"), "small strong")) : null));
            return list;
        }
    }

    public sealed class AchievementsPage : Page
    {
        private string _tab = "goals";

        protected override VisualElement Build()
        {
            LedgerState s = Game.Ledger;
            VisualElement tabs = El.Row("strip tabs", Tab("goals", L.T("achievements.goals")), Tab("collection", L.T("achievements.collection", s.Collection.Count, Game.Cfg.Products.Length)), Tab("book", L.T("achievements.book")));
            if (_tab == "book") return U.Frame(L.T("nav.achievements"), "achievements", this, tabs, El.Text(L.T("book.regulars"), "section"), El.Text(L.T("book.regulars_text"), "small muted"), Regulars(), El.Text(L.T("book.numbers"), "section"), Numbers(s));
            if (_tab == "collection") return U.Frame(L.T("nav.achievements"), "achievements", this, tabs, El.Text(L.T("collection.text"), "small muted"), Collection(s));
            long[] t = Game.Cfg.Xp.Thresholds;
            bool max = s.Level >= Game.Cfg.MaxLevel;
            VisualElement strip = El.Row("strip level-strip",
                El.Box("medal small-medal", U.Picture("UI/Art/medal_gold", "medal-back"), El.Text(L.Number(s.Level), "medal-number")),
                El.Box("grow", El.Text(L.T("rank." + Math.Min(5, 1 + (s.Level - 1) / 4)), "strong"),
                    El.Bar(max ? 1f : (s.Xp - t[s.Level - 1]) / (float)(t[s.Level] - t[s.Level - 1]), "accent-bar"),
                    El.Text(max ? L.T("upgrade.max") : L.T("achievements.xp", L.Number(s.Xp), L.Number(t[s.Level])), "tiny muted")));
            VisualElement list = El.Box("list two");
            foreach (AchievementConfig a in Game.Cfg.Achievements)
            {
                AchievementConfig goal = a;
                long have = Math.Min(a.Target, s.Stat(a.Stat));
                bool claimed = s.Achievements.Contains(a.Id), ready = have >= a.Target;
                VisualElement side = claimed ? El.Row("chip chip-good", U.Icon("check", "mini"))
                    : ready ? U.Button(L.T("missions.claim"), "primary btn-small", () => Flow.Do(Game.ClaimAchievement(goal.Id), "achievement")).Named("claim_" + a.Id)
                    : U.Gems("+" + L.Number(a.Gems), "small-money");
                list.Add(El.Row("entry",
                    El.Box("medal list-medal", U.Picture(ready ? "UI/Art/medal_gold" : "UI/Art/medal_locked", "medal-back"), U.Icon(IconFor(a.Stat), ready ? "medal-icon dark" : "medal-icon muted")),
                    El.Box("grow", El.Text(L.T("achievement." + a.Id), "strong"), El.Text(L.T("achievement." + a.Id + ".text", L.Number(a.Target)), "small muted"), claimed ? null : El.Row("progress", El.Bar(have / (float)a.Target, "accent-bar"), El.Text(L.T("missions.progress", L.Number(have), L.Number(a.Target)), "tiny"))),
                    side));
            }
            return U.Frame(L.T("nav.achievements"), "achievements", this, El.Box("", tabs, strip), list);
        }

        private Tap Tab(string id, string label)
        {
            return new Tap(() => { U.Platform.Play("ui_tap"); _tab = id; View.Q<ScrollView>().scrollOffset = UnityEngine.Vector2.zero; Refresh(); }, "tab" + (_tab == id ? " tab-on" : ""), El.Text(label, "small strong")).Named("tab_" + id);
        }

        /// <summary>Everyone who comes to the shop, and how well they know the player. Nobody is shown before the first deal.</summary>
        private VisualElement Regulars()
        {
            VisualElement list = El.Box("list two");
            var people = new List<CustomerConfig>(Game.Cfg.Customers);
            people.Sort((a, b) => Game.Relationship(a.Id) != Game.Relationship(b.Id) ? Game.Relationship(b.Id).CompareTo(Game.Relationship(a.Id)) : string.CompareOrdinal(a.Id, b.Id));
            int max = Game.Cfg.Negotiation.RelationshipMax, met = 0;
            foreach (CustomerConfig c in people)
            {
                if (!Game.Local.Relationships.TryGetValue(c.Id, out int r)) continue;
                met++;
                VisualElement likes = El.Row("likes");
                foreach (string category in c.Likes) likes.Add(U.Icon("cat_" + category, "mini accent"));
                int better = r / 10 * Game.Cfg.Negotiation.RelationshipReserveBpPer10 / 100;
                list.Add(El.Row("entry", U.Face(c.Id, "face-big"),
                    El.Box("grow", El.Row("", El.Text(c.Name, "strong grow"), likes), El.Text(L.T("personality." + c.Personality), "small muted"),
                        El.Row("progress", El.Bar(r / (float)max, "accent-bar"), El.Text(L.T("book.bond." + Math.Min(3, r * 4 / max)), "tiny")),
                        better > 0 ? El.Text(L.T("book.better", better), "tiny good") : null)));
            }
            return met > 0 ? list : El.Box("empty", U.Icon("person", "big-icon muted"), El.Text(L.T("book.nobody"), "body muted centre"));
        }

        private VisualElement Numbers(LedgerState s)
        {
            VisualElement facts = El.Box("facts");
            void Add(string id, string value) { facts.Add(El.Row("line", El.Text(L.T("book." + id), "grow muted"), El.Text(value, "strong"))); }
            Add("days", L.Number(s.Stat("days"))); Add("bought", L.Number(s.Stat("bought"))); Add("sold", L.Number(s.Stat("sold"))); Add("profit", L.Money(s.Stat("profit")));
            if (s.Stat("sold") > 0) Add("per_sale", L.Money((s.Stat("profit") - s.Stat("interest")) / s.Stat("sold")));
            Add("loans", L.Number(s.Stat("loans"))); Add("interest", L.Money(s.Stat("interest"))); Add("kept", L.Number(s.Stat("forfeited")));
            Add("checks", L.Number(s.Stat("inspections"))); Add("fakes", L.Number(s.Stat("fakes_called"))); Add("restored", L.Number(s.Stat("restored")));
            return facts;
        }

        /// <summary>Goods that were never in the shop are shown as dark shapes: something to look forward to.</summary>
        private VisualElement Collection(LedgerState s)
        {
            VisualElement grid = El.Box("grid");
            foreach (ProductConfig p in Game.Cfg.Products)
            {
                bool known = s.Collection.TryGetValue(p.Id, out int rank);
                string rarity = Ledger.RarityOrder[rank];
                grid.Add(El.Box("card" + (known ? " rarity-edge-" + rarity : " card-unknown"), U.Product(p.Id, "card-image" + (known ? "" : " unknown")),
                    El.Text(known ? L.T("product." + p.Id) : p.MinLevel > s.Level ? L.T("upgrade.level", p.MinLevel) : L.T("collection.unknown"), "small centre " + (known ? "strong" : "muted")),
                    known ? El.Text(L.T("rarity." + rarity), "tiny centre accent") : null));
            }
            return grid;
        }

        private static string IconFor(string stat)
        {
            switch (stat)
            {
                case "bought": return "offer";
                case "sold": return "deal";
                case "fakes_called": return "warning";
                case "profit": return "profit";
                case "inspections": return "tool_loupe";
                case "bought_rare": case "bought_legendary": return "gem";
                case "days": return "calendar";
                case "loans": case "interest": return "up_vault";
                case "restored": return "repair";
                case "collected": return "collection";
                case "branches": return "town";
                default: return "upgrade";
            }
        }
    }

    public sealed class StorePage : Page
    {
        protected override VisualElement Build()
        {
            LedgerState s = Game.Ledger;
            VisualElement packs = El.Box("grid store-grid");
            foreach (IapConfig p in Game.Cfg.Iap)
            {
                IapConfig pack = p;
                bool owned = p.Entitlement != null ? s.Has(p.Entitlement) : p.Once && s.Purchases.Contains(p.Id);
                if (owned && p.Entitlement == null) continue;
                VisualElement contents = El.Row("wrap centre-row", p.Cash > 0 ? U.Cash(L.Money(p.Cash), "small-money") : null, p.Gems > 0 ? U.Gems(L.Number(p.Gems), "small-money") : null);
                Tap buy = U.Button(owned ? L.T("upgrade.owned") : U.Platform.Price(p.Id) ?? L.T("store.closed"), owned ? "good" : "primary", () => Buy(pack), owned ? "check" : null).Named("buy_" + p.Id).Block(owned || !U.Platform.StoreReady);
                packs.Add(El.Box("pack" + (p.Id == "ultimate_pack" ? " pack-best" : ""),
                    p.Entitlement != null ? U.Icon("ad", "pack-image accent") : U.Picture("UI/Art/" + p.Id, "pack-image"),
                    El.Text(L.T("iap." + p.Id), "strong centre"), El.Text(L.T("iap." + p.Id + ".text"), "tiny muted centre"), contents, El.Gap(), buy));
            }
            VisualElement exchange = El.Box("list");
            foreach (GemExchangeConfig g in Game.Cfg.GemExchange)
            {
                GemExchangeConfig offer = g;
                exchange.Add(El.Row("entry", U.Picture("UI/Art/cash", "coin-big"), El.Text(L.Money(g.Cash), "strong grow"),
                    new Tap(() => Flow.Do(Game.ExchangeGems(offer.Id), "gems"), "btn btn-primary btn-small", U.Picture("UI/Art/gem", "coin"), El.Text(L.Number(g.Gems), "btn-label")).Named("exchange_" + g.Id).Block(s.Gems < g.Gems)));
            }
            RewardedAdConfig free = Game.Cfg.Ads.Rewarded["gems"];
            VisualElement ad = El.Row("entry", U.Picture("UI/Art/gem", "coin-big"), El.Box("grow", El.Text(L.T("store.free_gems", free.Gems), "strong"), El.Text(L.T("store.free_left", Math.Max(0, Game.AdsLeft("gems"))), "small muted")),
                U.Button(L.T("ads.watch"), "ad btn-small", () => Flow.Watch("gems"), "ad").Named("ad_gems").Block(!Flow.CanWatch("gems")));
            return U.Frame(L.T("nav.store"), "store", this, null,
                U.Platform.StoreReady ? null : El.Text(L.T(U.Platform.Demo ? "store.demo" : "store.offline"), "body muted centre"),
                El.Text(L.T("store.packs"), "section"), packs,
                U.Platform.Demo ? null : El.Text(L.T("store.free"), "section"), U.Platform.Demo ? null : ad,
                El.Text(L.T("store.exchange"), "section"), exchange,
                U.Platform.Demo ? null : El.Row("actions stack",
                    U.Button(L.T("store.restore"), "ghost grow", () => U.Platform.Restore(ok => U.Toast(L.T(ok ? "store.restored" : "store.restore_failed"), ok ? "toast-good" : "toast-bad")), "restore").Named("restore"),
                    U.Button(L.T("store.history"), "ghost grow", () => U.Open(new HistoryPage()), "receipt").Named("history")),
                El.Text(L.T("store.note"), "tiny muted centre"));
        }

        /// <summary>The pack is credited by the backend after it has checked the receipt; this only reports how that went.</summary>
        private void Buy(IapConfig p)
        {
            Game.Analytics.Log("iap_initiated", "product", p.Id);
            U.Platform.Buy(p.Id, outcome =>
            {
                switch (outcome)
                {
                    case BuyOutcome.Completed:
                        U.Platform.Play("gems");
                        U.RefreshAll();
                        U.Message(L.T("store.thanks"), L.T("store.credited", L.T("iap." + p.Id)));
                        break;
                    case BuyOutcome.Pending: U.Message(L.T("store.pending.title"), L.T("store.pending")); break;
                    case BuyOutcome.Failed: U.Error("purchase_failed"); break;
                }
            });
        }
    }

    public sealed class HistoryPage : Page
    {
        private List<PurchaseRecord> _rows;
        private bool _failed, _asked;

        protected override VisualElement Build()
        {
            if (!_asked) { _asked = true; Load(); }
            VisualElement list = El.Box("list");
            if (_failed) list.Add(El.Text(L.T("error.offline"), "body muted centre"));
            else if (_rows == null) list.Add(El.Text(L.T("store.loading"), "body muted centre"));
            else
            {
                foreach (PendingPurchase p in Game.Save.Purchases) list.Add(Line(p.ProductId, null, "purchase.pending"));
                foreach (PurchaseRecord r in _rows) list.Add(Line(r.ProductId, DateTimeOffset.FromUnixTimeSeconds(r.At).ToLocalTime().ToString("yyyy-MM-dd HH:mm", System.Globalization.CultureInfo.InvariantCulture), "purchase.granted"));
                if (list.childCount == 0) list.Add(El.Text(L.T("store.no_purchases"), "body muted centre"));
            }
            return U.Frame(L.T("store.history"), "receipt", this, null, list, U.Button(L.T("store.restore"), "ghost", () => U.Platform.Restore(ok => U.Toast(L.T(ok ? "store.restored" : "store.restore_failed"), ok ? "toast-good" : "toast-bad")), "restore").Named("restore"));
        }

        private VisualElement Line(string product, string when, string status)
        {
            return El.Row("entry", U.Icon("receipt", "accent"), El.Box("grow", El.Text(L.T("iap." + product), "strong"), when == null ? null : El.Text(when, "small muted")), El.Text(L.T(status), "small strong"));
        }

        private async void Load()
        {
            try { _rows = await U.Platform.PurchaseHistory(); _failed = _rows == null; }
            catch (Exception) { _failed = true; }
            if (U.Current == this) Refresh();
        }

        public override void Back() { U.Open(new StorePage()); }
    }

    public sealed class SettingsPage : Page
    {
        protected override VisualElement Build()
        {
            PlayerSettings s = U.Settings;
            VisualElement languages = El.Row("segment");
            foreach (string code in Localizer.Languages)
            {
                string c = code;
                languages.Add(new Tap(() => { U.Platform.Play("ui_tap"); s.Language = c; U.Platform.ApplySettings(); L.SetLanguage(c); }, "segment-item" + (L.Language == c ? " segment-on" : ""), El.Text(L.T("language." + c), "small strong")).Named("lang_" + c));
            }
            VisualElement quality = El.Row("segment");
            foreach (string q in new[] { "auto", "low", "high" })
            {
                string v = q;
                quality.Add(new Tap(() => { U.Platform.Play("ui_tap"); s.Quality = v; U.Platform.ApplySettings(); Refresh(); }, "segment-item" + (s.Quality == v ? " segment-on" : ""), El.Text(L.T("settings.quality." + v), "small strong")).Named("quality_" + v));
            }
            VisualElement sizes = El.Row("segment");
            foreach (int size in new[] { 100, 112, 125 })
            {
                int v = size;
                sizes.Add(new Tap(() => { U.Platform.Play("ui_tap"); s.TextSize = v; U.Platform.ApplySettings(); Refresh(); }, "segment-item" + (s.TextSize == v ? " segment-on" : ""), El.Text(L.T("settings.text_size." + v), "small strong")).Named("text_" + v));
            }
            bool demo = U.Platform.Demo;
            string cloud = !U.Platform.Online ? L.T("settings.cloud_offline", U.Platform.PendingOperations) : L.T("settings.cloud_ok");
            return U.Frame(L.T("nav.settings"), "settings", this, null,
                El.Text(L.T("settings.game"), "section"),
                El.Row("entry choice", U.Icon("globe", "accent"), El.Text(L.T("settings.language"), "strong grow"), languages),
                Toggle("music", "music", s.Music, v => s.Music = v), Toggle("sound", "sound", s.Sound, v => s.Sound = v), Toggle("vibration", "vibrate", s.Vibration, v => s.Vibration = v),
                El.Row("entry choice", U.Icon("star_line", "accent"), El.Text(L.T("settings.quality"), "strong grow"), quality),
                Toggle("frame_rate", "rotate", s.HighFrameRate, v => s.HighFrameRate = v),
                U.Platform.CanRemind ? new Tap(() => { U.Platform.Play("ui_tap"); Flow.SetReminders(!s.Reminders); }, "row entry", U.Icon("bell", "accent"), El.Box("grow", El.Text(L.T("settings.reminders"), "strong"), El.Text(L.T("settings.reminders_text"), "small muted")), El.Box("switch" + (s.Reminders ? " switch-on" : ""), El.Box("switch-knob"))).Named("toggle_reminders") : null,
                El.Text(L.T("settings.access"), "section"),
                El.Row("entry choice", U.Icon("text_size", "accent"), El.Text(L.T("settings.text_size"), "strong grow"), sizes),
                Toggle("calm", "motion", s.Calm, v => { s.Calm = v; U.ApplySettings(); }),
                El.Text(L.T("settings.account"), "section"),
                demo ? null : Link("sign_in", "shield", () => U.Open(new SignInPage())),
                demo ? null : El.Row("entry", U.Icon(U.Platform.Online ? "cloud" : "cloud_off", "accent"), El.Box("grow", El.Text(L.T("settings.cloud"), "strong"), El.Text(cloud, "small muted"))),
                demo ? null : Link("transfer", "transfer", () => U.Open(new TransferPage())),
                demo ? null : Link("history", "receipt", () => U.Open(new HistoryPage())),
                demo ? Link("restart", "trash", () => U.Confirm(L.T("settings.restart"), L.T("settings.restart_text"), L.T("settings.restart_yes"), Restart, true)) : Link("privacy", "shield", () => U.Open(new PrivacyPage(false))),
                Game.Local.TutorialDone ? null : Link("skip_tutorial", "next", () => { Flow.Tutorial.Skip(); Refresh(); }),
                U.Platform.HasStorePage ? Link("rate", "star_line", () => U.Platform.OpenStorePage(true)) : null,
                Flow.Phase == Phase.Idle ? Link("main_menu", "shop", () => { U.Close(); Flow.ShowMenu(); }) : null,
                El.Text(L.T("settings.version", U.Platform.Version, U.Platform.PlayerId ?? "-"), "tiny muted centre"));
        }

        private async void Restart() { await U.Platform.DeleteAccount(); U.Close(); }

        private VisualElement Toggle(string id, string icon, bool on, Action<bool> set)
        {
            return new Tap(() => { set(!on); U.Platform.ApplySettings(); U.Platform.Play("ui_tap"); Refresh(); }, "row entry", U.Icon(icon, "accent"), El.Text(L.T("settings." + id), "strong grow"), El.Box("switch" + (on ? " switch-on" : ""), El.Box("switch-knob"))).Named("toggle_" + id);
        }

        private Tap Link(string id, string icon, Action action)
        {
            return new Tap(() => { U.Platform.Play("ui_tap"); action(); }, "row entry", U.Icon(icon, "accent"), El.Text(L.T("settings." + id), "strong grow"), U.Icon("next", "mini muted")).Named("link_" + id);
        }
    }

    /// <summary>Moves progress to another phone with a one-time code, without passwords or an email address.</summary>
    public sealed class TransferPage : Page
    {
        private string _code, _typed = "";
        private bool _busy;

        protected override VisualElement Build()
        {
            var input = new TextField { maxLength = 16, value = _typed }.Cls("code-input").Named("code");
            input.RegisterValueChangedCallback(e => _typed = e.newValue);
            return U.Frame(L.T("settings.transfer"), "transfer", this, null,
                El.Text(L.T("transfer.old"), "section"), El.Text(L.T("transfer.old_text"), "body muted"),
                _code == null ? (VisualElement)U.Button(L.T("transfer.create"), "primary", Create, "plus").Named("create_code").Block(_busy) : El.Box("code", El.Text(_code, "price centre")),
                El.Text(L.T("transfer.new"), "section"), El.Text(L.T("transfer.new_text"), "body muted"), input,
                U.Button(L.T("transfer.use"), "ghost", Ask, "check").Named("use_code").Block(_busy));
        }

        private async void Create()
        {
            _busy = true; Refresh();
            _code = await Try(U.Platform.CreateTransferCode());
            _busy = false;
            if (_code == null) U.Error("offline");
            if (U.Current == this) Refresh();
        }

        private void Ask()
        {
            string code = _typed.Trim().ToUpperInvariant();
            if (code.Length < 6) { U.Error("bad_code"); return; }
            U.Confirm(L.T("transfer.confirm"), L.T("transfer.confirm_text"), L.T("transfer.use"), () => Redeem(code), true);
        }

        private async void Redeem(string code)
        {
            _busy = true; Refresh();
            bool ok = await Try(U.Platform.RedeemTransferCode(code));
            _busy = false;
            if (!ok) { U.Error("bad_code"); if (U.Current == this) Refresh(); return; }
            U.Close();
            U.Message(L.T("transfer.done"), L.T("transfer.done_text"));
        }

        private static async Task<T> Try<T>(Task<T> task) { try { return await task; } catch (Exception) { return default; } }
        public override void Back() { U.Open(new SettingsPage()); }
    }

    /// <summary>
    /// Ties the shop to a Google or Apple account. The sign-in itself happens in the browser; the page there shows a code that is typed in
    /// here, so that a link sent by somebody else can never open this shop.
    /// </summary>
    public sealed class SignInPage : Page
    {
        private SignInStatus _status;
        private string _provider, _typed = "";
        private bool _asked, _busy, _failed;

        protected override VisualElement Build()
        {
            if (!_asked) { _asked = true; Load(); }
            return U.Frame(L.T("settings.sign_in"), "shield", this, null, El.Text(L.T("sign_in.text"), "body muted"), _provider != null ? Code() : Providers());
        }

        private VisualElement Providers()
        {
            if (_failed) return El.Text(L.T("error.offline"), "body centre");
            if (_status == null) return El.Text(L.T("store.loading"), "body muted centre");
            VisualElement v = El.Box("sign-in");
            foreach (string name in _status.Linked)
            {
                string p = name;
                v.Add(El.Row("entry", U.Icon("check", "good"), El.Text(L.T("sign_in.linked." + p), "strong grow"),
                    U.Button(L.T("sign_in.remove"), "ghost btn-small", () => U.Confirm(L.T("sign_in.remove"), L.T("sign_in.remove_text"), L.T("sign_in.remove"), () => Remove(p), true)).Named("unlink_" + p).Block(_busy)));
            }
            foreach (string name in _status.Available)
            {
                string p = name;
                if (!_status.Linked.Contains(p)) v.Add(U.Button(L.T("sign_in.with." + p), "ghost btn-main", () => Open(p), "person").Named("sign_in_" + p).Block(_busy));
            }
            if (v.childCount == 0) v.Add(El.Text(L.T("sign_in.none"), "body centre"));
            return v;
        }

        private VisualElement Code()
        {
            var input = new TextField { maxLength = 8, value = _typed }.Cls("code-input").Named("sign_in_code");
            input.RegisterValueChangedCallback(e => _typed = e.newValue);
            return El.Box("sign-in", El.Text(L.T("sign_in.code"), "section"), El.Text(L.T("sign_in.code_text"), "body muted"), input,
                U.Button(L.T("sign_in.confirm"), "primary", () => Finish(false), "check").Named("sign_in_confirm").Block(_busy),
                U.Button(L.T("sign_in.again"), "ghost", () => Open(_provider), "globe").Named("sign_in_again").Block(_busy));
        }

        private async void Load()
        {
            SignInStatus s = null;
            try { s = await U.Platform.SignInState(); } catch (Exception) { }
            _status = s; _failed = s == null;
            if (U.Current == this) Refresh();
        }

        private async void Open(string provider)
        {
            _busy = true; Refresh();
            bool ok = false;
            try { ok = await U.Platform.StartSignIn(provider); } catch (Exception) { }
            _busy = false;
            if (ok) { _provider = provider; _typed = ""; } else U.Error("offline");
            if (U.Current == this) Refresh();
        }

        private async void Finish(bool takeOver)
        {
            string code = _typed.Trim().ToUpperInvariant();
            if (code.Length < 6) { U.Error("bad_code"); return; }
            _busy = true; Refresh();
            SignInResult r = null;
            try { r = await U.Platform.FinishSignIn(code, takeOver); } catch (Exception) { }
            _busy = false;
            if (r == null) { U.Error("bad_code"); if (U.Current == this) Refresh(); return; }
            switch (r.Status)
            {
                case "linked": _provider = null; _status = null; Load(); U.Message(L.T("sign_in.done"), L.T("sign_in.done_text")); break;
                case "found": U.Confirm(L.T("sign_in.found"), L.T("sign_in.found_text", r.Day, r.Level), L.T("sign_in.load"), () => Finish(true), true); break;
                default: U.Close(); U.Message(L.T("transfer.done"), L.T("transfer.done_text")); return;
            }
            if (U.Current == this) Refresh();
        }

        private async void Remove(string provider)
        {
            _busy = true; Refresh();
            bool ok = false;
            try { ok = await U.Platform.RemoveSignIn(provider); } catch (Exception) { }
            _busy = false; _status = null;
            if (!ok) U.Error("offline");
            Load();
            if (U.Current == this) Refresh();
        }

        public override void Back() { if (_provider != null) { _provider = null; Refresh(); } else U.Open(new SettingsPage()); }
    }

    /// <summary>First-run privacy choice and, later, the place to change it, export data or delete the account.</summary>
    public sealed class PrivacyPage : Page
    {
        private readonly bool _first;
        public PrivacyPage(bool first) { _first = first; }

        protected override VisualElement Build()
        {
            PlayerSettings s = U.Settings;
            VisualElement analytics = new Tap(() => { s.Analytics = !s.Analytics; U.Platform.Play("ui_tap"); if (!_first) Apply(); Refresh(); }, "row entry",
                U.Icon("profit", "accent"), El.Box("grow", El.Text(L.T("privacy.analytics"), "strong"), El.Text(L.T("privacy.analytics_text"), "small muted")), El.Box("switch" + (s.Analytics ? " switch-on" : ""), El.Box("switch-knob"))).Named("toggle_analytics");
            VisualElement links = El.Row("actions", U.Button(L.T("privacy.policy"), "ghost grow", () => U.Platform.OpenUrl("privacy"), "shield").Named("policy"), U.Button(L.T("privacy.terms"), "ghost grow", () => U.Platform.OpenUrl("terms"), "receipt").Named("terms"));
            if (_first)
                return El.Box("center-page", El.Box("bleed scrim"), El.Box("dialog wide",
                    U.Icon("shield", "accent big-icon"), El.Text(L.T("privacy.title"), "h1 centre"),
                    El.Scroll("day-body", El.Text(L.T("privacy.intro"), "body"), analytics, El.Text(L.T("privacy.ads_text"), "small muted"), links),
                    El.Row("actions", U.Button(L.T("privacy.accept"), "primary grow", () => { s.PrivacyAnswered = true; Apply(); U.Close(); U.Platform.StartServices(); }, "check").Named("accept_privacy"))));
            return U.Frame(L.T("settings.privacy"), "shield", this, null,
                El.Text(L.T("privacy.intro"), "body muted"), analytics,
                U.Platform.AdPrivacyOptionsRequired ? U.Button(L.T("privacy.ad_choices"), "ghost", U.Platform.ShowAdPrivacyOptions, "ad").Named("ad_choices") : null,
                links,
                El.Text(L.T("privacy.data"), "section"),
                U.Button(L.T("privacy.export"), "ghost", Export, "transfer").Named("export"),
                U.Button(L.T("privacy.delete"), "danger", () => U.Confirm(L.T("privacy.delete"), L.T("privacy.delete_text"), L.T("privacy.delete_yes"), Delete, true), "trash").Named("delete_account"));
        }

        private void Apply()
        {
            Game.Analytics.Enabled = U.Settings.Analytics;
            if (!U.Settings.Analytics) Game.Analytics.Clear();
            U.Platform.ApplySettings();
        }

        private async void Export()
        {
            bool ok;
            try { ok = await U.Platform.ExportData(); } catch (Exception) { ok = false; }
            if (ok) U.Toast(L.T("privacy.exported"), "toast-good"); else U.Error("offline");
        }

        private async void Delete()
        {
            bool ok;
            try { ok = await U.Platform.DeleteAccount(); } catch (Exception) { ok = false; }
            if (!ok) { U.Error("offline"); return; }
            U.Close();
            U.Message(L.T("privacy.deleted"), L.T("privacy.deleted_text"));
        }

        public override void Back() { if (!_first) U.Open(new SettingsPage()); }
    }
}
