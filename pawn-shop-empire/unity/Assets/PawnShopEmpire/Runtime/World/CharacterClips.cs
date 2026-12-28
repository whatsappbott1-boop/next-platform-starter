using System;
using UnityEngine;

namespace PawnShopEmpire.World
{
    /// <summary>Filled by the editor set-up when it builds the customer prefabs.</summary>
    public sealed class CharacterClips : MonoBehaviour
    {
        [Serializable] public struct Entry { public string Name; public AnimationClip Clip; public bool Loop; }
        public Animator Animator;
        public Entry[] Clips = Array.Empty<Entry>();
        public SkinnedMeshRenderer[] Faces = Array.Empty<SkinnedMeshRenderer>();
        public float WalkSpeed = 1.2f;
        /// <summary>The hand that holds things out.</summary>
        public Transform Hand;
    }
}
