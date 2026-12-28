using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;

namespace PawnShopEmpire.World
{
    /// <summary>
    /// Loads products and customers through Addressables only when they are needed, reuses their instances, and unloads the ones that
    /// have not been seen for a while, so memory follows what is in the shop and not what is in the catalogue.
    /// </summary>
    public sealed class PrefabPool
    {
        private sealed class Entry { public AsyncOperationHandle<GameObject> Handle; public readonly Stack<GameObject> Free = new Stack<GameObject>(); public int Used; public float LastUsed; }

        private readonly Dictionary<string, Entry> _entries = new Dictionary<string, Entry>();
        private readonly Transform _attic;

        public PrefabPool(Transform parent)
        {
            _attic = new GameObject("Pool").transform;
            _attic.SetParent(parent, false);
            _attic.gameObject.SetActive(false);
        }

        /// <summary>Calls back with an active instance, at once when the asset is loaded already, or with null when loading failed.</summary>
        public void Get(string address, Transform parent, Action<GameObject> ready)
        {
            if (!_entries.TryGetValue(address, out Entry e)) _entries[address] = e = new Entry { Handle = Addressables.LoadAssetAsync<GameObject>(address) };
            e.Used++;
            if (e.Handle.IsDone) Hand(address, e, parent, ready);
            else e.Handle.Completed += _ => Hand(address, e, parent, ready);
        }

        private void Hand(string address, Entry e, Transform parent, Action<GameObject> ready)
        {
            if (e.Handle.Status != AsyncOperationStatus.Succeeded)
            {
                Debug.LogError("Could not load " + address + ": " + e.Handle.OperationException);
                if (--e.Used == 0) { _entries.Remove(address); if (e.Handle.IsValid()) Addressables.Release(e.Handle); }
                ready(null);
                return;
            }
            GameObject go = e.Free.Count > 0 ? e.Free.Pop() : UnityEngine.Object.Instantiate(e.Handle.Result);
            go.name = address;
            go.transform.SetParent(parent, false);
            go.transform.localPosition = Vector3.zero; go.transform.localRotation = Quaternion.identity; go.transform.localScale = Vector3.one;
            ready(go);
        }

        public void Put(GameObject go)
        {
            if (go == null) return;
            if (!_entries.TryGetValue(go.name, out Entry e)) { UnityEngine.Object.Destroy(go); return; }
            go.transform.SetParent(_attic, false);
            e.Free.Push(go);
            e.Used--;
            e.LastUsed = Time.unscaledTime;
        }

        public void Trim(float idleSeconds)
        {
            var old = new List<string>();
            foreach (KeyValuePair<string, Entry> e in _entries) if (e.Value.Used == 0 && Time.unscaledTime - e.Value.LastUsed > idleSeconds) old.Add(e.Key);
            foreach (string key in old)
            {
                Entry e = _entries[key];
                while (e.Free.Count > 0) UnityEngine.Object.Destroy(e.Free.Pop());
                Addressables.Release(e.Handle);
                _entries.Remove(key);
            }
        }
    }
}
