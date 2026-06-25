# ShelfSignal

ShelfSignal is a lightweight retail inventory intelligence application that identifies likely shelf-level inventory discrepancies, prioritises human checks, and uses purchase-basket analysis to protect potential sales.

## Objective

The objective of ShelfSignal is to help retail staff focus limited store-checking time on the SKUs most likely to have a stock discrepancy, while keeping all physical verification and inventory decisions under human control.


## Project Highlights

* Detects likely phantom inventory from historical sales and inventory signals.
* Flags likely backroom misallocation, receiving or recording discrepancies, and stockout risk.
* Uses a deterministic Inventory Operations Agent, not an uncontrolled AI chatbot.
* Recommends a human action such as counting the shelf, checking the backroom, reviewing receipts, or reviewing reorder needs.
* Uses FP-Growth association-rule mining to identify products commonly purchased together.
* Keeps final confirmation with human staff.
* Runs fully client-side with no paid APIs, database, or external AI service.
* Deployable as a free static Next.js application on Vercel.

## Business Problem

Retailers may have a mismatch between:

* **System stock:** the quantity shown in the POS, ERP, or inventory system.
* **Physical shelf stock:** the quantity actually available to customers on the shelf.

This mismatch can cause:

* Lost sales when a system says an item is available but customers cannot find it.
* Wasted staff time through broad manual inventory checks.
* Stock sitting in the backroom while shelves remain empty.
* Poor customer trust and missed product-basket sales.
* Delayed discovery of receiving, transfer, or stock-recording errors.

ShelfSignal is an exception-intelligence prototype, not a replacement for an ERP, POS, camera system, or full inventory-management platform.

## How It Solves the Problem

1. The user loads transaction, inventory, and product CSV files.
2. The application validates data quality and detects missing or inconsistent records.
3. The risk engine compares recent sales behaviour, historical demand, reported system stock, receiving movements, and backroom quantities.
4. The deterministic agent assigns a risk score and explains the evidence.
5. The application identifies a likely issue category.
6. FP-Growth association rules identify related products commonly purchased in the same basket.
7. The agent recommends one practical human action.
8. Staff enter a physical shelf or backroom count.
9. The task is marked confirmed, resolved, or identified as a false alert.

```mermaid
flowchart TD
    A[Load CSV Data] --> B[Validate Data]
    B --> C[Risk Scoring Engine]
    C --> D[Likely Cause Classification]
    D --> E[FP-Growth Basket Analysis]
    E --> F[Human Action Recommendation]
    F --> G[Physical Shelf / Backroom Check]
    G --> H[Human Confirmation and Task Update]
```

## Brief Methodology

### 1. Explainable Risk Scoring

The application scores risk using:

* Historical daily sales velocity.
* Recent sales decline.
* Days since last sale.
* Reported system on-hand quantity.
* Expected inventory ledger quantity.
* Receiving and transfer movement inconsistencies.
* Backroom availability.

High-risk alerts require both positive system stock and abnormal sales inactivity.

### 2. Rule-Based Diagnosis

ShelfSignal classifies observations into these likely issue categories:

* Likely inventory discrepancy.
* Likely backroom misallocation.
* Likely receiving or recording error.
* Stockout risk.
* Monitor.

The app does not claim theft, automatically update stock, or make final inventory decisions.

### 3. Association Rule Mining

FP-Growth groups items bought within the same invoice and finds frequently co-purchased products using:

* Support
* Confidence
* Lift

Association rules provide basket context only and do not prove causation.

### 4. Human-in-the-Loop Validation

The recommended task is generated from deterministic rules and evidence, but staff must verify the shelf and backroom before the issue is confirmed.

## Technology Stack

| Layer             | Technology                                   | Purpose                                     |
| ----------------- | -------------------------------------------- | ------------------------------------------- |
| Frontend          | Next.js, TypeScript, Tailwind CSS            | Static responsive web application           |
| Data Processing   | TypeScript, Papa Parse                       | Browser-based CSV parsing and validation    |
| Analytics         | Custom TypeScript logic                      | Risk scoring and root-cause rules           |
| Association Rules | Custom browser-safe FP-Growth implementation | Basket analysis and related-product context |
| Charts            | Recharts                                     | Sales, inventory, and risk visualisation    |
| Local State       | Browser localStorage                         | Stores demo task feedback locally           |
| Deployment        | Vercel                                       | Free static portfolio deployment            |
| Testing           | Vitest                                       | Unit testing for analytical logic           |

## Business Selling Point

ShelfSignal gives retailers a focused action queue instead of another complex dashboard. Rather than asking staff to manually inspect hundreds of products, it prioritises the SKUs where data suggests a sales-impacting discrepancy may exist. It combines explainable analytics, basket intelligence, and human verification in one lightweight tool that can be demonstrated without ERP access, cameras, paid APIs, or sensitive customer data.

Business benefits include:

* Prioritised store checks instead of broad manual counts.
* Faster discovery of possible shelf availability issues.
* Better awareness of related products that may affect basket value.

## Dataset

The project uses the UCI Machine Learning Repository Online Retail dataset for transaction and basket-analysis patterns.

[UCI Online Retail Dataset](https://archive.ics.uci.edu/dataset/352/online-retail)

> Chen, D. (2015). *Online Retail* [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C5BW33

* The UCI dataset provides transaction-level retail data.
* The original data does not contain shelf counts, ERP inventory, backroom quantities, store layouts, or confirmed phantom inventory events.
* Store IDs, inventory records, backroom quantities, stock discrepancy events, and evaluation labels in ShelfSignal are synthetically generated for demonstration and evaluation.
* The original dataset must not be presented as real shelf-level inventory data.
* Follow the source dataset licence and attribution requirements.

## Screens and Features

* Dashboard
* Exception Queue
* SKU Explorer
* Association Rules Explorer
* Data Upload and Validation
* Methodology and Evaluation Page

## Local Setup

```bash
git clone <repository-url>
cd shelfsignal
npm install
npm run prepare:data
npm run dev
```

Run the quality checks with:

```bash
npm run lint
npm run test
npm run build
```

## Deployment

The app is configured as a static Next.js export and can be deployed through Vercel by importing the GitHub repository.

This project is designed as a personal portfolio demonstration and is not a live production inventory-management system.

## Limitations and Ethical Use

* Uses historical and synthetic data rather than live retailer data.
* Does not connect to a POS, ERP, warehouse-management system, or camera.
* Does not detect theft or identify individuals.
* Does not automatically edit stock records or place purchase orders.
* Requires human verification before an issue is confirmed.
* Association does not imply causation.
* Performance metrics are measured against synthetic injected events, not real store outcomes.

## Future Improvements

* Secure ERP or POS data integration.
* Role-based staff access.
* Store-level workflow notifications.
* Controlled inventory adjustment approval flow.
* Demand forecasting.
* Optional computer-vision shelf verification as a separate future module.
* Multi-store inventory transfer recommendations.

## License

The application code is released under the MIT License, while the dataset remains subject to its original licence and attribution requirements.
