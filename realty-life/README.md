# Realty Life

Mobile multiplayer real-estate game: Unreal Engine 5 client, NestJS backend.

**Status: Phase 0, not finished.** The backend is built and tested. The Unreal client is written but has never been
compiled or run, because no machine with Unreal Engine has been available. Details: [docs/ROADMAP.md](docs/ROADMAP.md).

| Path       | What it is                                                                        |
| ---------- | --------------------------------------------------------------------------------- |
| `backend/` | API: accounts, sessions, player profile. Node 22, NestJS, PostgreSQL, Redis.      |
| `client/`  | Unreal Engine 5.8 project, plus tests for its engine-free code in `Tests/Native`. |
| `infra/`   | Docker Compose for local development.                                             |
| `docs/`    | Design and operating documents.                                                   |

Start with [docs/BUILD_GUIDE.md](docs/BUILD_GUIDE.md).

| Document                                   | Answers                                                |
| ------------------------------------------ | ------------------------------------------------------ |
| [GDD](docs/GDD.md)                         | What is the game, and what makes it fun?               |
| [Architecture](docs/ARCHITECTURE.md)       | What are the parts, and why are they shaped this way?  |
| [Database](docs/DATABASE.md)               | What is stored, and how will money be stored?          |
| [API](docs/API.md)                         | How does the client talk to the backend?               |
| [Security](docs/SECURITY.md)               | What is defended, how, and what is still open?         |
| [Asset pipeline](docs/ASSET_PIPELINE.md)   | How do assets get in, and what makes one acceptable?   |
| [Roadmap](docs/ROADMAP.md)                 | What is done, what is next, what ends each phase?      |
| [Build guide](docs/BUILD_GUIDE.md)         | How do I build, run and test it?                       |
