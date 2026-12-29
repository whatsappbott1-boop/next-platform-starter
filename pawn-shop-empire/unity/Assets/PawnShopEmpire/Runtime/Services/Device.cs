using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using PawnShopEmpire.Core;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace PawnShopEmpire.Services
{
    public static class Haptics
    {
#if UNITY_IOS && !UNITY_EDITOR
        [DllImport("__Internal")] private static extern void PseHapticTap();
        public static void Tap() { PseHapticTap(); }
#elif UNITY_ANDROID && !UNITY_EDITOR
        private static AndroidJavaObject _vibrator;
        private static bool _tried;
        public static void Tap()
        {
            try
            {
                if (!_tried)
                {
                    _tried = true;
                    using (var player = new AndroidJavaClass("com.unity3d.player.UnityPlayer"))
                    using (AndroidJavaObject activity = player.GetStatic<AndroidJavaObject>("currentActivity"))
                        _vibrator = activity.Call<AndroidJavaObject>("getSystemService", "vibrator");
                }
                if (_vibrator == null) return;
                using (var effect = new AndroidJavaClass("android.os.VibrationEffect"))
                using (AndroidJavaObject tap = effect.CallStatic<AndroidJavaObject>("createOneShot", 22L, 110))
                    _vibrator.Call("vibrate", tap);
            }
            catch (AndroidJavaException e) { Debug.LogWarning("Vibration: " + e.Message); _vibrator = null; }
        }
        // Unity adds the VIBRATE permission only when it sees this call in the code.
        private static void KeepPermission() { Handheld.Vibrate(); }
#else
        public static void Tap() { }
#endif
    }

    /// <summary>
    /// Two quality levels plus a resolution that follows the measured frame time: slow phones drop sharpness before they drop frames.
    /// </summary>
    public sealed class QualityService
    {
        private const float MinScale = 0.6f;
        private float _ceiling = 1f, _scale = 1f, _time, _wait = 3f;
        private int _frames, _stalls, _target = 60;

        public bool High { get; private set; }

        public static bool Capable
        {
            get { return SystemInfo.systemMemorySize >= 3800 && SystemInfo.graphicsMemorySize >= 900 && SystemInfo.graphicsShaderLevel >= 45 && SystemInfo.processorCount >= 6; }
        }

        public void Apply(string choice, bool smooth, Camera camera, Volume effects)
        {
            High = choice == "high" || choice != "low" && Capable;
            QualitySettings.SetQualityLevel(High ? 1 : 0, true);
            QualitySettings.vSyncCount = 0;
            _target = smooth ? 60 : 30;
            Application.targetFrameRate = _target;
            _ceiling = High ? 1f : 0.8f;
            // More than about 1200 lines cannot be told apart on a phone, but cost a lot.
            int lines = Mathf.Min(Screen.width, Screen.height);
            if (lines > 1200) _ceiling *= 1200f / lines;
            _scale = 0f;
            Set(_ceiling);
            camera.GetUniversalAdditionalCameraData().renderPostProcessing = High;
            if (effects != null) effects.enabled = High;
        }

        private void Set(float scale)
        {
            scale = Mathf.Clamp(scale, Mathf.Min(MinScale, _ceiling), _ceiling);
            if (Mathf.Abs(scale - _scale) < 0.01f) return;
            _scale = scale;
            if (GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp) urp.renderScale = scale;
        }

        public void Tick()
        {
            float dt = Time.unscaledDeltaTime;
            if (dt > 0.25f)
            {
                // Once is a pause or a load. Three in a row are a phone that cannot keep up at all.
                if (++_stalls < 3) return;
                Set(MinScale);
                _stalls = _frames = 0; _time = 0f; _wait = 1f;
                return;
            }
            _stalls = 0;
            if (_wait > 0f) { _wait -= dt; return; }
            _time += dt;
            if (++_frames < 90) return;
            float fps = _frames / _time;
            _frames = 0; _time = 0f;
            if (fps < _target * 0.88f) { Set(_scale - 0.08f); _wait = 1f; }
            else if (fps > _target * 0.97f && _scale < _ceiling) { Set(_scale + 0.03f); _wait = 4f; }
        }
    }

    /// <summary>Unhandled C# errors go to our own analytics. Crashes in native code show up in Play Console and Xcode Organizer.</summary>
    public sealed class CrashReporter : IDisposable
    {
        private readonly Func<AnalyticsLog> _log;
        private readonly HashSet<string> _seen = new HashSet<string>();

        public CrashReporter(Func<AnalyticsLog> log) { _log = log; Application.logMessageReceived += Received; }
        public void Dispose() { Application.logMessageReceived -= Received; }

        private void Received(string message, string stack, LogType type)
        {
            if (type != LogType.Exception || _seen.Count >= 8 || !_seen.Add(message + stack)) return;
            _log()?.Log("crash", "message", Cut(message, 180), "stack", Cut(stack, 240), "version", Application.version, "device", Cut(SystemInfo.deviceModel, 60), "os", Cut(SystemInfo.operatingSystem, 60));
        }

        private static string Cut(string s, int max) { return s == null ? "" : s.Length <= max ? s : s.Substring(0, max); }
    }
}
