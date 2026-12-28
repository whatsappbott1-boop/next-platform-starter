using System;
using System.Collections.Generic;
using PawnShopEmpire.Core;
using UnityEngine;
using UnityEngine.Rendering;

namespace PawnShopEmpire.World
{
    /// <summary>
    /// Hands the light baked by the asset pipeline (asset-pipeline/bake.py) to Unity: two lightmaps for the building, one ambient probe
    /// per camera view for customers and goods, and two reflection cubes. The key light is the only light computed at run time.
    /// </summary>
    [DefaultExecutionOrder(-100)]
    public sealed class BakedLight : MonoBehaviour
    {
        [Serializable] public struct Lit { public Renderer Renderer; public int Map; }

        public Texture2D[] Maps = Array.Empty<Texture2D>();
        public Lit[] Renderers = Array.Empty<Lit>();
        public TextAsset Data, ReflectionInside, ReflectionOutside;

        private sealed class LightFile { public float Exposure; public int ReflectionSize; public int ReflectionMips; public float KeyIntensity; public List<Probe> Probes; }
        private sealed class Probe { public string Id; public float[] Sh; }

        private readonly Dictionary<string, SphericalHarmonicsL2> _probes = new Dictionary<string, SphericalHarmonicsL2>();
        private Cubemap _inside, _outside;
        private SphericalHarmonicsL2 _from, _to;
        private float _blend = 1f;
        private string _view;

        private void Awake()
        {
            var maps = new LightmapData[Maps.Length];
            for (int i = 0; i < maps.Length; i++) maps[i] = new LightmapData { lightmapColor = Maps[i] };
            LightmapSettings.lightmapsMode = LightmapsMode.NonDirectional;
            LightmapSettings.lightmaps = maps;
            foreach (Lit l in Renderers)
            {
                l.Renderer.lightmapIndex = l.Map;
                l.Renderer.lightmapScaleOffset = new Vector4(1f, 1f, 0f, 0f);
            }
            LightFile file = Json.Read<LightFile>(Data.text);
            foreach (Probe p in file.Probes)
            {
                var sh = new SphericalHarmonicsL2();
                for (int c = 0; c < 3; c++) for (int k = 0; k < 9; k++) sh[c, k] = p.Sh[c * 9 + k];
                _probes[p.Id] = sh;
            }
            _inside = Cube(ReflectionInside, file);
            _outside = Cube(ReflectionOutside, file);
            RenderSettings.ambientMode = AmbientMode.Custom;
            RenderSettings.defaultReflectionMode = DefaultReflectionMode.Custom;
            RenderSettings.reflectionIntensity = 1f;
        }

        private static Cubemap Cube(TextAsset data, LightFile file)
        {
            var cube = new Cubemap(file.ReflectionSize, TextureFormat.RGBAHalf, file.ReflectionMips, true) { name = data.name, filterMode = FilterMode.Trilinear };
            byte[] all = data.bytes;
            int at = 0;
            for (int mip = 0; mip < file.ReflectionMips; mip++)
            {
                int bytes = Mathf.Max(1, file.ReflectionSize >> mip);
                bytes *= bytes * 8;
                for (int face = 0; face < 6; face++, at += bytes) cube.SetPixelData(all, mip, (CubemapFace)face, at);
            }
            if (at != all.Length) Debug.LogError("Reflection file " + data.name + " has the wrong size");
            cube.Apply(false, true);
            return cube;
        }

        /// <summary>Light for the things that move, taken from the middle of the view.</summary>
        public void Show(string view, bool cut)
        {
            if (_view == view || !_probes.TryGetValue(view, out SphericalHarmonicsL2 to)) return;
            _view = view;
            RenderSettings.customReflectionTexture = view == "street" ? _outside : _inside;
            _from = RenderSettings.ambientProbe;
            _to = to;
            _blend = cut ? 1f : 0f;
            if (cut) RenderSettings.ambientProbe = to;
        }

        private void Update()
        {
            if (_blend >= 1f) return;
            _blend = Mathf.Min(1f, _blend + Time.unscaledDeltaTime / 0.85f);
            RenderSettings.ambientProbe = _from * (1f - _blend) + _to * _blend;
        }

        private void OnDestroy() { Destroy(_inside); Destroy(_outside); }
    }
}
