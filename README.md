# organizaME

## Description
organizaME is a serverless personal finance management system optimized for rapid data entry, multi-device synchronization, and future financial visibility. It utilizes a centralized PostgreSQL database and Vercel Serverless Functions to provide a secure, private environment for tracking income, expenses, and long-term installment plans.

## Architecture Overview

### Layers
*   **Presentation Layer**: A React-based Single Page Application (SPA) utilizing Vite for builds. It handles user interactions, data visualization (Recharts), and state management (Zustand).
*   **Application Layer (Backend)**: Vercel Serverless Functions located in the `/api` directory. These functions handle business logic, authentication, and database orchestration.
*   **Infrastructure Layer**: A PostgreSQL relational database managed through a connection pool.

### Key Design Decisions
*   **Serverless Execution**: To minimize maintenance and costs, the entire backend is designed to run within ephemeral serverless environments.
*   **Centralized Persistence**: Shifted from local IndexedDB to cloud-hosted PostgreSQL to enable cross-device data access.
*   **Atomic Transactions**: Installment plan creation uses SQL transactions (BEGIN/COMMIT) to ensure that either all installments are created or none are, preventing data corruption.

### Persistence Strategy
Data is persisted in a PostgreSQL instance. The application uses the `pg` library for connection pooling. Connection strings are managed via environment variables to maintain environment parity between development and production.

### Authentication Strategy
The system uses a single-admin authentication model. Access is restricted via a password hash stored in the environment. Upon successful verification, a JSON Web Token (JWT) is issued and stored in an `HttpOnly`, `Secure` cookie to mitigate Cross-Site Scripting (XSS) risks.

## Tech Stack
*   **Frontend**: React 19, TypeScript, Vite, Tailwind CSS 4, Zustand, Framer Motion, Recharts, React Router.
*   **Backend**: Node.js, Vercel Serverless Functions.
*   **Database**: PostgreSQL.
*   **Security**: Bcryptjs (hashing), JSONWebToken (session management).

## Environment Variables
The following variables must be defined in the `.env` file (local) or Vercel dashboard (production):

| Variable | Description |
| :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string (URI format). |
| `ADMIN_PASSWORD_HASH` | Bcrypt hash of the admin password. |
| `JWT_SECRET` | A long, random string used to sign session tokens. |

## Installation (Local Development)

### 1. Prerequisites
*   Node.js (v20 or higher)
*   PostgreSQL instance (Local or hosted like Neon.tech)

### 2. Dependency Installation
```bash
npm install
```

### 3. Database Setup
Ensure your `DATABASE_URL` points to an empty database. The tables will be initialized through the application interface.

### 4. Password Hash Generation
Generate the hash for your desired password using the following command:
```bash
node -e "console.log(require('bcryptjs').hashSync('YOUR_PASSWORD_HERE', 10))"
```
Copy the output to the `ADMIN_PASSWORD_HASH` environment variable.

### 5. Running the Application
To run the frontend and backend locally (requires Vercel CLI for API simulation):
```bash
npm run dev
# In another terminal to run API:
vercel dev
```

## Production Deployment (Vercel)

### Configuration
*   **Build Command**: `tsc -b && vite build`
*   **Output Directory**: `dist`
*   **Install Command**: `npm install`

### Deployment Steps
1.  Connect the repository to Vercel.
2.  Configure the environment variables listed in the "Environment Variables" section.
3.  Execute the deployment.
4.  Once deployed, navigate to the `/settings` page and click **"Inicializar Tabelas (Setup)"** to create the schema.

### Serverless Limitations
*   **Cold Starts**: Initial requests after inactivity may experience slight latency due to function initialization.
*   **Database Connections**: PostgreSQL connection pooling must be managed carefully to avoid exceeding the maximum connection limit of the database provider.

## Database Schema Overview

### Tables
*   **categories**: Stores user-defined categories.
    *   `id` (UUID, PK)
    *   `name` (TEXT)
    *   `color` (TEXT)
*   **installment_plans**: Stores metadata for recurring purchase plans.
    *   `id` (UUID, PK)
    *   `title` (TEXT)
    *   `total_amount` (DECIMAL)
    *   `installment_count` (INTEGER)
    *   `start_date` (DATE)
*   **transactions**: Stores individual financial records.
    *   `id` (UUID, PK)
    *   `title` (TEXT)
    *   `amount` (DECIMAL)
    *   `type` (income/expense)
    *   `date` (DATE)
    *   `category_id` (FK)
    *   `status` (paid/pending)
    *   `installment_plan_id` (FK, NULLABLE)

## Authentication Flow
1.  **Request**: User submits a password via the `/login` route.
2.  **Verification**: The backend compares the submitted password with `ADMIN_PASSWORD_HASH` using `bcrypt.compare()`.
3.  **Token Issuance**: If valid, a JWT containing the admin role is signed.
4.  **Cookie Storage**: The JWT is sent to the client in a `Set-Cookie` header with the following attributes: `HttpOnly`, `Secure`, `SameSite=Strict`.
5.  **Route Protection**: Middleware intercepts requests to `/api/*`. It parses the cookie, verifies the JWT, and rejects unauthorized requests with a `401` status.

## Usage Guide

### Logging In
Access the root URL. If no valid session cookie is found, you will be redirected to `/login`. Enter the plain-text password corresponding to the configured hash.

### Creating Transactions
Use the **"Nova Transação"** button. Transactions can be "Income" (positive balance) or "Expense" (negative balance). Select a category and payment method for accurate reporting.

### Installments
When creating an expense, toggle the **"Parcelar esta despesa?"** option. Enter the total number of installments. The system will automatically generate future transaction entries, each dated one month apart from the start date.

### Managing Categories
Navigate to the **"Categorias"** page to add or remove custom categories with unique color identifiers.

## Security Considerations
*   **Password Protection**: Passwords are never stored in plain text. Bcrypt with 10 salt rounds is the mandatory hashing method.
*   **Transport Security**: The application must be accessed over HTTPS to protect the session cookie and data in transit.
*   **XSS Prevention**: The session token is inaccessible to client-side JavaScript due to the `HttpOnly` flag.

## Project Structure
```text
/api                # Vercel Serverless Functions (Backend)
  ├── _lib/         # Shared utilities, database config, and middleware
  ├── auth.ts       # Authentication handler
  ├── transactions.ts # Transaction CRUD operations
  └── ...
/src                # React SPA (Frontend)
  ├── components/   # Reusable UI components (Sidebar, Layout, Forms)
  ├── hooks/        # Custom React hooks for API interaction
  ├── pages/        # Main application views (Dashboard, History, etc.)
  ├── store/        # Zustand global state definitions
  └── App.tsx       # Routing and layout orchestration
```
