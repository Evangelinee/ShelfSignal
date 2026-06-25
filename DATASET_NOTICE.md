# Dataset Notice

The transaction source is the **Online Retail** dataset from the UCI Machine
Learning Repository:

- Chen, D. (2015). *Online Retail* [Dataset]. UCI Machine Learning Repository.
- https://doi.org/10.24432/C5BW33
- https://archive.ics.uci.edu/dataset/352/online+retail

The source contains transactions for a UK-based non-store online retailer
between December 2010 and December 2011. ShelfSignal removes cancellations,
non-positive quantities and prices, and incomplete product rows before creating
the browser-sized demo extract.

The following ShelfSignal fields are synthetic and are not claims about the
original retailer:

- Store IDs and the assignment of invoices to stores
- Product categories, reorder points, and shelf zones
- Daily inventory and stock-movement records
- Shelf and backroom physical quantities
- Inventory discrepancy events and ground-truth labels

Public demo files intentionally omit physical shelf counts and hidden
ground-truth labels. Those fields exist only in the ignored
`data/private/ground_truth_events.csv` evaluation file.
