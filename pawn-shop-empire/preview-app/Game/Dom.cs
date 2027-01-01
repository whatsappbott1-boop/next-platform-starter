using System.Collections.Generic;
using System.Linq;
using System.Text;
using Newtonsoft.Json;
using UnityEngine.UIElements;

namespace PawnShopEmpire.Preview
{
    /// <summary>Keeps the page's elements equal to the game's element tree and sends only what changed.</summary>
    internal sealed class Dom
    {
        private sealed class Node { public int Id; public int Seen; public string Name = "", Class = "", Css = "", Text = ""; public List<int> Children = new List<int>(); }

        private readonly Dictionary<int, VisualElement> _known = new Dictionary<int, VisualElement>();
        private readonly StringBuilder _ops = new StringBuilder();
        private int _next, _pass, _drawn = -1;

        public static int Id(VisualElement e) { return e.Peer is Node n ? n.Id : 0; }
        public VisualElement Find(int id) { return _known.TryGetValue(id, out VisualElement e) ? e : null; }

        /// <summary>The changes since the last call as a JSON list, or null.</summary>
        public string Sync(VisualElement root)
        {
            if (_drawn == Display.Changes) return null;
            _drawn = Display.Changes;
            _ops.Clear();
            _pass++;
            Visit(root);
            foreach (int id in _known.Where(k => ((Node)k.Value.Peer).Seen != _pass).Select(k => k.Key).ToList())
            {
                Op(id, "x", "1");
                _known[id].Peer = null;
                _known.Remove(id);
            }
            return _ops.Length == 0 ? null : "[" + _ops + "]";
        }

        private void Op(int id, string key, string json) { if (_ops.Length > 0) _ops.Append(','); _ops.Append("{\"i\":").Append(id).Append(",\"").Append(key).Append("\":").Append(json).Append('}'); }

        private int Visit(VisualElement e)
        {
            if (!(e.Peer is Node n))
            {
                e.Peer = n = new Node { Id = ++_next };
                _known[n.Id] = e;
                Op(n.Id, "n", JsonConvert.ToString(e is TextField ? "input" : "div"));
                if (e is TextField f) Op(n.Id, "max", f.maxLength.ToString());
            }
            n.Seen = _pass;
            if ((e.name ?? "") != n.Name) Op(n.Id, "m", JsonConvert.ToString(n.Name = e.name ?? ""));
            string cls = "ve " + string.Join(" ", e.GetClasses()) + (e is ScrollView ? " ve-scroll" : e is TextField ? " unity-text-field" : "") + (e.pickingMode == PickingMode.Ignore ? " pass" : " pick");
            if (cls != n.Class) Op(n.Id, "c", JsonConvert.ToString(n.Class = cls));
            string css = e.style.Css();
            if (e.ClassListContains("icon") || e.ClassListContains("unknown")) css = css.Replace("background-image:", "--img:");
            if (css != n.Css) Op(n.Id, "s", JsonConvert.ToString(n.Css = css));
            string text = e is TextElement t ? t.text : e is TextField input ? input.value : "";
            if (text != n.Text) Op(n.Id, "t", JsonConvert.ToString(n.Text = text));
            if (e.childCount == 0 && n.Children.Count == 0) return n.Id;
            var children = new List<int>(e.childCount);
            for (int i = 0; i < e.childCount; i++) children.Add(Visit(e[i]));
            if (!children.SequenceEqual(n.Children)) Op(n.Id, "k", "[" + string.Join(",", n.Children = children) + "]");
            return n.Id;
        }
    }
}
