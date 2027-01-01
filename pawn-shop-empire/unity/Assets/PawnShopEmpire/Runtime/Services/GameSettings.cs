using System;
using UnityEngine;

namespace PawnShopEmpire.Services
{
    /// <summary>Addresses and public ids of one build. Holds no secrets: everything in here can be read out of the shipped app.</summary>
    [CreateAssetMenu(menuName = "Pawn Shop Empire/Game Settings")]
    public sealed class GameSettings : ScriptableObject
    {
        [Tooltip("Base address of the self-hosted backend, without a trailing slash. Empty: the game runs offline only.")]
        public string ApiUrl = "";
        public string PrivacyUrl = "";
        public string TermsUrl = "";
        [Tooltip("The number in the App Store address. Apple gives it out when the app is created in App Store Connect.")]
        public string AppleAppId = "";

        [Serializable] public sealed class AdUnits { public string Rewarded = ""; public string Interstitial = ""; }
        [Header("AdMob ad unit ids (the app ids live in the Google Mobile Ads settings)")]
        public AdUnits Android = new AdUnits();
        public AdUnits Ios = new AdUnits();

        public AdUnits Ads { get { return Application.platform == RuntimePlatform.IPhonePlayer ? Ios : Android; } }
    }
}
