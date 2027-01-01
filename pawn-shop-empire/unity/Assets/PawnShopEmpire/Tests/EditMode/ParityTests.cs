using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using NUnit.Framework;

namespace PawnShopEmpire.Core.Tests
{
    public sealed class ParityCase { public string Name; public List<Op> Ops = new List<Op>(); public List<string> Errors = new List<string>(); public LedgerState Start; public LedgerState Final; }

    /// <summary>
    /// Records real play plus deliberately broken operations. The Python reducer must reach the same state and the same errors
    /// (backend/tests/test_economy.py). Regenerate with PSE_WRITE_VECTORS=1 after changing Ledger.cs or economy.json.
    /// </summary>
    public class ParityTests
    {
        private static string VectorPath { get { return Path.Combine(Repo.Root, "core-tests", "vectors", "parity.json"); } }

        private static ParityCase Record(ulong seed, int days)
        {
            var clock = new FakeClock();
            GameSession g = Repo.Session(seed, clock);
            var bot = new Bot(g, clock);
            var fuzz = new Rng(seed * 31 + 5);
            string[] placements = g.Cfg.Ads.Rewarded.Keys.ToArray();
            for (int d = 0; d < days; d++)
            {
                bot.PlayDay();
                g.GrantAdReward(placements[fuzz.Range(0, placements.Length - 1)], "n" + d);
                if (g.Ledger.Gems > 60) g.ExchangeGems("cash_m");
                if (d % 6 == 5) clock.Time += 50000;
            }
            // Replay on a clean ledger with hostile operations mixed in.
            var c = new ParityCase { Name = "seed-" + seed, Final = LedgerState.New(g.Cfg) };
            var stream = new List<Op>();
            int n = 0;
            foreach (Op op in g.Save.Pending)
            {
                op.Id = "op-" + seed + "-" + n++;
                stream.Add(op);
                if (!fuzz.Chance(1500)) continue;
                Op bad = Json.Read<Op>(Json.Write(g.Save.Pending[fuzz.Range(0, g.Save.Pending.Count - 1)]));
                bad.Id = "bad-" + seed + "-" + n; bad.Ts = op.Ts + fuzz.Range(-90000, 0);
                switch (fuzz.Range(0, 13))
                {
                    case 0: if (bad.Price != null) bad.Price *= 9; break;
                    case 1: bad.Uid = "ghost"; break;
                    case 2: bad.Ref = "nope"; break;
                    case 3: bad.Condition = 400; break;
                    case 4: bad.Rarity = "legendary"; break;
                    case 5: bad.Price = -5; break;
                    case 6: bad.Defects = new List<string> { "fracture_filled", "fracture_filled" }; break;
                    case 7: bad.Type = "iap_grant"; break;
                    case 8: bad.Rate = 1234; break;
                    case 9: bad.Type = OpType.LoanRepaid; break;
                    case 10: bad.Type = OpType.LoanExtended; break;
                    case 11: bad.Type = OpType.ItemRestored; bad.Ref = fuzz.Chance(5000) ? "clean" : "trimmed_card"; break;
                    case 12: bad.Type = OpType.EventClaimed; bad.Ref = fuzz.Range(0, 4).ToString(); break;
                    case 13: bad.Type = OpType.BranchOpened; break;
                }
                stream.Add(bad);
            }
            foreach (Op op in stream) { c.Ops.Add(op); c.Errors.Add(Ledger.Apply(g.Cfg, c.Final, op) ?? ""); }
            return c;
        }

        /// <summary>A finished shop moves to the next town and plays on with the bonus.</summary>
        private static ParityCase NewTown()
        {
            var clock = new FakeClock();
            GameSession g = Repo.Session(77, clock);
            var bot = new Bot(g, clock);
            for (int d = 0; d < 6; d++) bot.PlayDay();
            g.Ledger.Level = 20; g.Ledger.Xp = 40000;
            g.Save.Pending.Clear();
            var c = new ParityCase { Name = "new-town", Start = Json.Read<LedgerState>(Json.Write(g.Ledger)) };
            Assert.IsNull(g.OpenBranch());
            for (int d = 0; d < 6; d++) bot.PlayDay();
            c.Final = Json.Read<LedgerState>(Json.Write(c.Start));
            for (int i = 0; i < g.Save.Pending.Count; i++) { Op op = g.Save.Pending[i]; op.Id = "town-" + i; c.Ops.Add(op); c.Errors.Add(Ledger.Apply(g.Cfg, c.Final, op) ?? ""); }
            return c;
        }

        [Test]
        public void RecordedVectorsStillMatch()
        {
            if (Environment.GetEnvironmentVariable("PSE_WRITE_VECTORS") == "1")
            {
                Directory.CreateDirectory(Path.GetDirectoryName(VectorPath));
                File.WriteAllText(VectorPath, Json.Write(new[] { Record(11, 25), Record(12, 60), NewTown() }));
            }
            var cases = Json.Read<List<ParityCase>>(File.ReadAllText(VectorPath));
            GameConfig cfg = Repo.Config();
            foreach (ParityCase c in cases)
            {
                LedgerState s = c.Start ?? LedgerState.New(cfg);
                for (int i = 0; i < c.Ops.Count; i++) Assert.AreEqual(c.Errors[i], Ledger.Apply(cfg, s, c.Ops[i]) ?? "", c.Name + " op " + i);
                Assert.AreEqual(Json.Write(c.Final), Json.Write(s), c.Name);
                TestContext.Progress.WriteLine($"{c.Name}: {c.Ops.Count} ops, {c.Errors.Count(e => e != "")} rejected ({string.Join(", ", c.Errors.Where(e => e != "").Distinct())}), level {s.Level}");
            }
        }
    }
}
