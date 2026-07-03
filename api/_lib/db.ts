import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : { rejectUnauthorized: false }
});

export const db = {
  query: (text: string, params?: any[]) => pool.query(text, params),
};

// SQL to initialize the database
export const initDbSql = `
  CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS installment_plans (
    id UUID PRIMARY KEY,
    title TEXT NOT NULL,
    total_amount DECIMAL(12,2) NOT NULL,
    installment_count INTEGER NOT NULL,
    start_date DATE NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    payment_method TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY,
    title TEXT NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    type TEXT CHECK (type IN ('income', 'expense')) NOT NULL,
    date DATE NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    payment_method TEXT NOT NULL,
    notes TEXT,
    status TEXT CHECK (status IN ('paid', 'pending')) NOT NULL,
    installment_plan_id UUID REFERENCES installment_plans(id) ON DELETE CASCADE
  );
`;
