using System;
using System.Collections.Generic;
using PawnShopEmpire.Core;
using PawnShopEmpire.UI;
using UnityEngine;

namespace PawnShopEmpire.Preview
{
    /// <summary>Hands the shop's orders to www/src/world.js, which draws them. It decides nothing, like ShopWorld in Unity.</summary>
    internal sealed class WebWorld : IWorld
    {
        private readonly Func<GameSession> _game;
        private readonly Dictionary<int, Action> _waiting = new Dictionary<int, Action>();
        private int _next;
        public WebWorld(Func<GameSession> game) { _game = game; }

        private int Wait(Action a) { _waiting[++_next] = a; return _next; }
        public void Done(int id) { if (_waiting.Remove(id, out Action a)) a(); }
        private static void Send(string what, object data = null) { Js.World(what, data == null ? "null" : Json.Write(data)); }

        public bool Calm { set { Send("calm", value); } }
        public void ShowStreet() { Send("camera", "street"); }
        public void SetCamera(string id) { Send("camera", id); }
        public bool HasView(string id) { return Js.HasView(id); }

        private float _l = -1, _t, _r, _b;
        public void SetFrame(float left, float top, float right, float bottom)
        {
            if (left == _l && top == _t && right == _r && bottom == _b) return;
            _l = left; _t = top; _r = right; _b = bottom;
            Send("frame", new[] { left, top, right, bottom });
        }

        public string State()
        {
            GameSession g = _game();
            var shown = new List<object>();
            foreach (DisplaySlot d in g.Local.Displayed) if (g.Ledger.Items.TryGetValue(d.Uid, out OwnedItem i)) shown.Add(new { d.Uid, Product = i.ProductId });
            var bench = new List<object>();
            foreach (KeyValuePair<string, OwnedItem> i in g.Ledger.Items) if (g.AtBench(i.Key)) bench.Add(new { Uid = i.Key, Product = i.Value.ProductId });
            return Json.Write(new { g.Ledger.Upgrades, g.Ledger.Tools, g.Ledger.Branch, Shown = shown, Bench = bench, Stored = Math.Max(0, g.Ledger.Items.Count - g.Local.Displayed.Count - bench.Count) });
        }

        public void Refresh() { Send("refresh"); }

        private static object Visit(Encounter e, int done) { return new { Customer = e.CustomerId, e.Uid, Product = e.Item.ProductId, Sells = e.PlayerPays, Stays = e.WantsTime, Result = e.Result ?? "", Done = done }; }
        public void Enter(Encounter e, Action arrived) { Send("enter", Visit(e, Wait(arrived))); }
        public void Leave(Encounter e, Action gone) { Send("leave", Visit(e, Wait(gone))); }
        public void React(Encounter e, Reply reply) { Send("react", new { Kind = reply.Kind.ToString(), reply.Variant, Mood = e.Negotiation.Mood, Final = e.Negotiation.State == NegotiationState.FinalOffer }); }
        public void Think(Encounter e) { Send("think"); }
        public void BeginInspection(OwnedItem item) { Send("inspect", item.ProductId); }
        public void EndInspection() { Send("inspect_end"); }
        public void OrbitInspection(Vector2 delta) { Send("orbit", new[] { delta.x, delta.y }); }
        public void ZoomInspection(float factor) { Send("zoom", factor); }
        public void FocusHotspot(string check) { Send("focus", check); }

        public bool Hotspot(string check, out Vector2 at)
        {
            double[] r = Js.Hotspot(check);
            at = new Vector2((float)r[1], (float)r[2]);
            return r[0] > 0;
        }

        public string Pick(Vector2 at) { string s = Js.Pick(at.x, at.y); return string.IsNullOrEmpty(s) ? null : s; }
    }
}
