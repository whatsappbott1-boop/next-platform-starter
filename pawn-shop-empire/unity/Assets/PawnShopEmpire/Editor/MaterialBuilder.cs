using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Rendering.Universal.ShaderGUI;
using UnityEngine;

namespace PawnShopEmpire.EditorTools
{
    /// <summary>One URP Lit material per entry of materials.json and per customer, and the link from every model to them.</summary>
    internal static class MaterialBuilder
    {
        private sealed class File_ { public List<Entry> Materials; }
        private sealed class Entry { public string Name; public string Tex; public string Color; public float Smooth; public float Normal; public float Alpha; public float Emission; public string EmissionMap; }

        public static void Build()
        {
            foreach (Entry e in Paths.Read<File_>(Paths.Data + "materials.json").Materials)
            {
                string lib = Paths.Textures + "Library/" + e.Tex;
                Lit(e.Name, lib + "_A.jpg", lib + "_M.png", e.Normal > 0f ? lib + "_N.png" : null, e);
            }
            foreach (string a in Directory.GetFiles(Paths.Textures + "Characters", "*_A.jpg"))
            {
                string id = Path.GetFileName(a).Replace("_A.jpg", ""), stem = Paths.Textures + "Characters/" + id;
                Lit(id, stem + "_A.jpg", stem + "_M.png", stem + "_N.jpg", new Entry { Color = "#ffffff", Smooth = 1f, Normal = 1f, Alpha = 1f });
            }
            Material veil = Paths.Asset(Paths.Materials + "veil.mat", () => new Material(Shader.Find("Universal Render Pipeline/Unlit")));
            veil.SetColor("_BaseColor", new Color(0.035f, 0.075f, 0.062f, 0f));
            Transparent(veil, false);
            BaseShaderGUI.SetMaterialKeywords(veil);
            EditorUtility.SetDirty(veil);

            Material sky = Paths.Asset(Paths.Materials + "sky.mat", () => new Material(Shader.Find("Skybox/Panoramic")));
            sky.SetTexture("_MainTex", Paths.Load<Texture2D>(Paths.Textures + "Library/sky_A.jpg"));
            EditorUtility.SetDirty(sky);
            AssetDatabase.SaveAssets();
        }

        private static void Lit(string name, string albedo, string mask, string normal, Entry e)
        {
            Material m = Paths.Asset(Paths.Materials + name + ".mat", () => new Material(Shader.Find("Universal Render Pipeline/Lit")));
            m.shader = Shader.Find("Universal Render Pipeline/Lit");
            ColorUtility.TryParseHtmlString(e.Color, out Color color);
            color.a = e.Alpha;
            var masks = Paths.Load<Texture2D>(mask);
            m.SetTexture("_BaseMap", Paths.Load<Texture2D>(albedo));
            m.SetColor("_BaseColor", color);
            m.SetTexture("_MetallicGlossMap", masks);
            m.SetTexture("_OcclusionMap", masks);
            m.SetFloat("_OcclusionStrength", 1f);
            m.SetFloat("_Smoothness", e.Smooth); // multiplies the map; some glossy materials go above 1 on purpose
            m.SetFloat("_WorkflowMode", 1f);
            m.SetFloat("_SmoothnessTextureChannel", 0f);
            m.SetTexture("_BumpMap", normal == null ? null : Paths.Load<Texture2D>(normal));
            m.SetFloat("_BumpScale", e.Normal);
            bool glows = e.Emission > 0f;
            m.globalIlluminationFlags = glows ? MaterialGlobalIlluminationFlags.BakedEmissive : MaterialGlobalIlluminationFlags.EmissiveIsBlack;
            if (glows)
            {
                // Without a map the surface glows in its own colour. Very bright lamps would only clip to white.
                bool mapped = !string.IsNullOrEmpty(e.EmissionMap);
                m.SetTexture("_EmissionMap", mapped ? Paths.Load<Texture2D>(Paths.Textures + "Library/" + e.EmissionMap + ".jpg") : null);
                Color glow = mapped ? Color.white : color.linear;
                m.SetColor("_EmissionColor", glow * Mathf.Min(e.Emission * 1.87f, 6f)); // an HDR property: already linear
            }
            if (e.Alpha < 1f) Transparent(m, true); else m.SetFloat("_Surface", 0f);
            m.enableInstancing = false;
            BaseShaderGUI.SetMaterialKeywords(m, LitGUI.SetMaterialKeywords);
            if (glows) m.EnableKeyword("_EMISSION"); else m.DisableKeyword("_EMISSION");
            EditorUtility.SetDirty(m);
        }

        private static void Transparent(Material m, bool keepHighlights)
        {
            m.SetFloat("_Surface", 1f);
            m.SetFloat("_Blend", 0f);
            if (m.HasProperty("_BlendModePreserveSpecular")) m.SetFloat("_BlendModePreserveSpecular", keepHighlights ? 1f : 0f);
            m.SetFloat("_ZWrite", 0f);
            m.SetShaderPassEnabled("ShadowCaster", false);
        }

        /// <summary>Points the materials inside every model at ours, by name.</summary>
        public static void Link()
        {
            foreach (string guid in AssetDatabase.FindAssets("t:Model", new[] { Paths.Models.TrimEnd('/') }))
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                var importer = (ModelImporter)AssetImporter.GetAtPath(path);
                bool changed = false;
                foreach (Material inside in AssetDatabase.LoadAllAssetsAtPath(path).OfType<Material>())
                {
                    var ours = Paths.Load<Material>(Paths.Materials + inside.name + ".mat");
                    importer.AddRemap(new AssetImporter.SourceAssetIdentifier(typeof(Material), inside.name), ours);
                    changed = true;
                }
                if (changed) importer.SaveAndReimport();
            }
        }

        public static void Check(GameObject go)
        {
            foreach (Renderer r in go.GetComponentsInChildren<Renderer>(true))
                foreach (Material m in r.sharedMaterials)
                    if (m == null || !AssetDatabase.GetAssetPath(m).StartsWith(Paths.Materials)) throw new System.InvalidOperationException(go.name + "/" + r.name + " uses a material that is not ours: " + (m == null ? "none" : m.name));
        }
    }
}
