using System;
using System.Collections.Generic;
using PawnShopEmpire.Core;
using UnityEngine;
using UnityEngine.UIElements;

namespace PawnShopEmpire.UI
{
    /// <summary>One full-screen page or side sheet. Rebuilt from game state whenever something changes, so it can never show stale numbers.</summary>
    public abstract class Page
    {
        protected Ui U { get; private set; }
        protected GameFlow Flow { get { return U.Flow; } }
        protected GameSession Game { get { return U.Flow.Game; } }
        protected Localizer L { get { return U.Loc; } }
        public VisualElement View { get; private set; }

        internal void Attach(Ui ui) { U = ui; View = new VisualElement().Cls("page"); View.name = GetType().Name; Refresh(); }

        protected abstract VisualElement Build();
        public virtual void Tick() { }
        /// <summary>Android back button or the header arrow.</summary>
        public virtual void Back() { U.Close(); }

        public void Refresh()
        {
            Vector2 scroll = Vector2.zero;
            ScrollView old = View.Q<ScrollView>();
            if (old != null) scroll = old.scrollOffset;
            View.Clear();
            View.Add(Build());
            ScrollView now = View.Q<ScrollView>();
            if (now != null && scroll != Vector2.zero) now.schedule.Execute(() => now.scrollOffset = scroll);
            U.PlaceHint();
        }
    }

    /// <summary>
    /// Owns the layers: world input, HUD, side sheet, page, dialog, toast and tutorial hint. Portrait and landscape are two layouts,
    /// chosen by a class on the root and, where the structure differs, by <see cref="Portrait"/> in the page's Build method.
    /// </summary>
    public sealed class Ui
    {
        public readonly VisualElement Root;
        public readonly IPlatform Platform;
        public readonly IWorld World;
        public readonly Localizer Loc;
        public readonly PlayerSettings Settings;
        public GameFlow Flow { get; internal set; }
        public bool Portrait { get; private set; } = true;
        public bool Tablet { get; private set; }

        private readonly VisualElement _world, _safe, _hud, _sheet, _page, _dialog, _toasts, _hint;
        private readonly Dictionary<int, Vector2> _pointers = new Dictionary<int, Vector2>();
        private readonly Queue<Action> _dialogs = new Queue<Action>();
        private float _moved, _pinch;
        private Page _sheetPage;
        private string _hintTarget, _hintText;

        public Page Current { get; private set; }
        public Hud Hud { get; private set; }
        public bool DialogOpen { get { return _dialog.childCount > 0; } }
        public Page Sheet { get { return _sheetPage; } }

        /// <summary>Drag and pinch on the 3D view, in screen heights. Only the inspection view uses them.</summary>
        public Action<Vector2> OnDrag; public Action<float> OnPinch;

        public Ui(IPlatform platform, IWorld world, Localizer loc, PlayerSettings settings)
        {
            Platform = platform; World = world; Loc = loc; Settings = settings;
            Root = new VisualElement { name = "root" }.Cls("root portrait");
            _world = new VisualElement { name = "world" }.Cls("layer");
            _safe = new VisualElement { name = "safe", pickingMode = PickingMode.Ignore }.Cls("layer");
            _hud = Layer("hud"); _sheet = Layer("sheet"); _page = Layer("pages"); _dialog = Layer("dialogs"); _hint = Layer("hint"); _toasts = Layer("toasts").Cls("toasts");
            Root.With(_world, _safe);
            _safe.With(_hud, _sheet, _page, _hint, _dialog, _toasts);
            _world.RegisterCallback<PointerDownEvent>(e => { _pointers[e.pointerId] = e.position; _moved = _pointers.Count > 1 ? 1f : 0f; _pinch = 0f; });
            _world.RegisterCallback<PointerMoveEvent>(e => Move(e.pointerId, e.position));
            _world.RegisterCallback<PointerUpEvent>(e => Release(e.pointerId, e.position));
            _world.RegisterCallback<PointerCancelEvent>(e => _pointers.Remove(e.pointerId));
            _world.RegisterCallback<PointerLeaveEvent>(e => _pointers.Remove(e.pointerId));
            loc.Changed += RefreshAll;
            ApplySettings();
        }

        private static VisualElement Layer(string name) { return new VisualElement { name = name, pickingMode = PickingMode.Ignore }.Cls("layer"); }

        internal void Start() { Hud = new Hud(); Hud.Attach(this); Hud.View.pickingMode = PickingMode.Ignore; _hud.Add(Hud.View); }

        // ---------------------------------------------------------------- layout

        /// <summary>Panel size and safe-area insets in panel units.</summary>
        public void Resize(float width, float height, float left, float top, float right, float bottom)
        {
            bool portrait = height >= width;
            bool tablet = Mathf.Max(width, height) / Mathf.Max(1f, Mathf.Min(width, height)) < 1.6f;
            _safe.style.left = left; _safe.style.top = top; _safe.style.right = right; _safe.style.bottom = bottom;
            bool changed = portrait != Portrait || tablet != Tablet;
            Portrait = portrait; Tablet = tablet;
            Root.EnableInClassList("portrait", portrait);
            Root.EnableInClassList("landscape", !portrait);
            Root.EnableInClassList("tablet", tablet);
            // Large text leaves less room: some parts then stand below each other or closer together.
            Root.EnableInClassList("narrow", width < 375f);
            Root.EnableInClassList("low", height < 385f);
            if (changed) RefreshAll();
        }

        /// <summary>Classes for the accessibility settings. The text size itself is a matter of the panel's scale.</summary>
        public void ApplySettings() { Root.EnableInClassList("calm", Settings.Calm); }

        /// <summary>
        /// How many units the short side of a screen has: 400 on phones, 600 on tablets, fewer for larger text. A phone that lies on its
        /// side has no height to spare, so there the largest step stays a little smaller.
        /// </summary>
        public static float ShortSide(float width, float height, int textSize)
        {
            float min = Mathf.Min(width, height), units = Mathf.Max(width, height) / min < 1.6f ? 600f : 400f;
            return Mathf.Max(width > height && units < 500f ? 360f : 0f, units * 100f / Mathf.Max(100, textSize));
        }

        public void RefreshAll() { Hud?.Refresh(); _sheetPage?.Refresh(); Current?.Refresh(); Flow?.Tutorial.Update(); }

        /// <summary>Every frame.</summary>
        public void Tick() { FrameWorld(); _sheetPage?.Tick(); Current?.Tick(); }

        /// <summary>Tells the camera which part of the screen is free: beside or above the panel, and below the speech bubble or title.</summary>
        private void FrameWorld()
        {
            float left = 0f, top = 0f, right = 1f, bottom = 1f;
            VisualElement body = _sheetPage?.View.Q(null, "sheet-body");
            float w = Root.resolvedStyle.width, h = Root.resolvedStyle.height;
            if (body != null && w > 1f && h > 1f)
            {
                Rect panel = body.worldBound;
                if (panel.width <= 1f) return; // not laid out yet
                if (Portrait) bottom = Mathf.Clamp01(panel.y / h); else right = Mathf.Clamp01(panel.x / w);
                VisualElement above = _sheetPage.View.Q(null, "bubble") ?? _sheetPage.View.Q(null, "header-clear");
                // A fixed allowance, so that a longer sentence does not move the camera.
                if (above != null) top = Mathf.Clamp01((above.worldBound.y + (above.ClassListContains("bubble") ? 66f : 46f)) / h);
                VisualElement hint = _hint.Q(null, "hint");
                if (!Portrait && hint != null && hint.worldBound.y > 1f) bottom = Mathf.Clamp01((hint.worldBound.y - 4f) / h);
                if (bottom - top < 0.2f) top = Mathf.Max(0f, bottom - 0.2f);
            }
            World.SetFrame(left, top, right, bottom);
        }

        // ---------------------------------------------------------------- pages

        public void Open(Page page)
        {
            Current?.View.RemoveFromHierarchy();
            Current = page;
            page.Attach(this);
            _page.Add(page.View);
            _page.pickingMode = PickingMode.Position;
            Hud?.Refresh();
            Flow?.Tutorial.Update();
        }

        public void Close()
        {
            if (Current == null) return;
            Page closing = Current;
            Current = null;
            closing.View.RemoveFromHierarchy();
            _page.pickingMode = PickingMode.Ignore;
            Hud?.Refresh();
            Flow?.Tutorial.Update();
        }

        public void OpenSheet(Page page)
        {
            CloseSheet();
            _sheetPage = page;
            page.Attach(this);
            page.View.pickingMode = PickingMode.Ignore;
            _sheet.Add(page.View);
            Root.AddToClassList("sheet-open");
            Root.EnableInClassList("inspecting", page is InspectionPage);
            Hud?.Refresh();
            Flow?.Tutorial.Update();
        }

        public void CloseSheet()
        {
            if (_sheetPage == null) return;
            _sheetPage.View.RemoveFromHierarchy();
            _sheetPage = null;
            Root.RemoveFromClassList("sheet-open");
            Root.RemoveFromClassList("inspecting");
            OnDrag = null; OnPinch = null;
            Hud?.Refresh();
        }

        public void Back()
        {
            if (DialogOpen) return;
            if (Current != null) Current.Back();
            else if (_sheetPage != null) _sheetPage.Back();
        }

        // ---------------------------------------------------------------- dialogs, toasts, hint

        /// <summary>Dialogs queue up, so a level-up during a sale never hides the sale result.</summary>
        public void Dialog(Func<Action, VisualElement> build)
        {
            Action show = null;
            show = () =>
            {
                Action close = () =>
                {
                    _dialog.Clear();
                    _dialog.pickingMode = PickingMode.Ignore;
                    if (_dialogs.Count > 0) _dialogs.Dequeue()();
                    else Flow?.Tutorial.Update();
                };
                _dialog.pickingMode = PickingMode.Position;
                _dialog.Add(El.Box("center-page", El.Box("bleed scrim"), El.Box("dialog", build(close))));
            };
            if (DialogOpen) _dialogs.Enqueue(show); else { show(); Flow?.Tutorial.Update(); }
        }

        public void Confirm(string title, string body, string yes, Action action, bool danger = false)
        {
            Dialog(close => El.Box("", El.Text(title, "h2"), El.Text(body, "body"),
                El.Row("actions",
                    Button(Loc.T("ui.cancel"), "ghost", close).Named("cancel"),
                    Button(yes, danger ? "danger" : "primary", () => { close(); action(); }).Named("confirm"))));
        }

        public void Message(string title, string body, Action then = null)
        {
            Dialog(close => El.Box("", El.Text(title, "h2"), El.Text(body, "body"),
                El.Row("actions", Button(Loc.T("ui.ok"), "primary", () => { close(); then?.Invoke(); }).Named("ok"))));
        }

        public void Toast(string text, string kind = "")
        {
            VisualElement t = El.Box("toast " + kind, El.Text(text, "body"));
            t.pickingMode = PickingMode.Ignore;
            while (_toasts.childCount >= 2) _toasts.RemoveAt(0);
            _toasts.Add(t);
            Platform.After(2.6f, () => t.RemoveFromHierarchy());
        }

        /// <summary>Shows a failed operation in the player's language.</summary>
        public void Error(string code)
        {
            Platform.Play("ui_error");
            string key = "error." + code;
            Toast(Loc.Has(key) ? Loc.T(key) : Loc.T("error.generic"), "toast-bad");
        }

        /// <summary>Tutorial bubble. The named target gets a glow as long as the hint is up.</summary>
        internal void Hint(string text, string target)
        {
            _hintText = text;
            _hintTarget = target;
            PlaceHint();
        }

        /// <summary>
        /// A side sheet carries the hint inside itself, so that it never covers the customer or the item. Everywhere else it floats.
        /// Called after every rebuild of a page, because that also removes the hint.
        /// </summary>
        internal void PlaceHint()
        {
            Root.Query(null, "hinted").ForEach(e => e.RemoveFromClassList("hinted"));
            Root.Query(null, "hint").ForEach(e => e.RemoveFromHierarchy());
            if (_hintText == null) return;
            VisualElement bubble = El.Row("hint", Icon("info", "accent"), El.Text(_hintText, "body grow"));
            bubble.pickingMode = PickingMode.Ignore;
            // Lying down, the talk needs its full height; there the hint keeps to the free corner below the customer.
            VisualElement body = Current == null && (Portrait || _sheetPage is InspectionPage) ? _sheetPage?.View.Q(null, "sheet-body") : null;
            if (body != null) { bubble.AddToClassList("hint-inside"); body.Insert(0, bubble); } else _hint.Add(bubble);
            if (_hintTarget != null) Root.Q(_hintTarget)?.AddToClassList("hinted");
        }

        // ---------------------------------------------------------------- shared parts

        public VisualElement Icon(string name, string classes = "") { return Picture("UI/Icons/" + name, "icon " + classes); }

        public VisualElement Picture(string path, string classes)
        {
            var e = new VisualElement { pickingMode = PickingMode.Ignore }.Cls(classes);
            Texture2D t = Platform.Image(path);
            if (t != null) e.style.backgroundImage = new StyleBackground(t);
            return e;
        }

        public VisualElement Face(string customer, string classes = "") { return Picture("UI/People/" + customer, "face " + classes); }
        public VisualElement Product(string id, string classes = "") { return Picture("UI/Products/" + id, "product " + classes); }

        public Tap Button(string label, string style, Action action, string icon = null)
        {
            return new Tap(() => { Platform.Play("ui_tap"); action(); }, "btn btn-" + style, icon == null ? null : Icon(icon, "btn-icon"), El.Text(label, "btn-label"));
        }

        public Tap IconButton(string icon, Action action, string classes = "")
        {
            return new Tap(() => { Platform.Play("ui_tap"); action(); }, "icon-btn " + classes, Icon(icon));
        }

        public VisualElement Cash(string text, string classes = "") { return El.Row("money " + classes, Picture("UI/Art/cash", "coin"), El.Text(text, "strong")); }
        public VisualElement Gems(string text, string classes = "") { return El.Row("money " + classes, Picture("UI/Art/gem", "coin"), El.Text(text, "strong")); }

        public VisualElement Rarity(string rarity) { return El.Row("chip rarity-" + rarity, El.Text(Loc.T("rarity." + rarity), "small strong")); }

        /// <summary>Page frame: header with back arrow and balances, then a scrolling body.</summary>
        public VisualElement Frame(string title, string icon, Page page, VisualElement strip, params VisualElement[] body)
        {
            LedgerState s = Flow.Game.Ledger;
            return El.Box("sheet-page", El.Box("bleed backdrop"),
                El.Row("header",
                    new Tap(() => { Platform.Play("ui_back"); page.Back(); }, "icon-btn", Icon("back")).Named("back"),
                    Icon(icon, "accent header-icon"), El.Text(title, "h1 grow"),
                    Cash(Loc.MoneyShort(s.Cash), "pill"), Gems(Loc.Number(s.Gems), "pill")),
                strip,
                El.Scroll("body-scroll", body));
        }

        // ---------------------------------------------------------------- input on the 3D view

        private void Move(int id, Vector2 at)
        {
            if (!_pointers.TryGetValue(id, out Vector2 last)) return;
            float h = Mathf.Max(1f, Root.resolvedStyle.height);
            _moved += (at - last).magnitude / h;
            _pointers[id] = at;
            if (_pointers.Count == 1) OnDrag?.Invoke((at - last) / h);
            else if (_pointers.Count == 2)
            {
                Vector2 a = Vector2.zero, b = Vector2.zero;
                int i = 0;
                foreach (Vector2 p in _pointers.Values) { if (i++ == 0) a = p; else b = p; }
                float d = Vector2.Distance(a, b);
                if (_pinch > 0f && d > 0f) OnPinch?.Invoke(d / _pinch);
                _pinch = d;
            }
        }

        private void Release(int id, Vector2 at)
        {
            if (!_pointers.Remove(id)) return;
            _pinch = 0f;
            if (_moved > 0.02f || _pointers.Count > 0) return;
            Flow.WorldTapped(new Vector2(at.x / Mathf.Max(1f, Root.resolvedStyle.width), at.y / Mathf.Max(1f, Root.resolvedStyle.height)));
        }
    }
}
