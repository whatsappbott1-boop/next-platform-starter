#if !UNITY_5_3_OR_NEWER
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Threading.Tasks;
using NUnit.Framework;

namespace PawnShopEmpire.Core.Tests
{
    /// <summary>The shipping client code against a running backend. Set PSE_BACKEND_URL to enable.</summary>
    [Category("E2E")]
    public class EndToEndTests
    {
        private sealed class NetHttp : IHttp
        {
            private readonly HttpClient _client;
            /// <summary>Simulates a dropped connection after the server has already done the work.</summary>
            public int LoseReplies; public bool Offline; public int Calls;
            public NetHttp(string url)
            {
                var handler = new HttpClientHandler { UseProxy = false };
                if (new Uri(url).IsLoopback) handler.ServerCertificateCustomValidationCallback = (a, b, c, d) => true;
                _client = new HttpClient(handler) { BaseAddress = new Uri(url) };
            }
            public async Task<HttpReply> Send(string method, string path, string json, string bearer)
            {
                if (Offline) return new HttpReply();
                Calls++;
                var m = new HttpRequestMessage(new HttpMethod(method), path);
                if (json != null) m.Content = new StringContent(json, Encoding.UTF8, "application/json");
                if (bearer != null) m.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
                HttpResponseMessage r = await _client.SendAsync(m);
                if (LoseReplies > 0 && path == "/v1/sync") { LoseReplies--; return new HttpReply(); }
                return new HttpReply { Status = (int)r.StatusCode, Body = await r.Content.ReadAsStringAsync() };
            }
        }

        private sealed class MemoryCredentials : ICredentialStore
        {
            public Credentials C;
            public Credentials Load() { return C; }
            public void Save(Credentials c) { C = c; }
            public void Clear() { C = null; }
        }

        private sealed class Device
        {
            public NetHttp Http; public MemoryCredentials Creds = new MemoryCredentials(); public ApiClient Api; public GameSession Game; public SyncEngine Sync; public FakeClock Clock; public Bot Bot;
            public List<OpResult> Rejected = new List<OpResult>();
            public Device(string url, long time, ulong seed)
            {
                Http = new NetHttp(url); Clock = new FakeClock { Time = time }; Api = new ApiClient(Http, Creds, "android", "test");
                Load(GameSession.NewSave(Repo.Config(), seed));
            }
            public void Load(SaveData save)
            {
                Game = new GameSession(Repo.Config(), save, Clock); Bot = new Bot(Game, Clock); Sync = new SyncEngine(Api, Game);
                Sync.OperationsRejected += r => Rejected.AddRange(r);
            }
        }

        private string _url; private long _start; private static ulong _seed = 100;

        [SetUp]
        public void SetUp()
        {
            _url = Environment.GetEnvironmentVariable("PSE_BACKEND_URL");
            if (string.IsNullOrEmpty(_url)) Assert.Ignore("PSE_BACKEND_URL is not set");
            _start = DateTimeOffset.UtcNow.ToUnixTimeSeconds() - 12 * 86400;
        }

        private Device NewDevice() { return new Device(_url, _start, _seed++); }

        [Test]
        public async Task OfflinePlayReachesTheServerUnchanged()
        {
            Device d = NewDevice();
            d.Http.Offline = true;
            for (int i = 0; i < 12; i++) d.Bot.PlayDay();
            Assert.AreEqual(SyncOutcome.Offline, await d.Sync.Sync());
            int ops = d.Game.Save.Pending.Count;
            Assert.Greater(ops, 120);
            string before = Json.Write(d.Game.Ledger);
            d.Http.Offline = false;
            Assert.AreEqual(SyncOutcome.Synced, await d.Sync.Sync());
            Assert.IsEmpty(d.Rejected);
            Assert.IsEmpty(d.Game.Save.Pending);
            Assert.AreEqual(Sorted(before), Sorted(Json.Write(d.Game.Ledger)));
            Assert.AreEqual(0, d.Game.Analytics.Count);
        }

        [Test]
        public async Task LostRepliesNeverPayTwice()
        {
            Device d = NewDevice();
            d.Bot.PlayDay(); d.Bot.PlayDay();
            string expected = Json.Write(d.Game.Ledger);
            d.Http.LoseReplies = 3;
            for (int i = 0; i < 3; i++) Assert.AreEqual(SyncOutcome.Offline, await d.Sync.Sync());
            Assert.AreEqual(SyncOutcome.Synced, await d.Sync.Sync());
            Assert.IsEmpty(d.Rejected);
            Assert.AreEqual(Sorted(expected), Sorted(Json.Write(d.Game.Ledger)));
        }

        [Test]
        public async Task EditedSavesAreCorrected()
        {
            Device d = NewDevice();
            d.Bot.PlayDay();
            await d.Sync.Sync();
            long honest = d.Game.Ledger.Cash;
            d.Game.Ledger.Cash += 1000000; d.Game.Ledger.Gems += 5000;
            Assert.IsNull(d.Game.BuyUpgrade("cabinets"));
            Assert.IsNull(d.Game.ExchangeGems("cash_l"));
            Assert.AreEqual(SyncOutcome.Synced, await d.Sync.Sync());
            Assert.Less(d.Game.Ledger.Cash, honest + 1);
            Assert.Less(d.Game.Ledger.Gems, 120);
            Assert.IsTrue(d.Rejected.Any(r => r.Error == "insufficient_gems"));
        }

        [Test]
        public async Task TwoDevicesConverge()
        {
            Device a = NewDevice();
            a.Bot.PlayDay(); a.Bot.PlayDay();
            await a.Sync.Sync();
            string code = await a.Api.CreateTransferCode();
            Device b = NewDevice();
            Assert.IsFalse(await b.Api.RedeemTransferCode("AAAAA-AAAAA"));
            Assert.IsTrue(await b.Api.RedeemTransferCode(code));
            Assert.AreEqual(a.Api.PlayerId, b.Api.PlayerId);
            b.Load((await SyncEngine.Restore(b.Api, Repo.Config())).Save);
            Assert.AreEqual(Sorted(Json.Write(a.Game.Ledger)), Sorted(Json.Write(b.Game.Ledger)));
            b.Clock.Time = a.Clock.Time + 60;

            // Both play offline from the same point, then meet.
            a.Bot.PlayDay(); b.Bot.PlayDay();
            Assert.AreEqual(SyncOutcome.Synced, await b.Sync.Sync());
            Assert.AreEqual(SyncOutcome.Synced, await a.Sync.Sync());
            Assert.AreEqual(SyncOutcome.Synced, await b.Sync.Sync());
            Assert.AreEqual(Sorted(Json.Write(a.Game.Ledger)), Sorted(Json.Write(b.Game.Ledger)));
            foreach (DisplaySlot s in a.Game.Local.Displayed) Assert.IsTrue(a.Game.Ledger.Items.ContainsKey(s.Uid));
            a.Bot.PlayDay();
            Assert.AreEqual(SyncOutcome.Synced, await a.Sync.Sync());
        }

        [Test]
        public async Task ExpiredTokensRecoverSilently()
        {
            Device d = NewDevice();
            d.Bot.PlayDay();
            await d.Sync.Sync();
            string id = d.Api.PlayerId;
            d.Creds.C.AccessToken = "expired";
            Assert.AreEqual(SyncOutcome.Synced, await d.Sync.Sync());
            d.Creds.C.AccessToken = null; d.Creds.C.RefreshToken = "revoked-revoked-revoked-revoked-revoked";
            Assert.AreEqual(SyncOutcome.Synced, await d.Sync.Sync());
            Assert.AreEqual(id, d.Api.PlayerId);
            Assert.IsTrue(await d.Api.DeleteAccount());
            Assert.IsNull(d.Creds.C);
        }

        [Test]
        public async Task AnswersWaitForTheCustomerToLeave()
        {
            Device d = NewDevice();
            Encounter e = d.Game.NextCustomer();
            Assert.AreEqual(SyncOutcome.Deferred, await d.Sync.Sync());
            Assert.AreSame(e, d.Game.Current);
            d.Game.Decline(); d.Game.ClearEncounter();
            Assert.AreEqual(SyncOutcome.Synced, await d.Sync.Sync());
        }

        [Test]
        public async Task UnverifiedPurchasesGrantNothing()
        {
            Device d = NewDevice();
            var confirmed = new List<string>();
            var shop = new PurchaseCoordinator(d.Api, d.Game, new FakeStore(confirmed), () => { });
            PurchaseResult r = await shop.OnStorePurchase(new PendingPurchase { Store = "google", ProductId = "mega_pack", TransactionId = "fake", Receipt = "{}" });
            // "Waiting" on a server without store credentials, "Invalid" on one that can tell the receipt is junk.
            Assert.That(r, Is.EqualTo(PurchaseResult.WaitingForServer).Or.EqualTo(PurchaseResult.Invalid));
            Assert.AreEqual(r == PurchaseResult.WaitingForServer ? 1 : 0, d.Game.Save.Purchases.Count);
            Assert.AreEqual(20, d.Game.Ledger.Gems);
            Assert.IsEmpty(confirmed);
        }

        private sealed class FakeStore : IStoreAdapter { private readonly List<string> _c; public FakeStore(List<string> c) { _c = c; } public void Confirm(string p, string t) { _c.Add(t); } }

        [Test]
        public async Task RemoteConfigIsServed()
        {
            Device d = NewDevice();
            GameConfig live = await d.Api.FetchConfig(0);
            Assert.IsNotNull(live);
            Assert.IsNull(await d.Api.FetchConfig(live.ConfigVersion), "304 when current");
        }

        /// <summary>Key order carries no meaning in JSON objects.</summary>
        private static string Sorted(string json) { return Sort(Newtonsoft.Json.Linq.JToken.Parse(json)).ToString(Newtonsoft.Json.Formatting.None); }
        private static Newtonsoft.Json.Linq.JToken Sort(Newtonsoft.Json.Linq.JToken t)
        {
            if (t is Newtonsoft.Json.Linq.JObject o) return new Newtonsoft.Json.Linq.JObject(o.Properties().OrderBy(p => p.Name, StringComparer.Ordinal).Select(p => new Newtonsoft.Json.Linq.JProperty(p.Name, Sort(p.Value))));
            if (t is Newtonsoft.Json.Linq.JArray a) return new Newtonsoft.Json.Linq.JArray(a.Select(Sort));
            return t;
        }
    }
}
#endif
