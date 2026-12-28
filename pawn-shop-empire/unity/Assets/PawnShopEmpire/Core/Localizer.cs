using System;
using System.Collections.Generic;
using System.Globalization;

namespace PawnShopEmpire.Core
{
    public sealed class Localizer
    {
        public static readonly string[] Languages = { "en", "de", "tr" };
        private readonly Func<string, string> _load;
        private readonly Dictionary<string, string> _fallback;
        private Dictionary<string, string> _table;

        public string Language { get; private set; }
        public CultureInfo Culture { get; private set; }
        public event Action Changed;

        /// <param name="load">Returns the JSON table for a language code.</param>
        public Localizer(Func<string, string> load, string language)
        {
            _load = load;
            _fallback = Json.Read<Dictionary<string, string>>(load("en"));
            SetLanguage(language);
        }

        public void SetLanguage(string language)
        {
            if (Array.IndexOf(Languages, language) < 0) language = "en";
            Language = language;
            _table = language == "en" ? _fallback : Json.Read<Dictionary<string, string>>(_load(language));
            Culture = CultureFor(language);
            Changed?.Invoke();
        }

        /// <summary>Explicit formats: IL2CPP builds can run with invariant globalization, where named cultures are unavailable.</summary>
        private static CultureInfo CultureFor(string language)
        {
            var c = (CultureInfo)CultureInfo.InvariantCulture.Clone();
            c.NumberFormat.NumberGroupSeparator = language == "en" ? "," : ".";
            c.NumberFormat.NumberDecimalSeparator = language == "en" ? "." : ",";
            return c;
        }

        public bool Has(string key) { return _table.ContainsKey(key) || _fallback.ContainsKey(key); }

        public string T(string key, params object[] args)
        {
            if (!_table.TryGetValue(key, out string s) && !_fallback.TryGetValue(key, out s)) return "#" + key;
            return args.Length == 0 ? s : string.Format(Culture, s, args);
        }

        public string Money(long v) { return "$" + v.ToString("N0", Culture); }
        public string Number(long v) { return v.ToString("N0", Culture); }

        /// <summary>1,250,000 becomes $1.25M so the HUD never overflows.</summary>
        public string MoneyShort(long v)
        {
            if (v >= 1000000) return "$" + (Math.Floor(v / 10000.0) / 100).ToString("0.##", Culture) + "M";
            if (v >= 100000) return "$" + (Math.Floor(v / 100.0) / 10).ToString("0.#", Culture) + "K";
            return Money(v);
        }
    }
}
