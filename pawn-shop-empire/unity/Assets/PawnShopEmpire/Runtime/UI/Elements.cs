using System;
using UnityEngine;
using UnityEngine.UIElements;

namespace PawnShopEmpire.UI
{
    /// <summary>Terse element builders. Screens are written in C# so that they can be type-checked and driven by tests.</summary>
    public static class El
    {
        public static T Cls<T>(this T e, string classes) where T : VisualElement
        {
            if (!string.IsNullOrEmpty(classes)) foreach (string c in classes.Split(' ')) if (c.Length > 0) e.AddToClassList(c);
            return e;
        }

        public static T Named<T>(this T e, string name) where T : VisualElement { e.name = name; return e; }

        /// <summary>Adds children; nulls are skipped so that optional parts can be written inline.</summary>
        public static T With<T>(this T e, params VisualElement[] children) where T : VisualElement
        {
            foreach (VisualElement c in children) if (c != null) e.Add(c);
            return e;
        }

        public static VisualElement Box(string classes, params VisualElement[] children) { return new VisualElement().Cls(classes).With(children); }
        public static VisualElement Row(string classes, params VisualElement[] children) { return Box("row " + classes, children); }
        public static VisualElement Gap() { return Box("grow"); }

        public static TextElement Text(string text, string classes = "")
        {
            var t = new TextElement { text = text, enableRichText = false, pickingMode = PickingMode.Ignore };
            return t.Cls("text " + classes);
        }

        public static VisualElement Bar(float fraction, string classes = "")
        {
            var fill = new VisualElement().Cls("bar-fill");
            fill.style.width = new Length(Mathf.Clamp01(fraction) * 100f, LengthUnit.Percent);
            return Box("bar " + classes, fill);
        }

        /// <summary>A row of dots, for patience and upgrade levels.</summary>
        public static VisualElement Pips(int filled, int total, string classes = "")
        {
            VisualElement row = Row("pips " + classes);
            for (int i = 0; i < total; i++) row.Add(new VisualElement().Cls(i < filled ? "pip pip-on" : "pip"));
            return row;
        }

        public static ScrollView Scroll(string classes, params VisualElement[] children)
        {
            var s = new ScrollView(ScrollViewMode.Vertical) { verticalScrollerVisibility = ScrollerVisibility.Hidden, horizontalScrollerVisibility = ScrollerVisibility.Hidden };
            return s.Cls("scroll " + classes).With(children);
        }
    }

    /// <summary>Everything that can be tapped. Built on Clickable alone so the default theme's button styles never interfere.</summary>
    public sealed class Tap : VisualElement
    {
        private readonly Action _action;
        public bool Blocked { get; private set; }

        public Tap(Action action, string classes, params VisualElement[] children)
        {
            _action = action;
            this.Cls("tap " + classes).With(children);
            this.AddManipulator(new Clickable(Invoke));
        }

        public void Invoke() { if (!Blocked) _action(); }

        /// <summary>Dims the control and ignores taps.</summary>
        public Tap Block(bool blocked) { Blocked = blocked; EnableInClassList("blocked", blocked); return this; }
    }

    /// <summary>Horizontal price slider. Works in whole steps of 0..1 and reports the fraction.</summary>
    public sealed class PriceSlider : VisualElement
    {
        private readonly VisualElement _fill, _knob;
        private int _pointer = -1;
        public float Value { get; private set; }
        public event Action<float> Changed;

        public PriceSlider(float value)
        {
            this.Cls("slider");
            _fill = new VisualElement { pickingMode = PickingMode.Ignore }.Cls("slider-fill");
            _knob = new VisualElement { pickingMode = PickingMode.Ignore }.Cls("slider-knob");
            Add(new VisualElement { pickingMode = PickingMode.Ignore }.Cls("slider-track").With(_fill));
            Add(_knob);
            RegisterCallback<PointerDownEvent>(e => { _pointer = e.pointerId; this.CapturePointer(_pointer); Drag(e.localPosition.x); e.StopPropagation(); });
            RegisterCallback<PointerMoveEvent>(e => { if (e.pointerId == _pointer) { Drag(e.localPosition.x); e.StopPropagation(); } });
            RegisterCallback<PointerUpEvent>(e => { if (e.pointerId == _pointer) { this.ReleasePointer(_pointer); _pointer = -1; } });
            RegisterCallback<PointerCaptureOutEvent>(e => _pointer = -1);
            Set(value);
        }

        public void Set(float value)
        {
            Value = Mathf.Clamp01(value);
            _fill.style.width = new Length(Value * 100f, LengthUnit.Percent);
            _knob.style.left = new Length(Value * 100f, LengthUnit.Percent);
        }

        private void Drag(float x)
        {
            float w = resolvedStyle.width;
            if (w <= 0) return;
            Set(x / w);
            Changed?.Invoke(Value);
        }
    }
}
