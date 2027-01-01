// A tiny stand-in for the parts of UnityEngine and UI Toolkit that the game's pages use. It lets the real page code run under
// plain dotnet: tests tap through the game and the tree is written out as HTML to look at. It is never part of the game.
// preview-app/ compiles the same file for a browser and fills in Display, so that sizes and scrolling come from real elements.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;

namespace UnityEngine
{
    public struct Vector2
    {
        public float x, y;
        public Vector2(float x, float y) { this.x = x; this.y = y; }
        public static Vector2 zero { get { return default; } }
        public float magnitude { get { return MathF.Sqrt(x * x + y * y); } }
        public static float Distance(Vector2 a, Vector2 b) { return (a - b).magnitude; }
        public static Vector2 operator +(Vector2 a, Vector2 b) { return new Vector2(a.x + b.x, a.y + b.y); }
        public static Vector2 operator -(Vector2 a, Vector2 b) { return new Vector2(a.x - b.x, a.y - b.y); }
        public static Vector2 operator /(Vector2 a, float d) { return new Vector2(a.x / d, a.y / d); }
        public static bool operator ==(Vector2 a, Vector2 b) { return a.x == b.x && a.y == b.y; }
        public static bool operator !=(Vector2 a, Vector2 b) { return !(a == b); }
        public override bool Equals(object o) { return o is Vector2 v && v == this; }
        public override int GetHashCode() { return x.GetHashCode() ^ y.GetHashCode(); }
    }

    public struct Rect { public float x, y, width, height; }
    public struct Vector3 { public float x, y, z; public static implicit operator Vector2(Vector3 v) { return new Vector2(v.x, v.y); } }
    public class Object { public string name = ""; }
    public class Texture2D : Object { }

    public static class Mathf
    {
        public static float Clamp01(float v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
        public static float Max(float a, float b) { return Math.Max(a, b); }
        public static float Min(float a, float b) { return Math.Min(a, b); }
    }
}

namespace UnityEngine.UIElements
{
    /// <summary>What only a real screen knows. Tests leave it empty.</summary>
    public static class Display
    {
        public static Func<VisualElement, Rect> Bounds;
        public static Func<ScrollView, float> Scroll; public static Action<ScrollView, float> ScrollTo;
        public static Action<Action> Later;
        /// <summary>Counts every change to the tree, so that a screen can tell whether it has to redraw.</summary>
        public static int Changes;
    }

    public enum LengthUnit { Pixel, Percent }
    public enum DisplayStyle { Flex, None }
    public enum PickingMode { Position, Ignore }
    public enum ScrollViewMode { Vertical, Horizontal }
    public enum ScrollerVisibility { Auto, AlwaysVisible, Hidden }

    public struct Length
    {
        public float value; public LengthUnit unit;
        public Length(float v, LengthUnit u) { value = v; unit = u; }
        public override string ToString() { return value.ToString("0.###", CultureInfo.InvariantCulture) + (unit == LengthUnit.Percent ? "%" : "px"); }
    }

    public struct StyleLength
    {
        public Length? value;
        public static implicit operator StyleLength(Length l) { return new StyleLength { value = l }; }
        public static implicit operator StyleLength(float f) { return new StyleLength { value = new Length(f, LengthUnit.Pixel) }; }
    }

    public struct StyleBackground { public Texture2D texture; public StyleBackground(Texture2D t) { texture = t; } }

    public sealed class Style
    {
        private StyleLength _width, _left, _top, _right, _bottom; private DisplayStyle _display; private StyleBackground _background;
        public StyleLength width { get { return _width; } set { _width = value; Display.Changes++; } }
        public StyleLength left { get { return _left; } set { _left = value; Display.Changes++; } }
        public StyleLength top { get { return _top; } set { _top = value; Display.Changes++; } }
        public StyleLength right { get { return _right; } set { _right = value; Display.Changes++; } }
        public StyleLength bottom { get { return _bottom; } set { _bottom = value; Display.Changes++; } }
        public DisplayStyle display { get { return _display; } set { _display = value; Display.Changes++; } }
        public StyleBackground backgroundImage { get { return _background; } set { _background = value; Display.Changes++; } }
        public string Css()
        {
            var sb = new StringBuilder();
            void Add(string k, StyleLength l) { if (l.value != null) sb.Append(k).Append(':').Append(l.value).Append(';'); }
            Add("width", width); Add("left", left); Add("top", top); Add("right", right); Add("bottom", bottom);
            if (display == DisplayStyle.None) sb.Append("display:none;");
            if (backgroundImage.texture != null) sb.Append("background-image:url('").Append(backgroundImage.texture.name).Append("');");
            return sb.ToString();
        }
    }

    public sealed class ResolvedStyle { public float width = 400, height = 860; }

    public class EventBase { public void StopPropagation() { } }
    public class PointerEvent : EventBase { public int pointerId; public Vector3 position; public Vector3 localPosition; }
    public sealed class PointerDownEvent : PointerEvent { }
    public sealed class PointerMoveEvent : PointerEvent { }
    public sealed class PointerUpEvent : PointerEvent { }
    public sealed class PointerCancelEvent : PointerEvent { }
    public sealed class PointerLeaveEvent : PointerEvent { }
    public sealed class PointerCaptureOutEvent : EventBase { }
    public sealed class ChangeEvent<T> : EventBase { public T newValue; }

    public sealed class Clickable { public readonly Action Action; public Clickable(Action a) { Action = a; } }

    public sealed class Schedule { public void Execute(Action a) { if (Display.Later != null) Display.Later(a); else a(); } }

    public class VisualElement
    {
        private readonly List<VisualElement> _children = new List<VisualElement>();
        private readonly List<string> _classes = new List<string>();
        private readonly Dictionary<Type, List<Delegate>> _handlers = new Dictionary<Type, List<Delegate>>();
        public string name; public PickingMode pickingMode;
        public Style style { get; } = new Style();
        private readonly ResolvedStyle _resolved = new ResolvedStyle();
        public Rect worldBound { get { return Display.Bounds != null ? Display.Bounds(this) : default; } }
        public ResolvedStyle resolvedStyle { get { if (Display.Bounds != null) { Rect r = Display.Bounds(this); _resolved.width = r.width; _resolved.height = r.height; } return _resolved; } }
        /// <summary>For whoever shows the tree.</summary>
        public object Peer;
        public Schedule schedule { get; } = new Schedule();
        public VisualElement parent { get; private set; }
        public Clickable Clickable { get; private set; }
        public int childCount { get { return _children.Count; } }
        public VisualElement this[int i] { get { return _children[i]; } }
        public IEnumerable<VisualElement> Children() { return _children; }
        public IEnumerable<string> GetClasses() { return _classes; }
        public void Add(VisualElement e) { e.RemoveFromHierarchy(); e.parent = this; _children.Add(e); Display.Changes++; }
        public void Insert(int i, VisualElement e) { e.RemoveFromHierarchy(); e.parent = this; _children.Insert(i, e); Display.Changes++; }
        public void RemoveAt(int i) { _children[i].parent = null; _children.RemoveAt(i); Display.Changes++; }
        public void Clear() { foreach (VisualElement c in _children) c.parent = null; _children.Clear(); Display.Changes++; }
        public void RemoveFromHierarchy() { if (parent != null) { parent._children.Remove(this); parent = null; Display.Changes++; } }
        public void AddToClassList(string c) { if (_classes.Contains(c)) return; _classes.Add(c); Display.Changes++; }
        public void RemoveFromClassList(string c) { if (_classes.Remove(c)) Display.Changes++; }
        public void EnableInClassList(string c, bool on) { if (on) AddToClassList(c); else RemoveFromClassList(c); }
        public bool ClassListContains(string c) { return _classes.Contains(c); }
        public void AddManipulator(Clickable c) { Clickable = c; }
        public void RegisterCallback<T>(Action<T> f) where T : EventBase { if (!_handlers.TryGetValue(typeof(T), out List<Delegate> l)) _handlers[typeof(T)] = l = new List<Delegate>(); l.Add(f); }
        public void Send<T>(T e) where T : EventBase { if (_handlers.TryGetValue(typeof(T), out List<Delegate> l)) foreach (Delegate d in l) ((Action<T>)d)(e); }
        public void CapturePointer(int id) { }
        public void ReleasePointer(int id) { }

        public IEnumerable<VisualElement> All() { yield return this; foreach (VisualElement c in _children) foreach (VisualElement d in c.All()) yield return d; }
    }

    public static class Queries
    {
        public static T Q<T>(this VisualElement e, string name = null, string cls = null) where T : VisualElement { return (T)e.All().FirstOrDefault(x => x is T && (name == null || x.name == name) && (cls == null || x.ClassListContains(cls))); }
        public static VisualElement Q(this VisualElement e, string name = null, string cls = null) { return Q<VisualElement>(e, name, cls); }
        public static List<VisualElement> Query(this VisualElement e, string name = null, string cls = null) { return e.All().Where(x => (name == null || x.name == name) && (cls == null || x.ClassListContains(cls))).ToList(); }
    }

    public class TextElement : VisualElement { private string _text = ""; public string text { get { return _text; } set { _text = value; Display.Changes++; } } public bool enableRichText = true; }

    public class ScrollView : VisualElement
    {
        private Vector2 _offset;
        public ScrollerVisibility verticalScrollerVisibility, horizontalScrollerVisibility;
        public Vector2 scrollOffset
        {
            get { return Display.Scroll != null ? new Vector2(0f, Display.Scroll(this)) : _offset; }
            set { _offset = value; Display.ScrollTo?.Invoke(this, value.y); }
        }
        public ScrollView(ScrollViewMode mode) { }
    }

    public class TextField : VisualElement
    {
        private string _value = "";
        public int maxLength;
        public string value { get { return _value; } set { _value = value; Send(new ChangeEvent<string> { newValue = value }); } }
        public void RegisterValueChangedCallback(Action<ChangeEvent<string>> f) { RegisterCallback(f); }
    }

    public static class Html
    {
        public static string Write(VisualElement e)
        {
            var sb = new StringBuilder();
            Write(e, sb);
            return sb.ToString();
        }

        private static void Write(VisualElement e, StringBuilder sb)
        {
            string css = e.style.Css();
            sb.Append("<div class=\"ve ").Append(string.Join(" ", e.GetClasses())).Append(e is ScrollView ? " ve-scroll" : e is TextField ? " unity-text-field" : "").Append('"');
            if (!string.IsNullOrEmpty(e.name)) sb.Append(" id=\"").Append(e.name).Append('"');
            if (css.Length > 0) sb.Append(" style=\"").Append(css).Append('"');
            sb.Append('>');
            if (e is TextElement t) sb.Append(System.Net.WebUtility.HtmlEncode(t.text));
            if (e is TextField f) sb.Append("<div class=\"ve unity-text-field__input\">").Append(System.Net.WebUtility.HtmlEncode(f.value.Length > 0 ? f.value : "ABCD2345")).Append("</div>");
            foreach (VisualElement c in e.Children()) Write(c, sb);
            sb.Append("</div>\n");
        }
    }
}
