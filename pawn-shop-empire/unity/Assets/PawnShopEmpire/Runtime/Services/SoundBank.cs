using UnityEngine;

namespace PawnShopEmpire.Services
{
    /// <summary>All sounds by file name. Filled by the editor set-up.</summary>
    public sealed class SoundBank : ScriptableObject { public AudioClip[] Clips = System.Array.Empty<AudioClip>(); }
}
