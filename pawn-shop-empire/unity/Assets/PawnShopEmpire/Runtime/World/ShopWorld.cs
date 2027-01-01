using System;
using System.Collections;
using System.Collections.Generic;
using PawnShopEmpire.Core;
using PawnShopEmpire.UI;
using UnityEngine;

namespace PawnShopEmpire.World
{
    /// <summary>
    /// The 3D shop. It shows what the ledger says (upgrades, cabinets, storage) and plays the visit of the current customer; it never
    /// decides anything. Every callback fires exactly once, also when an asset fails to load, so the game cannot hang on a missing model.
    /// </summary>
    public sealed class ShopWorld : MonoBehaviour, IWorld
    {
        [SerializeField] private CameraRig _rig;
        [SerializeField] private Transform _sets;
        [SerializeField] private Renderer _veil;
        [SerializeField] private GameObject[] _props = Array.Empty<GameObject>();
        [SerializeField] private TextAsset _layoutFile, _productFile, _characterFile;

        private sealed class Shown { public string ProductId; public int Slot; public GameObject Root, Item, Stand; public bool Gone; }

        private readonly Dictionary<string, GameObject> _set = new Dictionary<string, GameObject>();
        private readonly Dictionary<string, GameObject> _prop = new Dictionary<string, GameObject>();
        private readonly Dictionary<string, ProductShape> _shapes = new Dictionary<string, ProductShape>();
        private readonly Dictionary<string, Shown> _shown = new Dictionary<string, Shown>();
        private readonly List<GameObject> _boxes = new List<GameObject>();
        private ShopLayout _layout;
        private PrefabPool _pool;
        private Func<GameSession> _game;
        private Transform _stock;

        private CustomerView _customer;
        private string _counterUid;
        private GameObject _counterItem, _counterModel;
        private int _counterTicket;

        private Transform _stage;
        private GameObject _inspected;
        private ProductShape _inspectedShape;
        private Quaternion _orbitTarget;
        private float _veilAlpha, _veilTarget;
        private int _stageTicket;
        private MaterialPropertyBlock _veilColor;
        private Quaternion _doorClosed;
        private float _door, _doorTarget, _drawer, _drawerTarget;
        private Vector3 _drawerClosed;

        /// <summary>Plays a sound effect by name.</summary>
        public Action<string> Sound = _ => { };

        public void Init(Func<GameSession> game)
        {
            _game = game;
            _layout = Json.Read<ShopLayout>(_layoutFile.text);
            foreach (ProductShape p in Json.Read<ProductCatalog>(_productFile.text).Products) _shapes[p.Id] = p;
            foreach (Transform t in _sets) _set[t.name] = t.gameObject;
            foreach (GameObject p in _props) _prop[p.name] = p;
            _pool = new PrefabPool(transform);
            _stock = new GameObject("Stock").transform;
            _stock.SetParent(transform, false);
            _stage = new GameObject("Stage").transform;
            _stage.SetParent(transform, false);
            _doorClosed = _set["door_leaf"].transform.localRotation;
            _drawerClosed = _set["register_drawer"].transform.localPosition;
            _veilColor = new MaterialPropertyBlock();
            _veil.enabled = false;
            Solid("storage", "door_storage", "storage_room");
            Solid("bench", "up_bench_0");
            Solid("office", "office");
            _rig.Load(_layout);
            // One copy of the wallpaper for all walls, so that every town can have its own colour.
            foreach (Renderer r in _sets.GetComponentsInChildren<Renderer>(true))
            {
                Material[] own = r.sharedMaterials;
                int at = Array.FindIndex(own, m => m != null && m.name == "wallpaper");
                if (at < 0) continue;
                own[at] = _wall != null ? _wall : _wall = new Material(own[at]) { name = "wallpaper of this town" };
                r.sharedMaterials = own;
            }
        }

        private static readonly int BaseColor = Shader.PropertyToID("_BaseColor");
        private Material _wall;

        private void Solid(string id, params string[] names)
        {
            foreach (string n in names)
            {
                if (!_set.TryGetValue(n, out GameObject go)) continue;
                if (go.GetComponent<Collider>() == null) go.AddComponent<BoxCollider>();
                Pickable.Mark(go, id);
            }
        }

        // ---------------------------------------------------------------- views

        public bool Calm { set { _rig.Calm = value; } }
        public void ShowStreet() { _rig.Show("street"); }
        public void SetCamera(string id) { _rig.Show(id); }
        public void SetFrame(float left, float top, float right, float bottom) { _rig.SetFrame(new Vector4(left, top, right, bottom)); }

        // ---------------------------------------------------------------- shop state

        public void Refresh()
        {
            GameSession g = _game();
            foreach (KeyValuePair<string, GameObject> s in _set)
            {
                if (s.Key.StartsWith("up_", StringComparison.Ordinal))
                {
                    int cut = s.Key.LastIndexOf('_');
                    string upgrade = s.Key.Substring(3, cut - 3);
                    Show(s.Value, Level(g, upgrade) >= int.Parse(s.Key.Substring(cut + 1), System.Globalization.CultureInfo.InvariantCulture));
                }
                else if (s.Key.StartsWith("tool_", StringComparison.Ordinal)) Show(s.Value, g.Ledger.Tools.Contains(s.Key.Substring(5)));
            }

            var wanted = new HashSet<string>();
            foreach (DisplaySlot d in g.Local.Displayed) if (d.Uid != _counterUid && g.Ledger.Items.ContainsKey(d.Uid)) wanted.Add(d.Uid);
            var bench = new List<string>();
            foreach (string uid in g.Ledger.Items.Keys) if (g.AtBench(uid)) bench.Add(uid);
            var gone = new List<string>();
            foreach (KeyValuePair<string, Shown> s in _shown) if (!(s.Value.Slot >= _layout.Bench[0].Index ? bench.Contains(s.Key) : wanted.Contains(s.Key))) gone.Add(s.Key);
            foreach (string uid in gone) { Remove(_shown[uid]); _shown.Remove(uid); }
            foreach (DisplaySlot d in g.Local.Displayed) if (wanted.Contains(d.Uid) && !_shown.ContainsKey(d.Uid)) Place(d.Uid, g.Ledger.Items[d.Uid].ProductId, Level(g, "cabinets"));
            foreach (string uid in bench)
            {
                DisplaySpot free = _shown.ContainsKey(uid) ? null : _layout.Bench.Find(s => !Taken(s.Index));
                if (free != null) Fill(uid, g.Ledger.Items[uid].ProductId, free);
            }

            if (_wall != null) _wall.SetColor(BaseColor, ColorUtility.TryParseHtmlString(_layout.Walls[Mathf.Clamp(g.Ledger.Branch, 0, _layout.Walls.Count - 1)], out Color paint) ? paint : Color.white);

            int cabinets = Level(g, "cabinets");
            if (cabinets != _framed) { _framed = cabinets; FrameShelves(cabinets); }

            int stored = Mathf.Clamp(g.Ledger.Items.Count - g.Local.Displayed.Count - bench.Count, 0, _layout.Storage.Count);
            while (_boxes.Count < stored)
            {
                GameObject box = Instantiate(_prop["storage_box"], _stock);
                box.transform.localPosition = _layout.Storage[_boxes.Count].Position.V();
                box.transform.localRotation = Quaternion.Euler(0f, 180f + (_boxes.Count * 37 % 15 - 7), 0f);
                _boxes.Add(box);
            }
            for (int i = 0; i < _boxes.Count; i++) Show(_boxes[i], i < stored);
            _pool.Trim(90f);
        }

        private int _framed = -1;

        /// <summary>The four rows of shelves by the way they face. The window is seen from the street, like its goods.</summary>
        private static readonly (string View, float Yaw)[] Rows = { ("display_left", -90f), ("display_window", 0f), ("display_middle", -180f), ("display_right", 90f) };
        private static readonly string[] Pages = { "", "_b", "_c" };
        private readonly HashSet<string> _views = new HashSet<string>();

        public bool HasView(string id)
        {
            return !id.StartsWith("display_", StringComparison.Ordinal) || (_views.Contains(id) && (_rig.Portrait || id[id.Length - 2] != '_'));
        }

        /// <summary>Lying down the phone shows a whole row at once; upright it shows one piece of furniture after the other.</summary>
        private void FrameShelves(int cabinets)
        {
            _views.Clear();
            foreach ((string view, float yaw) in Rows)
            {
                List<DisplaySpot> row = _layout.Slots.FindAll(s => s.Level <= cabinets && Mathf.Abs(s.Yaw - yaw) <= 1f);
                var pieces = new SortedSet<int>();
                foreach (DisplaySpot s in row) pieces.Add(s.Level);
                int page = 0;
                foreach (int level in pieces)
                {
                    string id = view + Pages[page++];
                    _views.Add(id);
                    Shelves(id, false, yaw, row);
                    Shelves(id, true, yaw, row.FindAll(s => s.Level == level));
                }
            }
        }

        private void Shelves(string view, bool portrait, float yaw, List<DisplaySpot> spots)
        {
            Vector3 front = Quaternion.Euler(0f, yaw, 0f) * Vector3.forward, along = new Vector3(Mathf.Abs(front.z), 0f, Mathf.Abs(front.x)), middle = Vector3.zero;
            float low = float.MaxValue, high = float.MinValue, bottom = float.MaxValue, top = float.MinValue;
            foreach (DisplaySpot s in spots)
            {
                Vector3 at = s.Position.V();
                float a = Vector3.Dot(at, along);
                low = Mathf.Min(low, a - s.Size[0] / 2f); high = Mathf.Max(high, a + s.Size[0] / 2f);
                bottom = Mathf.Min(bottom, at.y); top = Mathf.Max(top, at.y + s.Size[1]);
                middle += at / spots.Count;
            }
            middle = Vector3.Scale(middle, Vector3.one - along) + along * ((low + high) / 2f);
            middle.y = (bottom + top) / 2f - 0.02f;
            // One looks down on a table and straight into a cabinet.
            bool table = top < 1.5f && !view.StartsWith("display_window", StringComparison.Ordinal);
            // The centre table stands in front of the side table, so that one is seen from the window side.
            if (view == "display_left_c" && portrait) front += 0.35f * along;
            _rig.Shelves(view, portrait, middle, front, (high - low) / 2f + 0.16f, Mathf.Max(0.42f, (top - bottom) / 2f + 0.12f), table ? 0.9f : 0.28f);
        }

        private static int Level(GameSession g, string upgrade) { return g.Ledger.Upgrades.TryGetValue(upgrade, out int l) ? l : 0; }

        private static void Show(GameObject go, bool on) { if (go.activeSelf != on) go.SetActive(on); }

        /// <summary>Takes the smallest free spot in which the item keeps its size, or the roomiest one when none does.</summary>
        private void Place(string uid, string productId, int cabinets)
        {
            ProductShape p = _shapes[productId];
            StandSpec stand = Stand(p);
            DisplaySpot best = null;
            float bestScore = float.MinValue;
            foreach (DisplaySpot s in _layout.Slots)
            {
                if (s.Level > cabinets || Taken(s.Index)) continue;
                float keep = Mathf.Min(1f, Arrange.Fit(p, stand, s.Size) / p.ShelfScale), volume = s.Size[0] * s.Size[1] * s.Size[2];
                float score = keep >= 0.95f ? 10f - volume : keep;
                if (score > bestScore) { bestScore = score; best = s; }
            }
            if (best != null) Fill(uid, productId, best);
        }

        private void Fill(string uid, string productId, DisplaySpot best)
        {
            ProductShape p = _shapes[productId];
            StandSpec stand = Stand(p);
            var shown = new Shown { ProductId = productId, Slot = best.Index, Root = new GameObject(uid) };
            _shown[uid] = shown;
            Transform root = shown.Root.transform;
            root.SetParent(_stock, false);
            root.localPosition = best.Position.V();
            root.localRotation = Quaternion.Euler(0f, best.Yaw, 0f);
            Arrange.InSlot(p, stand, best.Size, out Placement item, out Placement rest);
            if (stand != null)
            {
                shown.Stand = Instantiate(_prop[stand.Prop], root);
                Put(shown.Stand.transform, rest);
            }
            if (best.Index < _layout.Bench[0].Index)
            {
                GameObject tag = Instantiate(_prop["price_tag"], root);
                tag.transform.localPosition = new Vector3(Mathf.Min(best.Size[0] * 0.36f, 0.16f), 0f, best.Size[2] * 0.44f);
            }
            // A generous box, so that a ring is as easy to tap as a guitar.
            BoxCollider area = shown.Root.AddComponent<BoxCollider>();
            float tall = Mathf.Min(best.Size[1], 0.45f);
            area.size = new Vector3(Mathf.Max(0.14f, best.Size[0] * 0.8f), tall, best.Size[2]);
            area.center = new Vector3(0f, tall / 2f, 0f);
            Pickable.Mark(shown.Root, "item:" + uid);
            _pool.Get("product/" + productId, root, go =>
            {
                if (go == null) return;
                if (shown.Gone) { _pool.Put(go); return; }
                shown.Item = go;
                Colliders(go, false);
                Put(go.transform, item);
            });
        }

        private bool Taken(int slot) { foreach (Shown s in _shown.Values) if (s.Slot == slot) return true; return false; }

        private StandSpec Stand(ProductShape p) { return _layout.Stands.TryGetValue(p.Stand, out StandSpec s) ? s : null; }

        private static void Put(Transform t, Placement p) { t.localPosition = p.Position; t.localRotation = p.Rotation; t.localScale = Vector3.one * p.Scale; }

        private static void Colliders(GameObject go, bool on) { foreach (Collider c in go.GetComponentsInChildren<Collider>(true)) c.enabled = on; }

        private void Remove(Shown s)
        {
            s.Gone = true;
            if (s.Item != null) _pool.Put(s.Item);
            Destroy(s.Root);
        }

        // ---------------------------------------------------------------- the visit

        public void Enter(Encounter e, Action arrived)
        {
            Action once = Once(arrived);
            _pool.Get("character/" + e.CustomerId, null, model =>
            {
                if (model == null) { ShowOnCounter(e, null); once(); return; }
                var mover = new GameObject("Customer " + e.CustomerId);
                mover.transform.SetParent(transform, false);
                var view = mover.AddComponent<CustomerView>();
                view.Sound = Sound;
                view.Dress(model);
                _customer = view;
                StartCoroutine(Arrive(e, view, once));
            });
        }

        private static Action Once(Action a) { bool done = false; return () => { if (done) return; done = true; a(); }; }

        private static readonly string[] WayIn = { "door_out", "door_in", "aisle", "customer" };

        private Vector3[] Path(bool inwards)
        {
            var path = new Vector3[WayIn.Length];
            for (int i = 0; i < path.Length; i++) path[i] = _layout.Point(WayIn[inwards ? i : path.Length - 1 - i]);
            return path;
        }

        private IEnumerator Arrive(Encounter e, CustomerView view, Action arrived)
        {
            Vector3[] path = Path(true);
            view.transform.position = path[0];
            view.transform.rotation = Quaternion.LookRotation(path[1] - path[0]);
            _doorTarget = 1f;
            Sound("door_bell");
            yield return new WaitForSeconds(0.3f);
            yield return view.Walk(path, i => { if (i == 2) CloseDoor(); });
            Quaternion facing = Quaternion.LookRotation(Vector3.back);
            Pickable.Mark(view.gameObject, "customer");
            CapsuleCollider body = view.gameObject.AddComponent<CapsuleCollider>();
            body.center = new Vector3(0f, 0.95f, 0f); body.height = 1.9f; body.radius = 0.32f;
            yield return view.Turn(facing, view.Hurry ? 0.15f : 0.35f);
            if (e.PlayerPays)
            {
                view.Once("present");
                yield return new WaitForSeconds(view.Hurry ? 0.4f : 0.75f);
                ShowOnCounter(e, view.Hand);
                Sound("item_place");
                yield return new WaitForSeconds(0.35f);
            }
            else
            {
                view.Once("nod");
                ShowOnCounter(e, null);
                Sound("item_place");
                yield return new WaitForSeconds(0.45f);
            }
            view.Mood("smile", 0.6f);
            view.Talk(2.2f);
            arrived();
        }

        private void CloseDoor() { _doorTarget = 0f; }

        /// <summary>Lays the item on the counter tray, sliding over from the customer when they brought it.</summary>
        private void ShowOnCounter(Encounter e, Transform from)
        {
            ClearCounter();
            _counterUid = e.Uid;
            int ticket = ++_counterTicket;
            if (!e.PlayerPays) Refresh();
            ProductShape p = _shapes[e.Item.ProductId];
            var root = new GameObject("Counter item");
            root.transform.SetParent(transform, false);
            _counterItem = root;
            // Long things lie across; small ones come in their box or on their stand and a little larger, so that they can be made out.
            float longest = Mathf.Max(p.Size[0], p.Size[1]);
            bool across = p.Size[1] > 0.45f;
            StandSpec stand = across ? null : Stand(p);
            Arrange.InSlot(p, stand, CounterSpace, out Placement item, out Placement rest);
            root.transform.localRotation = Quaternion.Euler(0f, 180f + (across ? 82f : 0f), 0f);
            root.transform.localScale = Vector3.one * (across ? Mathf.Min(1f, 0.8f / longest) : Mathf.Clamp(0.17f / (longest * item.Scale), 1f, 1.8f));
            if (stand != null) Put(Instantiate(_prop[stand.Prop], root.transform).transform, rest);
            if (across) item = new Placement { Position = Vector3.zero, Rotation = Quaternion.Euler(0f, -p.Yaw, 0f), Scale = p.ShelfScale };
            Vector3 to = _layout.Point("item");
            if (from == null) root.transform.localPosition = to;
            else StartCoroutine(Slide(root, _layout.Point("item_customer"), to, 0.32f, ticket));
            _pool.Get("product/" + p.Id, root.transform, go =>
            {
                if (go == null) return;
                if (ticket != _counterTicket) { _pool.Put(go); return; }
                _counterModel = go;
                Colliders(go, true);
                Pickable.Mark(go, "item:" + e.Uid);
                Put(go.transform, item);
            });
        }

        private static readonly float[] CounterSpace = { 0.6f, 0.6f, 0.6f };

        private IEnumerator Slide(GameObject go, Vector3 a, Vector3 b, float seconds, int ticket)
        {
            for (float t = 0f; t < 1f; t += Time.deltaTime / seconds)
            {
                if (ticket != _counterTicket) yield break;
                go.transform.localPosition = Vector3.Lerp(a, b, Mathf.SmoothStep(0f, 1f, t));
                yield return null;
            }
            if (ticket == _counterTicket) go.transform.localPosition = b;
        }

        private void ClearCounter()
        {
            _counterTicket++;
            _counterUid = null;
            if (_counterModel != null) { _pool.Put(_counterModel); _counterModel = null; }
            if (_counterItem != null) { Destroy(_counterItem); _counterItem = null; }
        }

        public void React(Encounter e, Reply reply)
        {
            if (_customer == null) return;
            CustomerView v = _customer;
            v.Talk(1.6f);
            if (reply.Kind != ReplyKind.FinalOffer) v.Loop(e.Negotiation.State == NegotiationState.FinalOffer ? "arms_crossed" : "idle");
            switch (reply.Kind)
            {
                case ReplyKind.Insulted: v.Once("angry"); v.Mood("angry", 0.9f); break;
                case ReplyKind.FinalOffer: v.Loop("arms_crossed"); v.Mood("angry", 0.4f, 6f); break;
                case ReplyKind.BluffFailed: v.Once("shake_head"); v.Mood("angry", 0.5f); break;
                case ReplyKind.DefectAccepted: v.Once("nod"); v.Mood("worried", 0.8f); break;
                case ReplyKind.BluffWorked: v.Once("talk_point"); v.Mood("surprised", 0.7f, 1.6f); break;
                case ReplyKind.QualityAccepted: v.Once("nod"); v.Mood("smile", 0.8f); break;
                case ReplyKind.SmallTalk: v.Once("happy"); v.Mood("smile", 1f, 4f); break;
                default: v.Once(reply.Variant % 2 == 0 ? "talk" : "talk_point"); v.Mood(e.Negotiation.Mood < 40 ? "angry" : null, 0.3f); break;
            }
        }

        public void Think(Encounter e)
        {
            if (_customer == null) return;
            _customer.Loop("think");
            _customer.Mood("worried", 0.35f, 8f);
        }

        public void Leave(Encounter e, Action gone)
        {
            CustomerView view = _customer;
            _customer = null;
            Action once = Once(gone);
            if (view == null) { ClearCounter(); Refresh(); once(); return; }
            StartCoroutine(Depart(e, view, once));
        }

        private IEnumerator Depart(Encounter e, CustomerView view, Action gone)
        {
            Collider body = view.GetComponent<Collider>();
            if (body != null) body.enabled = false;
            view.Loop("idle");
            bool deal = e.Result == "deal";
            if (deal)
            {
                view.Mood("smile", 1f, 5f);
                view.Once("handshake");
                _drawerTarget = 1f;
                GameObject money = Instantiate(_prop["cash_bundle"], transform);
                money.transform.localRotation = Quaternion.Euler(0f, 24f, 0f);
                Vector3 mine = _layout.Point("item") + new Vector3(0.26f, 0f, -0.1f), theirs = _layout.Point("item_customer") + new Vector3(0.2f, -0.06f, 0f);
                // A pledge that is extended stays with the player although the customer pays.
                bool sells = e.PlayerPays, stays = sells || e.WantsTime;
                for (float t = 0f; t < 1f; t += Time.deltaTime / 0.55f)
                {
                    float k = Mathf.SmoothStep(0f, 1f, t);
                    money.transform.localPosition = Vector3.Lerp(sells ? mine : theirs, sells ? theirs : mine, k);
                    if (_counterItem != null) _counterItem.transform.localPosition = Vector3.Lerp(_layout.Point("item"), stays ? _layout.Point("item") + new Vector3(0f, 0.02f, -0.3f) : _layout.Point("item_customer"), k);
                    yield return null;
                }
                if (!stays) view.Once("take");
                yield return new WaitForSeconds(0.55f);
                Destroy(money);
                _drawerTarget = 0f;
            }
            else
            {
                bool cross = e.Result == "walkout" || e.Result == "false_accusation" || e.Result == "fake_exposed" || e.Result == "fake_called";
                view.Mood(cross ? "angry" : "worried", 0.9f, 5f);
                view.Once(cross ? "angry" : "shake_head");
                yield return new WaitForSeconds(cross ? 1.1f : 0.8f);
            }
            ClearCounter();
            Refresh();
            yield return view.Walk(Path(false), i =>
            {
                if (i == 1) _doorTarget = 1f;
                if (i == 2) gone();
            });
            gone();
            CloseDoor();
            Sound("door_close");
            _pool.Put(view.Undress());
            Destroy(view.gameObject);
        }

        // ---------------------------------------------------------------- inspection

        public void BeginInspection(OwnedItem item)
        {
            EndInspection();
            int ticket = ++_stageTicket;
            _rig.Show("inspection");
            _veil.enabled = true;
            _veilTarget = 0.9f;
            if (_counterItem != null) _counterItem.SetActive(false);
            _inspectedShape = _shapes[item.ProductId];
            ProductShape p = _inspectedShape;
            _stage.localPosition = _layout.Cameras.Find(c => c.Id == "inspection").Landscape.Look.V();
            // Flat things are turned up so that their face looks at the player.
            _orbitTarget = Quaternion.Euler(0f, 180f, 0f) * Quaternion.Euler(p.Tilt > 0f ? 74f : 8f, -p.Yaw, 0f);
            _stage.localRotation = _orbitTarget;
            _pool.Get("product/" + p.Id, _stage, go =>
            {
                if (go == null) return;
                if (ticket != _stageTicket) { _pool.Put(go); return; }
                _inspected = go;
                Colliders(go, true);
                float scale = 0.44f / new Vector3(p.Size[0], p.Size[1], p.Size[2]).magnitude;
                go.transform.localScale = Vector3.one * scale;
                go.transform.localPosition = new Vector3(0f, -p.Size[2] / 2f * scale, 0f);
            });
        }

        public void EndInspection()
        {
            _stageTicket++;
            _veilTarget = 0f;
            if (_inspected != null) { Colliders(_inspected, false); _pool.Put(_inspected); _inspected = null; }
            if (_counterItem != null) _counterItem.SetActive(true);
            if (_customer != null) { _customer.Loop("idle"); _customer.Mood(null); }
        }

        public void OrbitInspection(Vector2 delta)
        {
            // Dragging one screen height turns the item by a bit more than half a turn, around the screen's own axes.
            _orbitTarget = Quaternion.AngleAxis(-delta.x * 220f, _rig.transform.up) * Quaternion.AngleAxis(-delta.y * 220f, _rig.transform.right) * _orbitTarget;
            _stage.localRotation = _orbitTarget;
        }

        public void ZoomInspection(float factor) { _rig.Zoom *= factor; }

        public void FocusHotspot(string check)
        {
            if (_inspected == null || !Spot(check, out Vector3 world)) return;
            ProductShape p = _inspectedShape;
            Vector3 local = _stage.InverseTransformPoint(world);
            float s = _inspected.transform.localScale.x;
            // The box side the spot sits on tells which way it faces.
            var normal = new Vector3(local.x / (p.Size[0] * s), local.y / (p.Size[2] * s), local.z / (p.Size[1] * s));
            float top = Mathf.Max(Mathf.Abs(normal.x), Mathf.Max(Mathf.Abs(normal.y), Mathf.Abs(normal.z)));
            normal = new Vector3(Dominant(normal.x, top), Dominant(normal.y, top), Dominant(normal.z, top)).normalized;
            Vector3 facing = _orbitTarget * normal, eye = (_rig.transform.position - _stage.position).normalized;
            if (Vector3.Dot(facing, eye) < 0.45f) _orbitTarget = Quaternion.FromToRotation(facing, Vector3.Slerp(eye, facing, 0.12f)) * _orbitTarget;
        }

        private static float Dominant(float v, float top) { return Mathf.Abs(v) > top * 0.9f ? v : v * 0.25f; }

        private bool Spot(string check, out Vector3 world)
        {
            HotspotSpec h = _inspectedShape?.Hotspots.Find(x => x.Check == check);
            world = h == null || _inspected == null ? Vector3.zero : _inspected.transform.TransformPoint(h.Position.V());
            return h != null && _inspected != null;
        }

        public bool Hotspot(string check, out Vector2 at)
        {
            at = default;
            if (!Spot(check, out Vector3 world)) return false;
            Vector3 v = _rig.Camera.WorldToViewportPoint(world);
            at = new Vector2(v.x, 1f - v.y);
            if (v.z <= 0f || v.x < 0f || v.x > 1f || v.y < 0f || v.y > 1f) return false;
            Vector3 eye = _rig.transform.position, ray = world - eye;
            // Visible unless the item itself is clearly in front of the spot.
            return !Physics.Raycast(eye, ray, out RaycastHit hit, ray.magnitude) || ray.magnitude - hit.distance < 0.035f;
        }

        // ---------------------------------------------------------------- input and motion

        public string Pick(Vector2 at)
        {
            if (_customer != null && _customer.GetComponent<Collider>() == null) { _customer.Hurry = true; return null; }
            if (_inspected != null) return null;
            Ray ray = _rig.Camera.ViewportPointToRay(new Vector3(at.x, 1f - at.y, 0f));
            return Physics.Raycast(ray, out RaycastHit hit, 30f) ? hit.collider.GetComponentInParent<Pickable>()?.Id : null;
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            if (_door != _doorTarget)
            {
                _door = Mathf.MoveTowards(_door, _doorTarget, dt * (_doorTarget > 0f ? 2.4f : 1.3f));
                _set["door_leaf"].transform.localRotation = _doorClosed * Quaternion.Euler(0f, 84f * Mathf.SmoothStep(0f, 1f, _door), 0f);
            }
            if (_drawer != _drawerTarget)
            {
                _drawer = Mathf.MoveTowards(_drawer, _drawerTarget, dt * 5f);
                _set["register_drawer"].transform.localPosition = _drawerClosed + Vector3.back * (0.17f * _drawer);
            }
            if (_inspected != null) _stage.localRotation = Quaternion.Slerp(_stage.localRotation, _orbitTarget, 1f - Mathf.Exp(-9f * dt));
            if (_veilAlpha != _veilTarget)
            {
                _veilAlpha = Mathf.MoveTowards(_veilAlpha, _veilTarget, dt * 3.5f);
                _veilColor.SetColor("_BaseColor", new Color(0.035f, 0.075f, 0.062f, _veilAlpha));
                _veil.SetPropertyBlock(_veilColor);
                if (_veilAlpha <= 0f) _veil.enabled = false;
            }
        }
    }
}
