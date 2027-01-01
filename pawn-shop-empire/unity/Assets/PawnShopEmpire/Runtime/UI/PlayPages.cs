using System;
using System.Collections.Generic;
using PawnShopEmpire.Core;
using UnityEngine;
using UnityEngine.UIElements;

namespace PawnShopEmpire.UI
{
    public sealed class MenuPage : Page
    {
        protected override VisualElement Build()
        {
            VisualElement v = El.Box("menu",
                El.Box("menu-title", U.Picture("UI/Art/emblem", "emblem"), El.Text("PAWN SHOP", "logo"), El.Text("EMPIRE", "logo logo-sub")),
                El.Box("menu-actions",
                    U.Button(Game.Ledger.Stat("encounters") > 0 ? L.T("menu.continue", Game.Ledger.Day) : L.T("menu.play"), "primary btn-main", Flow.EnterShop, "shop").Named("play"),
                    El.Row("menu-row",
                        U.Button(L.T("nav.settings"), "ghost grow", () => U.Open(new SettingsPage()), "settings").Named("menu_settings"),
                        U.Button(L.T("nav.store"), "ghost grow", () => U.Open(new StorePage()), "store").Named("menu_store")),
                    U.Platform.Demo ? El.Text(L.T("menu.demo"), "tiny muted centre demo-note") : null));
            v.pickingMode = PickingMode.Ignore;
            foreach (VisualElement c in v.Children()) c.pickingMode = PickingMode.Ignore;
            return v;
        }

        public override void Back() { }
    }

    /// <summary>The haggling sheet: at the bottom in portrait, on the right in landscape, with the customer in view.</summary>
    public sealed class NegotiationPage : Page
    {
        private float _position = -1f;
        private bool _arguing;
        private TextElement _offerText, _offerLabel, _back, _chance;
        private string _offerKey;

        protected override VisualElement Build()
        {
            Encounter e = Flow.Customer;
            Negotiation n = e.Negotiation;
            CustomerConfig who = Game.Cfg.Customer(e.CustomerId);
            bool buying = e.PlayerPays, returns = e.Kind == EncounterKind.CustomerReturns, loan = e.Kind == EncounterKind.CustomerPawns;
            if (_position < 0f) _position = loan ? 0.8f : buying ? 0.62f : 0.35f;

            VisualElement bubble = El.Box("bubble", El.Text(Flow.Line, "speech"));
            bubble.name = "speech";
            bubble.pickingMode = PickingMode.Ignore;

            Game.Estimate(e.Uid, out long low, out long high);
            VisualElement person = El.Row("person",
                El.Box("grow", El.Text(who.Name, "h3"), El.Text(L.T("personality." + who.Personality), "small muted")),
                returns ? null : El.Box("meters",
                    El.Row("meter", U.Icon("mood", "mini"), El.Bar(n.Mood / 100f, n.Mood >= 55 ? "good" : n.Mood >= 30 ? "warn" : "bad")),
                    El.Row("meter", U.Icon("patience", "mini"), El.Pips(n.Patience, Math.Max(n.MaxPatience, n.Patience)))));

            VisualElement item = El.Row("item-card",
                U.Product(e.Item.ProductId, "thumb"),
                El.Box("grow", El.Text(L.T("product." + e.Item.ProductId), "strong"),
                    El.Row("wrap", U.Rarity(e.Item.Rarity), El.Text(L.T("item.condition", e.Item.Condition), "small muted")),
                    El.Text(L.T("item.estimate", L.Money(low), L.Money(high)), "small accent")),
                returns ? null : U.Button(L.T("deal.inspect"), "ghost btn-small", () => Flow.Inspect(e.Uid), "tool_loupe").Named("inspect"));

            if (returns) return El.Box("negotiation", bubble, El.Box("sheet-body", person, item, Return(e, n)));
            return El.Box("negotiation" + (loan ? " lending" : ""), bubble, El.Box("sheet-body", person, item, _arguing ? Defects() : Price(e, n, buying), Tactics(e, n, buying)));
        }

        /// <summary>Somebody has come for their pledge. There is nothing to haggle about, only a decision.</summary>
        private VisualElement Return(Encounter e, Negotiation n)
        {
            Loan loan = Game.Ledger.Loans[e.Uid];
            return El.Box("price-area",
                El.Row("price-row",
                    El.Box("grow", El.Text(L.T(e.WantsTime ? "return.interest" : "return.pays"), "small muted"), El.Text(L.Money(n.CustomerPrice), "price").Named("their_price")),
                    El.Text(L.T("return.sum", L.Money(loan.Principal), L.Money(loan.Fee)), "small muted")),
                e.WantsTime ? U.Button(L.T("return.extend", L.Money(n.CustomerPrice), Game.Cfg.Loans.TermDays), "good btn-main", Flow.Accept, "calendar").Named("accept")
                    : U.Button(L.T("return.hand_over", L.Money(n.CustomerPrice)), "good btn-main", Flow.Accept, "deal").Named("accept"),
                e.WantsTime ? U.Button(L.T("return.keep"), "ghost", Flow.Decline, "up_vault").Named("keep_pledge") : null);
        }

        private long Amount(Negotiation n, bool buying)
        {
            long ask = n.CustomerPrice;
            double v = buying ? ask * (0.15 + 0.85 * _position) : ask * (1.0 + _position);
            return Math.Max(1, MathUtil.NicePrice((long)Math.Round(v)));
        }

        private VisualElement Price(Encounter e, Negotiation n, bool buying)
        {
            bool final = n.State == NegotiationState.FinalOffer, loan = e.Kind == EncounterKind.CustomerPawns;
            long offer = Amount(n, buying);
            _offerText = El.Text(L.Money(offer), "price");
            var slider = new PriceSlider(_position);
            slider.Changed += v => { _position = v; Show(e, n, buying); };
            _offerKey = loan ? "loan.offer" : buying ? "deal.offer" : "deal.ask";
            Tap send = U.Button(L.T(_offerKey, L.Money(offer)), "primary grow", () => Flow.Offer(Amount(n, buying)), "offer").Named("offer").Block(final);
            _offerLabel = send.Q<TextElement>(null, "btn-label");
            bool poor = buying && n.CustomerPrice > Game.Ledger.Cash;
            return El.Box("price-area",
                El.Row("price-row",
                    El.Box("grow", El.Text(L.T(loan ? "loan.they_want" : buying ? "deal.they_want" : "deal.they_offer"), "small muted"), El.Text(L.Money(n.CustomerPrice), "price-theirs").Named("their_price")),
                    El.Box("right", El.Text(L.T(loan ? "loan.yours" : buying ? "deal.your_offer" : "deal.your_price"), "small muted"), _offerText)),
                El.Row("slider-row",
                    U.IconButton("minus", () => { slider.Set(_position - 0.04f); _position = slider.Value; Show(e, n, buying); }, "step"),
                    slider,
                    U.IconButton("plus", () => { slider.Set(_position + 0.04f); _position = slider.Value; Show(e, n, buying); }, "step")),
                loan ? Terms(e, final) : null,
                El.Row("actions",
                    send,
                    U.Button(L.T(loan ? "loan.accept" : "deal.accept", L.Money(n.CustomerPrice)), final ? "primary grow" : "good grow", Flow.Accept, "deal").Named("accept").Block(poor)));
        }

        private void Show(Encounter e, Negotiation n, bool buying)
        {
            string money = L.Money(Amount(n, buying));
            _offerText.text = money;
            _offerLabel.text = L.T(_offerKey, money);
            if (e.Kind == EncounterKind.CustomerPawns) ShowTerms(e);
        }

        /// <summary>Interest to choose from, what comes back and how likely that is.</summary>
        private VisualElement Terms(Encounter e, bool final)
        {
            VisualElement rates = El.Row("segment");
            foreach (LoanRateConfig r in Game.Cfg.Loans.Rates)
            {
                int bp = r.Bp;
                rates.Add(new Tap(() => { U.Platform.Play("ui_tap"); Flow.SetRate(bp); }, "segment-item rate" + (e.RateBp == bp ? " segment-on" : ""), El.Text(L.T("inspect.percent", bp / 100), "small strong")).Named("rate_" + bp).Block(final && e.RateBp != bp));
            }
            _back = El.Text("", "small strong");
            _chance = El.Text("", "tiny");
            VisualElement row = El.Row("terms", rates, El.Box("grow terms-text", _back, _chance));
            ShowTerms(e);
            return row;
        }

        private void ShowTerms(Encounter e)
        {
            long principal = Amount(e.Negotiation, true), chance = Game.ExpectedReturn(principal);
            string word = chance >= 7000 ? "high" : chance >= 4500 ? "medium" : "low";
            _back.text = L.T("loan.back", L.Money(principal + Math.Max(1, MathUtil.MulBp(principal, e.RateBp))), Game.Ledger.Day + Game.Cfg.Loans.TermDays);
            _chance.text = L.T("loan.chance." + word);
            foreach (string c in new[] { "good", "warn", "bad" }) _chance.EnableInClassList(c, c == (word == "high" ? "good" : word == "medium" ? "warn" : "bad"));
        }

        private VisualElement Defects()
        {
            VisualElement list = El.Box("price-area", El.Text(L.T("deal.which_defect"), "small muted"));
            foreach (string d in Game.ArguableDefects())
            {
                string id = d;
                list.Add(U.Button(L.T("defect." + id), "ghost", () => { _arguing = false; Flow.Argue(id); }, "warning").Named("defect_" + id));
            }
            list.Add(U.Button(L.T("ui.back"), "ghost", () => { _arguing = false; Refresh(); }));
            return list;
        }

        private VisualElement Tactics(Encounter e, Negotiation n, bool buying)
        {
            VisualElement row = El.Row("tactics",
                Tactic("smalltalk", "chat", Flow.SmallTalk, n.CanSmallTalk),
                Tactic("bluff", "bluff", Flow.Bluff, n.CanBluff),
                buying ? Tactic("defect", "warning", () => { _arguing = true; Refresh(); }, Game.ArguableDefects().Count > 0) : Tactic("praise", "praise", Flow.Praise, n.CanPraise),
                buying ? Tactic("fake", "shield", AskFake, true) : null,
                Tactic("decline", "decline", Flow.Decline, true));
            return row;
        }

        private void AskFake() { U.Confirm(L.T("deal.fake.title"), L.T("deal.fake.body"), L.T("deal.fake.yes"), Flow.CallFake, true); }

        private VisualElement Tactic(string id, string icon, Action action, bool on)
        {
            return new Tap(() => { U.Platform.Play("ui_tap"); action(); }, "tactic", U.Icon(icon), El.Text(L.T("tactic." + id), "tiny")).Named("tactic_" + id).Block(!on);
        }

        public override void Back()
        {
            if (Flow.Customer.Kind == EncounterKind.CustomerReturns) return; // the two buttons are the decision
            U.Confirm(L.T("deal.leave.title"), L.T("deal.leave.body"), L.T("tactic.decline"), Flow.Decline);
        }
    }

    /// <summary>Turn the item in the hand, tap a spot to examine it, read the clues, or pay an expert.</summary>
    public sealed class InspectionPage : Page
    {
        private readonly string _uid;
        private readonly Dictionary<string, VisualElement> _spots = new Dictionary<string, VisualElement>();
        private VisualElement _pins;
        private bool _shown;

        public InspectionPage(string uid) { _uid = uid; }

        protected override VisualElement Build()
        {
            OwnedItem item = Game.Item(_uid);
            if (!_shown)
            {
                _shown = true;
                U.World.BeginInspection(item);
                U.OnDrag = U.World.OrbitInspection;
                U.OnPinch = U.World.ZoomInspection;
            }
            ProductConfig p = Game.Cfg.Product(item.ProductId);
            ItemKnowledge k = Game.Knowledge(_uid);
            bool open = Game.Current != null && Game.Current.Uid == _uid;
            Game.Estimate(_uid, out long low, out long high);

            _spots.Clear();
            _pins = new VisualElement { pickingMode = PickingMode.Ignore, name = "pins" }.Cls("layer");
            foreach (string check in p.Checks)
            {
                string id = check;
                bool done = k.HasChecked(id);
                Tap pin = new Tap(() => Check(id), "spot" + (done ? " spot-done" : ""), U.Icon(done ? "check" : "tool_" + Game.Cfg.Checks[id].Tool)).Named("spot_" + id);
                _spots[id] = pin;
                _pins.Add(pin);
            }

            VisualElement list = El.Box("checks").Named("checks");
            foreach (string check in p.Checks) list.Add(CheckRow(check, k));

            VisualElement top = El.Row("header header-clear",
                new Tap(() => { U.Platform.Play("ui_back"); Back(); }, "icon-btn", U.Icon("back")).Named("back"),
                El.Box("grow", El.Text(L.T("product." + p.Id), "h2"), El.Text(L.T("category." + p.Category), "small muted")),
                U.Rarity(item.Rarity));
            top.pickingMode = PickingMode.Ignore;

            int free = open ? Math.Max(0, Game.Current.FreeInspections - Game.Current.Inspections) : 0;
            VisualElement body = El.Box("sheet-body inspect-body",
                El.Row("price-row",
                    El.Box("grow", El.Text(L.T(k.Appraised ? "inspect.appraised" : "inspect.estimate"), "small muted"), El.Text(L.T("inspect.range", L.Money(low), L.Money(high)), "price-theirs").Named("estimate")),
                    El.Box("right", El.Text(L.T("inspect.condition"), "small muted"), El.Text(L.T("inspect.percent", item.Condition), "strong"))),
                open ? El.Text(free > 0 ? L.T("inspect.free_left", free) : L.T("inspect.costs_patience"), "small muted") : null,
                El.Scroll("inspect-list", list),
                Expert(k));
            VisualElement v = El.Box("inspection", _pins, top, body);
            v.pickingMode = PickingMode.Ignore;
            return v;
        }

        private VisualElement CheckRow(string check, ItemKnowledge k)
        {
            Clue clue = k.Clues.Find(c => c.Check == check);
            string tool = Game.Cfg.Checks[check].Tool;
            if (clue != null)
            {
                string kind = clue.Kind == ClueKind.Suspicious || clue.Kind == ClueKind.Defect ? "bad" : "good";
                string text = clue.Kind == ClueKind.Defect ? L.T("defect." + clue.Defect) : L.T("clue." + clue.Kind.ToString().ToLowerInvariant());
                return El.Row("check-row check-" + kind, U.Icon(kind == "bad" ? "warning" : "check", kind), El.Text(L.T("check." + check), "grow"), El.Text(text, "small strong " + kind));
            }
            string blocked = Game.CheckBlocked(_uid, check);
            bool missing = blocked == "tool_missing";
            VisualElement side = missing ? El.Text(L.T("inspect.needs", L.T("tool." + tool)), "small muted") : El.Text(L.T("inspect.check"), "small strong accent");
            return new Tap(() => Check(check), "row check-row", U.Icon(missing ? "lock" : "tool_" + tool, missing ? "muted" : "accent"), El.Text(L.T("check." + check), "grow"), side).Named("check_" + check).Block(blocked != null && !missing);
        }

        private void Check(string check)
        {
            string blocked = Game.CheckBlocked(_uid, check);
            if (blocked == "tool_missing")
            {
                U.Platform.Play("ui_error");
                U.Toast(L.T("inspect.buy_tool", L.T("tool." + Game.Cfg.Checks[check].Tool)), "toast-bad");
                return;
            }
            if (blocked != null) { U.Error(blocked); return; }
            Clue clue = Game.Inspect(_uid, check);
            U.World.FocusHotspot(check);
            bool bad = clue.Kind == ClueKind.Defect || clue.Kind == ClueKind.Suspicious;
            U.Platform.Play("inspect");
            U.Platform.After(0.35f, () => U.Platform.Play(bad ? "check_bad" : "check_good"));
            if (bad || clue.Kind == ClueKind.Genuine) U.Toast(clue.Kind == ClueKind.Defect ? L.T("inspect.found", L.T("defect." + clue.Defect)) : L.T("inspect.result." + clue.Kind.ToString().ToLowerInvariant()), bad ? "toast-bad" : "toast-good");
            U.Platform.Save();
            Refresh();
            Flow.Tutorial.Update();
        }

        private VisualElement Expert(ItemKnowledge k)
        {
            if (k.Appraised) return El.Row("actions", El.Row("chip chip-good", U.Icon("authentic", "mini"), El.Text(L.T(k.KnownFake ? "inspect.expert_fake" : "inspect.expert_real"), "small strong")));
            bool free = Game.Local.FreeInspections > 0;
            string label = free ? L.T("inspect.expert_free") : L.T("inspect.expert", Game.Cfg.Inspection.ExpertGemCost);
            Tap pay = U.Button(label, "good grow", () =>
            {
                string error = Game.Appraise(_uid);
                if (Flow.Do(error, "achievement")) U.Toast(L.T(Game.Knowledge(_uid).KnownFake ? "inspect.expert_fake" : "inspect.expert_real"), Game.Knowledge(_uid).KnownFake ? "toast-bad" : "toast-good");
            }, "authentic").Named("appraise");
            Tap ad = !free && Flow.CanWatch("free_inspection") ? U.Button(L.T("inspect.expert_ad"), "ad grow", () => Flow.Watch("free_inspection"), "ad").Named("free_inspection") : null;
            return El.Row("actions", pay, ad);
        }

        /// <summary>Keeps the pins glued to the turning model.</summary>
        public override void Tick()
        {
            foreach (KeyValuePair<string, VisualElement> s in _spots)
            {
                bool on = U.World.Hotspot(s.Key, out Vector2 at);
                s.Value.style.display = on ? DisplayStyle.Flex : DisplayStyle.None;
                if (!on) continue;
                s.Value.style.left = new Length(at.x * 100f, LengthUnit.Percent);
                s.Value.style.top = new Length(at.y * 100f, LengthUnit.Percent);
            }
        }

        public override void Back() { Flow.InspectionClosed(_uid); }
    }

    public sealed class DayPage : Page
    {
        private readonly DaySummary _d;
        public DayPage(DaySummary d) { _d = d; }

        protected override VisualElement Build()
        {
            return El.Box("center-page", El.Box("bleed scrim"),
                El.Box("dialog wide",
                    U.Icon("night", "accent big-icon"),
                    El.Text(L.T("day.title", _d.Day), "h1 centre"),
                    El.Scroll("day-body", El.Box("day-columns", El.Box("day-column",
                        Line("day.deals", L.Number(_d.Deals), ""),
                        Line("day.walkouts", L.Number(_d.Walkouts), ""),
                        Line("day.profit", Signed(_d.Profit), _d.Profit >= 0 ? "good" : "bad"),
                        Line("day.rent", Signed(-_d.Rent), "bad"),
                        Line("day.change", Signed(_d.CashChange), _d.CashChange >= 0 ? "good" : "bad"),
                        _d.Bailout ? El.Text(L.T("day.bailout"), "small muted centre") : null), El.Box("rule"), El.Box("day-column",
                        El.Text(L.T("day.trends"), "small muted"),
                        Trends())),
                        News()),
                    El.Row("actions", U.Button(L.T("day.next"), "primary grow", Flow.StartNextDay, "day").Named("next_day"))));
        }

        private string Signed(long v) { return (v > 0 ? "+" : v < 0 ? "-" : "") + L.Money(Math.Abs(v)); }
        private VisualElement Line(string key, string value, string cls) { return El.Row("line", El.Text(L.T(key), "grow"), El.Text(value, "strong " + cls)); }

        /// <summary>What the night has changed: pledges nobody came for, who is due tomorrow, and a new order.</summary>
        private VisualElement News()
        {
            VisualElement news = El.Box("news");
            if (_d.Kept.Count > 0)
            {
                VisualElement row = El.Row("wrap");
                foreach (string p in _d.Kept) row.Add(U.Product(p, "thumb"));
                news.With(El.Box("entry", El.Text(L.T("day.kept"), "small muted"), row));
            }
            if (Game.Local.Returns.Count > 0) news.Add(El.Row("entry", U.Icon("up_vault", "accent"), El.Text(L.T("day.returns", Game.Local.Returns.Count), "small grow")));
            if (_d.NewOrder != null) news.Add(El.Row("entry", U.Product(_d.NewOrder.ProductId, "thumb"), El.Text(L.T("day.order", Game.Cfg.Customer(_d.NewOrder.Customer).Name, L.T("product." + _d.NewOrder.ProductId)), "small grow")));
            return news.childCount > 0 ? news : null;
        }

        private VisualElement Trends()
        {
            VisualElement row = El.Row("trends");
            foreach (string c in Game.Cfg.Categories)
            {
                int bp = Game.Trend(c) - 10000;
                string dir = bp > 300 ? "up" : bp < -300 ? "down" : "flat";
                row.Add(El.Box("trend", U.Icon("cat_" + c), U.Icon("arrow_" + dir, "mini " + (dir == "up" ? "good" : dir == "down" ? "bad" : "muted")), El.Text((bp >= 100 ? "+" : bp <= -100 ? "-" : "") + L.T("inspect.percent", Math.Abs(bp) / 100), "tiny")));
            }
            return row;
        }

        public override void Back() { Flow.StartNextDay(); }
    }

    public static class Popups
    {
        public static void Deal(Ui u, DealResult r)
        {
            Localizer l = u.Loc;
            GameFlow flow = u.Flow;
            GameSession g = flow.Game;
            Encounter e = r.Encounter;
            string name = l.T("product." + e.Item.ProductId);
            u.Dialog(close =>
            {
                VisualElement v = El.Box("result", u.Product(e.Item.ProductId, "result-image"));
                bool bought = r.Result == "deal" && e.Kind == EncounterKind.CustomerSells;
                bool sold = r.Result == "deal" && e.Kind == EncounterKind.CustomerBuys, lent = r.Result == "deal" && e.Kind == EncounterKind.CustomerPawns;
                bool back = r.Result == "deal" && e.Kind == EncounterKind.CustomerReturns, kept = r.Result == "kept";
                string what = bought ? "bought" : sold ? "sold" : lent ? "lent" : back ? (e.WantsTime ? "extended" : "repaid") : r.Result;
                v.With(El.Text(l.T("result." + what + ".title"), "h1 centre"));
                if (bought)
                {
                    g.Estimate(e.Uid, out long low, out long high);
                    v.With(El.Text(l.T("result.bought.body", name, l.Money(r.Price)), "body centre"), El.Text(l.T("item.estimate", l.Money(low), l.Money(high)), "small accent centre"));
                }
                else if (sold)
                    v.With(El.Text(l.T("result.sold.body", name, l.Money(r.Price)), "body centre"), El.Text(l.T(r.Profit >= 0 ? "result.profit" : "result.loss", l.Money(Math.Abs(r.Profit))), "price centre " + (r.Profit >= 0 ? "good" : "bad")));
                else if (lent && g.Ledger.Loans.TryGetValue(e.Uid, out Loan given))
                    v.With(El.Text(l.T("result.lent.body", name, l.Money(given.Principal + given.Fee), given.DueDay), "body centre"));
                else if (back)
                    v.With(El.Text(l.T("result." + what + ".body", name, g.Ledger.Loans.TryGetValue(e.Uid, out Loan longer) ? longer.DueDay : g.Ledger.Day), "body centre"), El.Text(l.T("result.interest", l.Money(r.Profit)), "price centre good"));
                else v.With(El.Text(l.T("result." + what + ".body", name), "body centre"));
                VisualElement gains = El.Row("gains");
                if (r.Xp > 0) gains.Add(El.Row("chip", u.Icon("arrow_up", "mini accent"), El.Text(l.T("result.xp", r.Xp), "small strong")));
                if (r.Reputation != 0) gains.Add(El.Row("chip", u.Icon("star", "mini accent"), El.Text((r.Reputation > 0 ? "+" : "-") + l.Number(Math.Abs(r.Reputation)), "small strong " + (r.Reputation > 0 ? "good" : "bad"))));
                v.Add(gains);
                VisualElement actions = El.Row("actions");
                if (bought || kept)
                {
                    actions.Add(u.Button(l.T("result.keep"), "ghost grow", close).Named("keep"));
                    if (g.Ledger.Items.ContainsKey(e.Uid) && g.Local.Displayed.Count < g.DisplayCapacity && flow.CanDisplay(e.Uid))
                        actions.Add(u.Button(l.T("result.display"), "primary grow", () => { close(); flow.Do(g.Display(e.Uid), "item_place"); }, "cabinet").Named("display_now"));
                }
                else
                {
                    if (sold && flow.CanWatch("double_sale"))
                    {
                        long bonus = Math.Min(g.Cfg.Ads.Rewarded["double_sale"].MaxBonus, g.Ledger.LastSale.Profit);
                        actions.Add(u.Button(l.T("result.double", l.Money(bonus)), "ad grow", () => flow.Watch("double_sale", close), "ad").Named("double_sale"));
                    }
                    actions.Add(u.Button(l.T("ui.continue"), "primary grow", close).Named("continue"));
                }
                v.Add(actions);
                return v;
            });
        }

        public static void LevelUp(Ui u, int level)
        {
            Localizer l = u.Loc;
            GameConfig c = u.Flow.Game.Cfg;
            u.Dialog(close =>
            {
                u.Platform.Play("level_up");
                u.Platform.Buzz();
                long gems = c.LevelRewards.Gems, cash = 0;
                if (c.LevelRewards.Milestones.TryGetValue(level.ToString(System.Globalization.CultureInfo.InvariantCulture), out RewardConfig m)) { gems += m.Gems; cash = m.Cash; }
                VisualElement v = El.Box("result", El.Box("medal", u.Picture("UI/Art/medal_gold", "medal-back"), El.Text(l.Number(level), "medal-number")), El.Text(l.T("level.title", level), "h1 centre"));
                VisualElement gains = El.Row("gains", u.Gems("+" + l.Number(gems), "chip"), cash > 0 ? u.Cash("+" + l.Money(cash), "chip") : null);
                v.Add(gains);
                VisualElement unlocked = El.Row("unlocks");
                foreach (ProductConfig p in c.Products) if (p.MinLevel == level && unlocked.childCount < 4) unlocked.Add(El.Box("unlock", u.Product(p.Id, "thumb"), El.Text(l.T("product." + p.Id), "tiny centre")));
                if (unlocked.childCount > 0) v.With(El.Text(l.T("level.unlocked"), "small muted centre"), unlocked);
                v.Add(El.Row("actions", u.Button(l.T("ui.continue"), "primary grow", close).Named("continue")));
                return v;
            });
        }
    }
}
