using System;
using PawnShopEmpire.Core;
using UnityEngine.UIElements;

namespace PawnShopEmpire.UI
{
    /// <summary>Always-on status, camera arrows, navigation and the one main action.</summary>
    public sealed class Hud : Page
    {
        protected override VisualElement Build()
        {
            if (Flow.Phase == Phase.Menu || U.Current != null || U.Sheet is InspectionPage) return new VisualElement { pickingMode = PickingMode.Ignore };
            LedgerState s = Game.Ledger;
            bool talking = U.Sheet != null;
            var hud = new VisualElement { pickingMode = PickingMode.Ignore }.Cls("hud");
            hud.Add(Status(s));
            if (talking) return hud;

            VisualElement mid = El.Row("hud-mid", U.IconButton("back", () => Flow.NextCamera(-1), "round").Named("camera_back"), El.Gap(), U.IconButton("next", () => Flow.NextCamera(1), "round").Named("camera_next"));
            mid.pickingMode = PickingMode.Ignore;
            mid[1].pickingMode = PickingMode.Ignore;
            VisualElement action = El.Box("hud-action", Main());
            action.pickingMode = PickingMode.Ignore;
            return hud.With(mid, action, Navigation());
        }

        private VisualElement Status(LedgerState s)
        {
            long[] t = Game.Cfg.Xp.Thresholds;
            float xp = s.Level >= Game.Cfg.MaxLevel ? 1f : (s.Xp - t[s.Level - 1]) / (float)(t[s.Level] - t[s.Level - 1]);
            bool boosted = Game.Now < s.BoostUntil;
            VisualElement bar = El.Row("status",
                new Tap(() => U.Open(new AchievementsPage()), "level", El.Text(L.Number(s.Level), "level-number"), El.Bar(xp, boosted ? "xp xp-boost" : "xp")).Named("level"),
                El.Row("pill", U.Icon("star", "accent mini"), El.Text(L.Number(s.Reputation), "strong")),
                El.Gap(),
                new Tap(() => OpenIdle(() => new StorePage()), "pill-tap", U.Cash(L.MoneyShort(s.Cash), "pill")).Named("cash"),
                new Tap(() => OpenIdle(() => new StorePage()), "pill-tap", U.Gems(L.Number(s.Gems), "pill")).Named("gems"));
            bar.pickingMode = PickingMode.Ignore;
            bar[2].pickingMode = PickingMode.Ignore;
            return bar;
        }

        private void OpenIdle(Func<Page> page) { if (Flow.Phase == Phase.Idle) U.Open(page()); }

        private VisualElement Main()
        {
            string where = L.T("camera." + Flow.CameraId);
            VisualElement info = El.Row("day-line", El.Text(L.T("hud.day", Game.Ledger.Day), "small strong"), El.Text(where, "small muted"));
            info.pickingMode = PickingMode.Ignore;
            if (Flow.Phase == Phase.Arriving) return El.Box("", info, El.Box("btn btn-ghost btn-main", El.Text(L.T("hud.arriving"), "btn-label")));
            if (Game.Local.CustomersLeft > 0)
            {
                Tap next = U.Button(L.T("hud.next_customer", Game.Local.CustomersLeft), "primary btn-main", Flow.NextCustomer, "person").Named("next_customer").Block(!Flow.CanCallCustomer);
                return El.Box("", info, next);
            }
            Tap close = U.Button(L.T("hud.end_day"), "primary btn-main", Flow.EndDay, "night").Named("end_day").Block(!Flow.CanEndDay);
            Tap extra = Flow.CanWatch("extra_customer") ? U.Button(L.T("hud.extra_customer"), "ad", () => Flow.Watch("extra_customer"), "ad").Named("extra_customer") : null;
            return El.Box("", info, extra, close);
        }

        private VisualElement Navigation()
        {
            bool claim = Game.DailyAvailable || Game.Missions.Exists(m => !Game.MissionClaimed(m) && Game.MissionProgress(m) >= m.Target)
                || Array.Exists(Game.Event.Tiers, t => Game.EventProgress >= t.Target && !Game.EventClaimed(Array.IndexOf(Game.Event.Tiers, t)));
            bool medal = Array.Exists(Game.Cfg.Achievements, a => !Game.Ledger.Achievements.Contains(a.Id) && Game.Ledger.Stat(a.Stat) >= a.Target);
            return El.Box("nav",
                Item("stock", "inventory", () => new StockPage(), false),
                Item("upgrades", "upgrade", () => new UpgradePage(), false),
                Item("missions", "missions", () => new MissionsPage(), claim),
                Item("achievements", "achievements", () => new AchievementsPage(), medal),
                Item("store", "store", () => new StorePage(), false),
                Item("settings", "settings", () => new SettingsPage(), false));
        }

        private VisualElement Item(string id, string icon, Func<Page> page, bool badge)
        {
            return new Tap(() => { U.Platform.Play("ui_panel"); OpenIdle(page); }, "nav-item", U.Icon(icon), El.Text(L.T("nav." + id), "nav-label"), badge ? new VisualElement().Cls("badge") : null).Named("nav_" + id);
        }
    }
}
