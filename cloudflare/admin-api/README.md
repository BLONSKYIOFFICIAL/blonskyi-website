# BLONSKYI Admin API — захищений серверний шар

Цей Worker — серверний шлюз між Control Center і GitHub. GitHub token ніколи не передається браузеру.

## Архітектура

- Cloudflare Access автентифікує адміністратора.
- Worker перевіряє підпис JWT Access, issuer, audience та термін дії.
- GitHub fine-grained token зберігається лише як Worker Secret `GITHUB_TOKEN`.
- API дозволяє читати/оновлювати лише `content/site.yml`, `content/design.yml`, `content/future.yml`.
- Запис вимагає актуальний Git blob SHA, щоб не перезаписати новіші зміни.
- CORS обмежений офіційним доменом; сторонні Origin блокуються.

## Перед запуском

1. Додати домен до Cloudflare та ввімкнути DNS proxy для окремого піддомену адмінки/API, якщо він буде прив'язаний до custom hostname.
2. У Cloudflare Zero Trust створити Self-hosted Access application для Worker. У Allow policy вибрати Include → Emails і вказати лише `pavlobasimon@icloud.com` (не `Email domain`, бо це дозволило б усіх користувачів домену). Для входу можна ввімкнути Email OTP; не додавайте інші адреси чи загальні правила `Everyone`.
3. У Worker variables задати фактичні `ACCESS_TEAM_DOMAIN` і `ACCESS_AUD` із конфігурації Access. Не залишати значення REPLACE.
4. Додати Worker Secret `GITHUB_TOKEN`: fine-grained PAT лише для репозиторію BLONSKYIOFFICIAL/blonskyi-website, з мінімальним дозволом Contents: Read and write. Не використовувати classic PAT із широкими правами.
5. Додати GitHub Actions secrets `CLOUDFLARE_API_TOKEN` (тільки Workers Scripts: Edit для потрібного акаунта) та `CLOUDFLARE_ACCOUNT_ID`.
6. Після перевірки налаштувань створити GitHub Actions variable `DEPLOY_ADMIN_API=true` і запустити workflow.

## API

- `GET /api/v1/status` — стан сервісу (потребує Access JWT).
- `GET /api/v1/file?path=content/design.yml` — прочитати YAML і SHA.
- `PUT /api/v1/file` — JSON `{ "path": "...", "content": "...", "sha": "..." }`; writes go to the isolated `admin-content-draft` branch.
- `POST /api/v1/publish` — creates or returns a pull request from `admin-content-draft` to `main`; it does not merge automatically. Review the diff and merge explicitly.

## Важливо

Цей перший етап не відкриває публічний API і не містить секретів. Не підключати UI до API, доки не створено Access application, не задано секрети та не перевірено захист у приватному вікні браузера. GitHub Pages залишається незмінним хостингом публічного сайту.
