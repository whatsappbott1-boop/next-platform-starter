# Pawn Shop Empire

A 3D pawn-shop game for Android and iOS (Unity 6.3, URP, C#) with its own server (FastAPI, PostgreSQL, Redis, nginx).
Customers walk in with goods to sell or a wish to buy. You inspect each piece, spot the fakes, haggle, lend money against pledges, repair at the bench and grow the shop.

**Where things stand:** [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) says what is done, what was tested and what still needs you.

| Folder | What is in it |
| --- | --- |
| `unity/` | The Unity project. Open it with 6000.3.28f1, then **Pawn Shop Empire > Set Up Project** |
| `backend/` | Server, database migrations, Docker set-up, deployment scripts, tests |
| `asset-pipeline/` | Scripts that generate every model, texture, animation, sound and image |
| `localization/` | All texts in English, German and Turkish |
| `preview-app/` | An installable Android preview made without Unity: same rules, pages, models and light |
| `core-tests/`, `ui-tests/`, `compile-check/` | Tests that run without Unity |
| `store/` | Store texts and graphics |
| `docs/` | Design, architecture, API, database, deployment, assets, test report, release checklist |

## Try it

    # Game rules (needs .NET 8)
    cd core-tests/Tests && dotnet test

    # Server (needs Docker and Python 3.13)
    cd backend && docker compose -f docker-compose.test.yml up -d --wait
    pip install -r requirements-dev.txt && python -m pytest

    # Every page of the interface as pictures, in three languages and eleven screen shapes
    cd ui-tests/Tests && dotnet test && cd ../.. && python3 ui-tests/preview.py

    # Android preview (needs .NET 8, Node, JDK 21 and Python 3.13 with asset-pipeline/requirements.txt)
    cd preview-app && python assets.py && python build.py && python apk.py

Builds, signing and the server are covered in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
