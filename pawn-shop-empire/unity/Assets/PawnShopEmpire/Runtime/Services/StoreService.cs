using System;
using PawnShopEmpire.Core;
using PawnShopEmpire.UI;
using UnityEngine;
#if PSE_IAP
using UnityEngine.Purchasing;
using UnityEngine.Purchasing.Extension;
#endif

namespace PawnShopEmpire.Services
{
    /// <summary>
    /// Google Play and App Store through Unity IAP. A purchase stays pending in the store until our backend has verified the receipt
    /// and credited it; only then is it confirmed. If the app dies in between, the store delivers it again at the next launch.
    /// </summary>
    public sealed class StoreService : IStoreAdapter
#if PSE_IAP
        , IDetailedStoreListener
#endif
    {
#if PSE_IAP
        public static bool Installed { get { return true; } }
#else
        public static bool Installed { get { return false; } }
#endif
        private readonly GameConfig _cfg;
        private readonly Action<string, string> _log;
        private Func<PendingPurchase, System.Threading.Tasks.Task<PurchaseResult>> _verify;
        private Action<BuyOutcome> _buying;
        private string _buyingId;

        /// <summary>The store page should be drawn again: prices arrived or something was credited outside a purchase dialog.</summary>
        public event Action Changed;
        public event Action<string> CreditedLater;

        public StoreService(GameConfig cfg, Action<string, string> log) { _cfg = cfg; _log = log; }

        /// <summary>Receives store claims. Replaced when the player moves to another account.</summary>
        public void Attach(PurchaseCoordinator coordinator) { _verify = coordinator.OnStorePurchase; }

        private void Finish(string productId, BuyOutcome outcome)
        {
            Action<BuyOutcome> done = _buying;
            if (done == null || _buyingId != productId)
            {
                if (outcome == BuyOutcome.Completed) CreditedLater?.Invoke(productId);
                Changed?.Invoke();
                return;
            }
            _buying = null; _buyingId = null;
            done(outcome);
        }

#if PSE_IAP
        private IStoreController _controller;
        private IExtensionProvider _extensions;
        private bool _starting;
        private float _retryAt, _retryDelay = 5f;

        public bool Ready { get { return _controller != null; } }

        public void Start()
        {
            if (_controller != null || _starting) return;
            _starting = true;
            ConfigurationBuilder b = ConfigurationBuilder.Instance(StandardPurchasingModule.Instance());
            foreach (IapConfig p in _cfg.Iap) b.AddProduct(p.Id, p.Kind == "consumable" ? ProductType.Consumable : ProductType.NonConsumable);
            UnityPurchasing.Initialize(this, b);
        }

        public void Tick()
        {
            if (_controller != null || _starting || _retryAt <= 0f || Time.unscaledTime < _retryAt) return;
            _retryAt = 0f;
            Start();
        }

        public void OnInitialized(IStoreController controller, IExtensionProvider extensions)
        {
            _controller = controller; _extensions = extensions; _starting = false; _retryDelay = 5f;
            extensions.GetExtension<IAppleExtensions>()?.RegisterPurchaseDeferredListener(p => Finish(p.definition.id, BuyOutcome.Pending));
            Changed?.Invoke();
        }

        public void OnInitializeFailed(InitializationFailureReason error) { OnInitializeFailed(error, null); }

        public void OnInitializeFailed(InitializationFailureReason error, string message)
        {
            _starting = false;
            _log("store_unavailable", error + " " + message);
            _retryAt = Time.unscaledTime + _retryDelay;
            _retryDelay = Mathf.Min(_retryDelay * 2f, 600f);
        }

        public string Price(string id) { return _controller?.products.WithID(id)?.metadata?.localizedPriceString; }

        public void Buy(string id, Action<BuyOutcome> done)
        {
            Product p = _controller?.products.WithID(id);
            if (p == null || !p.availableToPurchase || _buying != null) { done(BuyOutcome.Failed); return; }
            _buying = done; _buyingId = id;
            _controller.InitiatePurchase(p);
        }

        public PurchaseProcessingResult ProcessPurchase(PurchaseEventArgs args)
        {
            Verify(args.purchasedProduct);
            // Confirmed later, in Confirm, once the backend has credited it.
            return PurchaseProcessingResult.Pending;
        }

        private async void Verify(Product p)
        {
            var claim = new PendingPurchase { Store = Application.platform == RuntimePlatform.IPhonePlayer ? "apple" : "google", ProductId = p.definition.id, TransactionId = p.transactionID, Receipt = p.receipt };
            try
            {
                PurchaseResult r = await _verify(claim);
                Finish(p.definition.id, r == PurchaseResult.Granted || r == PurchaseResult.AlreadyGranted ? BuyOutcome.Completed : r == PurchaseResult.WaitingForServer ? BuyOutcome.Pending : BuyOutcome.Failed);
            }
            catch (Exception e)
            {
                Debug.LogException(e);
                Finish(p.definition.id, BuyOutcome.Pending);
            }
        }

        public void Confirm(string storeProductId, string transactionId)
        {
            Product p = _controller?.products.WithID(storeProductId);
            if (p != null) _controller.ConfirmPendingPurchase(p);
        }

        public void OnPurchaseFailed(Product product, PurchaseFailureReason reason) { Failed(product, reason, null); }
        public void OnPurchaseFailed(Product product, PurchaseFailureDescription d) { Failed(product, d.reason, d.message); }

        private void Failed(Product product, PurchaseFailureReason reason, string message)
        {
            if (reason != PurchaseFailureReason.UserCancelled) _log("iap_failed", product?.definition.id + ": " + reason + " " + message);
            if (product != null) Finish(product.definition.id, reason == PurchaseFailureReason.UserCancelled ? BuyOutcome.Cancelled : BuyOutcome.Failed);
        }

        /// <summary>Both stores deliver owned non-consumables again through ProcessPurchase. The backend credits them only if they are missing.</summary>
        public void Restore(Action<bool> done)
        {
            if (_extensions == null) { done(false); return; }
            if (Application.platform == RuntimePlatform.IPhonePlayer) _extensions.GetExtension<IAppleExtensions>().RestoreTransactions((ok, error) => { if (!ok) _log("restore_failed", error); done(ok); });
            else if (Application.platform == RuntimePlatform.Android) _extensions.GetExtension<IGooglePlayStoreExtensions>().RestoreTransactions((ok, error) => { if (!ok) _log("restore_failed", error); done(ok); });
            else done(true);
        }
#else
        public bool Ready { get { return false; } }
        public void Start() { _log("store_unavailable", "Unity IAP package is not installed for " + _cfg.Iap.Length + " products"); }
        public void Tick() { }
        public string Price(string id) { return null; }
        public void Buy(string id, Action<BuyOutcome> done) { _buying = done; _buyingId = id; Finish(id, BuyOutcome.Failed); }
        public void Confirm(string storeProductId, string transactionId) { }
        public void Restore(Action<bool> done) { done(false); }
#endif
    }
}
