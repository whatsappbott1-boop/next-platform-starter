using System;
using System.Collections.Generic;
using System.Linq;
using PawnShopEmpire.World;
using UnityEditor;
using UnityEditor.AddressableAssets;
using UnityEditor.AddressableAssets.Settings;
using UnityEditor.AddressableAssets.Settings.GroupSchemas;
using UnityEngine;

namespace PawnShopEmpire.EditorTools
{
    /// <summary>Products and customers as prefabs with levels of detail, each in its own bundle so that only what is in the shop is loaded.</summary>
    internal static class PrefabBuilder
    {
        public static void Build()
        {
            Paths.Folder(Paths.Prefabs + "Products");
            Paths.Folder(Paths.Prefabs + "Characters");
            AddressableAssetSettings settings = AddressableAssetSettingsDefaultObject.GetSettings(true);
            settings.BuildAddressablesWithPlayerBuild = AddressableAssetSettings.PlayerBuildOption.BuildWithPlayer;
            foreach (ProductShape p in Paths.Read<ProductCatalog>(Paths.Data + "products.json").Products) Address(settings, "Products", "product/" + p.Id, Product(p));
            foreach (CharacterShape c in Paths.Read<CharacterCatalog>(Paths.Data + "characters.json").Characters) Address(settings, "Characters", "character/" + c.Id, Person(c));
            EditorUtility.SetDirty(settings);
            AssetDatabase.SaveAssets();
        }

        private static void Address(AddressableAssetSettings settings, string group, string address, string path)
        {
            AddressableAssetGroup g = settings.FindGroup(group);
            if (g == null) g = settings.CreateGroup(group, false, false, false, null, typeof(BundledAssetGroupSchema), typeof(ContentUpdateGroupSchema));
            var schema = g.GetSchema<BundledAssetGroupSchema>();
            schema.BuildPath.SetVariableByName(settings, AddressableAssetSettings.kLocalBuildPath);
            schema.LoadPath.SetVariableByName(settings, AddressableAssetSettings.kLocalLoadPath);
            schema.BundleMode = BundledAssetGroupSchema.BundlePackingMode.PackSeparately;
            schema.Compression = BundledAssetGroupSchema.BundleCompressionMode.LZ4;
            settings.CreateOrMoveEntry(AssetDatabase.AssetPathToGUID(path), g, false, false).address = address;
        }

        private static GameObject Model(string path, Transform parent)
        {
            var go = (GameObject)PrefabUtility.InstantiatePrefab(Paths.Load<GameObject>(path));
            PrefabUtility.UnpackPrefabInstance(go, PrefabUnpackMode.Completely, InteractionMode.AutomatedAction);
            foreach (LODGroup l in go.GetComponentsInChildren<LODGroup>(true)) UnityEngine.Object.DestroyImmediate(l);
            go.transform.SetParent(parent, false);
            MaterialBuilder.Check(go);
            return go;
        }

        private static Renderer[] Level(GameObject go, string id, int lod)
        {
            Renderer[] r = go.GetComponentsInChildren<Renderer>(true).Where(x => x.name == id + "_LOD" + lod).ToArray();
            if (r.Length == 0) throw new InvalidOperationException(id + " has no LOD" + lod);
            return r;
        }

        private static void Levels(GameObject root, GameObject model, string id, float near, float gone)
        {
            LODGroup g = root.AddComponent<LODGroup>();
            g.SetLODs(new[] { new LOD(near, Level(model, id, 0)), new LOD(gone, Level(model, id, 1)) });
            g.RecalculateBounds();
        }

        private static string Save(GameObject root, string path)
        {
            PrefabUtility.SaveAsPrefabAsset(root, path, out bool ok);
            UnityEngine.Object.DestroyImmediate(root);
            if (!ok) throw new InvalidOperationException("Could not save " + path);
            return path;
        }

        private static string Product(ProductShape p)
        {
            var root = new GameObject(p.Id);
            GameObject model = Model(Paths.Models + "Products/" + p.Id + ".fbx", root.transform);
            Levels(root, model, p.Id, 0.055f, 0.002f);
            foreach (Renderer r in Level(model, p.Id, 1))
            {
                MeshCollider c = r.gameObject.AddComponent<MeshCollider>();
                c.sharedMesh = r.GetComponent<MeshFilter>().sharedMesh;
                c.enabled = false;
            }
            Vector3 size = Bounds(Level(model, p.Id, 0)).size, want = new Vector3(p.Size[0], p.Size[2], p.Size[1]);
            if ((size - want).magnitude > 0.02f * want.magnitude) throw new InvalidOperationException(p.Id + " came in with the wrong size or direction: " + size + " instead of " + want);
            return Save(root, Paths.Prefabs + "Products/" + p.Id + ".prefab");
        }

        private static Bounds Bounds(IEnumerable<Renderer> renderers)
        {
            Renderer[] all = renderers.ToArray();
            Bounds b = all[0].bounds;
            foreach (Renderer r in all) b.Encapsulate(r.bounds);
            return b;
        }

        private static string Person(CharacterShape c)
        {
            string path = Paths.Models + "Characters/" + c.Id + ".fbx";
            var root = new GameObject(c.Id);
            GameObject model = Model(path, root.transform);
            Animator animator = model.TryGetComponent(out Animator a) ? a : model.AddComponent<Animator>();
            animator.applyRootMotion = false;
            animator.cullingMode = AnimatorCullingMode.CullUpdateTransforms;
            Levels(root, model, c.Id, 0.42f, 0.01f);

            var clips = root.AddComponent<CharacterClips>();
            clips.Animator = animator;
            clips.WalkSpeed = c.WalkSpeed;
            clips.Hand = model.GetComponentsInChildren<Transform>(true).Single(t => t.name == "hand_r");
            SkinnedMeshRenderer[] skins = model.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            clips.Faces = skins.Where(s => s.sharedMesh.blendShapeCount > 0).ToArray();
            if (clips.Faces.Length == 0) throw new InvalidOperationException(c.Id + " has no expressions");
            foreach (SkinnedMeshRenderer s in skins)
            {
                // Room for outstretched arms, so that the person is not culled while a hand is still in view.
                Bounds b = s.localBounds;
                b.Expand(0.5f / Mathf.Max(1e-4f, s.transform.lossyScale.x));
                s.localBounds = b;
                s.updateWhenOffscreen = false;
            }
            Dictionary<string, AnimationClip> found = AssetDatabase.LoadAllAssetsAtPath(path).OfType<AnimationClip>().Where(x => !x.name.StartsWith("__preview__", StringComparison.Ordinal)).ToDictionary(x => x.name);
            clips.Clips = c.Clips.Select(s => new CharacterClips.Entry { Name = s.Name, Clip = found.TryGetValue(s.Name, out AnimationClip clip) ? clip : throw new InvalidOperationException(c.Id + " has no clip " + s.Name), Loop = s.Loop }).ToArray();

            float tall = Bounds(Level(model, c.Id, 0)).size.y;
            if (Mathf.Abs(tall - c.Height) > 0.12f) throw new InvalidOperationException(c.Id + " came in " + tall + " m tall instead of " + c.Height);
            return Save(root, Paths.Prefabs + "Characters/" + c.Id + ".prefab");
        }
    }
}
