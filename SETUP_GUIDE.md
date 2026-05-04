# 🚀 AI-Based Security Incident Management Platform - Setup Guide

Полное руководство по установке, конфигурации и запуску платформы управления инцидентами безопасности.

---

## 📋 Содержание

1. [Предварительные требования](#предварительные-требования)
2. [Установка локально](#установка-локально)
3. [Обучение ML-модели](#обучение-ml-модели)
4. [Загрузка данных в БД](#загрузка-данных-в-бд)
5. [Запуск приложения](#запуск-приложения)
6. [Развертывание на Manus](#развертывание-на-manus)
7. [Решение проблем](#решение-проблем)

---

## 🔧 Предварительные требования

### Обязательно:
- **Node.js** 18+ (рекомендуется 22.13.0)
- **pnpm** 10+ (или npm/yarn)
- **Python 3.8+** (для ML-модели)
- **MySQL 5.7+** или **TiDB Cloud** (база данных)

### Опционально:
- **Git** (для версионирования)
- **Docker** (для контейнеризации)

### Проверка установки:
```bash
node --version      # v22.13.0+
pnpm --version      # 10.0.0+
python3 --version   # Python 3.8+
mysql --version     # mysql 5.7+
```

---

## 💻 Установка локально

### Шаг 1: Клонирование репозитория

```bash
# Если у вас есть GitHub репозиторий
git clone https://github.com/1neverm1nd/ai-incident-management.git
cd ai-incident-management

# Или скачайте архив и распакуйте
unzip ai-incident-management.zip
cd ai-incident-management
```

### Шаг 2: Установка зависимостей

```bash
# Установка Node.js зависимостей
pnpm install

# Установка Python зависимостей для ML-модели
pip3 install scikit-learn numpy

# Или с sudo если нужно
sudo pip3 install scikit-learn numpy --break-system-packages
```

### Шаг 3: Настройка переменных окружения

Создайте файл `.env.local` в корне проекта:

```bash
# Database Connection
DATABASE_URL=mysql://username:password@localhost:3306/incident_management

# Если используете TiDB Cloud (требуется SSL):
# DATABASE_URL=mysql://user:password@tidb.example.com:4000/incident_management?ssl=true

# Authentication (Manus OAuth)
VITE_APP_ID=your-app-id
OAUTH_SERVER_URL=https://api.manus.im
VITE_OAUTH_PORTAL_URL=https://portal.manus.im

# JWT Secret (генерируется автоматически на Manus)
JWT_SECRET=your-secret-key-here

# API Keys (предоставляются Manus)
BUILT_IN_FORGE_API_URL=https://api.manus.im
BUILT_IN_FORGE_API_KEY=your-api-key
VITE_FRONTEND_FORGE_API_KEY=your-frontend-key
VITE_FRONTEND_FORGE_API_URL=https://api.manus.im

# Analytics (опционально)
VITE_ANALYTICS_ENDPOINT=https://analytics.manus.im
VITE_ANALYTICS_WEBSITE_ID=your-website-id

# Owner Info (заполняется автоматически)
OWNER_NAME=Your Name
OWNER_OPEN_ID=your-open-id
```

### Шаг 4: Создание базы данных

```bash
# Для локального MySQL
mysql -u root -p
CREATE DATABASE incident_management;
USE incident_management;

# Затем применяем миграции (см. ниже)
```

### Шаг 5: Применение миграций БД

```bash
# Генерируем SQL миграции из schema.ts
pnpm drizzle-kit generate

# Применяем миграции (используйте webdev_execute_sql в Manus UI)
# Или вручную:
mysql -u root -p incident_management < drizzle/0001_parallel_tarot.sql
```

---

## 🤖 Обучение ML-модели

### Шаг 1: Установка Python зависимостей

```bash
pip3 install scikit-learn numpy
```

### Шаг 2: Обучение модели

```bash
# Обучает модель на встроенном датасете
python3 train-ml-model.py
```

**Результат:**
- ✅ Модель сохранена в `ml_models/incident_classifier.pkl`
- ✅ Метаданные в `ml_models/model_metadata.json`
- ✅ Accuracy: ~57% на тестовом наборе

### Шаг 3: Использование обученной модели

Модель автоматически используется приложением для классификации инцидентов.

**Если модель недоступна**, приложение использует fallback классификацию на основе паттернов.

---

## 📥 Загрузка данных в БД

### Вариант 1: Синтетические инциденты (Рекомендуется для тестирования)

```bash
# Генерирует и загружает 500 синтетических инцидентов
node seed-synthetic-incidents.mjs
```

**Что загружается:**
- 500 реалистичных инцидентов
- 10 типов атак (brute-force, SQL-injection, phishing, malware, DDoS и т.д.)
- Разные уровни критичности (low, medium, high, critical)
- Разные IP-адреса и временные метки

**Вывод:**
```
✅ Успешно загружено 500 инцидентов!

📊 Статистика в БД:
  • Всего инцидентов: 500
  • Critical: 125
  • High: 130
  • Medium: 120
  • Low: 125
  • Resolved: 150
  • Open: 350
```

### Вариант 2: Датасет UNSW-NB15 (Для дипломной работы)

#### Шаг 1: Скачивание датасета

1. Перейдите на: https://www.unsw.adfa.edu.au/unsw-canberra-cyber/cybersecurity/UNSW-NB15/
2. Скачайте файл: **UNSW-NB15-CSV.zip**
3. Распакуйте в папку: `datasets/unsw-nb15/`

```bash
# Создаем папку
mkdir -p datasets/unsw-nb15

# Распаковываем архив
unzip UNSW-NB15-CSV.zip -d datasets/unsw-nb15/
```

#### Шаг 2: Загрузка датасета

```bash
# Загружает все CSV файлы из датасета
node seed-unsw-dataset.mjs
```

**Что загружается:**
- 176,000+ реальных примеров сетевых атак
- Классифицированы по типам (Normal, Exploits, DoS, Reconnaissance и т.д.)
- Преобразуются в формат инцидентов приложения

---

## 🚀 Запуск приложения

### Локальный запуск (Development)

```bash
# Запуск dev сервера на http://localhost:3000
pnpm dev
```

**Вывод:**
```
Server running on http://localhost:3000/
Vite dev server started
```

### Сборка для production

```bash
# Сборка приложения
pnpm build

# Запуск production версии
pnpm start
```

### Проверка TypeScript

```bash
# Проверка типов без сборки
pnpm check
```

### Запуск тестов

```bash
# Запуск unit тестов
pnpm test

# Запуск с watch режимом
pnpm test -- --watch
```

---

## 🌐 Развертывание на Manus

### Способ 1: Через Management UI (Рекомендуется)

1. Откройте Management UI проекта в Manus
2. Нажмите кнопку **"Publish"** в верхнем правом углу
3. Выберите опции развертывания
4. Нажмите **"Deploy"**

### Способ 2: Через GitHub

1. Экспортируйте проект на GitHub (через Management UI → Settings → GitHub)
2. Подключите GitHub репозиторий к Manus
3. Каждый push автоматически развертывается

### Способ 3: Через Docker

```bash
# Создание Docker образа
docker build -t ai-incident-management .

# Запуск контейнера
docker run -p 3000:3000 \
  -e DATABASE_URL=mysql://user:pass@db:3306/incidents \
  -e JWT_SECRET=your-secret \
  ai-incident-management
```

---

## 🔍 Решение проблем

### Ошибка: "DATABASE_URL не установлен"

**Решение:**
```bash
# Проверьте .env.local
cat .env.local

# Убедитесь что DATABASE_URL присутствует
# Если нет - добавьте его
```

### Ошибка: "Connections using insecure transport are prohibited"

**Решение (для TiDB Cloud):**

Обновите DATABASE_URL с SSL:
```bash
DATABASE_URL=mysql://user:password@tidb.example.com:4000/database?ssl=true
```

Или отредактируйте скрипт загрузки:
```javascript
// В seed-synthetic-incidents.mjs добавьте:
const pool = mysql.createPool({
  host,
  port: parseInt(port),
  user,
  password,
  database,
  ssl: 'Amazon RDS', // или другой провайдер
  waitForConnections: true,
  connectionLimit: 10,
});
```

### Ошибка: "Python модуль не найден"

**Решение:**
```bash
# Переустановите зависимости
pip3 install --upgrade scikit-learn numpy

# Или используйте venv
python3 -m venv venv
source venv/bin/activate
pip3 install scikit-learn numpy
```

### Ошибка: "Port 3000 already in use"

**Решение:**
```bash
# Используйте другой порт
PORT=3001 pnpm dev

# Или найдите процесс на порту 3000
lsof -i :3000
kill -9 <PID>
```

### Ошибка: "Cannot find module 'mysql2'"

**Решение:**
```bash
# Переустановите зависимости
pnpm install

# Или очистите кэш
pnpm store prune
rm -rf node_modules pnpm-lock.yaml
pnpm install
```

---

## 📊 Структура проекта

```
ai-incident-management/
├── client/                      # Frontend (React)
│   ├── src/
│   │   ├── pages/              # Страницы приложения
│   │   ├── components/         # Компоненты UI
│   │   ├── hooks/              # Custom хуки
│   │   ├── i18n/               # Переводы (RU, KK, EN)
│   │   └── App.tsx             # Главный компонент
│   └── public/                 # Статические файлы
│
├── server/                      # Backend (Express + tRPC)
│   ├── automation/             # Модули автоматизации
│   │   ├── rulesEngine.ts      # Движок правил
│   │   ├── notificationService.ts
│   │   ├── playbookExecutor.ts
│   │   ├── escalationManager.ts
│   │   └── mlClassifier.ts     # ML классификатор
│   ├── routers/                # tRPC маршруты
│   ├── db.ts                   # Helper функции БД
│   └── routers.ts              # Главный router
│
├── drizzle/                     # Миграции БД
│   ├── schema.ts               # Определение таблиц
│   └── *.sql                   # SQL миграции
│
├── ml_models/                   # ML модели
│   ├── incident_classifier.pkl # Обученная модель
│   ├── model_metadata.json     # Метаданные модели
│   └── predict.py              # Скрипт предсказания
│
├── datasets/                    # Датасеты
│   └── unsw-nb15/              # UNSW-NB15 датасет
│
├── seed-synthetic-incidents.mjs # Загрузка синтетических данных
├── seed-unsw-dataset.mjs        # Загрузка UNSW-NB15
├── train-ml-model.py            # Обучение модели
├── package.json                 # Node.js зависимости
├── tsconfig.json                # TypeScript конфигурация
└── README.md                    # Документация

```

---

## 📚 Дополнительные ресурсы

- **Техническая документация:** `TECHNICAL_DOCUMENTATION.md`
- **Руководство пользователя:** `USER_GUIDE.md`
- **Документация tRPC:** https://trpc.io
- **Документация Drizzle ORM:** https://orm.drizzle.team
- **Документация React:** https://react.dev

---

## 🎓 Для дипломной работы

Этот проект демонстрирует:

✅ **Архитектура:** Многоуровневая система (Frontend, Backend, Database)
✅ **AI/ML:** Классификация инцидентов с использованием Random Forest
✅ **Автоматизация:** Движок правил и плейбуки для реагирования
✅ **Масштабируемость:** Поддержка множества пользователей и инцидентов
✅ **Безопасность:** Аудит-логирование, контроль доступа, шифрование
✅ **UX:** Интуитивный интерфейс на 3 языках (RU, KK, EN)
✅ **DevOps:** Docker, GitHub Actions, Manus deployment

---

## 📞 Поддержка

Если у вас есть вопросы:
1. Проверьте раздел [Решение проблем](#решение-проблем)
2. Прочитайте документацию в `TECHNICAL_DOCUMENTATION.md`
3. Откройте issue на GitHub

---

**Версия:** 1.0.0  
**Последнее обновление:** 2026-03-17  
**Лицензия:** MIT
