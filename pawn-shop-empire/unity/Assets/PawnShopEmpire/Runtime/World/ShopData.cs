using System.Collections.Generic;
using UnityEngine;

namespace PawnShopEmpire.World
{
    /// <summary>Measurements written by the asset pipeline (shop_layout.json, products.json, characters.json). Metres and degrees, Unity axes.</summary>
    public sealed class ShopLayout
    {
        public List<CameraShot> Cameras; public List<DisplaySpot> Slots; public List<DisplaySpot> Bench; public List<string> Walls; public List<StorageSpot> Storage; public List<LightSpec> Lights; public List<NamedPoint> Points;
        public Dictionary<string, StandSpec> Stands;
        public Vector3 Point(string id) { return Points.Find(p => p.Id == id).Position.V(); }
    }

    public sealed class CameraShot { public string Id; public CameraPose Landscape; public CameraPose Portrait; }
    public sealed class CameraPose { public float[] Position; public float[] Look; public float Fov; }
    public sealed class DisplaySpot { public int Index; public int Level; public float[] Position; public float Yaw; public float[] Size; }
    public sealed class StorageSpot { public float[] Position; }
    public sealed class LightSpec { public string Name; public string Type; public float[] At; public float[] Look; public string Color; public float Watts; public float Range; public float Angle; public string Mode; }
    public sealed class NamedPoint { public string Id; public float[] Position; }
    /// <summary>How a kind of product rests on its display stand. Size: item, width, pad, loop or fixed.</summary>
    public sealed class StandSpec { public string Prop; public float[] At; public string Size; public float Scale; }

    public sealed class ProductCatalog { public List<ProductShape> Products; }
    public sealed class ProductShape
    {
        public string Id; public int Tris; public int TrisLod1; public List<string> Materials;
        /// <summary>Width, length and height as modelled: Unity X, Z, Y.</summary>
        public float[] Size;
        public string Stand; public float ShelfScale; public float Tilt; public float Yaw; public List<HotspotSpec> Hotspots;
    }

    public sealed class HotspotSpec { public string Check; public float[] Position; }

    public sealed class CharacterCatalog { public List<CharacterShape> Characters; }
    public sealed class CharacterShape
    {
        public string Id; public float Height; public float EyeHeight; public float WalkSpeed; public int Tris; public int TrisLod1; public List<string> Expressions; public List<ClipSpec> Clips;
    }

    public sealed class ClipSpec { public string Name; public int Frames; public bool Loop; }

    internal static class Vectors { public static Vector3 V(this float[] a) { return new Vector3(a[0], a[1], a[2]); } }
}
