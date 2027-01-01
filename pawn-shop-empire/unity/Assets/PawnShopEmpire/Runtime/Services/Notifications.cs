using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using PawnShopEmpire.Core;
using UnityEngine;

namespace PawnShopEmpire.Services
{
    /// <summary>
    /// Local notifications through the phone's own alarm: Plugins/Android/Reminders.androidlib and Plugins/iOS/PseReminders.mm. No push
    /// service, no account, no extra package.
    /// </summary>
    public static class Notifications
    {
#if UNITY_ANDROID && !UNITY_EDITOR
        private const string Permission = "android.permission.POST_NOTIFICATIONS", Plugin = "com.pawnshopempire.reminders.Reminders";

        public static bool Supported { get { return true; } }

        public static void Ask(Action<bool> done)
        {
            if (Allowed()) { done(true); return; }
            if (UnityEngine.Android.Permission.HasUserAuthorizedPermission(Permission)) { done(false); return; } // switched off in the phone's settings
            var answer = new UnityEngine.Android.PermissionCallbacks();
            answer.PermissionGranted += _ => done(Allowed());
            answer.PermissionDenied += _ => done(false);
            UnityEngine.Android.Permission.RequestUserPermission(Permission, answer);
        }

        private static bool Allowed() { return Call(false, (plugin, activity) => plugin.CallStatic<bool>("allowed", activity)); }

        public static void Plan(List<Reminder> plan)
        {
            Call(true, (plugin, activity) =>
            {
                plugin.CallStatic("clear", activity);
                foreach (Reminder r in plan) plugin.CallStatic("add", activity, r.Id, r.At * 1000L, r.Title, r.Body);
                return true;
            });
        }

        public static void Clear() { Call(true, (plugin, activity) => { plugin.CallStatic("clear", activity); return true; }); }

        private static bool Call(bool otherwise, Func<AndroidJavaClass, AndroidJavaObject, bool> what)
        {
            try
            {
                using (var player = new AndroidJavaClass("com.unity3d.player.UnityPlayer"))
                using (AndroidJavaObject activity = player.GetStatic<AndroidJavaObject>("currentActivity"))
                using (var plugin = new AndroidJavaClass(Plugin))
                    return what(plugin, activity);
            }
            catch (AndroidJavaException e) { Debug.LogWarning("Reminders: " + e.Message); return otherwise; }
        }
#elif UNITY_IOS && !UNITY_EDITOR
        private delegate void Answer(int allowed);
        [DllImport("__Internal")] private static extern void PseRemindersAsk(Answer answer);
        [DllImport("__Internal")] private static extern void PseRemindersAdd(int id, double seconds, string title, string body);
        [DllImport("__Internal")] private static extern void PseRemindersClear();
        private static Action<bool> _waiting;

        public static bool Supported { get { return true; } }
        public static void Ask(Action<bool> done) { _waiting = done; PseRemindersAsk(Answered); }
        [AOT.MonoPInvokeCallback(typeof(Answer))]
        private static void Answered(int allowed) { Action<bool> done = _waiting; _waiting = null; done?.Invoke(allowed != 0); }

        public static void Plan(List<Reminder> plan)
        {
            PseRemindersClear();
            long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            foreach (Reminder r in plan) PseRemindersAdd(r.Id, Math.Max(60, r.At - now), r.Title, r.Body);
        }

        public static void Clear() { PseRemindersClear(); }
#else
        public static bool Supported { get { return false; } }
        public static void Ask(Action<bool> done) { done(false); }
        public static void Plan(List<Reminder> plan) { }
        public static void Clear() { }
#endif
    }
}
