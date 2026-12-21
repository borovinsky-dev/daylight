# News Service

Микросервис новостей платформы **Daylight**: FastAPI + PostgreSQL + SQLAlchemy (async).
Кэширует статьи из GDELT и ранжирует их персонально под пользователя.

## Назначение

- Забирает статьи из GDELT DOC 2.0 API и хранит их в PostgreSQL.
- Ранжирует ленту под пользователя: интересы профиля, привычки, голоса 👍/👎.
- Принимает голоса по статьям и отдаёт снимок персонализации для панели.

Пользователь определяется по `X-User-Id` от API Gateway. Данных других
пользователей сервис не показывает, кроме общих статей в кэше.

## Модели

| Таблица | Поля |
|---|---|
| `news_articles` | `id`, `url` (unique), `title`, `source` (домен), `seen_at` (когда GDELT увидел), `fetched_at` |
| `news_feedback` | `id`, `user_id` (индекс), `article_url`, `article_title`, `source`, `category`, `vote`, `created_at`, `updated_at`; уникальная пара (`user_id`, `article_url`) |
| `news_fetch_state` | `id`, `last_attempt_at`, `last_success_at`, `last_error` - состояние обновления ленты |

`news_feedback` хранит снимок заголовка, источника и категории на момент голоса:
статьи чистятся через несколько дней, а выученные предпочтения должны переживать
очистку (поэтому не FK на `news_articles`).

## Как работает ранжирование

Вся логика - в `app/services/personalization.py`, все константы - в начале файла.

### 1. Источники сигналов

```text
identity-service ──interests──┐
                             ├─> score_article() ─> score + reasons
calendar-service ──signals───┤            ▲
                             │            │
user votes (news_feedback) ──┘      затухание по времени
```

- **Интересы**: 37 значений из identity-service. Совпадение ищется по целым словам
  в заголовке и источнике: `art` не совпадёт с `startup`.
- **Привычки**: `GET /internal/users/{id}/signals?days=7` в calendar-service:
  категория, число отметок за период, названия привычек. Вес категории
  относительный: `отметки / максимум среди категорий` (самая активная = 1.0).
- **Голоса**: 👍/👎 по статьям; хранятся по URL.

### 2. Формула

```text
score = A + B + C_article + C_source + D

A = 2.0 * (совпавших интересов)
B = Σ по категориям привычек: 1.5 * вес_категории, если тема статьи совпала
C_article = +2.0 (👍) | −5.0 (👎), умноженные на затухание голоса
C_source = clamp(0.5 * Σ затухших голосов по источнику без самой статьи, ±2.0)
D        = clamp(0.5 * Σ затухших голосов по темам статьи, ±1.5)
```

К каждой статье добавляется до трёх причин (`reasons`) в порядке вклада, чтобы
пользователь видел, почему она в ленте.

### 3. Затухание во времени

```text
вес голоса = 0.5 ^ (возраст_голоса_в_днях / 30)
```

| Возраст голоса | Вес |
|---|---|
| только что | 100% |
| 30 дней | 50% |
| 60 дней | 25% |
| 90 дней | 12.5% |

Смысл: свежий дизлайк давит сильно, старый постепенно отпускает, и предпочтения
адаптируются, а не копятся навсегда. Затухание применяется к голосу статьи, к
симпатии по источнику и к обратной связи по теме. Полураспад - `VOTE_HALF_LIFE_DAYS`,
одна константа.

### 4. Сортировка

`score` по убыванию, при равенстве - `seen_at` по убыванию (свежее вперёд).
Статья никогда не исчезает из выдачи из-за дизлайка: она опускается вниз.

### 5. Числовой пример

Пользователь любит `sport`, 5 отметок привычки `sport` за неделю (максимум среди
категорий - тоже 5), и лайкнул статью про спорт 10 дней назад.

```text
A = 2.0            интерес sport
B = 1.5 * 1.0      привычка sport, относительный вес 1.0
C_article = 2.0 * 0.5^(10/30) ≈ 2.0 * 0.79 = +1.59
C_source  = 0.5 * 0.79 ≈ +0.40 (та же статья, но она вычтена из суммы: 0)
D = 0 (других голосов по теме нет)
```

Статья с интересом и привычкой получает ≈ 3.5 + 1.59 и уходит наверх даже без
голосов. Спустя 90 дней лайк почти отпустит: 2.0 × 0.125 = 0.25.

## API

Публичное (через Gateway, префикс `/api/news`):

| Метод | Путь | Назначение |
|---|---|---|
| `GET` | `/news?limit=20` | персональная лента: статьи, `score`, `reasons`, `my_vote`, `source_available`, `interests_available`, `updated_at` |
| `GET` | `/news/personalization` | снимок для панели: интересы, привычки, веса по источникам и темам, история голосов с текущим весом, константы |
| `PUT` | `/news/{article_id}/feedback` | поставить или сменить голос: `{vote: "interesting" \| "not_interesting"}` |
| `DELETE` | `/news/{article_id}/feedback` | отменить голос (идемпотентно) |

`limit`: 1-50, по умолчанию 20.

### Панель персонализации

Вкладка **Personalization** на фронтенде вызывает `GET /news/personalization`:

- `interests`, `habits` - входные сигналы профиля и календаря;
- `sources[]`, `categories[]` - `{name, raw, decayed, applied}` по каждому источнику
  и теме: сырая сумма голосов, та же сумма с затуханием и итоговый вклад в очки
  (после множителя и предела);
- `events[]` - каждый голос: `{title, source, category, vote, at, factor}`, где
  `factor` - сегодняшний вес голоса (100% свежий, 50% через 30 дней);
- `weights` - текущие константы ранжирования, чтобы панель не дублировала числа.

## Клиенты

| Клиент | Контракт |
|---|---|
| `clients/gdelt.py` | GDELT DOC 2.0: парсинг `seendate`, ретраи при 429, общий бюджет времени |
| `clients/interests.py` | identity-service: `GET /internal/users/{id}/interests` с `X-Internal-Token` |
| `clients/signals.py` | calendar-service: `GET /internal/users/{id}/signals?days=N` с `X-Internal-Token` |

Недоступность identity или calendar не ломает ленту: она просто ранжируется без
интересов или привычек (`interests_available: false`).

## Обновление ленты

Пользовательский запрос никогда не ждёт GDELT: он читает кэш. Фоновый цикл
(`app/core/background.py`) обновляет кэш с интервалом `NEWS_REFRESH_INTERVAL_SECONDS`,
уважая TTL и паузу после ошибки. После успеха статьи старше `NEWS_MAX_AGE_DAYS`
удаляются.

## Конфигурация

```
DB_URL=postgresql+asyncpg://user:pass@host:5432/news
DB_USER=... DB_PASS=... DB_NAME=...

GDELT_API_URL=https://api.gdeltproject.org/api/v2/doc/doc
GDELT_QUERY=(technology OR science OR sport OR health OR culture) sourcelang:english
GDELT_MAX_RECORDS=50
GDELT_TIMESPAN=1d
GDELT_TIMEOUT_SECONDS=25
GDELT_RETRY_DELAY_SECONDS=5
GDELT_MAX_RETRIES=0
GDELT_TOTAL_BUDGET_SECONDS=28

NEWS_CACHE_TTL_MINUTES=60
NEWS_RETRY_AFTER_MINUTES=5
NEWS_MAX_AGE_DAYS=7
NEWS_REFRESH_INTERVAL_SECONDS=600

CALENDAR_SERVICE_URL=http://calendar_backend:8000
IDENTITY_SERVICE_URL=http://identity_backend:8000
INTERNAL_TOKEN=shared-secret
SIGNALS_TIMEOUT_SECONDS=2
SIGNALS_CACHE_TTL_SECONDS=900
SIGNALS_DAYS=7
```

## Запуск

Входит в корневой `docker-compose.yml`; в dev порт `8003` проброшен наружу.

```bash
docker compose up -d --build news-service
```

## Тесты

```bash
pytest
```

- `tests/test_news.py` - GDELT с `MockTransport`: сохранение, дубли, ошибки,
  фоновое обновление, голоса, API-эндпоинты.
- `tests/test_personalization.py` - чистая логика: интересы, привычки, веса,
  голоса, пределы, затухание по полураспаду, снимок панели.
