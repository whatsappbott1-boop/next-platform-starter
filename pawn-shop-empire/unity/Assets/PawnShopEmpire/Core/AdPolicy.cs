namespace PawnShopEmpire.Core
{
    /// <summary>When forced ads are allowed. Asked only at the end of a shop day, the game's one natural break.</summary>
    public static class AdPolicy
    {
        public static bool CanShowInterstitial(GameSession g)
        {
            InterstitialConfig c = g.Cfg.Ads.Interstitial;
            LocalState l = g.Local;
            if (!c.Enabled || g.Ledger.Has("no_ads") || !l.TutorialDone || g.Current != null) return false;
            if (g.Ledger.Day < c.MinShopDay || g.Ledger.Level < c.MinLevel) return false;
            if (g.Now - l.LastInterstitial < c.MinIntervalSeconds) return false;
            return l.InterstitialDate != g.Today || l.InterstitialsToday < c.DailyCap;
        }

        public static void RecordInterstitial(GameSession g)
        {
            LocalState l = g.Local;
            if (l.InterstitialDate != g.Today) { l.InterstitialDate = g.Today; l.InterstitialsToday = 0; }
            l.InterstitialsToday++;
            l.LastInterstitial = g.Now;
            g.Analytics.Log("interstitial_shown", "day", g.Ledger.Day);
        }

        public static bool CanOfferRewarded(GameSession g, string placement)
        {
            if (g.AdsLeft(placement) <= 0) return false;
            if (placement == "double_sale") return g.Ledger.LastSale != null && g.Ledger.LastSale.Profit > 0;
            return true;
        }
    }
}
