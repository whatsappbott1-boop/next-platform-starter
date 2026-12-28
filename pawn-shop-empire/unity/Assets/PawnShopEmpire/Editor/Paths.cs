using System;
using System.IO;
using PawnShopEmpire.Core;
using UnityEditor;
using UnityEngine;

namespace PawnShopEmpire.EditorTools
{
    internal static class Paths
    {
        public const string Root = "Assets/PawnShopEmpire/";
        public const string Art = Root + "Art/", Models = Art + "Models/", Textures = Art + "Textures/", Data = Art + "Data/", Lighting = Art + "Lighting/";
        /// <summary>Everything below is written by the set-up and can be deleted and rebuilt at any time.</summary>
        public const string Built = Root + "Built/", Materials = Built + "Materials/", Prefabs = Built + "Prefabs/", Settings = Built + "Settings/";
        public const string Scene = Built + "Main.unity";

        public static T Load<T>(string path) where T : UnityEngine.Object
        {
            T a = AssetDatabase.LoadAssetAtPath<T>(path);
            if (a == null) throw new FileNotFoundException("Missing or wrong type: " + path + " (" + typeof(T).Name + ")");
            return a;
        }

        public static T Read<T>(string path) { return Json.Read<T>(Load<TextAsset>(path).text); }

        public static void Folder(string path)
        {
            path = path.TrimEnd('/');
            if (AssetDatabase.IsValidFolder(path)) return;
            string parent = path.Substring(0, path.LastIndexOf('/'));
            Folder(parent);
            AssetDatabase.CreateFolder(parent, path.Substring(parent.Length + 1));
        }

        /// <summary>Loads the asset or creates it, so that a second run keeps every reference to it.</summary>
        public static T Asset<T>(string path, Func<T> make) where T : UnityEngine.Object
        {
            T a = AssetDatabase.LoadAssetAtPath<T>(path);
            if (a != null) return a;
            Folder(path.Substring(0, path.LastIndexOf('/')));
            a = make();
            AssetDatabase.CreateAsset(a, path);
            return a;
        }
    }

    /// <summary>Writes private serialized fields and fails loudly when Unity has renamed one.</summary>
    internal sealed class Fields : IDisposable
    {
        private readonly SerializedObject _so;
        public Fields(UnityEngine.Object o) { if (o == null) throw new ArgumentNullException(nameof(o)); _so = new SerializedObject(o); _so.Update(); }
        public void Dispose() { _so.ApplyModifiedPropertiesWithoutUndo(); EditorUtility.SetDirty(_so.targetObject); _so.Dispose(); }

        public SerializedProperty this[string name]
        {
            get { return _so.FindProperty(name) ?? throw new MissingFieldException(_so.targetObject.GetType().Name, name); }
        }

        public Fields Int(string name, int v) { this[name].intValue = v; return this; }
        public Fields Bool(string name, bool v) { this[name].boolValue = v; return this; }
        public Fields Float(string name, float v) { this[name].floatValue = v; return this; }
        public Fields Text(string name, string v) { this[name].stringValue = v; return this; }
        public Fields Ref(string name, UnityEngine.Object v)
        {
            if (v == null) throw new ArgumentNullException(name);
            this[name].objectReferenceValue = v;
            // Unity silently drops references of the wrong type.
            if (this[name].objectReferenceValue != v) throw new ArgumentException(name + " does not take a " + v.GetType().Name);
            return this;
        }
        public Fields Refs(string name, UnityEngine.Object[] v)
        {
            SerializedProperty a = this[name];
            a.arraySize = v.Length;
            for (int i = 0; i < v.Length; i++) a.GetArrayElementAtIndex(i).objectReferenceValue = v[i];
            return this;
        }
    }
}
