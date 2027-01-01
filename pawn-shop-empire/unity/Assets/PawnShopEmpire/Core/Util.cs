using System;
using System.Globalization;

namespace PawnShopEmpire.Core
{
    public interface IClock { long UnixNow { get; } }

    public sealed class SystemClock : IClock { public long UnixNow { get { return DateTimeOffset.UtcNow.ToUnixTimeSeconds(); } } }

    /// <summary>PCG32. State is part of the save so an encounter cannot be re-rolled by restarting the app.</summary>
    public sealed class Rng
    {
        private ulong _state;
        public Rng(ulong state) { _state = state; }
        public ulong State { get { return _state; } }

        public uint NextUInt()
        {
            ulong old = _state;
            unchecked
            {
                _state = old * 6364136223846793005UL + 1442695040888963407UL;
                uint xorshifted = (uint)(((old >> 18) ^ old) >> 27);
                int rot = (int)(old >> 59);
                return (xorshifted >> rot) | (xorshifted << ((-rot) & 31));
            }
        }

        /// <summary>Inclusive on both ends.</summary>
        public int Range(int min, int max) { return max <= min ? min : min + (int)(NextUInt() % (uint)(max - min + 1)); }
        public bool Chance(long bp) { return Range(0, 9999) < bp; }
    }

    public static class AppVersion
    {
        /// <summary>Compares "1.2" with "1.10.3" number by number. Anything that is not a version never asks for an update.</summary>
        public static bool IsOlder(string installed, string wanted)
        {
            return Version.TryParse(installed, out Version a) && Version.TryParse(wanted, out Version b) && a < b;
        }
    }

    public static class MathUtil
    {
        public const long Bp = 10000;

        public static long MulBp(long value, long bp) { return value * bp / Bp; }

        /// <summary>Integer square root; the backend uses math.isqrt so XP matches exactly.</summary>
        public static long Isqrt(long n)
        {
            if (n <= 0) return 0;
            long x = (long)Math.Sqrt(n);
            while (x * x > n) x--;
            while ((x + 1) * (x + 1) <= n) x++;
            return x;
        }

        public static uint Fnv1a(string s)
        {
            uint h = 2166136261;
            unchecked { foreach (char c in s) { h ^= (byte)c; h *= 16777619; } }
            return h;
        }

        public static string UtcDate(long unix) { return DateTimeOffset.FromUnixTimeSeconds(unix).UtcDateTime.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture); }

        public static bool IsNextDay(string previous, string date)
        {
            return DateTime.TryParseExact(previous, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out DateTime p)
                && p.AddDays(1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) == date;
        }

        /// <summary>Rounds to a price a person would actually say out loud.</summary>
        public static long NicePrice(long v)
        {
            long step = v >= 20000 ? 100 : v >= 5000 ? 50 : v >= 1000 ? 10 : v >= 200 ? 5 : 1;
            return Math.Max(1, (v + step / 2) / step * step);
        }
    }
}
