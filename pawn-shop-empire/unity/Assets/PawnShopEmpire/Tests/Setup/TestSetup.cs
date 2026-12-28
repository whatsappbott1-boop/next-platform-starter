using UnityEngine.TestTools;

namespace PawnShopEmpire.EditorTools
{
    /// <summary>Makes the generated scene and settings before play-mode tests on a fresh clone. SmokeTests names this class.</summary>
    public sealed class TestSetup : IPrebuildSetup
    {
        public void Setup() { ProjectSetup.RunOnFreshProject(); }
    }
}
