# Explore: the free sources and how they are wired

The Explore area (Profile → More → Explore) has eight parts. Each one asks the BoshPlus server (`GET /api/edu?op=<source>.<what>`),
and the server asks the outside source. The phone never talks to a source directly and never holds a key.

| Part | Screen | Sources |
| --- | --- | --- |
| Knowledge Hub | `/explore/knowledge`, `/explore/article` | Wikipedia, Wikidata, Wikimedia Commons |
| Digital Library | `/explore/library`, `/explore/book`, `/explore/reader` | Open Library, Gutendex (Project Gutenberg) |
| Research Centre | `/explore/research`, `/explore/paper` | OpenAlex, Crossref, arXiv |
| Dictionary | `/explore/dictionary` | Free Dictionary API, Datamuse, Wiktionary (French) |
| Mathematics Lab | `/explore/maths` | Math.js, Nerdamer (libraries inside the app) |
| Quiz Centre | `/explore/quiz` | Open Trivia Database |
| World Explorer | `/explore/world`, `/explore/country` | World Bank, Wikidata, Frankfurter, Nager.Date, Nominatim |
| Science Explorer | `/explore/science`, `/explore/species` | USGS, GBIF |

## Where the code is

- `src/server/edu/core.ts`: one request helper (timeout, retries with exponential backoff, rate-limit handling), the cache
  (memory + Supabase), request de-duplication, polite spacing, text and link cleaning, parameter validation.
- `src/server/edu/<area>.ts`: one module per area; each source is a small object of named operations.
- `src/server/edu/registry.ts`: the central list of sources (name, licence, docs, env vars) and their status.
- `src/app/api/edu+api.ts`: the public route. `src/app/api/edu-admin+api.ts`: the owner's route.
- `src/edu/`: the phone side (client with de-duplication and cancellation, hooks with debounce and paging, saved items).
- `src/app/api-management.tsx`: Settings → API Management (owner only).

## Rules that are built in

- Outside text is stripped to plain text on the server and shown as plain text; links must be https on an expected host.
- The in-app reader opens only gutenberg.org, archive.org and openlibrary.org.
- A book is marked FREE only when the source says the whole text is public; a paper is marked open access only when the
  source says so. Otherwise the app says it does not know.
- Trivia questions carry a "TRIVIA · NOT AN EXAM QUESTION" label. Real exam questions plug in as another `QuizSource`
  (`src/edu/quizSource.ts`).
- Maths never uses `eval`: input is checked against an allow-list first and the libraries' code-loading functions are off.
- Nominatim: one request a second at most, search only when the student presses search, results cached for a day.
- Open Trivia: one request every five seconds at most. Its questions are CC BY-SA 4.0 and are credited on screen.

## Setup

1. Run `supabase/migrations/0025_edu.sql` (also in `supabase/setup-all.sql`). Without it everything still works, but the
   cache, usage counts and on/off switches live in memory and reset when the server restarts.
2. Optional env vars: `EDU_CONTACT_EMAIL`, `OPENALEX_API_KEY`. See `.env.example`.

## REST Countries

Its current version requires an API key, so it is listed but NOT CONFIGURED. Country facts come from the World Bank and
Wikidata instead, and flags from flagcdn.com, all free without a key.
