using UnityEngine;

namespace PawnShopEmpire.World
{
    /// <summary>Marks something in the 3D shop that can be tapped.</summary>
    public sealed class Pickable : MonoBehaviour
    {
        public string Id;
        public static void Mark(GameObject go, string id)
        {
            Pickable p = go.GetComponent<Pickable>();
            if (p == null) p = go.AddComponent<Pickable>();
            p.Id = id;
        }
    }
}
