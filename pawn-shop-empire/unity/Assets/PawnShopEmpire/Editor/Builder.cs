using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using PawnShopEmpire.Services;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace PawnShopEmpire.EditorTools
{
    /// <summary>
    /// Player builds, from the menu or the command line:
    ///   -executeMethod PawnShopEmpire.EditorTools.Builder.Android|Ios [-pseRelease 1] [-pseBuild 12] [-pseOutput path]
    /// The upload key comes from the environment (PSE_KEYSTORE, PSE_KEYSTORE_PASS, PSE_KEY_ALIAS, PSE_KEY_PASS) or from the arguments
    /// that GameCI passes (-androidKeystoreName and so on).
    /// A release build refuses to run with test ads, without a server address, or without the ad and store packages.
    /// </summary>
    public static class Builder
    {
        [MenuItem("Pawn Shop Empire/Build Android (test)", priority = 20)] public static void AndroidTest() { Build(BuildTarget.Android, false); }
        [MenuItem("Pawn Shop Empire/Build Android (store)", priority = 21)] public static void AndroidStore() { Build(BuildTarget.Android, true); }
        [MenuItem("Pawn Shop Empire/Build iOS (Xcode project, store)", priority = 22)] public static void IosStore() { Build(BuildTarget.iOS, true); }

        public static void Android() { Build(BuildTarget.Android, Argument("pseRelease") == "1"); }
        public static void Ios() { Build(BuildTarget.iOS, Argument("pseRelease") == "1"); }

        private static string Argument(string name)
        {
            string[] a = Environment.GetCommandLineArgs();
            int i = Array.IndexOf(a, "-" + name);
            return i >= 0 && i + 1 < a.Length ? a[i + 1] : null;
        }

        private static string Key(string variable, string argument)
        {
            string v = Environment.GetEnvironmentVariable(variable);
            return string.IsNullOrEmpty(v) ? Argument(argument) : v;
        }

        private static string Keystore { get { return Key("PSE_KEYSTORE", "androidKeystoreName"); } }

        private static void Build(BuildTarget target, bool release)
        {
            Release r = Release.Load();
            if (int.TryParse(Argument("pseBuild"), out int number)) r.Build = number;
            bool android = target == BuildTarget.Android;
            List<string> problems = Problems(r, android ? r.Admob.Android : r.Admob.Ios, android, release);
            if (problems.Count > 0) throw new InvalidOperationException("Not ready to build:\n- " + string.Join("\n- ", problems));

            ProjectSetup.RunOnFreshProject();
            ProjectSetup.Player(r);
            ProjectSetup.Settings();
            AdMobApp(r);
            bool bundle = android && release;
            if (android)
            {
                EditorUserBuildSettings.buildAppBundle = bundle;
                string store = Keystore;
                PlayerSettings.Android.useCustomKeystore = !string.IsNullOrEmpty(store);
                if (!string.IsNullOrEmpty(store))
                {
                    PlayerSettings.Android.keystoreName = Path.GetFullPath(store);
                    PlayerSettings.Android.keystorePass = Key("PSE_KEYSTORE_PASS", "androidKeystorePass");
                    PlayerSettings.Android.keyaliasName = Key("PSE_KEY_ALIAS", "androidKeyaliasName");
                    PlayerSettings.Android.keyaliasPass = Key("PSE_KEY_PASS", "androidKeyaliasPass");
                }
            }
            AssetDatabase.SaveAssets();

            string output = Argument("pseOutput") ?? Argument("customBuildPath") ?? (android ? "Builds/Android/PawnShopEmpire" + (bundle ? ".aab" : ".apk") : "Builds/iOS");
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(output)));
            BuildReport report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = new[] { Paths.Scene }, locationPathName = output, target = target, targetGroup = BuildPipeline.GetBuildTargetGroup(target),
                options = release ? BuildOptions.CleanBuildCache : BuildOptions.Development
            });
            // Passwords must not stay in the project settings.
            if (android) { PlayerSettings.Android.keystorePass = ""; PlayerSettings.Android.keyaliasPass = ""; }
            if (report.summary.result != BuildResult.Succeeded) throw new InvalidOperationException("Build failed: " + report.summary.result + ", " + report.summary.totalErrors + " errors");
            Debug.Log("Built " + output + ", " + report.summary.totalSize / (1024 * 1024) + " MB, " + report.summary.totalWarnings + " warnings");
        }

        private static List<string> Problems(Release r, Release.AdApp ads, bool android, bool release)
        {
            var p = new List<string>();
            if (!release) return p;
            if (!AdsService.Installed) p.Add("the Google Mobile Ads package is missing (Packages/manifest.json)");
            if (!StoreService.Installed) p.Add("the Unity In-App Purchasing package is missing (Packages/manifest.json)");
            foreach (string id in new[] { ads.App, ads.Rewarded, ads.Interstitial })
                if (string.IsNullOrEmpty(id) || id.Contains("3940256099942544")) { p.Add("release.json still has Google's test ad ids for " + (android ? "Android" : "iOS")); break; }
            foreach ((string name, string url) in new[] { ("api_url", r.ApiUrl), ("privacy_url", r.PrivacyUrl), ("terms_url", r.TermsUrl) })
                if (!url.StartsWith("https://", StringComparison.Ordinal)) p.Add("release.json needs an https address in " + name);
            if (android && string.IsNullOrEmpty(Keystore)) p.Add("PSE_KEYSTORE must point to the upload key");
            return p;
        }

        /// <summary>The AdMob package keeps its app ids in an internal asset.</summary>
        private static void AdMobApp(Release r)
        {
            Type type = AppDomain.CurrentDomain.GetAssemblies().Select(a => a.GetType("GoogleMobileAds.Editor.GoogleMobileAdsSettings")).FirstOrDefault(t => t != null);
            if (type == null) return;
            MethodInfo load = type.GetMethod("LoadInstance", BindingFlags.Static | BindingFlags.NonPublic | BindingFlags.Public) ?? throw new MissingMethodException(type.Name, "LoadInstance");
            using (var f = new Fields((UnityEngine.Object)load.Invoke(null, null)))
                f.Text("adMobAndroidAppId", r.Admob.Android.App).Text("adMobIOSAppId", r.Admob.Ios.App).Text("userTrackingUsageDescription", r.IosTrackingText);
            AssetDatabase.SaveAssets();
        }
    }
}
