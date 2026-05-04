# ⚡ Quick Start Guide - AI Incident Management Platform

**Самый быстрый способ запустить проект за 5 минут!**

---

## 🎯 Вариант 1: Запуск на Manus (Самый простой)

### Шаг 1: Откройте приложение
Перейдите на: https://ai-incident-efexugcz.manus.space

### Шаг 2: Авторизуйтесь
Нажмите "Login" и используйте свой Manus аккаунт

### Шаг 3: Готово! 🎉
Вы видите Dashboard с метриками и графиками

---

## 💻 Вариант 2: Запуск локально (5 минут)

### Шаг 1: Клонируйте репозиторий
```bash
git clone https://github.com/1neverm1nd/ai-incident-management.git
cd ai-incident-management
```

### Шаг 2: Установите зависимости
```bash
pnpm install
```

### Шаг 3: Создайте .env.local
```bash
cat > .env.local << 'EOF'
DATABASE_URL=mysql://root:password@localhost:3306/incident_management
VITE_APP_ID=your-app-id
JWT_SECRET=your-secret-key
OAUTH_SERVER_URL=https://api.manus.im
VITE_OAUTH_PORTAL_URL=https://portal.manus.im
EOF
```

### Шаг 4: Запустите сервер
```bash
pnpm dev
```

### Шаг 5: Откройте в браузере
http://localhost:3000

---

## 📥 Вариант 3: Загрузка данных (Опционально)

### Загрузить синтетические инциденты (Рекомендуется)
```bash
# Установите Python зависимости
pip3 install scikit-learn numpy

# Обучите ML-модель
python3 train-ml-model.py

# Загрузите 500 синтетических инцидентов
node seed-synthetic-incidents.mjs
```

---
## 🔁 ML Feedback Loop (Дообучение на user labels)
1. Откройте в UI **Incidents** (`View Incidents`).
2. Выберите **Analyst label** для инцидента и нажмите **Save Label**.
3. Экспортируйте новые размеченные данные в JSON/CSV:
```bash
pnpm tsx scripts/export-labeled-incidents.ts --outJson ml_models/labeled_incidents.json --limit 1000
```
4. Дообучите модель, используя экспортированный датасет:
```bash
python3 train-ml-model.py --labeled-data ml_models/labeled_incidents.json
```
5. Обновится `ml_models/incident_classifier.pkl`, который автоматически используется в `mlClassifier.ts` через `ml_models/predict.py`.

### Загрузить UNSW-NB15 датасет
```bash
# 1. Скачайте датасет с https://www.unsw.adfa.edu.au/unsw-canberra-cyber/cybersecurity/UNSW-NB15/
# 2. Распакуйте в datasets/unsw-nb15/
# 3. Запустите:
node seed-unsw-dataset.mjs
```

---

## 🎮 Основные функции

### 📊 Dashboard
- Просмотр KPI метрик (Total, Critical, Resolved, Escalated)
- Графики тренда инцидентов
- Распределение по серьезности

### 📋 Управление инцидентами
1. Откройте **"View Incidents"**
2. Выберите **Analyst label** и нажмите **Save Label**
3. Лейблы сохраняются в MySQL в `incidents` и экспортируются для ML дообучения

### ⚙️ Управление правилами
1. Откройте **"Rules Management"**
2. Создайте новое правило
3. Установите условия (тип, серьезность)
4. Выберите действие (блокировка, уведомление, эскалация)

### 📚 Плейбуки
1. Откройте **"Playbooks Management"**
2. Создайте плейбук для типичной атаки
3. Добавьте последовательность действий
4. Используйте "Execute" для одноклик-реагирования

### 📊 Аналитика
1. Откройте **"Analytics"**
2. Просмотрите тренды и статистику
3. Анализируйте время реагирования
4. Отслеживайте заблокированные IP

### 🔔 Уведомления
1. Откройте **"Notifications Center"**
2. Просмотрите историю уведомлений
3. Настройте предпочтения в профиле

---

## 🌍 Смена языка

Нажмите на флаг в верхнем правом углу:
- 🇷🇺 Русский
- 🇰🇿 Қазақ
- 🇬🇧 English

---

## 🔑 Основные команды

```bash
# Development
pnpm dev              # Запуск dev сервера

# Production
pnpm build            # Сборка приложения
pnpm start            # Запуск production версии

# Testing
pnpm test             # Запуск тестов
pnpm check            # Проверка TypeScript

# Database
pnpm drizzle-kit generate  # Генерация миграций

# ML Model
python3 train-ml-model.py  # Обучение модели

# Data Loading
node seed-synthetic-incidents.mjs  # Загрузка синтетических данных
node seed-unsw-dataset.mjs         # Загрузка UNSW-NB15
```

---

## 📱 Структура интерфейса

```
┌─────────────────────────────────────────┐
│  Security Incident Dashboard            │
├─────────────────────────────────────────┤
│  [Dashboard] [Rules] [Playbooks] [...]  │
├─────────────────────────────────────────┤
│                                         │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐  │
│  │ Total   │ │Critical │ │Resolved │  │
│  │  100    │ │   8     │ │   67    │  │
│  └─────────┘ └─────────┘ └─────────┘  │
│                                         │
│  ┌─────────────────────────────────┐  │
│  │ Incident Trend (7 Days)         │  │
│  │ [Graph]                         │  │
│  └─────────────────────────────────┘  │
│                                         │
│  ┌─────────────────────────────────┐  │
│  │ Quick Actions                   │  │
│  │ [View Incidents] [Manage Rules] │  │
│  └─────────────────────────────────┘  │
│                                         │
└─────────────────────────────────────────┘
```

---

## 🆘 Решение проблем

### Проблема: "Cannot connect to database"
**Решение:**
```bash
# Проверьте DATABASE_URL в .env.local
cat .env.local | grep DATABASE_URL

# Убедитесь что MySQL запущен
mysql -u root -p -e "SELECT 1"
```

### Проблема: "Port 3000 already in use"
**Решение:**
```bash
PORT=3001 pnpm dev
```

### Проблема: "Python modules not found"
**Решение:**
```bash
pip3 install scikit-learn numpy
```

### Проблема: "Модель не найдена"
**Решение:**
```bash
# Обучите модель
python3 train-ml-model.py

# Проверьте что файл существует
ls -la ml_models/incident_classifier.pkl
```

---

## 📚 Дополнительные ресурсы

- **Полная документация:** `SETUP_GUIDE.md`
- **Техническая документация:** `TECHNICAL_DOCUMENTATION.md`
- **Руководство пользователя:** `USER_GUIDE.md`

---

## 🎓 Для дипломной работы

Используйте эту команду для загрузки всех данных:

```bash
# 1. Обучите модель
python3 train-ml-model.py

# 2. Загрузите синтетические данные
node seed-synthetic-incidents.mjs

# 3. (Опционально) Загрузите UNSW-NB15
node seed-unsw-dataset.mjs

# 4. Откройте приложение
pnpm dev
# Перейдите на http://localhost:3000
```

---

## ✅ Чек-лист для первого запуска

- [ ] Клонировал репозиторий
- [ ] Установил зависимости (`pnpm install`)
- [ ] Создал `.env.local` файл
- [ ] Запустил `pnpm dev`
- [ ] Открыл http://localhost:3000
- [ ] Авторизовался
- [ ] Увидел Dashboard
- [ ] Загрузил данные (опционально)
- [ ] Протестировал основные функции

---

**Готово! Теперь вы можете использовать платформу! 🚀**

Вопросы? Смотрите полную документацию в `SETUP_GUIDE.md`
