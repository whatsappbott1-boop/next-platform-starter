using UnityEngine;

namespace PawnShopEmpire.World
{
    /// <summary>Position, rotation and uniform scale of a thing inside its display slot.</summary>
    public struct Placement { public Vector3 Position; public Quaternion Rotation; public float Scale; }

    /// <summary>
    /// Where a product and its stand go in a display slot: scaled up when tiny, down when too big, leaning on the right stand.
    /// The same sums as `arrange` in asset-pipeline/shop.py, which renders the result for review.
    /// </summary>
    public static class Arrange
    {
        public static float Fit(ProductShape p, StandSpec s, float[] slot)
        {
            float w = p.Size[0], l = p.Size[1], h = p.Size[2], t = p.Tilt * Mathf.Deg2Rad;
            float lift = s != null && s.Size == "fixed" ? s.At[1] * s.Scale : 0f;
            float tall = p.Tilt > 0f ? l * Mathf.Sin(t) + h * Mathf.Cos(t) : h;
            float fit = Mathf.Min(p.ShelfScale, slot[0] / w, (slot[1] - lift) / tall);
            return p.Tilt > 0f ? fit : Mathf.Min(fit, slot[2] / l);
        }

        public static void InSlot(ProductShape p, StandSpec s, float[] slot, out Placement item, out Placement stand)
        {
            float w = p.Size[0], l = p.Size[1], h = p.Size[2], fit = Fit(p, s, slot);
            Quaternion lean = Quaternion.Euler(p.Tilt, 0f, 0f), spin = lean * Quaternion.Euler(0f, -p.Yaw, 0f);
            // The tilted item stands on its front edge, so its middle moves back by half its length.
            Vector3 along = p.Tilt > 0f ? lean * new Vector3(0f, 0f, -l * fit / 2f) : Vector3.zero;
            stand = new Placement { Rotation = Quaternion.identity, Scale = fit };
            item = new Placement { Position = along, Rotation = spin, Scale = fit };
            if (s == null) return;
            Vector3 at = s.At.V();
            switch (s.Size)
            {
                case "pad":
                {
                    float k = Mathf.Max(w * fit / 0.19f, l * fit / 0.23f);
                    item = new Placement { Position = lean * (at * k), Rotation = lean, Scale = fit };
                    stand = new Placement { Position = lean * new Vector3(0f, 0f, at.z * k), Rotation = lean, Scale = k };
                    return;
                }
                case "loop":
                    item.Rotation = lean;
                    stand = new Placement { Position = along + lean * new Vector3(0f, h * fit / 2f - 0.029f * fit, 0f), Rotation = lean, Scale = fit };
                    return;
                default:
                {
                    float k = s.Size == "item" ? fit : s.Size == "width" ? Mathf.Clamp(w * fit / 0.09f, 1f, 2f) : s.Scale;
                    item.Position = at * k + along;
                    stand.Scale = k;
                    return;
                }
            }
        }
    }
}
