using System;

namespace PawnShopEmpire.Core
{
    public enum NegotiationState { Open, FinalOffer, Agreed, WalkedOut }
    public enum ReplyKind { Greeting, Counter, Insulted, FinalOffer, Accepted, WalkedOut, DefectAccepted, SmallTalk, BluffWorked, BluffFailed, QualityAccepted }

    public struct Reply
    {
        public ReplyKind Kind; public long Price; public int Variant;
    }

    /// <summary>
    /// One haggle. When the customer sells they start high and fall to Reserve; when they buy they start low and rise to it.
    /// Direction folds both into one set of rules: "gap" is always how far the player is from what the customer wants.
    /// </summary>
    public sealed class Negotiation
    {
        /// <summary>Different wordings of every reply.</summary>
        public const int Variants = 3;
        private readonly PersonalityConfig _p;
        private readonly Rng _rng;
        private readonly int _dir;
        private bool _smallTalkUsed, _bluffUsed, _qualityUsed;
        private long _price;
        private int _terms = (int)MathUtil.Bp;

        public EncounterKind Kind { get; }
        public long CustomerPrice { get { return _terms == MathUtil.Bp ? Math.Min(_price, Cap) : Math.Min(MathUtil.NicePrice(MathUtil.MulBp(_price, _terms)), Cap); } }
        /// <summary>The most a shop may lend on the pledge, whatever its owner hopes for.</summary>
        internal long Cap = long.MaxValue;
        /// <summary>The worst price the customer would take, before loan terms.</summary>
        internal long Reserve { get; private set; }
        private long Limit { get { return Math.Min(MathUtil.MulBp(Reserve, _terms), Cap); } }
        public int Patience { get; private set; }
        public int MaxPatience { get; private set; }
        public int Mood { get; private set; }
        public int Round { get; private set; }
        public long AgreedPrice { get; private set; }
        public NegotiationState State { get; private set; }
        public bool CanSmallTalk { get { return !_smallTalkUsed && Kind != EncounterKind.CustomerReturns && State == NegotiationState.Open; } }
        public bool CanBluff { get { return !_bluffUsed && Kind != EncounterKind.CustomerReturns && State == NegotiationState.Open; } }
        public bool CanPraise { get { return !_qualityUsed && Kind == EncounterKind.CustomerBuys && State == NegotiationState.Open; } }
        public bool IsOver { get { return State == NegotiationState.Agreed || State == NegotiationState.WalkedOut; } }

        public Negotiation(EncounterKind kind, PersonalityConfig personality, long open, long reserve, int patience, Rng rng)
        {
            Kind = kind; _p = personality; _rng = rng; _dir = kind == EncounterKind.CustomerSells || kind == EncounterKind.CustomerPawns ? 1 : -1;
            _price = open; Reserve = _dir * (open - reserve) < 0 ? open : reserve;
            Patience = MaxPatience = patience; Mood = 70; State = NegotiationState.Open;
        }

        /// <summary>Loan terms: at a higher interest rate the customer wants more cash, at a lower one they settle for less.</summary>
        public void SetTerms(int amountBp)
        {
            if (Kind != EncounterKind.CustomerPawns) throw new InvalidOperationException("Only loans have terms");
            if (State == NegotiationState.Open) _terms = amountBp;
        }

        public Reply Offer(long price)
        {
            if (IsOver) throw new InvalidOperationException("Negotiation is over");
            if (price <= 0) throw new ArgumentOutOfRangeException(nameof(price));
            Round++;
            if (_dir * (price - CustomerPrice) >= 0) return Agree(CustomerPrice);
            if (State == NegotiationState.FinalOffer) return Leave();

            long limit = Limit;
            bool acceptable = _dir * (price - limit) >= 0;
            if (acceptable)
            {
                long span = Math.Max(1, Math.Abs(CustomerPrice - limit));
                long chance = 2500 + 7500 * Math.Abs(price - limit) / span + (Mood - 70) * 25;
                if (_rng.Chance(chance)) return Agree(price);
            }

            bool insult = _dir > 0
                ? price < MathUtil.MulBp(limit, _p.InsultBp)
                : price > MathUtil.MulBp(limit, 2 * MathUtil.Bp - _p.InsultBp + 1500);
            Patience -= insult ? 2 : 1;
            Mood = Math.Max(0, Mood - (insult ? 25 : 6));
            if (Patience <= 0)
            {
                if (acceptable) return Agree(price);
                if (insult) return Leave();
            }

            if (!insult)
            {
                long target = acceptable ? price * MathUtil.Bp / _terms : Reserve;
                SetPrice(_price + (target - _price) * _p.ConcessionBp / MathUtil.Bp);
            }
            if (Patience <= 0) { State = NegotiationState.FinalOffer; return Say(ReplyKind.FinalOffer); }
            return Say(insult ? ReplyKind.Insulted : ReplyKind.Counter);
        }

        /// <summary>Take the customer's current price.</summary>
        public Reply Accept()
        {
            if (IsOver) throw new InvalidOperationException("Negotiation is over");
            return Agree(CustomerPrice);
        }

        /// <summary>The player shows a real defect. Only valid with evidence, so inspection pays for itself.</summary>
        public Reply ArgueDefect(int penaltyBp, int effectBp)
        {
            if (_dir < 0) throw new InvalidOperationException("Only sellers care about defects");
            long factor = MathUtil.Bp - MathUtil.MulBp(penaltyBp, effectBp);
            Reserve = Math.Max(1, MathUtil.MulBp(Reserve, factor));
            SetPrice(MathUtil.MulBp(_price, factor));
            return Say(ReplyKind.DefectAccepted);
        }

        public Reply Praise(int condition)
        {
            _qualityUsed = true;
            if (condition >= 70)
            {
                Reserve = MathUtil.MulBp(Reserve, 10600);
                SetPrice(_price + (Reserve - _price) / 4);
                return Say(ReplyKind.QualityAccepted);
            }
            Mood = Math.Max(0, Mood - 15);
            Patience = Math.Max(1, Patience - 1);
            return Say(ReplyKind.BluffFailed);
        }

        public Reply SmallTalk(int patience)
        {
            _smallTalkUsed = true;
            Patience = Math.Min(MaxPatience + 1, Patience + patience);
            Mood = Math.Min(100, Mood + 12);
            return Say(ReplyKind.SmallTalk);
        }

        /// <summary>Pretend to end the talk. Big concession, or the customer really leaves.</summary>
        public Reply Bluff(int successBp)
        {
            _bluffUsed = true;
            if (_rng.Chance(successBp + (Mood - 70) * 30))
            {
                SetPrice((_price + Reserve) / 2);
                return Say(ReplyKind.BluffWorked);
            }
            if (_rng.Chance(4000)) return Leave();
            Patience = Math.Max(1, Patience - 1);
            Mood = Math.Max(0, Mood - 12);
            return Say(ReplyKind.BluffFailed);
        }

        /// <summary>Long inspections wear customers down but never end the talk by themselves.</summary>
        public void Wait() { if (Patience > 1) Patience--; }

        private void SetPrice(long v)
        {
            long nice = MathUtil.NicePrice(v);
            // Never drift past the reserve or back away from the player.
            if (_dir * (nice - Reserve) < 0) nice = Reserve;
            if (_dir * (nice - _price) < 0) _price = nice;
        }

        private Reply Agree(long price) { State = NegotiationState.Agreed; AgreedPrice = price; return Say(ReplyKind.Accepted); }
        private Reply Leave() { State = NegotiationState.WalkedOut; return Say(ReplyKind.WalkedOut); }
        private Reply Say(ReplyKind kind) { return new Reply { Kind = kind, Price = State == NegotiationState.Agreed ? AgreedPrice : CustomerPrice, Variant = _rng.Range(0, Variants - 1) }; }
    }
}
