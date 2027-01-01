using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices.JavaScript;
using System.Threading.Tasks;
using PawnShopEmpire.Core;
using PawnShopEmpire.UI;
using UnityEngine;
using UnityEngine.UIElements;

namespace PawnShopEmpire.Preview
{
    internal static partial class Js
    {
        [JSImport("dom", "page")] internal static partial void Dom(string ops);
        [JSImport("bounds", "page")] [return: JSMarshalAs<JSType.Array<JSType.Number>>] internal static partial double[] Bounds(int id);
        [JSImport("scroll", "page")] internal static partial double Scroll(int id);
        [JSImport("scrollTo", "page")] internal static partial void ScrollTo(int id, double y);
        [JSImport("store", "page")] internal static partial void Store(string key, string value);
        [JSImport("buzz", "page")] internal static partial void Buzz();
        [JSImport("textSize", "page")] internal static partial void TextSize(int percent);
        [JSImport("canRemind", "page")] internal static partial bool CanRemind();
        [JSImport("askRemind", "page")] internal static partial void AskRemind();
        [JSImport("remind", "page")] internal static partial void Remind(string plan);
        [JSImport("play", "sound")] internal static partial void Play(string name);
        [JSImport("music", "sound")] internal static partial void Music(string name);
        [JSImport("configure", "sound")] internal static partial void Sound(bool music, bool sound);
        [JSImport("order", "world")] internal static partial void World(string what, string json);
        [JSImport("quality", "world")] internal static partial void Quality(string level, bool fast);
        [JSImport("hotspot", "world")] [return: JSMarshalAs<JSType.Array<JSType.Number>>] internal static partial double[] Hotspot(string check);
        [JSImport("pick", "world")] internal static partial string Pick(double x, double y);
        [JSImport("hasView", "world")] internal static partial bool HasView(string id);
    }

    /// <summary>
    /// App.cs for the preview: same rules, pages, texts and save format, but no server, no ads and no store. Those parts say so honestly:
    /// nothing is ever granted for an ad or a purchase that did not happen.
    /// </summary>
    public static partial class Host
    {
        private static Offline _app;
        public static void Main() { }

        [JSExport] public static void Start(string economy, string en, string de, string tr, string language, string settings, string save, string images)
        {
            _app = new Offline(economy, new Dictionary<string, string> { ["en"] = en, ["de"] = de, ["tr"] = tr }, language, settings, save, images);
            _app.Begin();
        }
        [JSExport] public static void Frame(double now) { _app.Frame(now); }
        [JSExport] public static void Resize(double w, double h, double l, double t, double r, double b) { _app.Ui.Resize((float)w, (float)h, (float)l, (float)t, (float)r, (float)b); }
        [JSExport] public static void Click(int id) { if (_app.Dom.Find(id) is Tap t) t.Invoke(); }
        [JSExport] public static void Input(int id, string value) { if (_app.Dom.Find(id) is TextField f) f.value = value; }
        [JSExport] public static bool Back() { return _app.Back(); }
        [JSExport] public static void Done(int id) { _app.World.Done(id); }
        [JSExport] public static string State() { return _app.World.State(); }
        [JSExport] public static void Pause() { _app.Pause(); }
        [JSExport] public static void Resume() { Js.Remind("[]"); }
        [JSExport] public static void MayRemind(bool allowed) { _app.MayRemind(allowed); }
        [JSExport] public static double ShortSide(double w, double h, int text) { return Ui.ShortSide((float)w, (float)h, text); }

        [JSExport] public static void Pointer(int id, string kind, int pointer, double x, double y, double inside)
        {
            VisualElement e = _app.Dom.Find(id);
            if (e == null) return;
            var at = new Vector3 { x = (float)x, y = (float)y };
            var local = new Vector3 { x = (float)inside };
            switch (kind)
            {
                case "down": e.Send(new PointerDownEvent { pointerId = pointer, position = at, localPosition = local }); break;
                case "move": e.Send(new PointerMoveEvent { pointerId = pointer, position = at, localPosition = local }); break;
                case "up": e.Send(new PointerUpEvent { pointerId = pointer, position = at, localPosition = local }); break;
                default: e.Send(new PointerCancelEvent { pointerId = pointer, position = at }); e.Send(new PointerCaptureOutEvent()); break;
            }
        }
    }

    internal sealed class Offline : IPlatform
    {
        private const string Folder = "/save";
        private sealed class Timer { public double At; public Action Run; }
        private readonly List<Timer> _timers = new List<Timer>();
        private readonly Queue<Action> _next = new Queue<Action>();
        private readonly Dictionary<string, Texture2D> _images = new Dictionary<string, Texture2D>();
        private readonly GameConfig _cfg;
        private readonly SaveStore _saves = new SaveStore(Folder);
        private readonly PlayerSettings _player;
        private readonly GameFlow _flow;
        private readonly string _imageRoot;
        private GameSession _game;
        private double _now;
        private bool _saveSoon;
        public readonly Ui Ui; public readonly WebWorld World; public readonly Dom Dom = new Dom();

        public Offline(string economy, Dictionary<string, string> texts, string language, string settings, string save, string images)
        {
            _imageRoot = images;
            Display.Bounds = e => { int id = Dom.Id(e); if (id == 0) return default; double[] r = Js.Bounds(id); return new Rect { x = (float)r[0], y = (float)r[1], width = (float)r[2], height = (float)r[3] }; };
            Display.Scroll = e => Dom.Id(e) == 0 ? 0f : (float)Js.Scroll(Dom.Id(e));
            Display.ScrollTo = (e, y) => { if (Dom.Id(e) != 0) Js.ScrollTo(Dom.Id(e), y); };
            Display.Later = a => _next.Enqueue(a);

            _player = string.IsNullOrEmpty(settings) ? new PlayerSettings() : Json.Read<PlayerSettings>(settings) ?? new PlayerSettings();
            var loc = new Localizer(l => texts[l], _player.Language ?? language);
            _player.Language = loc.Language;
            _player.PrivacyAnswered = true; // that page speaks of our server and of ads, and this build has neither
            _cfg = GameConfig.Parse(economy);
            if (!string.IsNullOrEmpty(save)) File.WriteAllText(Path.Combine(Folder, "save.json"), save);
            Adopt(_saves.Read() ?? GameSession.NewSave(_cfg, Seed()));
            World = new WebWorld(() => _game);
            Ui = new Ui(this, World, loc, _player);
            _flow = new GameFlow(Ui, _game);
        }

        /// <summary>Separate, because the shop asks back for its state while the first page is built.</summary>
        public void Begin() { ApplySettings(); _flow.Start(); }

        private static ulong Seed() { return BitConverter.ToUInt64(Guid.NewGuid().ToByteArray(), 0); }

        private void Adopt(SaveData save)
        {
            _game = new GameSession(_cfg, save, new SystemClock());
            _game.Analytics.Enabled = false; // there is no server to send anything to
            _flow?.Bind(_game);
        }

        public void Frame(double now)
        {
            _now = now;
            for (int i = 0; i < _timers.Count; i++)
            {
                if (_timers[i].At > now) continue;
                Timer t = _timers[i];
                _timers.RemoveAt(i--);
                t.Run();
            }
            Draw();
            if (_next.Count > 0) { for (int n = _next.Count; n > 0; n--) _next.Dequeue()(); Draw(); }
            Ui.Tick();
            Draw();
            if (_saveSoon) { _saveSoon = false; Write(); }
        }

        private void Draw() { string ops = Dom.Sync(Ui.Root); if (ops != null) Js.Dom(ops); }

        public bool Back()
        {
            bool open = Ui.DialogOpen || Ui.Current != null || Ui.Sheet != null;
            Ui.Back();
            return open;
        }

        public void Write()
        {
            // The queue for the server would only grow: the preview has none.
            _game.Save.Pending.Clear();
            _saves.Write(_game.Save);
            Js.Store("save", File.ReadAllText(Path.Combine(Folder, "save.json")));
        }

        // ---------------------------------------------------------------- device

        public Texture2D Image(string path)
        {
            if (!_images.TryGetValue(path, out Texture2D t)) _images[path] = t = new Texture2D { name = _imageRoot + path + ".png" };
            return t;
        }

        public void Play(string sound) { Js.Play(sound); }
        public void Music(string track) { Js.Music(track); }
        public void Buzz() { if (_player.Vibration) Js.Buzz(); }
        public void After(float seconds, Action action) { _timers.Add(new Timer { At = _now + seconds, Run = action }); }
        public void Save() { _saveSoon = true; }
        public void OpenUrl(string url) { Ui.Error("generic"); }
        public string Version { get { return "1.0.0 preview"; } }
        public bool UpdateNeeded { get { return false; } }
        public bool HasStorePage { get { return false; } }
        public void OpenStorePage(bool review) { }
        public void AskForReview() { }
        public bool Demo { get { return true; } }
        public bool CanRemind { get { return Js.CanRemind(); } }

        private Action<bool> _asked;
        public void AllowReminders(Action<bool> done) { _asked = done; Js.AskRemind(); }
        public void MayRemind(bool allowed) { Action<bool> a = _asked; _asked = null; a?.Invoke(allowed); }

        public void Pause()
        {
            Write();
            if (_player.Reminders) Js.Remind(Json.Write(ReminderPlan.For(_game, Ui.Loc, (int)TimeZoneInfo.Local.GetUtcOffset(DateTime.UtcNow).TotalSeconds)));
        }

        public void ApplySettings()
        {
            Js.Store("settings", Json.Write(_player));
            Js.Sound(_player.Music, _player.Sound);
            Js.Quality(_player.Quality, _player.HighFrameRate);
            Js.TextSize(_player.TextSize);
            World.Calm = _player.Calm;
        }

        // ---------------------------------------------------------------- nothing here is pretended

        public bool RewardedReady { get { return false; } }
        public void ShowRewarded(string placement, Action<string> earned) { earned(null); }
        public void ShowInterstitial(Action closed) { closed(); }
        public bool AdPrivacyOptionsRequired { get { return false; } }
        public void ShowAdPrivacyOptions() { }
        public void StartServices() { }
        public bool StoreReady { get { return false; } }
        public string Price(string id) { return null; }
        public void Buy(string id, Action<BuyOutcome> done) { done(BuyOutcome.Failed); }
        public void Restore(Action<bool> done) { done(false); }
        public string PlayerId { get { return null; } }
        public bool Online { get { return false; } }
        public int PendingOperations { get { return _game.Save.Pending.Count; } }
        public Task<List<PurchaseRecord>> PurchaseHistory() { return Task.FromResult<List<PurchaseRecord>>(null); }
        public Task<string> CreateTransferCode() { return Task.FromResult<string>(null); }
        public Task<bool> RedeemTransferCode(string code) { return Task.FromResult(false); }
        public Task<SignInStatus> SignInState() { return Task.FromResult<SignInStatus>(null); }
        public Task<bool> StartSignIn(string provider) { return Task.FromResult(false); }
        public Task<SignInResult> FinishSignIn(string code, bool takeOver) { return Task.FromResult<SignInResult>(null); }
        public Task<bool> RemoveSignIn(string provider) { return Task.FromResult(false); }
        public Task<bool> ExportData() { return Task.FromResult(false); }

        public Task<bool> DeleteAccount()
        {
            _saves.Delete();
            Adopt(GameSession.NewSave(_cfg, Seed()));
            Write();
            World.Refresh();
            Ui.RefreshAll();
            return Task.FromResult(true);
        }
    }
}
