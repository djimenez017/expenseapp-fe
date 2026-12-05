---
# Shown as the page title and the card heading.
title: ExpenseApp

# URL slug. The page is /projects/<slug>, and the filename should match.
slug: expense-app

# Lower numbers appear first. Change this number to adjust its position.
order: 4

# Add this screenshot to assets/images/Projects and import it in lib/projects.js.
image: expense-app.png

# Add the deployed URL when the public site is ready.
url: ""

# With only this repository set, the button reads "View Code".
github: "https://github.com/djimenez017/expenseapp-fe"

# The database migrations live in the same repository, so no separate backend link is needed.
githubBackend: ""

# One or two sentences shown on the project card.
summary: A paycheck-first budgeting app that shows how bills, subscriptions, debt payments, and everyday purchases affect each check. Users can organize expenses, track spending, and see what remains before the next payday.

# The card shows the first three, then a "+ N" count. The project page shows all of them.
tech:
  - Next.js
  - React
  - Supabase
  - Tailwind CSS
  - PostgreSQL
---

ExpenseApp turns recurring expenses and daily spending into a practical view of the current and upcoming paychecks. Instead of showing only a monthly total, it helps users understand what each check needs to cover and how much money will remain afterward.

## **What it does**

- Supports weekly, biweekly, twice-monthly, and monthly pay schedules.
- Organizes bills, subscriptions, loans, and credit cards by due date and frequency.
- Calculates which expenses belong to the current and upcoming pay periods.
- Tracks everyday purchases separately and groups them by custom tags.
- Shows estimated money remaining by paycheck, month, and year.
- Displays spending trends, expense breakdowns, loan balances, and credit utilization.
- Lets users filter expenses and purchases by tag or schedule.

## **How it's built**

The interface is built with `Next.js`, `React`, and `Tailwind CSS`. Reusable calculation utilities convert different billing and pay frequencies into consistent paycheck, monthly, and yearly summaries.

`Supabase` provides email and password authentication along with the PostgreSQL database. Row-level security policies scope profiles, expenses, paychecks, purchases, and tags to the signed-in user. Versioned SQL migrations define the schema, ownership policies, fixed-precision currency fields, and validation limits.

### **Paycheck-based calculations**

The budgeting logic determines pay-period boundaries for each supported schedule, assigns recurring charges to the appropriate check, includes purchases made during that period, and projects the amount left over. Loan and credit-card balances are also carried into future calculations so projections do not schedule payments beyond the remaining balance.

### **Security and data integrity**

The browser uses a Supabase publishable key while authorization is enforced in PostgreSQL through row-level security. Financial values use fixed-precision database columns, destructive account actions require confirmation in the interface, and the application sends security-focused response headers.
