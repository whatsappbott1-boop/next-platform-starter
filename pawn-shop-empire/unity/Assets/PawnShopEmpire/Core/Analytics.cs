using System;
using System.Collections.Generic;

namespace PawnShopEmpire.Core
{
    public sealed class AnalyticsEvent { public string Id; public string Name; public long Ts; public string Session; public Dictionary<string, object> Props; }

    /// <summary>Buffered events for the self-hosted analytics endpoint. Bounded, so a permanently offline player cannot grow the save forever.</summary>
    public sealed class AnalyticsLog
    {
        public const int Capacity = 500;
        private readonly List<AnalyticsEvent> _buffer;
        private readonly IClock _clock;
        public bool Enabled = true;
        public string SessionId { get; private set; } = Guid.NewGuid().ToString("N");

        public AnalyticsLog(List<AnalyticsEvent> buffer, IClock clock) { _buffer = buffer; _clock = clock; }
        public int Count { get { return _buffer.Count; } }
        public void NewSession() { SessionId = Guid.NewGuid().ToString("N"); }

        public void Log(string name, params object[] keyValues)
        {
            if (!Enabled) return;
            var props = new Dictionary<string, object>();
            for (int i = 0; i + 1 < keyValues.Length; i += 2) props[(string)keyValues[i]] = keyValues[i + 1];
            if (_buffer.Count >= Capacity) _buffer.RemoveAt(0);
            _buffer.Add(new AnalyticsEvent { Id = Guid.NewGuid().ToString("N"), Name = name, Ts = _clock.UnixNow, Session = SessionId, Props = props });
        }

        public List<AnalyticsEvent> Peek(int max) { return _buffer.GetRange(0, Math.Min(max, _buffer.Count)); }
        public void Remove(List<AnalyticsEvent> sent) { var ids = new HashSet<string>(); foreach (AnalyticsEvent e in sent) ids.Add(e.Id); _buffer.RemoveAll(e => ids.Contains(e.Id)); }
        public void Clear() { _buffer.Clear(); }
    }
}
