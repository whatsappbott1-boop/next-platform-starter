using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using PawnShopEmpire.Core;
using PawnShopEmpire.UI;
using UnityEngine;
using UnityEngine.UIElements;

namespace PawnShopEmpire.UiTests
{
    public sealed class FakeClock : IClock { public long Now = 1767225600; public long UnixNow { get { return Now; } } }

    /// <summary>Stands in for the 3D shop: remembers what it was told and answers at the next <see cref="Harness.Pump"/>.</summary>
    public sealed class FakeWorld : IWorld
    {
        public readonly Harness H; public string Camera = ""; public OwnedItem Inspecting; public int Inside; public string NextPick;
        public FakeWorld(Harness h) { H = h; }
        public void ShowStreet() { Camera = "street"; }
        public void SetCamera(string id) { if (!HasView(id)) throw new Exception("nothing to see at " + id); Camera = id; }
        public bool HasView(string id) { if (!id.StartsWith("display_", StringComparison.Ordinal)) return true; int c = H.Game.Ledger.UpgradeLevel("cabinets"); return c >= Array.IndexOf(new[] { "display_left", "display_left_b", "display_left_c", "display_window", "display_right", "display_right_b", "display_middle" }, id) && (H.Ui.Portrait || id[id.Length - 2] != '_'); }
        public void SetFrame(float left, float top, float right, float bottom) { }
        public void FocusHotspot(string check) { if (Inspecting == null) throw new Exception("nothing to turn"); }
        public void Refresh() { }
        public void Enter(Encounter e, Action arrived) { Inside++; if (Inside > 1) throw new Exception("two customers at the counter"); H.Later(arrived); }
        public void React(Encounter e, Reply reply) { }
        public void Think(Encounter e) { }
        public void Leave(Encounter e, Action gone) { H.Later(() => { Inside--; gone(); }); }
        public void BeginInspection(OwnedItem item) { if (Inspecting != null) throw new Exception("already inspecting"); Inspecting = item ?? throw new Exception("no item"); }
        public void EndInspection() { Inspecting = null; }
        public void OrbitInspection(Vector2 delta) { }
        public void ZoomInspection(float factor) { }
        public bool Hotspot(string check, out Vector2 at)
        {
            int i = Array.IndexOf(H.Game.Cfg.Product(Inspecting.ProductId).Checks, check);
            at = H.Ui.Portrait ? new Vector2(0.3f + 0.2f * (i % 3), 0.2f + 0.09f * (i / 3 + i % 2)) : new Vector2(0.14f + 0.13f * (i % 3), 0.4f + 0.2f * (i / 3 + i % 2));
            return true;
        }
        public string Pick(Vector2 at) { return NextPick; }
    }

    public sealed class FakePlatform : IPlatform
    {
        public readonly Harness H; public readonly List<string> Sounds = new List<string>(); public readonly List<string> MissingImages = new List<string>();
        public bool AdsWork = true, StoreWorks = true, Net = true; public int Interstitials, Saves; public bool Started; public BuyOutcome Outcome = BuyOutcome.Completed;
        public FakePlatform(Harness h) { H = h; }
        public Texture2D Image(string path)
        {
            string f = Path.Combine(Harness.Assets, "Resources", path + ".png");
            if (!File.Exists(f)) { MissingImages.Add(path); return null; }
            return new Texture2D { name = "file://" + f };
        }
        public void Play(string sound) { Sounds.Add(sound); if (!File.Exists(Path.Combine(Harness.Assets, "Audio", sound + ".ogg"))) throw new Exception("no such sound: " + sound); }
        public void Music(string track) { Play(track); }
        public void Buzz() { }
        public void After(float seconds, Action action) { H.Later(action); }
        public void Save() { Saves++; }
        public void ApplySettings() { }
        public void OpenUrl(string url) { }
        public string Version { get { return "1.0.0"; } }
        public bool UpdateNeeded { get; set; }
        public bool HasStorePage { get; set; } = true;
        public int StorePages, Reviews;
        public void OpenStorePage(bool review) { StorePages++; }
        public void AskForReview() { Reviews++; }
        public bool Demo { get; set; }
        public bool CanRemind { get; set; }
        public bool PhoneAllows = true; public int Asked;
        public void AllowReminders(Action<bool> done) { Asked++; done(PhoneAllows); }
        public bool RewardedReady { get { return AdsWork; } }
        public void ShowRewarded(string placement, Action<string> earned) { earned(H.EarnReward ? Guid.NewGuid().ToString("N") : null); }
        public void ShowInterstitial(Action closed) { Interstitials++; AdPolicy.RecordInterstitial(H.Game); closed(); }
        public bool AdPrivacyOptionsRequired { get { return true; } }
        public void ShowAdPrivacyOptions() { }
        public void StartServices() { Started = true; }
        public bool StoreReady { get { return StoreWorks; } }
        public string Price(string id) { return "$" + H.Game.Cfg.IapProduct(id).Usd.ToString(System.Globalization.CultureInfo.InvariantCulture); }
        public void Buy(string id, Action<BuyOutcome> done) { done(Outcome); }
        public void Restore(Action<bool> done) { done(Net); }
        public string PlayerId { get { return "a1b2c3d4"; } }
        public bool Online { get { return Net; } }
        public int PendingOperations { get { return H.Game.Save.Pending.Count; } }
        public Task<List<PurchaseRecord>> PurchaseHistory() { return Task.FromResult(Net ? new List<PurchaseRecord> { new PurchaseRecord { ProductId = "value_pack", Store = "google", At = 1767225600 } } : null); }
        public Task<string> CreateTransferCode() { return Task.FromResult(Net ? "K7QM2XPD" : null); }
        public Task<bool> RedeemTransferCode(string code) { return Task.FromResult(Net); }
        public SignInStatus SignIn = new SignInStatus { Available = { "google", "apple" } };
        public string Found; public string OpenedPage;
        public Task<SignInStatus> SignInState() { return Task.FromResult(Net ? SignIn : null); }
        public Task<bool> StartSignIn(string provider) { OpenedPage = provider; return Task.FromResult(Net); }
        public Task<SignInResult> FinishSignIn(string code, bool takeOver)
        {
            if (!Net || code != "GOOD22") return Task.FromResult<SignInResult>(null);
            if (Found != null) return Task.FromResult(new SignInResult { Status = takeOver ? "restored" : "found", Day = 31, Level = 12 });
            SignIn.Linked.Add(OpenedPage);
            return Task.FromResult(new SignInResult { Status = "linked" });
        }
        public Task<bool> RemoveSignIn(string provider) { SignIn.Linked.Remove(provider); return Task.FromResult(Net); }
        public Task<bool> ExportData() { return Task.FromResult(Net); }
        public Task<bool> DeleteAccount() { return Task.FromResult(Net); }
    }

    /// <summary>The game's real pages and flow on top of fakes. Tests act only by tapping elements that a player could tap.</summary>
    public sealed class Harness
    {
        public static readonly string Assets = Path.GetFullPath(Path.Combine(Root(), "unity/Assets/PawnShopEmpire"));
        public static string Root()
        {
            string d = AppContext.BaseDirectory;
            while (!Directory.Exists(Path.Combine(d, "unity/Assets/PawnShopEmpire"))) d = Path.GetDirectoryName(d);
            return d;
        }

        private readonly Queue<Action> _later = new Queue<Action>();
        public readonly FakeClock Clock = new FakeClock();
        public readonly FakeWorld World; public readonly FakePlatform Platform; public readonly Ui Ui; public readonly GameFlow Flow; public readonly Localizer Loc;
        public bool EarnReward = true;
        public GameSession Game { get { return Flow.Game; } }

        public Harness(string language = "en", ulong seed = 7, bool privacyAnswered = true, bool tutorialDone = true, Action<GameSession> prepare = null)
        {
            GameConfig cfg = GameConfig.Parse(File.ReadAllText(Path.Combine(Assets, "Resources/Config/economy.json")));
            var session = new GameSession(cfg, GameSession.NewSave(cfg, seed), Clock);
            session.Local.TutorialDone = tutorialDone;
            prepare?.Invoke(session);
            Loc = new Localizer(l => File.ReadAllText(Path.Combine(Assets, "Resources/Localization", l + ".json")), language);
            World = new FakeWorld(this); Platform = new FakePlatform(this);
            Ui = new Ui(Platform, World, Loc, new PlayerSettings { Language = language, PrivacyAnswered = privacyAnswered });
            Flow = new GameFlow(Ui, session);
            Flow.Start();
        }

        public void Later(Action a) { _later.Enqueue(a); }
        public void Pump() { for (int i = 0; i < 20 && _later.Count > 0; i++) { int n = _later.Count; while (n-- > 0) _later.Dequeue()(); } Clock.Now += 7; Ui.Tick(); }

        public VisualElement Find(string name) { return Ui.Root.Q(name); }

        /// <summary>The topmost visible layer blocks what is under it, as it does on the device.</summary>
        public bool CanTap(string name)
        {
            VisualElement e = Find(name);
            if (!(e is Tap t) || t.Blocked) return false;
            string layer = Layer(e);
            if (Ui.DialogOpen) return layer == "dialogs";
            if (Ui.Current != null) return layer == "pages";
            return true;
        }

        private static string Layer(VisualElement e) { while (e != null && !new[] { "hud", "sheet", "pages", "dialogs" }.Contains(e.name)) e = e.parent; return e?.name; }

        public void Tap(string name)
        {
            VisualElement e = Find(name) ?? throw new Exception("not on screen: " + name + "\n" + Names());
            if (!CanTap(name)) throw new Exception("cannot be tapped now: " + name);
            ((Tap)e).Invoke();
            Check();
        }

        public bool TryTap(string name) { if (!CanTap(name)) return false; Tap(name); return true; }
        public string Names() { return string.Join(" ", Ui.Root.All().Where(e => e is Tap && e.name != null).Select(e => e.name + (((Tap)e).Blocked ? "(off)" : ""))); }
        public IEnumerable<string> Texts() { return Ui.Root.All().OfType<TextElement>().Select(t => t.text); }

        /// <summary>No page may ever show a missing text, an unfilled placeholder or a missing picture.</summary>
        public void Check()
        {
            foreach (string t in Texts())
            {
                if (t == null) throw new Exception("null text");
                if (t.StartsWith("#", StringComparison.Ordinal)) throw new Exception("missing text " + t);
                if (t.Contains("{0}") || t.Contains("{1}")) throw new Exception("unfilled text: " + t);
            }
            if (Platform.MissingImages.Count > 0) throw new Exception("missing images: " + string.Join(", ", Platform.MissingImages.Distinct()));
        }

        public void Shot(string name)
        {
            string dir = Path.Combine(Root(), "ui-tests/out");
            Directory.CreateDirectory(dir);
            Ui.Tick();
            File.WriteAllText(Path.Combine(dir, name + ".html"), "<!--camera:" + World.Camera + (World.Inspecting != null ? " item:" + World.Inspecting.ProductId : "") + "-->" + Html.Write(Ui.Root));
        }
    }
}
