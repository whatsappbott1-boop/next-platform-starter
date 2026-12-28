using System;
using System.Collections.Generic;
using PawnShopEmpire.Core;
using UnityEngine;

namespace PawnShopEmpire.UI
{
    public enum Phase { Menu, Idle, Arriving, Talking, DayEnd }

    /// <summary>
    /// Turns taps into game operations and game results into camera moves, animation and pages. It holds no numbers of its own:
    /// everything shown is read back from <see cref="GameSession"/>.
    /// </summary>
    public sealed class GameFlow
    {
        private static readonly string[] Tour = { "counter", "display_left", "display_right", "bench", "office", "storage", "overview" };

        private readonly Ui _ui;
        private int _camera;
        private bool _counterFree = true;
        private long _xpBefore, _repBefore;
        private int _levelShown;

        public GameSession Game { get; private set; }
        public Phase Phase { get; private set; } = Phase.Menu;
        public Tutorial Tutorial { get; }
        public Encounter Customer { get; private set; }
        /// <summary>What the customer said last.</summary>
        public string Line { get; private set; }

        public GameFlow(Ui ui, GameSession game)
        {
            _ui = ui;
            ui.Flow = this;
            Tutorial = new Tutorial(ui, this);
            Bind(game);
        }

        /// <summary>Also used after a cloud restore, when the whole session is replaced.</summary>
        public void Bind(GameSession game)
        {
            Game = game;
            _levelShown = game.Ledger.Level;
        }

        public void Start()
        {
            _ui.Start();
            _ui.World.Refresh();
            ShowMenu();
            if (!_ui.Settings.PrivacyAnswered) _ui.Open(new PrivacyPage(true));
            else _ui.Platform.StartServices();
        }

        public void ShowMenu()
        {
            if (Phase == Phase.Arriving || Phase == Phase.Talking) return;
            Phase = Phase.Menu;
            _ui.World.ShowStreet();
            _ui.Platform.Music("music_menu");
            _ui.OpenSheet(new MenuPage());
        }

        public void EnterShop()
        {
            Phase = Phase.Idle;
            _ui.CloseSheet();
            LookAt("counter");
            _ui.Platform.Music("music_shop");
            _ui.Hud.Refresh();
            Tutorial.Begin();
        }

        // ---------------------------------------------------------------- camera

        public string CameraId { get { return Tour[_camera]; } }

        public void LookAt(string id)
        {
            int i = Array.IndexOf(Tour, id);
            if (i >= 0) _camera = i;
            _ui.World.SetCamera(id);
            _ui.Hud?.Refresh();
        }

        public void NextCamera(int step) { LookAt(Tour[(_camera + step + Tour.Length) % Tour.Length]); }

        public void WorldTapped(Vector2 at)
        {
            if (_ui.Current != null || _ui.DialogOpen) return;
            if (Phase == Phase.Menu) { EnterShop(); return; }
            string hit = _ui.World.Pick(at);
            if (hit == null) return;
            if (hit.StartsWith("item:", StringComparison.Ordinal) && Phase == Phase.Idle && Game.Ledger.Items.ContainsKey(hit.Substring(5)))
            {
                _ui.Platform.Play("item_pick");
                _ui.Open(new ItemPage(hit.Substring(5)));
            }
            else if (hit.StartsWith("item:", StringComparison.Ordinal) && Phase == Phase.Talking) Inspect(Customer.Uid);
            else if (hit == "customer" && Phase == Phase.Talking && Customer.Negotiation.CanSmallTalk) SmallTalk();
            else if (Phase == Phase.Idle)
            {
                if (hit == "storage") _ui.Open(new StockPage());
                else if (hit == "bench" || hit == "office") _ui.Open(new UpgradePage());
            }
        }

        // ---------------------------------------------------------------- customers

        public bool CanCallCustomer { get { return Phase == Phase.Idle && _counterFree && Game.Local.CustomersLeft > 0; } }
        public bool CanEndDay { get { return Phase == Phase.Idle && _counterFree && Game.Ledger.EncountersThisDay >= Ledger.MinEncountersPerDay; } }

        public void NextCustomer()
        {
            if (!CanCallCustomer) return;
            if (Game.StorageFull && Game.Local.Displayed.Count == 0) { _ui.Error("storage_full"); _ui.Open(new StockPage()); return; }
            LookAt("counter");
            _xpBefore = Game.Ledger.Xp; _repBefore = Game.Ledger.Reputation;
            Encounter e = Game.NextCustomer();
            if (e == null) return;
            Phase = Phase.Arriving;
            Customer = e;
            _counterFree = false;
            _ui.Hud.Refresh();
            Tutorial.Update();
            _ui.World.Enter(e, () =>
            {
                if (Customer != e || e.Finished) return;
                Phase = Phase.Talking;
                Line = Dialogue.Greeting(_ui.Loc, Game, e);
                _ui.Platform.Play(Voice(e, "hello"));
                _ui.World.SetCamera("negotiation");
                _ui.OpenSheet(new NegotiationPage());
            });
        }

        private string Voice(Encounter e, string mood) { return "voice_" + (Game.Cfg.Customer(e.CustomerId).Gender == "f" ? "f_" : "m_") + mood; }

        public void Offer(long price) { Act(() => Game.Offer(price)); }
        public void Accept() { Act(Game.AcceptPrice); }
        public void Argue(string defect) { Act(() => Game.ArgueDefect(defect)); }
        public void SmallTalk() { Act(Game.SmallTalk); }
        public void Bluff() { Act(Game.Bluff); }
        public void Praise() { Act(Game.Praise); }

        private void Act(Func<Reply> action)
        {
            if (Phase != Phase.Talking || Customer.Finished) return;
            Reply r;
            try { r = action(); }
            catch (InvalidOperationException ex) { _ui.Error(ex.Message); return; }
            if (Customer.Finished) { Finish(r); return; }
            Line = Dialogue.Say(_ui.Loc, Game, Customer, r);
            bool good = r.Kind == ReplyKind.DefectAccepted || r.Kind == ReplyKind.SmallTalk || r.Kind == ReplyKind.BluffWorked || r.Kind == ReplyKind.QualityAccepted;
            _ui.Platform.Play(Voice(Customer, good ? "yes" : r.Kind == ReplyKind.Counter ? "think" : "no"));
            _ui.World.React(Customer, r);
            _ui.Sheet?.Refresh();
            Tutorial.Update();
        }

        public void Decline()
        {
            if (Phase != Phase.Talking || Customer.Finished) return;
            Game.Decline();
            Finish(default);
        }

        public void CallFake()
        {
            if (Phase != Phase.Talking || Customer.Finished) return;
            Game.CallFake();
            Finish(default);
        }

        public void Inspect(string uid)
        {
            _ui.Platform.Play("item_pick");
            _ui.Close();
            if (Phase == Phase.Talking) _ui.World.Think(Customer);
            _ui.OpenSheet(new InspectionPage(uid));
        }

        /// <summary>Back from the inspection view to wherever it was opened.</summary>
        public void InspectionClosed(string uid)
        {
            _ui.World.EndInspection();
            if (Phase == Phase.Talking)
            {
                _ui.World.SetCamera("negotiation");
                _ui.OpenSheet(new NegotiationPage());
                return;
            }
            _ui.CloseSheet();
            LookAt(CameraId);
            if (Game.Ledger.Items.ContainsKey(uid)) _ui.Open(new ItemPage(uid));
        }

        private void Finish(Reply last)
        {
            Encounter e = Customer;
            var result = new DealResult
            {
                Encounter = e, Result = e.Result, Price = e.Negotiation.AgreedPrice, Xp = Game.Ledger.Xp - _xpBefore, Reputation = Game.Ledger.Reputation - _repBefore,
            };
            if (e.Result == "deal" && e.Kind == EncounterKind.CustomerBuys) result.Profit = e.Negotiation.AgreedPrice - e.Item.Cost;
            Customer = null;
            Phase = Phase.Idle;
            Game.ClearEncounter();
            _ui.CloseSheet();
            LookAt("counter");
            _ui.World.Refresh();
            _ui.World.Leave(e, () => { _counterFree = true; _ui.Hud.Refresh(); Tutorial.Update(); });
            _ui.Platform.Save();
            switch (e.Result)
            {
                case "deal": _ui.Platform.Play("cash_register"); _ui.Platform.Play("deal_success"); _ui.Platform.Buzz(); break;
                case "fake_called": _ui.Platform.Play("achievement"); break;
                case "false_accusation": case "fake_exposed": _ui.Platform.Play("fake_alert"); break;
                case "declined": break;
                default: _ui.Platform.Play("deal_fail"); break;
            }
            if (e.Result == "declined") _ui.Toast(_ui.Loc.T("result.declined"));
            else if (e.Result == "voided") _ui.Toast(_ui.Loc.T("result.voided"));
            else Popups.Deal(_ui, result);
            ShowLevelUps();
            Tutorial.Update();
        }

        /// <summary>Queues a level-up dialog for each level gained since the last look.</summary>
        public void ShowLevelUps()
        {
            while (_levelShown < Game.Ledger.Level)
            {
                _levelShown++;
                Popups.LevelUp(_ui, _levelShown);
            }
        }

        // ---------------------------------------------------------------- day

        public void EndDay()
        {
            if (!CanEndDay) return;
            string error = Game.EndDay(out DaySummary summary);
            if (error != null) { _ui.Error(error); return; }
            Phase = Phase.DayEnd;
            _ui.Platform.Save();
            _ui.Platform.Play("door_close");
            _ui.World.SetCamera("overview");
            _ui.Open(new DayPage(summary));
        }

        /// <summary>The only place a forced ad can appear: the shop is shut and the summary has been read.</summary>
        public void StartNextDay()
        {
            _ui.Close();
            Action open = () =>
            {
                Phase = Phase.Idle;
                _ui.Platform.Play("door_bell");
                LookAt("counter");
                _ui.Toast(_ui.Loc.T("day.open", Game.Ledger.Day));
                Tutorial.Update();
            };
            if (AdPolicy.CanShowInterstitial(Game)) _ui.Platform.ShowInterstitial(open); else open();
        }

        // ---------------------------------------------------------------- operations shared by pages

        /// <summary>Runs an operation, plays the matching sound and refreshes everything that shows game state.</summary>
        public bool Do(string error, string sound)
        {
            if (error != null) { _ui.Error(error); return false; }
            _ui.Platform.Play(sound);
            _ui.Platform.Save();
            _ui.World.Refresh();
            _ui.RefreshAll();
            ShowLevelUps();
            return true;
        }

        public bool CanWatch(string placement) { return _ui.Platform.RewardedReady && AdPolicy.CanOfferRewarded(Game, placement); }

        /// <summary>Shows a rewarded ad and pays out only from the network's earned callback.</summary>
        public void Watch(string placement, Action granted = null)
        {
            if (!CanWatch(placement)) { _ui.Error("ad_unavailable"); return; }
            _ui.Platform.ShowRewarded(placement, nonce =>
            {
                if (nonce == null) { _ui.Toast(_ui.Loc.T("ads.not_earned")); return; }
                if (Do(Game.GrantAdReward(placement, nonce), "reward")) granted?.Invoke();
            });
        }

        /// <summary>Puts the most valuable stored items into the empty cabinet slots.</summary>
        public int FillDisplay()
        {
            var stored = new List<string>();
            foreach (string uid in Game.Ledger.Items.Keys) if (!Game.IsDisplayed(uid) && !Game.Knowledge(uid).KnownFake) stored.Add(uid);
            stored.Sort((a, b) => Middle(b).CompareTo(Middle(a)));
            int placed = 0;
            foreach (string uid in stored) { if (Game.Display(uid) != null) break; placed++; }
            if (placed > 0) Do(null, "item_place");
            return placed;
        }

        private long Middle(string uid) { Game.Estimate(uid, out long low, out long high); return low + high; }
    }

    public sealed class DealResult { public Encounter Encounter; public string Result; public long Price; public long Profit; public long Xp; public long Reputation; }

    /// <summary>Picks a line for a reply. Tone follows the personality; wording lives in the language files.</summary>
    public static class Dialogue
    {
        private static string Tone(GameSession g, Encounter e)
        {
            switch (g.Cfg.Customer(e.CustomerId).Personality)
            {
                case "friendly": case "collector": case "desperate": return "warm";
                case "shady": case "stubborn": return "rough";
                default: return "cool";
            }
        }

        public static string Greeting(Localizer l, GameSession g, Encounter e)
        {
            string who = g.Cfg.Customer(e.CustomerId).Personality;
            string kind = e.Kind == EncounterKind.CustomerSells ? "sell" : "buy";
            return l.T("say.hello." + kind + "." + who, l.T("product." + e.Item.ProductId), l.Money(e.Negotiation.CustomerPrice));
        }

        public static string Say(Localizer l, GameSession g, Encounter e, Reply r)
        {
            // The stem of the enum name in snake case: DefectAccepted -> defect_accepted
            var sb = new System.Text.StringBuilder();
            foreach (char c in r.Kind.ToString()) { if (char.IsUpper(c) && sb.Length > 0) sb.Append('_'); sb.Append(char.ToLowerInvariant(c)); }
            return l.T("say." + sb + "." + Tone(g, e) + "." + r.Variant, l.Money(r.Price));
        }
    }
}
