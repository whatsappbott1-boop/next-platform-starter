using System;
using System.IO;
using System.Linq;
using PawnShopEmpire.Core;
using PawnShopEmpire.Services;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Rendering;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.UIElements;
using ShadowResolution = UnityEngine.Rendering.Universal.ShadowResolution;

namespace PawnShopEmpire.EditorTools
{
    /// <summary>
    /// Builds everything Unity needs from the generated files: settings, materials, prefabs, bundles and the scene.
    /// Can be run again at any time. Command line: -executeMethod PawnShopEmpire.EditorTools.ProjectSetup.Run
    /// </summary>
    public static class ProjectSetup
    {
        public static void RunOnFreshProject() { if (AssetDatabase.LoadAssetAtPath<SceneAsset>(Paths.Scene) == null) Run(); }

        [MenuItem("Pawn Shop Empire/Set Up Project", priority = 1)]
        public static void Run()
        {
            AssetDatabase.Refresh();
            Player(Release.Load());
            Pipeline();
            MaterialBuilder.Build();
            MaterialBuilder.Link();
            PrefabBuilder.Build();
            SceneBuilder.Build();
            AssetDatabase.SaveAssets();
            Debug.Log("Pawn Shop Empire: project is set up. Open " + Paths.Scene + " and press Play.");
        }

        // ---------------------------------------------------------------- player settings

        internal static void Player(Release r)
        {
            PlayerSettings.companyName = r.Company;
            PlayerSettings.productName = r.Product;
            PlayerSettings.bundleVersion = r.Version;
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.gcIncremental = true;
            PlayerSettings.stripEngineCode = true;
            PlayerSettings.bakeCollisionMeshes = true;
            PlayerSettings.stripUnusedMeshComponents = false; // the light maps arrive at run time, so Unity would take their layout for unused
            PlayerSettings.runInBackground = false;
            PlayerSettings.SplashScreen.show = false;
            PlayerSettings.SplashScreen.backgroundColor = new Color32(15, 29, 25, 255);

            // Both orientations have their own layout; upside down adds nothing.
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.allowedAutorotateToPortrait = true;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;
            PlayerSettings.allowedAutorotateToLandscapeLeft = true;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.useAnimatedAutorotation = true;

            foreach (NamedBuildTarget t in new[] { NamedBuildTarget.Android, NamedBuildTarget.iOS })
            {
                PlayerSettings.SetApplicationIdentifier(t, r.AppId);
                PlayerSettings.SetScriptingBackend(t, ScriptingImplementation.IL2CPP);
                PlayerSettings.SetIl2CppCompilerConfiguration(t, Il2CppCompilerConfiguration.Release);
                PlayerSettings.SetManagedStrippingLevel(t, ManagedStrippingLevel.Low);
                PlayerSettings.SetApiCompatibilityLevel(t, ApiCompatibilityLevel.NET_Standard);
            }

            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = (AndroidSdkVersions)26;
            PlayerSettings.Android.targetSdkVersion = AndroidSdkVersions.AndroidApiLevelAuto;
            PlayerSettings.Android.bundleVersionCode = r.Build;
            PlayerSettings.Android.forceInternetPermission = true;
            PlayerSettings.Android.renderOutsideSafeArea = true;
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.Vulkan, GraphicsDeviceType.OpenGLES3 });

            PlayerSettings.iOS.buildNumber = r.Build.ToString();
            PlayerSettings.iOS.targetOSVersionString = "15.0";
            PlayerSettings.iOS.targetDevice = iOSTargetDevice.iPhoneAndiPad;
            PlayerSettings.iOS.hideHomeButton = false;
            PlayerSettings.iOS.deferSystemGesturesMode = UnityEngine.iOS.SystemGestureDeferMode.None;
            if (r.AppleTeamId.Length > 0) { PlayerSettings.iOS.appleEnableAutomaticSigning = true; PlayerSettings.iOS.appleDeveloperTeamID = r.AppleTeamId; }

            // 0 is the classic input manager, the only one the game uses.
            using (var f = new Fields(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/ProjectSettings.asset")[0])) f.Int("activeInputHandler", 0);
            Icons();
        }

        private static void Icons()
        {
            string dir = Paths.Art + "AppIcon/";
            var icon = Paths.Load<Texture2D>(dir + "icon_1024.png");
            PlayerSettings.SetIcons(NamedBuildTarget.Unknown, new[] { icon }, IconKind.Any);
            // Platform icon kinds exist only when that platform's module is installed.
            PlatformIconKind adaptive = PlayerSettings.GetSupportedIconKinds(NamedBuildTarget.Android).FirstOrDefault(k => k.ToString().Contains("Adaptive"));
            if (adaptive == null) return;
            PlatformIcon[] icons = PlayerSettings.GetPlatformIcons(NamedBuildTarget.Android, adaptive);
            foreach (PlatformIcon i in icons) i.SetTextures(Paths.Load<Texture2D>(dir + "adaptive_background.png"), Paths.Load<Texture2D>(dir + "adaptive_foreground.png"));
            PlayerSettings.SetPlatformIcons(NamedBuildTarget.Android, adaptive, icons);
        }

        // ---------------------------------------------------------------- render pipeline and quality

        private static void Pipeline()
        {
            UniversalRenderPipelineAsset low = Urp("Low", false), high = Urp("High", true);
            GraphicsSettings.defaultRenderPipeline = low;
            using (var q = new Fields(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/QualitySettings.asset")[0]))
            {
                SerializedProperty levels = q["m_QualitySettings"];
                levels.arraySize = 2;
                for (int i = 0; i < 2; i++)
                {
                    SerializedProperty l = levels.GetArrayElementAtIndex(i);
                    SerializedProperty Of(string name) { return l.FindPropertyRelative(name) ?? throw new MissingFieldException("QualitySettings", name); }
                    Of("name").stringValue = i == 0 ? "Low" : "High";
                    Of("customRenderPipeline").objectReferenceValue = i == 0 ? low : high;
                    Of("lodBias").floatValue = i == 0 ? 1f : 1.7f;
                    Of("skinWeights").intValue = i == 0 ? 2 : 4;
                    Of("anisotropicTextures").intValue = 1;
                    Of("vSyncCount").intValue = 0;
                    Of("globalTextureMipmapLimit").intValue = 0;
                    Of("excludedTargetPlatforms").arraySize = 0;
                }
                q.Int("m_CurrentQuality", 1);
                SerializedProperty defaults = q["m_PerPlatformDefaultQuality"];
                for (int i = 0; i < defaults.arraySize; i++) defaults.GetArrayElementAtIndex(i).FindPropertyRelative("second").intValue = 0;
            }
            using (var g = new Fields(GraphicsSettings.GetGraphicsSettings()))
            {
                // The lightmaps are assigned at run time, so Unity would not see that their shader variants are needed.
                g.Int("m_LightmapStripping", 1).Bool("m_LightmapKeepPlain", true).Bool("m_LightmapKeepDirCombined", false).Bool("m_LightmapKeepDynamicPlain", false)
                    .Bool("m_LightmapKeepDynamicDirCombined", false).Bool("m_LightmapKeepShadowMask", false).Bool("m_LightmapKeepSubtractive", false);
                g.Int("m_FogStripping", 1).Bool("m_FogKeepLinear", false).Bool("m_FogKeepExp", false).Bool("m_FogKeepExp2", false);
            }
        }

        private static UniversalRenderPipelineAsset Urp(string name, bool high)
        {
            const string package = "Packages/com.unity.render-pipelines.universal";
            UniversalRendererData renderer = Paths.Asset(Paths.Settings + name + "_Renderer.asset", ScriptableObject.CreateInstance<UniversalRendererData>);
            renderer.postProcessData = Paths.Load<PostProcessData>(package + "/Runtime/Data/PostProcessData.asset");
            renderer.renderingMode = RenderingMode.Forward;
            ResourceReloader.ReloadAllNullIn(renderer, package);
            EditorUtility.SetDirty(renderer);
            UniversalRenderPipelineAsset a = Paths.Asset(Paths.Settings + name + ".asset", () => UniversalRenderPipelineAsset.Create(renderer));
            using (var f = new Fields(a))
            {
                f.Refs("m_RendererDataList", new UnityEngine.Object[] { renderer });
                f.Bool("m_RequireDepthTexture", false).Bool("m_RequireOpaqueTexture", false).Bool("m_SupportsHDR", high).Int("m_HDRColorBufferPrecision", 0);
                f.Int("m_MSAA", high ? 4 : 2).Float("m_RenderScale", high ? 1f : 0.8f);
                f.Int("m_MainLightRenderingMode", (int)LightRenderingMode.Disabled).Bool("m_MainLightShadowsSupported", false);
                f.Int("m_AdditionalLightsRenderingMode", (int)LightRenderingMode.PerPixel).Int("m_AdditionalLightsPerObjectLimit", 1);
                f.Bool("m_AdditionalLightShadowsSupported", high).Int("m_AdditionalLightsShadowmapResolution", (int)ShadowResolution._1024);
                f.Int("m_AdditionalLightsShadowResolutionTierHigh", 1024);
                f.Bool("m_ReflectionProbeBlending", false).Bool("m_ReflectionProbeBoxProjection", false);
                f.Float("m_ShadowDistance", 14f).Bool("m_SoftShadowsSupported", high).Int("m_SoftShadowQuality", (int)SoftShadowQuality.Medium);
                f.Bool("m_UseSRPBatcher", true).Bool("m_MixedLightingSupported", false).Bool("m_SupportsLightCookies", false).Bool("m_SupportsLightLayers", false);
                f.Int("m_ColorGradingMode", (int)ColorGradingMode.LowDynamicRange).Int("m_ColorGradingLutSize", 32).Bool("m_EnableLODCrossFade", false);
                f.Bool("m_SupportDataDrivenLensFlare", false).Bool("m_SupportScreenSpaceLensFlare", false);
            }
            return a;
        }

        // ---------------------------------------------------------------- small assets

        internal static PanelSettings Panel()
        {
            PanelSettings p = Paths.Asset(Paths.Settings + "Panel.asset", ScriptableObject.CreateInstance<PanelSettings>);
            p.themeStyleSheet = Paths.Load<ThemeStyleSheet>(Paths.Root + "UI/Game.tss");
            p.scaleMode = PanelScaleMode.ConstantPixelSize; // the scale itself follows the screen, see App.FitScreen
            EditorUtility.SetDirty(p);
            return p;
        }

        internal static SoundBank Sounds()
        {
            SoundBank b = Paths.Asset(Paths.Settings + "Sounds.asset", ScriptableObject.CreateInstance<SoundBank>);
            b.Clips = AssetDatabase.FindAssets("t:AudioClip", new[] { Paths.Root + "Audio" }).Select(g => AssetDatabase.LoadAssetAtPath<AudioClip>(AssetDatabase.GUIDToAssetPath(g))).OrderBy(c => c.name, StringComparer.Ordinal).ToArray();
            EditorUtility.SetDirty(b);
            return b;
        }

        internal static GameSettings Settings()
        {
            Release r = Release.Load();
            GameSettings s = Paths.Asset(Paths.Settings + "Game.asset", ScriptableObject.CreateInstance<GameSettings>);
            s.ApiUrl = r.ApiUrl; s.PrivacyUrl = r.PrivacyUrl; s.TermsUrl = r.TermsUrl; s.AppleAppId = r.AppleAppId ?? "";
            s.Android = new GameSettings.AdUnits { Rewarded = r.Admob.Android.Rewarded, Interstitial = r.Admob.Android.Interstitial };
            s.Ios = new GameSettings.AdUnits { Rewarded = r.Admob.Ios.Rewarded, Interstitial = r.Admob.Ios.Interstitial };
            EditorUtility.SetDirty(s);
            return s;
        }
    }

    /// <summary>unity/release.json: everything that differs between a test and a store build. No secrets.</summary>
    internal sealed class Release
    {
        public string Company, Product, AppId, Version, ApiUrl, PrivacyUrl, TermsUrl, AppleTeamId, AppleAppId, IosTrackingText;
        public int Build;
        public AdIds Admob;
        public sealed class AdIds { public AdApp Android; public AdApp Ios; }
        public sealed class AdApp { public string App; public string Rewarded; public string Interstitial; }

        public static Release Load() { return Json.Read<Release>(File.ReadAllText("release.json")); }
    }
}
