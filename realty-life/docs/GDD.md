# Game design

Design intent. Only what [ROADMAP.md](ROADMAP.md) marks as done exists.

## Pitch

You arrive in Realty City with little money and no company. You find owners, win their listings, show buyers around and
negotiate the sale. Commissions become a first flat, then a loan, a renovation, tenants, an agency, and eventually a
portfolio that competes with other players'. Tagline: *Build Your Property Empire.*

## What has to be fun

Walking a customer through a property and reading them well enough to close. Everything else (banking, renovation,
companies) gives that moment stakes. If showing a flat is dull, more systems will not rescue the game, so Phase 1 is
judged on this loop alone:

1. **Source.** Meet an owner; learn what they want; agree a listing and commission.
2. **Match.** Compare waiting customers' budgets and wishes with your listings.
3. **Show.** Walk the customer through in first person. What you point out, and in what order, changes their interest.
4. **Negotiate.** A few rounds of offers, where the customer's personality shows.
5. **Earn.** Commission and reputation, which unlock better owners and customers.

Target length: 4 to 7 minutes, which suits a phone session.

## World

| District         | Character                     | Role in progression          |
| ---------------- | ----------------------------- | ---------------------------- |
| Old Town         | Older, inexpensive flats      | Start; first own purchase    |
| Green Residence  | Middle-income housing         | First loans and renovations  |
| Central District | Modern flats and offices      | First office                 |
| Luxury Hills     | Villas                        | High commission, picky buyers |
| Business Center  | Commercial property           | Late game                    |

One district ships in Phase 1. Property types: studio, 1+1, 2+1, 3+1, duplex, villa, office, shop, land.

## Economy rules

- All money is created by listed sources (NPC commissions, NPC sales and rent) and destroyed by listed sinks (fees, tax,
  upkeep, interest, renovation). Each has its own ledger account, so inflation is measured rather than guessed.
- Player-to-player trades move money and never create it.
- Prices, rates, probabilities and progression values are configuration, never constants in code.
- Nothing that affects the economy is ever sold for real money.

**Open question: scarcity.** If properties are unique and permanent, early players own the city and newcomers find
nothing. Options are per-player inventory, several units per building, upkeep that forces turnover, or seasons. This
decides the property schema, so it must be settled before Phase 1 migrations are written. Recommendation: many units per
building plus meaningful upkeep.

## Customers

NPCs are rule-based: budget, wishes, personality and purchase probability come from data, and every decision is drawn from
a seeded random generator, so any negotiation can be replayed while debugging. No gameplay depends on an external AI API.

## Characters

Appearance (body type, skin tone, hair, outfit) is the player's choice and costs nothing in gameplay terms. Negotiation,
communication, property knowledge, finance knowledge and reputation are earned, and only the server changes them.

## Controls

| Action       | Touch                  | Keyboard and mouse | Gamepad     |
| ------------ | ---------------------- | ------------------ | ----------- |
| Move         | Left stick             | W A S D            | Left stick  |
| Look         | Right stick            | Mouse              | Right stick |
| Interact     | Button with the prompt | E                  | Bottom face |
| First person | View                   | V                  | Top face    |
| Run on/off   | Run                    | Left Shift         | Left stick click |
