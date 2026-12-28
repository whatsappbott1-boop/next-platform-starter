using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace PawnShopEmpire.Core
{
    public sealed class PendingPurchase { public string Store; public string ProductId; public string TransactionId; public string Receipt; }
    public enum PurchaseResult { Granted, AlreadyGranted, WaitingForServer, Invalid }

    /// <summary>The store side. Confirming finishes the transaction; until then Google and Apple re-deliver it on every launch.</summary>
    public interface IStoreAdapter { void Confirm(string storeProductId, string transactionId); }

    /// <summary>
    /// A store callback is only a claim. It is persisted, sent to the backend, and paid out from the ledger the backend returns.
    /// </summary>
    public sealed class PurchaseCoordinator
    {
        private readonly ApiClient _api;
        private readonly GameSession _game;
        private readonly IStoreAdapter _store;
        private readonly Action _save;
        private readonly HashSet<string> _inFlight = new HashSet<string>();

        public event Action<PendingPurchase, PurchaseResult> Completed;

        public PurchaseCoordinator(ApiClient api, GameSession game, IStoreAdapter store, Action save) { _api = api; _game = game; _store = store; _save = save; }

        public Task<PurchaseResult> OnStorePurchase(PendingPurchase p)
        {
            if (!_game.Save.Purchases.Exists(x => x.TransactionId == p.TransactionId))
            {
                _game.Save.Purchases.Add(p);
                _save();
            }
            return Verify(p);
        }

        /// <summary>Retry everything unverified; call on launch and when connectivity returns.</summary>
        public async Task RetryPending() { foreach (PendingPurchase p in _game.Save.Purchases.ToArray()) await Verify(p); }

        private async Task<PurchaseResult> Verify(PendingPurchase p)
        {
            if (!_inFlight.Add(p.TransactionId)) return PurchaseResult.WaitingForServer;
            try
            {
                HttpReply r = await _api.Call("POST", "/v1/purchases/verify", new PurchaseRequest { Store = p.Store, ProductId = p.ProductId, TransactionId = p.TransactionId, Receipt = p.Receipt });
                PurchaseResult result;
                if (r.Ok)
                {
                    PurchaseResponse body = Json.Read<PurchaseResponse>(r.Body);
                    if (body.Status == "pending") return Report(p, PurchaseResult.WaitingForServer);
                    // Not tied to an open customer: only currencies and entitlements can differ, items are untouched by a grant.
                    _game.Reconcile(body.State, new HashSet<string>(), body.Revision);
                    _store.Confirm(p.ProductId, p.TransactionId);
                    result = body.Status == "granted" ? PurchaseResult.Granted : PurchaseResult.AlreadyGranted;
                    _game.Analytics.Log("iap_completed", "product", p.ProductId, "status", body.Status);
                }
                else if (r.Status == 422)
                {
                    // Rejected for good. Left unconfirmed on purpose: Google refunds unacknowledged purchases by itself.
                    result = PurchaseResult.Invalid;
                    _game.Analytics.Log("iap_rejected", "product", p.ProductId);
                }
                else return Report(p, PurchaseResult.WaitingForServer);
                _game.Save.Purchases.RemoveAll(x => x.TransactionId == p.TransactionId);
                _save();
                return Report(p, result);
            }
            finally { _inFlight.Remove(p.TransactionId); }
        }

        private PurchaseResult Report(PendingPurchase p, PurchaseResult r) { Completed?.Invoke(p, r); return r; }
    }
}
