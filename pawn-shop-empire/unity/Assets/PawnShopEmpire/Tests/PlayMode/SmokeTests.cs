using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using NUnit.Framework;
using PawnShopEmpire.World;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;
using UnityEngine.UIElements;

namespace PawnShopEmpire.PlayTests
{
    /// <summary>
    /// Starts the real scene and shows every view and every prefab. A fresh project is set up first. The tests fail on
    /// every error in the log, and leaves pictures in Screenshots/ when there is a graphics device.
    /// </summary>
    [PrebuildSetup("PawnShopEmpire.EditorTools.TestSetup, PawnShopEmpire.TestSetup")]
    public sealed class SmokeTests
    {
        private VisualElement _root;
        private string _backup;

        private static IEnumerable<string> SaveFiles() { return Directory.GetFiles(Application.persistentDataPath).Where(f => Path.GetFileName(f).StartsWith("save")); }

        [UnitySetUp]
        public IEnumerator Open()
        {
            // The player's own save is put aside and comes back afterwards.
            _backup = Path.Combine(Application.temporaryCachePath, "smoke-backup");
            Directory.CreateDirectory(_backup);
            foreach (string f in SaveFiles()) File.Move(f, Path.Combine(_backup, Path.GetFileName(f)));
            yield return SceneManager.LoadSceneAsync("Main");
            yield return new WaitForSecondsRealtime(1f);
            _root = Object.FindFirstObjectByType<UIDocument>().rootVisualElement;
        }

        [UnityTearDown]
        public IEnumerator Close()
        {
            yield return SceneManager.LoadSceneAsync(SceneManager.CreateScene("Empty").name);
            foreach (string f in SaveFiles()) File.Delete(f);
            foreach (string f in Directory.GetFiles(_backup)) File.Move(f, Path.Combine(Application.persistentDataPath, Path.GetFileName(f)));
        }

        private static IEnumerator Picture(string name)
        {
            yield return new WaitForEndOfFrame();
            if (SystemInfo.graphicsDeviceType == UnityEngine.Rendering.GraphicsDeviceType.Null) yield break;
            Directory.CreateDirectory("Screenshots");
            ScreenCapture.CaptureScreenshot("Screenshots/" + name + ".png");
            yield return null;
        }

        [UnityTest]
        public IEnumerator The_shop_opens_with_light_and_stock()
        {
            Assert.That(LightmapSettings.lightmaps.Length, Is.EqualTo(2));
            BakedLight light = Object.FindFirstObjectByType<BakedLight>();
            Assert.That(light.Renderers.All(r => r.Renderer.lightmapIndex >= 0));
            Assert.That(RenderSettings.ambientProbe[0, 0], Is.GreaterThan(0f));
            Assert.That(_root.Query<Button>().ToList(), Is.Not.Empty);
            yield return Picture("start");
        }

        [UnityTest]
        public IEnumerator Every_view_and_every_prefab_loads()
        {
            CameraRig rig = Object.FindFirstObjectByType<CameraRig>();
            foreach (string view in new[] { "street", "counter", "display_left", "display_right", "overview", "bench", "office", "storage", "negotiation", "inspection" })
            {
                rig.Show(view, true);
                yield return null;
                yield return Picture("view-" + view);
            }
            var pool = new PrefabPool(new GameObject("Test").transform);
            var data = Core.Json.Read<Core.GameConfig>(Resources.Load<TextAsset>("Config/economy").text);
            string[] addresses = data.Products.Select(p => "product/" + p.Id).Concat(data.Customers.Select(c => "character/" + c.Id)).ToArray();
            int loaded = 0;
            foreach (string a in addresses) pool.Get(a, null, go => { Assert.That(go, Is.Not.Null, a); loaded++; pool.Put(go); });
            float until = Time.realtimeSinceStartup + 60f;
            while (loaded < addresses.Length && Time.realtimeSinceStartup < until) yield return null;
            Assert.That(loaded, Is.EqualTo(addresses.Length));
        }
    }
}
