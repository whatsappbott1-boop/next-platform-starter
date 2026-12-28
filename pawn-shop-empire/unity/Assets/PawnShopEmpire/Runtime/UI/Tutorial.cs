using PawnShopEmpire.Core;

namespace PawnShopEmpire.UI
{
    /// <summary>
    /// Learns by doing: looks at the real game state and points at the next useful action, so it also survives a restart,
    /// a customer who walks out, or a player who explores first.
    /// </summary>
    public sealed class Tutorial
    {
        private readonly Ui _ui;
        private readonly GameFlow _flow;
        private bool _welcomed;

        public Tutorial(Ui ui, GameFlow flow) { _ui = ui; _flow = flow; }
        private LocalState Local { get { return _flow.Game.Local; } }

        public void Begin()
        {
            if (Local.TutorialDone) return;
            if (Local.TutorialStep == 0 && !_welcomed)
            {
                _welcomed = true;
                _flow.Game.Analytics.Log("tutorial_started");
                _ui.Message(_ui.Loc.T("tutorial.welcome.title"), _ui.Loc.T("tutorial.welcome.body"), () => { Local.TutorialStep = 1; Update(); });
            }
            else Update();
        }

        public void Skip()
        {
            Local.TutorialDone = true;
            _flow.Game.Analytics.Log("tutorial_completed", "skipped", true);
            _ui.Hint(null, null);
        }

        public void Update()
        {
            if (Local.TutorialDone || _flow.Phase == Phase.Menu || Local.TutorialStep == 0) { _ui.Hint(null, null); return; }
            GameSession g = _flow.Game;
            if (g.Ledger.Stat("sold") > 0 && _flow.Phase == Phase.Idle && !_ui.DialogOpen)
            {
                Local.TutorialDone = true;
                g.Analytics.Log("tutorial_completed", "skipped", false);
                _ui.Hint(null, null);
                _ui.Message(_ui.Loc.T("tutorial.done.title"), _ui.Loc.T("tutorial.done.body"));
                _ui.Platform.Save();
                return;
            }
            string key = null, target = null;
            Encounter e = _flow.Customer;
            if (_ui.DialogOpen) { _ui.Hint(null, null); return; }
            if (_ui.Sheet is InspectionPage)
            {
                if (e != null && e.Inspections == 0) { key = "inspect"; target = "checks"; }
                else { key = "inspect_done"; target = "back"; }
            }
            else if (_ui.Current is StockPage || _ui.Current is ItemPage)
            {
                if (g.Local.Displayed.Count == 0 && g.Ledger.Items.Count > 0) { key = "display"; target = "display"; }
            }
            else if (_ui.Current != null) { }
            else if (_flow.Phase == Phase.Talking)
            {
                if (e.Kind == EncounterKind.CustomerBuys) { key = "sell"; target = "offer"; }
                else if (e.Inspections == 0) { key = "look"; target = "inspect"; }
                else { key = "offer"; target = "offer"; }
            }
            else if (_flow.Phase == Phase.Idle)
            {
                if (g.Ledger.Items.Count > 0 && g.Local.Displayed.Count == 0) { key = "stock"; target = "nav_stock"; }
                else if (_flow.CanCallCustomer) { key = g.Ledger.Items.Count == 0 ? "call" : "wait_buyer"; target = "next_customer"; }
                else if (_flow.CanEndDay && g.Local.CustomersLeft == 0) { key = "end_day"; target = "end_day"; }
            }
            _ui.Hint(key == null ? null : _ui.Loc.T("tutorial." + key), target);
        }
    }
}
