# Інвентар

Спільний облік домашніх і складських запасів для сім'ї чи невеликої команди. Програма відповідає на питання: **що є, де лежить, що закінчується, що докупити, що скоро зіпсується і хто що змінив.** Основний пристрій — телефон (PWA), на десктопі є бічна панель і деталі товару справа.

## Можливості

- Вхід через Google або одноразове посилання на пошту; без входу дані недоступні.
- Простори (сім'я, дача, майстерня) з ролями: власник, редактор, лише перегляд. Запрошення кодом або посиланням.
- Локації (у т. ч. вкладені: «Дім → Кухня → Шафа 2») і категорії — створює сам користувач.
- Кнопки −/+ з автоповтором (утримання 0,5 с → кожні 0,2 с), точне введення числом, дробові одиниці.
- Синхронізація в реальному часі; одночасні зміни від різних людей не губляться (атомарний `increment`).
- Повноцінний офлайн-режим: зміни стають у чергу й синхронізуються після появи мережі.
- Пошук по всіх локаціях з нечітким збігом, фільтри, сортування, плитки статистики.
- «Що докупити» з точною кількістю (`ціль − залишок`, ціль — бажаний запас або мінімум), «Купив» → кількість додається у вибрану локацію; «Поділитися» / «Копіювати».
- Терміни придатності, історія змін з пагінацією, фільтрами й «скасувати», групування дрібних змін за 60 с на сервері.
- Кошик на 30 днів, undo-тост, резервна копія в JSON і відновлення.
- Масові дії, сканер штрихкодів (де підтримується), push-сповіщення «товар закінчився».
- Світла / темна / системна тема, доступність WCAG AA.

## Стек

React 19 · TypeScript (strict) · Vite · Tailwind CSS v4 · vite-plugin-pwa · Firebase (Auth, Firestore з офлайн-кешем, Security Rules, Cloud Functions, Storage, Hosting, Cloud Messaging) · Zustand · React Router · react-hook-form + zod · Vitest · Playwright · ESLint + Prettier.

Чому так:

- **Zustand + `onSnapshot`**, а не TanStack Query: дані надходять live-підписками Firestore, кеш і офлайн дає сам Firestore.
- **`increment()` замість транзакцій** для кількості: транзакції не працюють офлайн, а `increment` атомарний і стає в офлайн-чергу.
- **Історію пише лише Cloud Function**: правила вимагають `updatedBy == request.auth.uid`, ім'я й час ставить сервер.

## Структура

```
src/
  app/          роутинг, каркас (таб-бар, бічна панель), охоронці маршрутів
  features/     auth, spaces, items, locations, categories, shopping,
                expiry, history, scanner, settings
  components/ui/ власні UI-компоненти (кнопки, поля, шторки…)
  lib/          firebase, кількість, статуси, пошук, форматування (чисті функції + тести)
  hooks/
functions/      Cloud Functions (TypeScript)
tests/          тести правил і функцій на емуляторах
e2e/            Playwright
firestore.rules, storage.rules, firestore.indexes.json, firebase.json
```

## Локальний запуск з емуляторами

Потрібно: **Node.js 22+** і **Java 25+** (Firebase Emulator Suite у firebase-tools 16 вимагає JDK 25).

```bash
npm install
npm --prefix functions install
npm start
```

`npm start` збирає функції, запускає емулятори (Auth, Firestore, Functions, Storage; UI на http://127.0.0.1:4000) і dev-сервер на **http://127.0.0.1:5173** у режимі емуляторів (`.env.emulator`, демо-проєкт `demo-inventar`, без реального Firebase). Дані емуляторів зберігаються в `.emulator-data` між запусками.

Вхід в емуляторі: введіть будь-яку пошту → «Надіслати посилання» → «Відкрити посилання з емулятора». Google-вхід в емуляторі відкриває тестову форму.

### Тести

```bash
npm test          # юніт-тести + правила безпеки й Cloud Functions на емуляторах
npm run test:e2e  # Playwright (Chromium) на емуляторах; вперше: npx playwright install chromium
npm run lint
npm run build
```

## Новий проєкт Firebase і `.env`

1. Створіть **новий** проєкт у [Firebase Console](https://console.firebase.google.com/) (Google Analytics не потрібен).
2. Перейдіть на тариф **Blaze** (оплата за використання): він потрібен для Cloud Functions і Storage. Для сімейного масштабу витрати зазвичай укладаються в безкоштовні ліміти.
3. **Authentication → Sign-in method:** увімкніть **Google** і **Email/Password → Email link (passwordless sign-in)**. У **Settings → Authorized domains** додайте домен хостингу (`<project>.web.app` уже є).
4. **Firestore Database → Create database** у режимі production, регіон `europe-central2` (Варшава) — той самий, що в `functions/src/config.ts`.
5. **Storage → Get started**, той самий регіон.
6. **Project settings → Your apps → Web app (`</>`)**: зареєструйте застосунок і скопіюйте конфіг.
7. Створіть `.env.local` (не комітиться) на основі `.env.example`:

   ```bash
   cp .env.example .env.local
   ```

   і заповніть `VITE_FIREBASE_*` значеннями з кроку 6. Для push-сповіщень: **Project settings → Cloud Messaging → Web Push certificates → Generate key pair** → `VITE_FIREBASE_VAPID_KEY`.

8. Прив'яжіть CLI до проєкту:

   ```bash
   npx firebase login
   npx firebase use --add
   ```

   (оберіть свій проєкт, псевдонім `prod`). Якщо змінюєте регіон функцій, змініть його і в `functions/src/config.ts`, і у `VITE_FIREBASE_FUNCTIONS_REGION`.

## Деплой

```bash
npm run build
npx firebase deploy --project prod
```

Розгортаються правила й індекси Firestore, правила Storage, Cloud Functions (`createSpace`, `joinSpace`, `onItemWritten`, `onItemOutOfStock`, `purgeTrash`) і Hosting (`dist`). Окремо: `npx firebase deploy --only hosting` тощо.

Після першого деплою відкрийте `https://<project>.web.app`, увійдіть і створіть простір. На телефоні: «Поділитися → На початковий екран» (iOS) або «Встановити застосунок» (Android/Chrome).

## Резервні копії

- У застосунку: **Ще → Резервні копії** — JSON усього простору; відновлення додає відсутні дані без затирання.
- Видалене лежить у **кошику 30 днів**, потім щоденна функція `purgeTrash` видаляє його остаточно.
- Для повних копій бази можна налаштувати [заплановані експорти Firestore](https://firebase.google.com/docs/firestore/manage-data/export-import).

## Безпека

- Читати дані простору можуть лише учасники; писати — `owner` і `editor`; учасниками й запрошеннями керує лише `owner`.
- Правила перевіряють типи, обов'язкові поля, кількість ≥ 0 і автора кожного запису; клієнт не може писати в історію.
- Конфіг Firebase — лише через `.env.local`; `.env.example` без значень. Значення web-конфігу не є секретом, захист забезпечують правила.
