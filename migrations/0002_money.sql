-- One Node HQ: the company's own money (spending #16, income #17) and the keys & integrations register (#12).
-- Money is stored as whole paise (INTEGER) so sums never drift; the API and the admin page use rupees with 2 decimals.
-- Dates are India dates, 'YYYY-MM-DD'.

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);   -- budget_monthly, cash_in_bank (paise), digest_last_sent (date)

CREATE TABLE expenses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('hosting','domain','sim','api','salary','marketing','other')),
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  frequency    TEXT NOT NULL CHECK (frequency IN ('once','monthly','yearly')),
  next_due     TEXT,                      -- NULL once a one-off bill is paid
  due_day      INTEGER,                   -- day of month bills fall on (keeps 31st -> 28 Feb -> 31 Mar)
  vendor       TEXT,
  paid_from    TEXT,                      -- e.g. "HDFC debit card", "UPI - company account"
  notes        TEXT,
  active       INTEGER NOT NULL DEFAULT 1, -- 0 = paused
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX expenses_due ON expenses (active, next_due);

CREATE TABLE expense_payments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  expense_id   INTEGER NOT NULL REFERENCES expenses(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  paid_on      TEXT NOT NULL,
  reference    TEXT,
  created_at   TEXT NOT NULL
);
CREATE INDEX expense_payments_paid_on ON expense_payments (paid_on);
CREATE INDEX expense_payments_expense ON expense_payments (expense_id);

CREATE TABLE income (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  date         TEXT NOT NULL,
  source       TEXT NOT NULL,             -- shop name
  shop_id      TEXT,
  plan         TEXT,
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),   -- before GST
  gst_paise    INTEGER NOT NULL DEFAULT 0 CHECK (gst_paise >= 0),
  invoice_no   TEXT,
  mode         TEXT NOT NULL CHECK (mode IN ('cash','upi','bank','card')),
  period_from  TEXT,                      -- subscription period this payment covers (empty = one-off)
  period_to    TEXT,
  notes        TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX income_date ON income (date);

-- A register of keys and services. NEVER the secrets themselves: only where each secret lives.
CREATE TABLE integrations (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  name               TEXT NOT NULL,
  provider           TEXT,
  purpose            TEXT,
  app                TEXT,                -- which app uses it
  secret_location    TEXT,                -- e.g. "Cloudflare secret TELEGRAM_BOT_TOKEN on onenode-hq"
  owner              TEXT,
  monthly_cost_paise INTEGER NOT NULL DEFAULT 0 CHECK (monthly_cost_paise >= 0),
  renewal_date       TEXT,
  status             TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','trial','paused','cancelled')),
  notes              TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);
CREATE INDEX integrations_renewal ON integrations (status, renewal_date);
