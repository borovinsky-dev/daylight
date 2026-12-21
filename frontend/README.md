# Frontend (DayLight SPA)

React + TypeScript + Vite + MUI 9 + react-router 8. Одна страница приложения,
общается с бэкендом только через API Gateway (nginx → `/api`).

## Структура

```
frontend/src
├── app/            # провайдеры, роутер, тема, защищённые маршруты
├── pages/          # dashboard, calendar, news, personalization, profile, settings, auth
├── shared/
│   ├── components/ # TopBar, Sidebar, пилюли (привычки, кубик), голоса новостей
│   ├── providers/  # Auth, Profile, SelectedDate, Dice
│   ├── services/   # api.ts (общий клиент) + сервисы по доменам
│   ├── ui/         # MUI-стили, календарь, логотип
│   ├── data/       # тексты интерфейса, константы
│   └── utils/      # профиль, зодиак
└── assets/
```

## Ключевые механизмы

### Авторизация (shared/services/api.ts, providers/AuthProvider.tsx)

- Access-токен живёт только в памяти приложения; браузер не хранит JWT в
  localStorage.
- Refresh-токен в httpOnly cookie: при `401` клиент молча обновляет сессию одним
  запросом и повторяет исходный. Параллельные 401 ждут один общий refresh.
- Любая ошибка с сервера несёт `status` и тело ответа: экраны реагируют на `429`
  (кубик) и на свои коды.

### Провайдеры (app/providers.tsx)

```text
ThemeProvider → AuthProvider → ProfileProvider → SelectedDateProvider → DiceProvider
```

- `SelectedDateProvider` - выбранный день в календаре; таблички «Today» в топбаре
  всегда о «сегодня» и от него не зависят.
- `DiceProvider` - состояние кубика дня: загружается после авторизации, `roll()`
  вызывает POST, сбрасывается при смене пользователя. Карточка и пилюля топбара
  читают один источник.

## Страницы

| Страница | Путь | Что делает |
|---|---|---|
| Dashboard | `/dashboard` | гороскоп, календарь, Таро, кубик «Ask the die», новости |
| Calendar | `/calendar` | привычки, отметки по дням, серии, история |
| News | `/news` | лента с причинами, редактор интересов, голоса |
| Personalization | `/personalization` | панель весов: сигналы, сырые и затухшие суммы, история голосов |
| My profile | `/profile` | профиль: имя, фамилия, дата рождения |
| Settings | `/settings` | аккаунт: username, email |
| Login / Register | `/login`, `/register` | вход и регистрация |

### Personalization (панель весов)

Вкладка показывает, **почему лента такая**:

- входные сигналы: интересы профиля и привычки;
- веса по источникам и темам: полоса от минуса к плюсу, метка кэпа, три числа на
  строку - `raw` (сумма голосов), `decayed` (с затуханием по времени) и `applied`
  (итоговый вклад в очки);
- «Your taste over time»: каждый голос с датой и его сегодняшним весом в процентах
  (свежий 100%, через 30 дней 50%).

Все тексты - в `shared/data/`.

## Технические заметки

- Тексты интерфейса - в `shared/data/*` константах, на английском.
- Уважается `prefers-reduced-motion`: анимация кубика в этом режиме отключается.
- На узких экранах пилюли топбара сжимаются до иконок/2 символов, сайдбар - до
  выдвигающейся панели.
- Никакой localStorage для данных кубика: состояние на сервере, после перезагрузки
  восстанавливается с `/entertainment/dice/today`.

## Скрипты

```bash
npm install
npm run dev       # Vite dev-сервер (проксирует /api на стек)npm run lint      # oxlint
npm run build     # tsc -b && vite build
```
