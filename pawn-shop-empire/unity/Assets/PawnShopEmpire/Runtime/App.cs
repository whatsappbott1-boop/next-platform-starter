using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using PawnShopEmpire.Core;
using PawnShopEmpire.Services;
using PawnShopEmpire.UI;
using PawnShopEmpire.World;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.UIElements;

namespace PawnShopEmpire
{
    /// <summary>
    /// Starts the game and holds its parts together: save file, account and sync, interface, 3D shop, sound, ads and store.
    /// The game is playable from the first frame without a connection; everything online happens beside it.
    /// </summary>
    public sealed class App : MonoBehaviour, IPlatform
    {
        private const string SettingsKey = "pse.settings", RestoreKey = "pse.restore";
        private const float SyncEvery = 90f;

        [SerializeField] private UIDocument _document;
        [SerializeField] private ShopWorld _world;
        [SerializeField] private Camera _camera;
        [SerializeField] private Volume _effects;
        [SerializeField] private AudioService _audio;
        [SerializeField] private SoundBank _sounds;
        [SerializeField] private GameSettings _settings;

        private sealed class Timer { public float At; public Action Run; }
        private sealed class ExportedRow { public string ProductId; public string Store; public string OrderId; public long At; }
        private sealed class HistoryReply { public List<ExportedRow> Purchases; }

        private readonly List<Timer> _timers = new List<Timer>();
        private readonly Dictionary<string, Texture2D> _images = new Dictionary<string, Texture2D>();
        private readonly SystemClock _clock = new SystemClock();
        private readonly QualityService _quality = new QualityService();
        private GameConfig _cfg, _nextConfig;
        private SaveStore _saves;
        private GameSession _game;
        private UnityHttp _http;
        private ApiClient _api;
        private SyncEngine _sync;
        private PurchaseCoordinator _purchases;
        private StoreService _store;
        private AdsService _ads;
        private CrashReporter _crashes;
        private Localizer _loc;
        private PlayerSettings _player;
        private Ui _ui;
        private GameFlow _flow;
        private float _nextSync, _slowTick;
        private bool _syncing, _saveSoon;
        private string _minVersion = "";
        private Vector2Int _screen;
        private int _textSize;
        private Rect _safe;
        private long _pausedAt;

        private static string DataPath { get { return Application.persistentDataPath; } }
        private static string ConfigPath { get { return Path.Combine(DataPath, "economy.json"); } }

        // ---------------------------------------------------------------- start

        private void Awake()
        {
            Input.multiTouchEnabled = true;
            Screen.sleepTimeout = SleepTimeout.SystemSetting;
            _player = LoadSettings();
            _loc = new Localizer(l => Resources.Load<TextAsset>("Localization/" + l).text, _player.Language ?? SystemLanguageCode());
            _player.Language = _loc.Language;
            _cfg = LoadConfig();
            _saves = new SaveStore(DataPath);

            _http = new UnityHttp(_settings.ApiUrl);
            _api = new ApiClient(_http, new CredentialFile(DataPath), Application.platform == RuntimePlatform.IPhonePlayer ? "ios" : "android", Application.version);
            SaveData save = _saves.Read() ?? GameSession.NewSave(_cfg, Seed());
            _store = new StoreService(_cfg, (name, what) => _game.Analytics.Log(name, "detail", what));
            _ads = new AdsService(_settings, () => _api.PlayerId, (name, what) => _game.Analytics.Log(name, "detail", what));
            Adopt(_cfg, save);
            _crashes = new CrashReporter(() => _game?.Analytics);

            _audio.Init(_sounds);
            _world.Sound = _audio.Play;
            _world.Init(() => _game);
            _ui = new Ui(this, _world, _loc, _player);
            _document.rootVisualElement.style.flexGrow = 1f;
            _document.rootVisualElement.Add(_ui.Root);
            _flow = new GameFlow(_ui, _game);
            _store.Changed += () => _ui.RefreshAll();
            _store.CreditedLater += id => { _ui.RefreshAll(); _ui.Toast(_loc.T("store.credited", _loc.T("iap." + id)), "toast-good"); };
            ApplySettings();
            FitScreen();
            _flow.Start();
            _game.Analytics.Log("session_start", "day", _game.Ledger.Day, "level", _game.Ledger.Level, "language", _loc.Language);
            _nextSync = Time.unscaledTime + 1.5f;
            Notifications.Clear();
        }

        private static ulong Seed() { return BitConverter.ToUInt64(Guid.NewGuid().ToByteArray(), 0); }

        private static string SystemLanguageCode()
        {
            switch (Application.systemLanguage) { case SystemLanguage.German: return "de"; case SystemLanguage.Turkish: return "tr"; default: return "en"; }
        }

        /// <summary>The newest economy the server has sent, or the one that shipped with the app if that is newer or the file is damaged.</summary>
        private static GameConfig LoadConfig()
        {
            GameConfig shipped = GameConfig.Parse(Resources.Load<TextAsset>("Config/economy").text);
            try
            {
                if (!File.Exists(ConfigPath)) return shipped;
                GameConfig sent = GameConfig.Parse(File.ReadAllText(ConfigPath));
                return sent.ConfigVersion > shipped.ConfigVersion ? sent : shipped;
            }
            catch (Exception e) { Debug.LogWarning("Stored economy ignored: " + e.Message); return shipped; }
        }

        /// <summary>Everything that belongs to one player's session. Called again after a cloud restore, account deletion or new economy.</summary>
        private void Adopt(GameConfig cfg, SaveData save)
        {
            _cfg = cfg;
            string session = _game?.Analytics.SessionId;
            _game = new GameSession(cfg, save, _clock);
            _game.Analytics.Enabled = _player.PrivacyAnswered && _player.Analytics;
            _sync = new SyncEngine(_api, _game);
            _sync.OperationsRejected += rejected =>
            {
                Debug.LogWarning("Server rejected " + rejected.Count + " operations, first: " + rejected[0].Error);
                _ui.Toast(_loc.T("sync.rejected", rejected.Count), "toast-bad");
            };
            _purchases = new PurchaseCoordinator(_api, _game, _store, Write);
            _store.Attach(_purchases);
            if (_flow == null) return;
            _flow.Bind(_game);
            _world.Refresh();
            _ui.RefreshAll();
        }

        // ---------------------------------------------------------------- every frame

        private void Update()
        {
            float now = Time.unscaledTime;
            for (int i = 0; i < _timers.Count; i++)
            {
                if (_timers[i].At > now) continue;
                Timer t = _timers[i];
                _timers.RemoveAt(i--);
                t.Run();
            }
            if (Input.GetKeyDown(KeyCode.Escape)) _ui.Back();
            if (_screen.x != Screen.width || _screen.y != Screen.height || _safe != Screen.safeArea) FitScreen();
            _ui.Tick();
            _quality.Tick();
            if (_saveSoon) { _saveSoon = false; Write(); }
            if (now < _slowTick) return;
            _slowTick = now + 1f;
            _ads.Tick();
            _store.Tick();
            if (_nextConfig != null && Quiet) { GameConfig c = _nextConfig; _nextConfig = null; Adopt(c, _game.Save); }
            if (now >= _nextSync && !_syncing) Sync();
        }

        /// <summary>No customer in the shop and no page open, so the session may be replaced.</summary>
        private bool Quiet { get { return _game.Current == null && _ui.Current == null && !_ui.DialogOpen && (_flow.Phase == Phase.Idle || _flow.Phase == Phase.Menu); } }

        /// <summary>Buttons keep their physical size on every screen; the unit is worked out in <see cref="Ui.ShortSide"/>.</summary>
        private void FitScreen()
        {
            _screen = new Vector2Int(Screen.width, Screen.height);
            _safe = Screen.safeArea;
            float w = Mathf.Max(1, Screen.width), h = Mathf.Max(1, Screen.height), min = Mathf.Min(w, h);
            float scale = min / Ui.ShortSide(w, h, _player.TextSize);
            _document.panelSettings.scaleMode = PanelScaleMode.ConstantPixelSize;
            _document.panelSettings.scale = scale;
            _ui.Resize(w / scale, h / scale, _safe.xMin / scale, (h - _safe.yMax) / scale, (w - _safe.xMax) / scale, _safe.yMin / scale);
        }

        private void OnApplicationPause(bool paused)
        {
            if (_game == null) return;
            if (paused)
            {
                _pausedAt = _clock.UnixNow;
                _game.Analytics.Log("session_end", "seconds", (long)Time.realtimeSinceStartup);
                Write();
                if (_player.Reminders) Notifications.Plan(ReminderPlan.For(_game, _loc, (int)TimeZoneInfo.Local.GetUtcOffset(DateTime.UtcNow).TotalSeconds));
                if (!_syncing) Sync();
                return;
            }
            if (_pausedAt > 0 && _clock.UnixNow - _pausedAt > 300)
            {
                _game.Analytics.NewSession();
                _game.Analytics.Log("session_start", "day", _game.Ledger.Day, "level", _game.Ledger.Level, "language", _loc.Language);
            }
            _pausedAt = 0;
            Notifications.Clear();
            _nextSync = Time.unscaledTime + 1f;
        }

        private void OnApplicationQuit() { if (_game != null) Write(); }
        private void OnDestroy() { _crashes?.Dispose(); }

        // ---------------------------------------------------------------- saving and syncing

        private void Write()
        {
            try { _saves.Write(_game.Save); }
            catch (IOException e) { Debug.LogError("Could not save: " + e.Message); }
        }

        private async void Sync()
        {
            // Nothing leaves the device before the player has agreed to the privacy screen.
            if (!_player.PrivacyAnswered || _settings.ApiUrl.Length == 0) { _nextSync = Time.unscaledTime + 10f; return; }
            _syncing = true;
            try
            {
                if (PlayerPrefs.GetInt(RestoreKey, 0) == 1) { await RestoreCloud(); return; }
                SyncEngine engine = _sync;
                SyncOutcome outcome = await engine.Sync();
                if (outcome == SyncOutcome.Synced)
                {
                    Write();
                    _minVersion = engine.MinAppVersion;
                    if (engine.ServerConfigVersion != _cfg.ConfigVersion) await FetchConfig();
                    await _purchases.RetryPending();
                    if (_ui.Current != null || _flow.Phase == Phase.Idle) _ui.RefreshAll();
                    _world.Refresh();
                }
                _nextSync = Time.unscaledTime + (outcome == SyncOutcome.Deferred ? 8f : SyncEvery);
            }
            catch (Exception e)
            {
                // An unreadable answer must never stop the game; the queue is intact and is sent again later.
                Debug.LogException(e);
                _nextSync = Time.unscaledTime + SyncEvery;
            }
            finally { _syncing = false; }
        }

        private async Task FetchConfig()
        {
            GameConfig c = await _api.FetchConfig(_cfg.ConfigVersion);
            if (c == null || c.ConfigVersion == _cfg.ConfigVersion) return;
            File.WriteAllText(ConfigPath, Json.Write(c));
            _nextConfig = c;
        }

        /// <summary>
        /// After moving to another account the local progress belongs to the old one. The flag is stored first and cleared last, so
        /// even a crash in the middle cannot send one account's operations to the other.
        /// </summary>
        private async Task<bool> RestoreCloud()
        {
            (bool reached, SaveData save) = await SyncEngine.Restore(_api, _cfg);
            if (!reached) { _nextSync = Time.unscaledTime + 5f; return false; }
            Adopt(_cfg, save ?? GameSession.NewSave(_cfg, Seed()));
            Write();
            PlayerPrefs.SetInt(RestoreKey, 0);
            PlayerPrefs.Save();
            _nextSync = Time.unscaledTime + 2f;
            return true;
        }

        // ---------------------------------------------------------------- IPlatform: device

        Texture2D IPlatform.Image(string path)
        {
            if (_images.TryGetValue(path, out Texture2D t)) return t;
            t = Resources.Load<Texture2D>(path);
            if (t == null) Debug.LogError("No image " + path);
            return _images[path] = t;
        }

        void IPlatform.Play(string sound) { _audio.Play(sound); }
        void IPlatform.Music(string track) { _audio.Music(track); }
        void IPlatform.Buzz() { if (_player.Vibration) Haptics.Tap(); }
        void IPlatform.After(float seconds, Action action) { _timers.Add(new Timer { At = Time.unscaledTime + seconds, Run = action }); }

        void IPlatform.Save()
        {
            _saveSoon = true;
            // A few seconds after the last change, so that one deal is one request.
            if (!_syncing) _nextSync = Mathf.Min(_nextSync, Time.unscaledTime + 6f);
        }

        public void ApplySettings()
        {
            PlayerPrefs.SetString(SettingsKey, Json.Write(_player));
            PlayerPrefs.Save();
            _world.Calm = _player.Calm;
            if (_textSize != _player.TextSize) { _textSize = _player.TextSize; _screen = default; } // fitted again with the next frame
            _audio.Configure(_player.Music, _player.Sound);
            _quality.Apply(_player.Quality, _player.HighFrameRate, _camera, _effects);
            _game.Analytics.Enabled = _player.PrivacyAnswered && _player.Analytics;
            if (!_game.Analytics.Enabled) _game.Analytics.Clear();
        }

        private static PlayerSettings LoadSettings()
        {
            string json = PlayerPrefs.GetString(SettingsKey, "");
            if (json.Length == 0) return new PlayerSettings();
            try { return Json.Read<PlayerSettings>(json) ?? new PlayerSettings(); }
            catch (Exception e) { Debug.LogWarning("Settings reset: " + e.Message); return new PlayerSettings(); }
        }

        void IPlatform.OpenUrl(string page)
        {
            string url = page == "terms" ? _settings.TermsUrl : _settings.PrivacyUrl;
            if (url.Length > 0) Application.OpenURL(url); else _ui.Error("generic");
        }

        string IPlatform.Version { get { return Application.version; } }
        bool IPlatform.UpdateNeeded { get { return AppVersion.IsOlder(Application.version, _minVersion); } }
        private static bool Ios { get { return Application.platform == RuntimePlatform.IPhonePlayer; } }
        bool IPlatform.HasStorePage { get { return !Ios || _settings.AppleAppId.Length > 0; } }

        void IPlatform.OpenStorePage(bool review)
        {
            Application.OpenURL(Ios ? "https://apps.apple.com/app/id" + _settings.AppleAppId + (review ? "?action=write-review" : "") : "https://play.google.com/store/apps/details?id=" + Application.identifier);
        }

        void IPlatform.AskForReview()
        {
#if UNITY_IOS && !UNITY_EDITOR
            UnityEngine.iOS.Device.RequestStoreReview();
#endif
        }

        bool IPlatform.Demo { get { return false; } }
        bool IPlatform.CanRemind { get { return Notifications.Supported; } }
        void IPlatform.AllowReminders(Action<bool> done) { Notifications.Ask(done); }

        // ---------------------------------------------------------------- IPlatform: ads and store

        void IPlatform.StartServices() { _ads.Start(); _store.Start(); _nextSync = Mathf.Min(_nextSync, Time.unscaledTime + 1f); }
        bool IPlatform.RewardedReady { get { return _ads.RewardedReady; } }
        bool IPlatform.AdPrivacyOptionsRequired { get { return _ads.PrivacyOptionsRequired; } }
        void IPlatform.ShowAdPrivacyOptions() { _ads.ShowPrivacyOptions(); }

        void IPlatform.ShowRewarded(string placement, Action<string> earned)
        {
            Write();
            _ads.ShowRewarded(placement, nonce =>
            {
                if (nonce != null) _game.Analytics.Log("rewarded_ad_completed", "placement", placement);
                earned(nonce);
            });
        }

        void IPlatform.ShowInterstitial(Action closed)
        {
            Write();
            _ads.ShowInterstitial(shown => { if (shown) AdPolicy.RecordInterstitial(_game); closed(); });
        }

        bool IPlatform.StoreReady { get { return _store.Ready; } }
        string IPlatform.Price(string id) { return _store.Price(id); }
        void IPlatform.Buy(string id, Action<BuyOutcome> done) { Write(); _store.Buy(id, done); }

        async void IPlatform.Restore(Action<bool> done)
        {
            await _purchases.RetryPending();
            _store.Restore(ok => { _nextSync = Time.unscaledTime + 1f; done(ok); });
        }

        // ---------------------------------------------------------------- IPlatform: account

        string IPlatform.PlayerId { get { return _api.PlayerId; } }
        bool IPlatform.Online { get { return _http.Reachable; } }
        int IPlatform.PendingOperations { get { return _game.Save.Pending.Count; } }

        async Task<List<PurchaseRecord>> IPlatform.PurchaseHistory()
        {
            HttpReply r = await _api.Call("GET", "/v1/purchases/history", null);
            if (!r.Ok) return null;
            var list = new List<PurchaseRecord>();
            foreach (ExportedRow p in Json.Read<HistoryReply>(r.Body).Purchases) list.Add(new PurchaseRecord { ProductId = p.ProductId, Store = p.Store, OrderId = p.OrderId, At = p.At });
            return list;
        }

        async Task<string> IPlatform.CreateTransferCode()
        {
            // The new phone gets what the server has, so send everything first.
            if (await _sync.Sync() == SyncOutcome.Offline) return null;
            return await _api.CreateTransferCode();
        }

        async Task<bool> IPlatform.RedeemTransferCode(string code)
        {
            if (_syncing) return false;
            _syncing = true;
            try
            {
                if (!await _api.RedeemTransferCode(code)) return false;
                await Moved();
                return true;
            }
            finally { _syncing = false; }
        }

        /// <summary>This phone has changed to another account: its save follows now, or as soon as the server answers.</summary>
        private async Task Moved()
        {
            PlayerPrefs.SetInt(RestoreKey, 1);
            PlayerPrefs.Save();
            for (int i = 0; i < 3; i++) if (await RestoreCloud()) return;
        }

        Task<SignInStatus> IPlatform.SignInState() { return _api.SignInState(); }

        async Task<bool> IPlatform.StartSignIn(string provider)
        {
            string url = await _api.StartSignIn(provider);
            if (url == null || !url.StartsWith("https://", StringComparison.Ordinal)) return false;
            Application.OpenURL(url);
            return true;
        }

        async Task<SignInResult> IPlatform.FinishSignIn(string code, bool takeOver)
        {
            if (_syncing) return null;
            _syncing = true;
            try
            {
                SignInResult r = await _api.FinishSignIn(code, takeOver);
                if (r != null && r.Status == "restored") await Moved();
                return r;
            }
            finally { _syncing = false; }
        }

        Task<bool> IPlatform.RemoveSignIn(string provider) { return _api.RemoveSignIn(provider); }

        async Task<bool> IPlatform.ExportData()
        {
            HttpReply r = await _api.Call("GET", "/v1/me/export", null);
            if (r.Ok) GUIUtility.systemCopyBuffer = r.Body;
            return r.Ok;
        }

        async Task<bool> IPlatform.DeleteAccount()
        {
            if (_syncing) return false;
            _syncing = true;
            try
            {
                if (_api.PlayerId != null && !await _api.DeleteAccount()) return false;
                _saves.Delete();
                Adopt(_cfg, GameSession.NewSave(_cfg, Seed()));
                Write();
                return true;
            }
            finally { _syncing = false; }
        }
    }
}
