using System;
using System.Collections.Generic;

namespace PawnShopEmpire.Core
{
    public sealed class Reminder { public int Id; public long At; public string Title; public string Body; }

    /// <summary>
    /// What the phone may say while the game is closed: one message at most per day and three in all, then silence until the player comes
    /// back. Planned on the phone itself, so no server learns who is away.
    /// </summary>
    public static class ReminderPlan
    {
        private const int Day = 86400, Evening = 18 * 3600 + 1800, Quiet = 10 * 3600;

        /// <param name="utcOffset">Seconds the phone's clock is ahead of UTC.</param>
        public static List<Reminder> For(GameSession g, Localizer l, int utcOffset)
        {
            long now = g.Now;
            var plan = new List<Reminder>();
            void Add(int id, long at, string key, string title)
            {
                // Nothing soon after playing, and never two on one day.
                if (at < now + Quiet || plan.Exists(r => LocalDay(r.At, utcOffset) == LocalDay(at, utcOffset))) return;
                plan.Add(new Reminder { Id = id, At = at, Title = title, Body = l.T("reminders." + key + ".body") });
            }

            // The weekly event goes first: its last evening comes only once.
            long end = now + g.EventSecondsLeft;
            long last = At(LocalDay(end - 1, utcOffset) - 1, utcOffset);
            bool open = false;
            for (int i = 0; i < g.Event.Tiers.Length; i++) open |= !g.EventClaimed(i);
            if (open && g.EventProgress > 0) Add(2, last, "event", l.T("reminders.event.title", l.T("event." + g.Event.Id)));

            long next = At(LocalDay(now, utcOffset) + 1, utcOffset);
            if (string.CompareOrdinal(MathUtil.UtcDate(next), g.Ledger.Daily.LastDate) > 0) Add(1, next, "daily", l.T("reminders.daily.title"));

            string who = g.Cfg.Customers[g.Ledger.Day % g.Cfg.Customers.Length].Name;
            Add(3, At(LocalDay(now, utcOffset) + 4, utcOffset), "back", l.T("reminders.back.title", who));
            plan.Sort((a, b) => a.At.CompareTo(b.At));
            return plan;
        }

        private static long LocalDay(long unix, int utcOffset) { return (unix + utcOffset) / Day; }
        private static long At(long localDay, int utcOffset) { return localDay * Day + Evening - utcOffset; }
    }
}
