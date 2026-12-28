using System;
using UnityEngine;
#if PSE_ADMOB
using System.Collections.Generic;
using GoogleMobileAds.Api;
using GoogleMobileAds.Common;
using GoogleMobileAds.Ump.Api;
#endif

namespace PawnShopEmpire.Services
{
    /// <summary>
    /// AdMob rewarded and interstitial ads behind Google's consent form. No ad is requested before the player has answered it.
    /// Rewarded ads carry a one-time nonce that Google sends to our backend, so valuable rewards do not depend on this callback alone.
    /// Without the Google Mobile Ads package the game runs, and simply has no ads.
    /// </summary>
    public sealed class AdsService
    {
#if PSE_ADMOB
        public static bool Installed { get { return true; } }
#else
        public static bool Installed { get { return false; } }
#endif
        private readonly GameSettings.AdUnits _units;
        private readonly Func<string> _playerId;
        private readonly Action<string, string> _log;

        public AdsService(GameSettings settings, Func<string> playerId, Action<string, string> log) { _units = settings.Ads; _playerId = playerId; _log = log; }

#if PSE_ADMOB
        private RewardedAd _rewarded;
        private InterstitialAd _interstitial;
        private bool _started, _loadingRewarded, _loadingInterstitial;
        private float _rewardedDelay = 4f, _interstitialDelay = 8f, _rewardedAt, _interstitialAt, _loadedRewardedAt, _loadedInterstitialAt;

        // Google's ads expire after an hour.
        private const float Lifetime = 3300f;

        public bool RewardedReady { get { return _rewarded != null && _rewarded.CanShowAd(); } }
        public bool PrivacyOptionsRequired { get { return ConsentInformation.PrivacyOptionsRequirementStatus == PrivacyOptionsRequirementStatus.Required; } }

        public void Start()
        {
            ConsentInformation.Update(new ConsentRequestParameters(), error => Main(() =>
            {
                if (error != null) { _log("consent_error", error.Message); Begin(); return; }
                ConsentForm.LoadAndShowConsentFormIfRequired(formError => Main(() =>
                {
                    if (formError != null) _log("consent_error", formError.Message);
                    Begin();
                }));
            }));
            // An answer from an earlier launch is enough to start at once.
            Begin();
        }

        private void Begin()
        {
            if (_started || !ConsentInformation.CanRequestAds()) return;
            _started = true;
            MobileAds.Initialize(_ => Main(() => { LoadRewarded(); LoadInterstitial(); }));
        }

        public void ShowPrivacyOptions() { ConsentForm.ShowPrivacyOptionsForm(e => { if (e != null) Main(() => _log("consent_error", e.Message)); }); }

        private static void Main(Action a) { MobileAdsEventExecutor.ExecuteInUpdate(a); }

        private void LoadRewarded()
        {
            if (_loadingRewarded || string.IsNullOrEmpty(_units.Rewarded)) return;
            _loadingRewarded = true;
            RewardedAd.Load(_units.Rewarded, new AdRequest(), (ad, error) => Main(() =>
            {
                _loadingRewarded = false;
                if (error != null || ad == null)
                {
                    _log("ad_load_failed", "rewarded: " + error?.GetMessage());
                    _rewardedAt = Time.unscaledTime + _rewardedDelay;
                    _rewardedDelay = Mathf.Min(_rewardedDelay * 2f, 300f);
                    return;
                }
                _rewardedDelay = 4f; _rewardedAt = 0f; _loadedRewardedAt = Time.unscaledTime;
                _rewarded?.Destroy();
                _rewarded = ad;
            }));
        }

        private void LoadInterstitial()
        {
            if (_loadingInterstitial || string.IsNullOrEmpty(_units.Interstitial)) return;
            _loadingInterstitial = true;
            InterstitialAd.Load(_units.Interstitial, new AdRequest(), (ad, error) => Main(() =>
            {
                _loadingInterstitial = false;
                if (error != null || ad == null)
                {
                    _log("ad_load_failed", "interstitial: " + error?.GetMessage());
                    _interstitialAt = Time.unscaledTime + _interstitialDelay;
                    _interstitialDelay = Mathf.Min(_interstitialDelay * 2f, 600f);
                    return;
                }
                _interstitialDelay = 8f; _interstitialAt = 0f; _loadedInterstitialAt = Time.unscaledTime;
                _interstitial?.Destroy();
                _interstitial = ad;
            }));
        }

        /// <summary>Retries failed loads and replaces expired ads. Call every second or so.</summary>
        public void Tick()
        {
            if (!_started) return;
            float now = Time.unscaledTime;
            if (_rewarded == null ? now >= _rewardedAt : now - _loadedRewardedAt > Lifetime) LoadRewarded();
            if (_interstitial == null ? now >= _interstitialAt : now - _loadedInterstitialAt > Lifetime) LoadInterstitial();
        }

        /// <summary>Calls back once the ad is closed: with the nonce when the reward was earned, otherwise with null.</summary>
        public void ShowRewarded(string placement, Action<string> done)
        {
            if (!RewardedReady) { done(null); return; }
            RewardedAd ad = _rewarded;
            _rewarded = null;
            string nonce = Guid.NewGuid().ToString("N");
            bool earned = false, closed = false;
            ad.SetServerSideVerificationOptions(new ServerSideVerificationOptions { UserId = _playerId() ?? "", CustomData = nonce });
            Action finish = () =>
            {
                if (closed) return;
                closed = true;
                Pause(false);
                ad.Destroy();
                LoadRewarded();
                done(earned ? nonce : null);
            };
            ad.OnAdFullScreenContentClosed += () => Main(finish);
            ad.OnAdFullScreenContentFailed += e => Main(() => { _log("ad_show_failed", placement + ": " + e?.GetMessage()); finish(); });
            Pause(true);
            // The reward callback always comes before the ad is closed.
            ad.Show(_ => earned = true);
        }

        public void ShowInterstitial(Action<bool> done)
        {
            if (_interstitial == null || !_interstitial.CanShowAd()) { done(false); return; }
            InterstitialAd ad = _interstitial;
            _interstitial = null;
            bool closed = false;
            Action<bool> finish = shown =>
            {
                if (closed) return;
                closed = true;
                Pause(false);
                ad.Destroy();
                LoadInterstitial();
                done(shown);
            };
            ad.OnAdFullScreenContentClosed += () => Main(() => finish(true));
            ad.OnAdFullScreenContentFailed += e => Main(() => { _log("ad_show_failed", "interstitial: " + e?.GetMessage()); finish(false); });
            Pause(true);
            ad.Show();
        }

        private static void Pause(bool on) { AudioListener.pause = on; Time.timeScale = on ? 0f : 1f; }
#else
        public bool RewardedReady { get { return false; } }
        public bool PrivacyOptionsRequired { get { return false; } }
        public void Start() { _log("ads_unavailable", _units.Rewarded + _playerId()); }
        public void ShowPrivacyOptions() { }
        public void Tick() { }
        public void ShowRewarded(string placement, Action<string> done) { done(null); }
        public void ShowInterstitial(Action<bool> done) { done(false); }
#endif
    }
}
