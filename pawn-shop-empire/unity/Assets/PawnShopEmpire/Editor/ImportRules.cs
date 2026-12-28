using System;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

namespace PawnShopEmpire.EditorTools
{
    /// <summary>Import settings by folder and file name, so that a regenerated asset always comes in the same way.</summary>
    internal sealed class ImportRules : AssetPostprocessor
    {
        public override uint GetVersion() { return 3; }

        private static readonly HashSet<string> Loops = new HashSet<string> { "idle", "idle_look", "walk", "talk", "talk_point", "think", "arms_crossed", "inspect" };

        private bool In(string folder) { return assetPath.StartsWith(folder, StringComparison.Ordinal); }

        private void OnPreprocessTexture()
        {
            if (!In(Paths.Root)) return;
            var t = (TextureImporter)assetImporter;
            string name = System.IO.Path.GetFileNameWithoutExtension(assetPath);
            if (In(Paths.Textures))
            {
                bool person = In(Paths.Textures + "Characters/"), normal = name.EndsWith("_N"), mask = name.EndsWith("_M");
                t.textureType = normal ? TextureImporterType.NormalMap : TextureImporterType.Default;
                t.sRGBTexture = !normal && !mask;
                t.alphaSource = mask ? TextureImporterAlphaSource.FromInput : TextureImporterAlphaSource.None;
                t.alphaIsTransparency = false;
                t.mipmapEnabled = true;
                t.anisoLevel = person ? 2 : 4;
                t.wrapMode = person || name.StartsWith("decals") || name.StartsWith("rug_") ? TextureWrapMode.Clamp : TextureWrapMode.Repeat;
                Compress(t, person && !normal && !mask || name.StartsWith("decals") ? 2048 : 1024, normal ? TextureImporterFormat.ASTC_5x5 : TextureImporterFormat.ASTC_6x6);
            }
            else if (In(Paths.Lighting))
            {
                t.textureType = TextureImporterType.Lightmap;
                t.mipmapEnabled = false;
                t.wrapMode = TextureWrapMode.Clamp;
                t.maxTextureSize = 2048;
            }
            else if (In(Paths.Root + "Resources/UI/"))
            {
                bool icon = In(Paths.Root + "Resources/UI/Icons/");
                t.textureType = TextureImporterType.Default;
                t.sRGBTexture = true;
                t.alphaSource = TextureImporterAlphaSource.FromInput;
                t.alphaIsTransparency = true;
                t.npotScale = TextureImporterNPOTScale.None;
                t.mipmapEnabled = true;
                t.filterMode = FilterMode.Trilinear;
                t.wrapMode = TextureWrapMode.Clamp;
                Compress(t, In(Paths.Root + "Resources/UI/Art/") ? 2048 : 512, icon ? TextureImporterFormat.ASTC_4x4 : TextureImporterFormat.ASTC_5x5);
            }
            else if (In(Paths.Art + "AppIcon/"))
            {
                t.textureType = TextureImporterType.Default;
                t.npotScale = TextureImporterNPOTScale.None;
                t.mipmapEnabled = false;
                t.alphaIsTransparency = true;
                t.textureCompression = TextureImporterCompression.Uncompressed;
            }
        }

        private static void Compress(TextureImporter t, int size, TextureImporterFormat format)
        {
            t.maxTextureSize = size;
            t.textureCompression = TextureImporterCompression.CompressedHQ;
            foreach (string platform in new[] { "Android", "iPhone" })
                t.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = platform, overridden = true, maxTextureSize = size, format = format, compressionQuality = 60 });
        }

        private void OnPreprocessModel()
        {
            if (!In(Paths.Models)) return;
            var m = (ModelImporter)assetImporter;
            bool person = In(Paths.Models + "Characters/");
            m.useFileScale = true; m.globalScale = 1f;
            m.importCameras = false; m.importLights = false; m.importVisibility = false; m.importConstraints = false;
            m.preserveHierarchy = true;
            m.isReadable = false;
            m.meshCompression = ModelImporterMeshCompression.Off;
            m.addCollider = false;
            m.generateSecondaryUV = false; // the shop brings its own lightmap layout
            m.importNormals = ModelImporterNormals.Import;
            m.importTangents = ModelImporterTangents.CalculateMikk;
            m.materialImportMode = ModelImporterMaterialImportMode.ImportViaMaterialDescription;
            m.materialLocation = ModelImporterMaterialLocation.InPrefab;
            m.importBlendShapes = person;
            m.importAnimation = person;
            m.animationType = person ? ModelImporterAnimationType.Generic : ModelImporterAnimationType.None;
            if (!person) return;
            m.avatarSetup = ModelImporterAvatarSetup.NoAvatar;
            m.optimizeGameObjects = false; // the hand must stay findable
            m.importBlendShapeNormals = ModelImporterNormals.Import;
            m.skinWeights = ModelImporterSkinWeights.Standard;
            m.animationCompression = ModelImporterAnimationCompression.Optimal;
        }

        private void OnPreprocessAnimation()
        {
            if (!In(Paths.Models + "Characters/")) return;
            var m = (ModelImporter)assetImporter;
            ModelImporterClipAnimation[] clips = m.defaultClipAnimations;
            foreach (ModelImporterClipAnimation c in clips)
            {
                c.name = c.takeName.Substring(c.takeName.LastIndexOf('|') + 1);
                c.loopTime = Loops.Contains(c.name);
            }
            m.clipAnimations = clips;
        }

        /// <summary>The face is driven by the game, so the clips must not hold it still.</summary>
        private void OnPostprocessAnimation(GameObject root, AnimationClip clip)
        {
            if (!In(Paths.Models + "Characters/")) return;
            foreach (EditorCurveBinding b in AnimationUtility.GetCurveBindings(clip))
                if (b.propertyName.StartsWith("blendShape.", StringComparison.Ordinal)) AnimationUtility.SetEditorCurve(clip, b, null);
        }

        private void OnPreprocessAudio()
        {
            if (!In(Paths.Root + "Audio/")) return;
            var a = (AudioImporter)assetImporter;
            string name = System.IO.Path.GetFileNameWithoutExtension(assetPath);
            bool music = name.StartsWith("music_"), ambience = name.StartsWith("ambience_");
            a.loadInBackground = music || ambience;
            AudioImporterSampleSettings s = a.defaultSampleSettings;
            s.compressionFormat = AudioCompressionFormat.Vorbis;
            s.quality = music || ambience ? 0.5f : 0.7f;
            s.loadType = music ? AudioClipLoadType.Streaming : ambience ? AudioClipLoadType.CompressedInMemory : AudioClipLoadType.DecompressOnLoad;
            a.defaultSampleSettings = s;
        }
    }
}
