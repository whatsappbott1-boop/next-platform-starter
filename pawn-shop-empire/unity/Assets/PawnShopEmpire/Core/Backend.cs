using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace PawnShopEmpire.Core
{
    public sealed class HttpReply
    {
        /// <summary>0 means the request never got an answer.</summary>
        public int Status; public string Body;
        public bool Ok { get { return Status >= 200 && Status < 300; } }
        public bool Transient { get { return Status == 0 || Status == 408 || Status == 429 || Status >= 500; } }
    }

    /// <summary>Implemented with UnityWebRequest in the game and HttpClient in the tests.</summary>
    public interface IHttp { Task<HttpReply> Send(string method, string path, string json, string bearer); }

    public interface ICredentialStore { Credentials Load(); void Save(Credentials c); void Clear(); }

    public sealed class Credentials { public string PlayerId; public string DeviceSecret; public string AccessToken; public string RefreshToken; }

    public sealed class GuestRequest { public string DeviceSecret; public string Platform; public string AppVersion; }
    public sealed class RefreshRequest { public string RefreshToken; }
    public sealed class TokenResponse { public string PlayerId; public string AccessToken; public string RefreshToken; public bool Created; }
    public sealed class SyncRequest { public int ConfigVersion; public long BaseRevision; public List<Op> Ops; public string ClientBlob; }
    public sealed class OpResult { public string Id; public string Status; public string Error; }
    public sealed class SyncResponse { public long Revision; public List<OpResult> Results; public LedgerState State; public string ClientBlob; public int ConfigVersion; public long ServerTime; public string MinAppVersion = ""; }
    public sealed class ConfigResponse { public int Version; public GameConfig Config; }
    public sealed class PurchaseRequest { public string Store; public string ProductId; public string TransactionId; public string Receipt; }
    public sealed class PurchaseResponse { public string Status; public string Error; public long Revision; public LedgerState State; }
    public sealed class EventsRequest { public List<AnalyticsEvent> Events; }
    public sealed class TransferCodeResponse { public string Code; public int ExpiresIn; }
    public sealed class RedeemRequest { public string Code; public string DeviceSecret; public string Platform; }

    /// <summary>Typed API client: guest accounts, token refresh, and one retry after a refresh. Never throws for network failures.</summary>
    public sealed class SignInStatus { public List<string> Available = new List<string>(); public List<string> Linked = new List<string>(); }
    public sealed class SignInStart { public string Provider; }
    public sealed class SignInStarted { public string Url; public string Ticket; }
    public sealed class SignInFinish { public string Ticket; public string Code; public string DeviceSecret; public string Platform; public bool TakeOver; }
    /// <summary>Status: linked, found (another shop belongs to this account) or restored.</summary>
    public sealed class SignInResult { public string Status; public int Level; public int Day; public TokenResponse Tokens; }

    public sealed class ApiClient
    {
        private readonly IHttp _http;
        private readonly ICredentialStore _store;
        private readonly string _platform, _version;
        private Credentials _c;
        private Task<bool> _auth;

        public ApiClient(IHttp http, ICredentialStore store, string platform, string version)
        {
            _http = http; _store = store; _platform = platform; _version = version; _c = store.Load() ?? new Credentials();
        }

        public string PlayerId { get { return _c.PlayerId; } }

        public async Task<HttpReply> Call(string method, string path, object body)
        {
            string json = body == null ? null : Json.Write(body);
            if (_c.AccessToken == null && !await Authenticate()) return new HttpReply { Status = 0 };
            HttpReply r = await _http.Send(method, path, json, _c.AccessToken);
            if (r.Status != 401) return r;
            _c.AccessToken = null;
            if (!await Authenticate()) return new HttpReply { Status = 0 };
            return await _http.Send(method, path, json, _c.AccessToken);
        }

        /// <summary>Concurrent callers share one login so a refresh token is never spent twice.</summary>
        private Task<bool> Authenticate()
        {
            if (_auth == null || _auth.IsCompleted) _auth = DoAuthenticate();
            return _auth;
        }

        private async Task<bool> DoAuthenticate()
        {
            if (_c.RefreshToken != null)
            {
                HttpReply r = await _http.Send("POST", "/v1/auth/refresh", Json.Write(new RefreshRequest { RefreshToken = _c.RefreshToken }), null);
                if (r.Ok) { Adopt(Json.Read<TokenResponse>(r.Body)); return true; }
                if (r.Transient) return false;
                _c.RefreshToken = null;
            }
            if (_c.DeviceSecret == null)
            {
                _c.DeviceSecret = Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N");
                _store.Save(_c);
            }
            HttpReply g = await _http.Send("POST", "/v1/auth/guest", Json.Write(new GuestRequest { DeviceSecret = _c.DeviceSecret, Platform = _platform, AppVersion = _version }), null);
            if (!g.Ok) return false;
            Adopt(Json.Read<TokenResponse>(g.Body));
            return true;
        }

        private void Adopt(TokenResponse t)
        {
            _c.PlayerId = t.PlayerId; _c.AccessToken = t.AccessToken; _c.RefreshToken = t.RefreshToken;
            _store.Save(_c);
        }

        public async Task<GameConfig> FetchConfig(int currentVersion)
        {
            HttpReply r = await _http.Send("GET", "/v1/config?have=" + currentVersion, null, null);
            if (r.Status != 200) return null;
            GameConfig cfg = Json.Read<ConfigResponse>(r.Body).Config;
            return cfg.Validate() == null ? cfg : null;
        }

        public async Task<string> CreateTransferCode()
        {
            HttpReply r = await Call("POST", "/v1/auth/transfer-code", null);
            return r.Ok ? Json.Read<TransferCodeResponse>(r.Body).Code : null;
        }

        /// <summary>Moves this device onto the account that created the code. The caller must then restore the cloud save.</summary>
        public async Task<bool> RedeemTransferCode(string code)
        {
            string secret = Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N");
            HttpReply r = await _http.Send("POST", "/v1/auth/redeem-transfer-code", Json.Write(new RedeemRequest { Code = code, DeviceSecret = secret, Platform = _platform }), null);
            if (!r.Ok) return false;
            _c = new Credentials { DeviceSecret = secret };
            Adopt(Json.Read<TokenResponse>(r.Body));
            return true;
        }

        // Sign-in with Google or Apple. The page in the browser shows a code; only with it does the ticket in here open anything.
        private string _ticket;

        public async Task<SignInStatus> SignInState()
        {
            HttpReply r = await Call("GET", "/v1/auth/sign-in", null);
            return r.Ok ? Json.Read<SignInStatus>(r.Body) : null;
        }

        /// <summary>Returns the address to open in the browser, or null.</summary>
        public async Task<string> StartSignIn(string provider)
        {
            HttpReply r = await Call("POST", "/v1/auth/sign-in/start", new SignInStart { Provider = provider });
            if (!r.Ok) return null;
            SignInStarted s = Json.Read<SignInStarted>(r.Body);
            _ticket = s.Ticket;
            return s.Url;
        }

        /// <summary>With takeOver this device moves to the account that was found. The caller must then restore the cloud save.</summary>
        public async Task<SignInResult> FinishSignIn(string code, bool takeOver)
        {
            if (_ticket == null) return null;
            string secret = Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N");
            HttpReply r = await Call("POST", "/v1/auth/sign-in/finish", new SignInFinish { Ticket = _ticket, Code = code, DeviceSecret = secret, Platform = _platform, TakeOver = takeOver });
            if (!r.Ok) return null;
            SignInResult s = Json.Read<SignInResult>(r.Body);
            if (s.Status != "restored") return s;
            _ticket = null;
            _c = new Credentials { DeviceSecret = secret };
            Adopt(s.Tokens);
            return s;
        }

        public async Task<bool> RemoveSignIn(string provider) { return (await Call("DELETE", "/v1/auth/sign-in/" + provider, null)).Ok; }

        public async Task<bool> DeleteAccount()
        {
            HttpReply r = await Call("DELETE", "/v1/me", null);
            if (!r.Ok) return false;
            _c = new Credentials();
            _store.Clear();
            return true;
        }
    }

    public enum SyncOutcome { Synced, Offline, Deferred, Failed }

    /// <summary>
    /// Offline queue. Operations are played locally at once, stored in the save, and replayed by the server later.
    /// Ids make retries harmless; the server's ledger wins every disagreement.
    /// </summary>
    public sealed class SyncEngine
    {
        private readonly ApiClient _api;
        private readonly GameSession _game;
        private SyncResponse _held;
        private bool _busy;
        private int _deferred;

        public event Action<List<OpResult>> OperationsRejected;
        public int ServerConfigVersion { get; private set; }
        /// <summary>The oldest version of the app the server still wants to see; empty when it does not care.</summary>
        public string MinAppVersion { get; private set; } = "";

        public SyncEngine(ApiClient api, GameSession game) { _api = api; _game = game; }

        public async Task<SyncOutcome> Sync()
        {
            if (_busy) return SyncOutcome.Deferred;
            _busy = true;
            try
            {
                SyncOutcome outcome;
                do
                {
                    outcome = await SyncOnce();
                } while (outcome == SyncOutcome.Synced && _game.Save.Pending.Count > _deferred);
                if (outcome == SyncOutcome.Synced) await FlushAnalytics();
                return outcome;
            }
            finally { _busy = false; }
        }

        private async Task<SyncOutcome> SyncOnce()
        {
            if (_held != null && !ApplyHeld()) return SyncOutcome.Deferred;
            int max = _game.Cfg.Limits.MaxOpsPerSync;
            List<Op> batch = _game.Save.Pending.GetRange(0, Math.Min(max, _game.Save.Pending.Count));
            HttpReply r = await _api.Call("POST", "/v1/sync", new SyncRequest { ConfigVersion = _game.Cfg.ConfigVersion, BaseRevision = _game.Save.Revision, Ops = batch, ClientBlob = Json.Write(_game.Local) });
            if (!r.Ok) return r.Transient ? SyncOutcome.Offline : SyncOutcome.Failed;
            _held = Json.Read<SyncResponse>(r.Body);
            ServerConfigVersion = _held.ConfigVersion;
            MinAppVersion = _held.MinAppVersion ?? "";
            return ApplyHeld() ? SyncOutcome.Synced : SyncOutcome.Deferred;
        }

        /// <summary>Never swaps the ledger under an open negotiation; the answer waits until the customer has left.</summary>
        private bool ApplyHeld()
        {
            if (_game.Current != null) return false;
            SyncResponse r = _held;
            _held = null;
            var acked = new HashSet<string>();
            var rejected = new List<OpResult>();
            _deferred = 0;
            foreach (OpResult o in r.Results)
            {
                // The server is still waiting for ad-network confirmation; keep the operation and ask again next time.
                if (o.Status == "deferred") { _deferred++; continue; }
                acked.Add(o.Id);
                if (o.Status == "rejected") rejected.Add(o);
            }
            _game.Reconcile(r.State, acked, r.Revision);
            if (rejected.Count > 0) OperationsRejected?.Invoke(rejected);
            return true;
        }

        private async Task FlushAnalytics()
        {
            while (_game.Analytics.Count > 0)
            {
                List<AnalyticsEvent> batch = _game.Analytics.Peek(100);
                HttpReply r = await _api.Call("POST", "/v1/analytics/events", new EventsRequest { Events = batch });
                if (r.Transient) return;
                _game.Analytics.Remove(batch);
            }
        }

        /// <summary>Downloads the cloud save, for a new device. Reached is false when the server did not answer; the save is null when the account has no progress.</summary>
        public static async Task<(bool Reached, SaveData Save)> Restore(ApiClient api, GameConfig cfg)
        {
            HttpReply r = await api.Call("GET", "/v1/save", null);
            if (!r.Ok) return (false, null);
            SyncResponse s = Json.Read<SyncResponse>(r.Body);
            if (s.Revision == 0 || s.State == null) return (true, null);
            LocalState local = string.IsNullOrEmpty(s.ClientBlob) ? GameSession.NewSave(cfg, (ulong)s.ServerTime).Local : Json.Read<LocalState>(s.ClientBlob);
            local.Displayed.RemoveAll(d => !s.State.Items.ContainsKey(d.Uid));
            return (true, new SaveData { Ledger = s.State, Local = local, Revision = s.Revision });
        }
    }
}
