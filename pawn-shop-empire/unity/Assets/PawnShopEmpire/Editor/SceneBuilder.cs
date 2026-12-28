using System;
using System.Collections.Generic;
using System.Linq;
using PawnShopEmpire.Services;
using PawnShopEmpire.World;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;
using UnityEngine.UIElements;

namespace PawnShopEmpire.EditorTools
{
    /// <summary>Puts the one scene of the game together from the generated files.</summary>
    internal static class SceneBuilder
    {
        private sealed class LightFile { public float KeyIntensity; public List<MapEntry> Maps; }
        private sealed class MapEntry { public string Name; public List<string> Objects; }

        private static readonly string[] Moving = { "door_leaf", "register_drawer" };

        public static void Build()
        {
            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var layout = Paths.Read<ShopLayout>(Paths.Data + "shop_layout.json");
            var light = Paths.Read<LightFile>(Paths.Data + "light.json");

            // ---- the building
            var shop = new GameObject("Shop");
            var sets = (GameObject)PrefabUtility.InstantiatePrefab(Paths.Load<GameObject>(Paths.Models + "Shop/shop.fbx"));
            PrefabUtility.UnpackPrefabInstance(sets, PrefabUnpackMode.Completely, InteractionMode.AutomatedAction);
            sets.name = "Sets";
            sets.transform.SetParent(shop.transform, false);
            MaterialBuilder.Check(sets);
            // No static batching: the SRP Batcher draws these few objects well, and combined meshes would complicate the light maps.
            foreach (Transform t in sets.transform)
            {
                bool still = Array.IndexOf(Moving, t.name) < 0, wall = t.name == "room" || t.name == "facade" || t.name == "storage_room";
                GameObjectUtility.SetStaticEditorFlags(t.gameObject, !still ? 0 : StaticEditorFlags.OccludeeStatic | (wall ? StaticEditorFlags.OccluderStatic : 0));
                var r = t.GetComponent<MeshRenderer>();
                r.lightProbeUsage = LightProbeUsage.Off;
                r.reflectionProbeUsage = ReflectionProbeUsage.Off;
                r.shadowCastingMode = t.name.StartsWith("window_glass") || t.name == "street" || t.name == "facade" ? ShadowCastingMode.Off : ShadowCastingMode.On;
            }

            // ---- light
            var baked = shop.AddComponent<BakedLight>();
            baked.Data = Paths.Load<TextAsset>(Paths.Data + "light.json");
            baked.ReflectionInside = Paths.Load<TextAsset>(Paths.Lighting + "reflection_inside.bytes");
            baked.ReflectionOutside = Paths.Load<TextAsset>(Paths.Lighting + "reflection_outside.bytes");
            baked.Maps = light.Maps.Select(m => Paths.Load<Texture2D>(Paths.Lighting + m.Name + ".exr")).ToArray();
            baked.Renderers = light.Maps.SelectMany((m, i) => m.Objects.Select(o => new BakedLight.Lit { Map = i, Renderer = Child(sets, o).GetComponent<Renderer>() })).ToArray();
            foreach (BakedLight.Lit l in baked.Renderers)
                if (!l.Renderer.GetComponent<MeshFilter>().sharedMesh.HasVertexAttribute(VertexAttribute.TexCoord1)) throw new InvalidOperationException(l.Renderer.name + " has no lightmap layout");

            LightSpec key = layout.Lights.Single(l => l.Name == "key");
            Light lamp = new GameObject("Key Light").AddComponent<Light>();
            lamp.transform.SetParent(shop.transform, false);
            lamp.transform.localPosition = Vector(key.At);
            lamp.transform.localRotation = Quaternion.LookRotation(Vector(key.Look) - Vector(key.At));
            lamp.type = LightType.Spot;
            ColorUtility.TryParseHtmlString(key.Color, out Color tint);
            lamp.color = tint;
            lamp.intensity = light.KeyIntensity;
            lamp.range = key.Range;
            lamp.spotAngle = key.Angle;
            lamp.innerSpotAngle = key.Angle * 0.55f;
            lamp.shadows = LightShadows.Soft;
            lamp.shadowStrength = 0.9f;
            lamp.shadowNearPlane = 0.25f;
            lamp.lightmapBakeType = LightmapBakeType.Realtime;
            lamp.GetUniversalAdditionalLightData();

            RenderSettings.skybox = Paths.Load<Material>(Paths.Materials + "sky.mat");
            RenderSettings.ambientMode = AmbientMode.Custom;
            RenderSettings.defaultReflectionMode = DefaultReflectionMode.Custom;
            RenderSettings.fog = false;
            RenderSettings.sun = null;

            // ---- camera
            var eye = new GameObject("Camera") { tag = "MainCamera" };
            Camera camera = eye.AddComponent<Camera>();
            camera.nearClipPlane = 0.1f; camera.farClipPlane = 45f;
            camera.clearFlags = CameraClearFlags.Skybox;
            camera.allowDynamicResolution = false;
            eye.AddComponent<AudioListener>();
            UniversalAdditionalCameraData cameraData = camera.GetUniversalAdditionalCameraData();
            cameraData.antialiasing = AntialiasingMode.None; // MSAA from the pipeline asset
            cameraData.renderShadows = true;
            cameraData.dithering = true;
            var rig = eye.AddComponent<CameraRig>();
            using (var f = new Fields(rig)) f.Ref("_light", baked);

            GameObject veil = GameObject.CreatePrimitive(PrimitiveType.Quad);
            UnityEngine.Object.DestroyImmediate(veil.GetComponent<Collider>());
            veil.name = "Veil";
            veil.transform.SetParent(eye.transform, false);
            veil.transform.localPosition = new Vector3(0f, 0f, 1.56f);
            veil.transform.localScale = Vector3.one * 14f;
            var veilRenderer = veil.GetComponent<MeshRenderer>();
            veilRenderer.sharedMaterial = Paths.Load<Material>(Paths.Materials + "veil.mat");
            veilRenderer.shadowCastingMode = ShadowCastingMode.Off;
            veilRenderer.receiveShadows = false;
            veilRenderer.enabled = false;

            var world = shop.AddComponent<ShopWorld>();
            using (var f = new Fields(world))
                f.Ref("_rig", rig).Ref("_sets", sets.transform).Ref("_veil", veilRenderer)
                    .Ref("_layoutFile", Paths.Load<TextAsset>(Paths.Data + "shop_layout.json")).Ref("_productFile", Paths.Load<TextAsset>(Paths.Data + "products.json")).Ref("_characterFile", Paths.Load<TextAsset>(Paths.Data + "characters.json"))
                    .Refs("_props", Props());

            // ---- picture, sound, interface
            Volume volume = new GameObject("Picture").AddComponent<Volume>();
            volume.isGlobal = true;
            volume.sharedProfile = Picture();
            var audio = new GameObject("Sound").AddComponent<AudioService>();
            UIDocument document = new GameObject("Interface").AddComponent<UIDocument>();
            document.panelSettings = ProjectSetup.Panel();

            var app = new GameObject("Game").AddComponent<App>();
            using (var f = new Fields(app))
                f.Ref("_document", document).Ref("_world", world).Ref("_camera", camera).Ref("_effects", volume).Ref("_audio", audio)
                    .Ref("_sounds", ProjectSetup.Sounds()).Ref("_settings", ProjectSetup.Settings());

            Paths.Folder(Paths.Built);
            if (!EditorSceneManager.SaveScene(scene, Paths.Scene)) throw new InvalidOperationException("Could not save the scene");
            if (!StaticOcclusionCulling.Compute()) Debug.LogWarning("Occlusion culling was not computed; everything still works, only slower");
            EditorSceneManager.SaveScene(scene);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(Paths.Scene, true) };
        }

        private static Vector3 Vector(float[] v) { return new Vector3(v[0], v[1], v[2]); }

        private static GameObject Child(GameObject parent, string name)
        {
            Transform t = parent.transform.Find(name);
            return t != null ? t.gameObject : throw new InvalidOperationException("The shop model has no " + name);
        }

        /// <summary>Stands, boxes, price tags and money as small prefabs.</summary>
        private static GameObject[] Props()
        {
            Paths.Folder(Paths.Prefabs + "Props");
            GameObject all = UnityEngine.Object.Instantiate(Paths.Load<GameObject>(Paths.Models + "Shop/props.fbx"));
            MaterialBuilder.Check(all);
            var made = new List<GameObject>();
            foreach (Transform t in all.transform.Cast<Transform>().ToArray())
            {
                t.SetParent(null, false);
                t.localPosition = Vector3.zero;
                made.Add(PrefabUtility.SaveAsPrefabAsset(t.gameObject, Paths.Prefabs + "Props/" + t.name + ".prefab"));
                UnityEngine.Object.DestroyImmediate(t.gameObject);
            }
            UnityEngine.Object.DestroyImmediate(all);
            return made.ToArray();
        }

        private static VolumeProfile Picture()
        {
            VolumeProfile p = Paths.Asset(Paths.Settings + "Picture.asset", ScriptableObject.CreateInstance<VolumeProfile>);
            T Effect<T>() where T : VolumeComponent
            {
                if (p.TryGet(out T have)) return have;
                T made = p.Add<T>(false);
                made.name = typeof(T).Name;
                AssetDatabase.AddObjectToAsset(made, p);
                return made;
            }
            Effect<Tonemapping>().mode.Override(TonemappingMode.Neutral);
            ColorAdjustments c = Effect<ColorAdjustments>();
            c.contrast.Override(9f);
            c.saturation.Override(5f);
            Bloom b = Effect<Bloom>();
            b.threshold.Override(1.15f);
            b.intensity.Override(0.28f);
            b.scatter.Override(0.6f);
            Effect<Vignette>().intensity.Override(0.2f);
            foreach (VolumeComponent v in p.components) EditorUtility.SetDirty(v);
            EditorUtility.SetDirty(p);
            AssetDatabase.SaveAssets();
            return p;
        }
    }
}
