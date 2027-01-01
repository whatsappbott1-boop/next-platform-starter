using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using PawnShopEmpire.Core;
using UnityEngine;

namespace PawnShopEmpire.UI
{
    /// <summary>The 3D shop as the interface sees it. Callbacks always arrive on the main thread and exactly once.</summary>
    public interface IWorld
    {
        void ShowStreet();
        void SetCamera(string id);
        /// <summary>False for a view of something that is not built yet.</summary>
        bool HasView(string id);
        /// <summary>Edges of the screen part that no panel covers, 0..1 from the top left. The view is centred in it.</summary>
        void SetFrame(float left, float top, float right, float bottom);
        /// <summary>Rebuilds shelves, storage and upgrade set pieces from the ledger.</summary>
        void Refresh();
        void Enter(Encounter e, Action arrived);
        void React(Encounter e, Reply reply);
        void Think(Encounter e);
        void Leave(Encounter e, Action gone);
        void BeginInspection(OwnedItem item);
        void EndInspection();
        void OrbitInspection(Vector2 delta);
        void ZoomInspection(float factor);
        /// <summary>Turns the inspected item so that the spot faces the player.</summary>
        void FocusHotspot(string check);
        /// <summary>Position of a check's hotspot, 0..1 from the top left of the screen. False when it faces away.</summary>
        bool Hotspot(string check, out Vector2 at);
        /// <summary>What was tapped: "item:uid", "customer", "storage", "bench", "office" or null.</summary>
        string Pick(Vector2 at);
    }

    public sealed class StoreEntry { public string Id; public string Price; }
    public enum BuyOutcome { Completed, Pending, Cancelled, Failed }
    public sealed class PurchaseRecord { public string ProductId; public string Store; public string OrderId; public long At; }

    /// <summary>Everything outside the game rules and the 3D shop: device, ads, store, account.</summary>
    public interface IPlatform
    {
        Texture2D Image(string path);
        void Play(string sound);
        void Music(string track);
        void Buzz();
        void After(float seconds, Action action);
        void Save();
        void ApplySettings();
        void OpenUrl(string url);
        string Version { get; }
        /// <summary>The server no longer supports this version, or asks for a newer one.</summary>
        bool UpdateNeeded { get; }
        /// <summary>False while the address of the store page is not known.</summary>
        bool HasStorePage { get; }
        void OpenStorePage(bool review);
        /// <summary>The phone's own rating window, where it has one. It may decide not to appear.</summary>
        void AskForReview();
        /// <summary>A build without server, ads and store. Pages leave those parts out instead of showing dead buttons.</summary>
        bool Demo { get; }
        bool CanRemind { get; }
        /// <summary>Asks the phone for permission when needed. Calls back with what is allowed now.</summary>
        void AllowReminders(Action<bool> done);

        bool RewardedReady { get; }
        /// <summary>Calls back with the ad network's nonce when the reward was earned, or null when it was not.</summary>
        void ShowRewarded(string placement, Action<string> earned);
        void ShowInterstitial(Action closed);
        bool AdPrivacyOptionsRequired { get; }
        void ShowAdPrivacyOptions();
        /// <summary>Runs after the player has answered the privacy screen: ad consent form, then SDK start-up.</summary>
        void StartServices();

        bool StoreReady { get; }
        string Price(string iapId);
        void Buy(string iapId, Action<BuyOutcome> done);
        void Restore(Action<bool> done);

        string PlayerId { get; }
        bool Online { get; }
        int PendingOperations { get; }
        Task<List<PurchaseRecord>> PurchaseHistory();
        Task<string> CreateTransferCode();
        Task<bool> RedeemTransferCode(string code);
        Task<SignInStatus> SignInState();
        /// <summary>Opens the provider's page in the browser.</summary>
        Task<bool> StartSignIn(string provider);
        Task<SignInResult> FinishSignIn(string code, bool takeOver);
        Task<bool> RemoveSignIn(string provider);
        Task<bool> ExportData();
        Task<bool> DeleteAccount();
    }

    /// <summary>Device preferences. Kept apart from the save so that restoring a cloud save never changes the language.</summary>
    public sealed class PlayerSettings
    {
        public string Language; public bool Music = true; public bool Sound = true; public bool Vibration = true;
        /// <summary>auto, low or high.</summary>
        public string Quality = "auto";
        public bool HighFrameRate = true; public bool PrivacyAnswered; public bool Analytics;
        /// <summary>100, 112 or 125 percent.</summary>
        public int TextSize = 100;
        /// <summary>Cuts instead of camera moves, no button animation.</summary>
        public bool Calm;
        public bool Reminders; public bool RemindersAsked; public bool ReviewAsked;
    }
}
