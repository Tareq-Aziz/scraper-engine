# 🕷️ Scraper Engine — Phase 1

High-powered browser automation engine with persistent sessions, stealth mode, and n8n integration.

## Setup

```bash
npm install
cp .env.example .env
# .env এ API_SECRET set করুন
npm start
```

## API Endpoints

সব request এ header দিতে হবে:
```
x-api-secret: your-secret-key
```

---

### 1. Health Check
```http
GET /api/health
```

---

### 2. Login (Session তৈরি করো)
```http
POST /api/login
Content-Type: application/json

{
  "siteKey": "example_site",
  "loginConfig": {
    "url": "https://example.com/login",
    "usernameSelector": "#email",
    "passwordSelector": "#password",
    "submitSelector": "button[type=submit]",
    "username": "your@email.com",
    "password": "yourpassword",
    "successSelector": ".dashboard"
  }
}
```

---

### 3. Scrape (Logged-in session দিয়ে)
```http
POST /api/scrape
Content-Type: application/json

{
  "siteKey": "example_site",
  "scrapeConfig": {
    "url": "https://example.com/dashboard",
    "actions": [
      {
        "type": "extract_text",
        "name": "titles",
        "selector": "h2.title"
      },
      {
        "type": "extract_attr",
        "name": "links",
        "selector": "a.item",
        "attribute": "href"
      },
      {
        "type": "screenshot",
        "name": "page_screenshot",
        "fullPage": true
      }
    ]
  }
}
```

---

### Available Actions

| Action | কাজ |
|---|---|
| `extract_text` | Element এর text নেওয়া |
| `extract_attr` | Element এর attribute নেওয়া (href, src etc.) |
| `click` | Element এ click করা |
| `fill` | Input এ value দেওয়া |
| `wait` | কিছুক্ষণ wait করা (ms) |
| `wait_for` | নির্দিষ্ট element আসা পর্যন্ত wait |
| `screenshot` | Page এর screenshot নেওয়া |
| `get_html` | Full page HTML নেওয়া |
| `navigate` | অন্য URL এ যাওয়া |
| `evaluate` | Custom JavaScript run করা |

---

### 4. Sessions দেখো
```http
GET /api/sessions
```

### 5. Session Delete করো
```http
DELETE /api/sessions/example_site
```

---

## n8n Integration

n8n এর HTTP Request node দিয়ে এভাবে call করুন:

**Method:** POST  
**URL:** `http://your-server:3000/api/scrape`  
**Headers:** `x-api-secret: your-secret`  
**Body:** JSON (উপরের example দেখুন)

---

## Next Phases

- **Phase 2:** BullMQ Job Queue (concurrent jobs handle করা)
- **Phase 3:** Scheduled Jobs (cron-based automation)
- **Phase 4:** AI Processing Layer (scraped data analyze করা)
- **Phase 5:** Proxy Rotation (IP ban এড়ানো)