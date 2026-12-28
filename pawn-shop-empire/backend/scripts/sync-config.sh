#!/usr/bin/env bash
# The client's economy.json is the source; the backend seeds from an identical copy.
cd "$(dirname "$0")/../.." && cp unity/Assets/PawnShopEmpire/Resources/Config/economy.json backend/app/seed/economy.json
