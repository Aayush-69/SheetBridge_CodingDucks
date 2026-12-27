# SheetBridge — Excel to CRM Importer

A clean, modular Excel/CSV-to-CRM importer that helps teams stop manually copying spreadsheet data into their CRM.

## Key Features
- **Guided 4-Step Import Wizard:** Upload (`.xlsx`, `.xls`, `.csv`, multi-sheet) → Visual Column Mapping → Review & Clean → Results.
- **Smart Auto-Mapping & Saved Templates:** Automatically matches messy spreadsheet headers (with confidence scores) and saves reusable templates for recurring exports.
- **Built-in Data Cleaning:** Strips commas/currency symbols (`$1,200`, `₹1,25,000`, `€8,400`, `KWD 1,500`), parses Excel serial dates and `DD/MM/YYYY`, splits full names, normalizes emails/domains/phones, and fixes title case.
- **Duplicate Detection & Control:** Flags in-file and existing CRM duplicates with per-batch **Update Existing**, **Skip Duplicates**, or **Allow Duplicates** (Deals) policies.
- **Built-in CRM (Contacts, Companies, Deals):** Linked records, search/filter, inline CRUD, Excel export, and accurate **per-currency** pipeline totals.
- **Import History, Error CSV & One-Click Rollback:** Every batch records exact created/updated/skipped/failed counts, generates a downloadable error CSV, and supports atomic rollback (deleting created rows and restoring updated rows).

## Project Structure
```text
sheetbridge-app/
  backend/
    app/
      api/         # FastAPI routers: system, templates, imports, crm
      core/        # Config, field schemas, SQLite connection manager
      schemas/     # Pydantic v2 models
      services/    # cleaner, mapper, validator, crm_service, import_service
      main.py      # App factory & safe SPA static serving
    tests/         # unittest suite (test_pipeline.py)
    main.py        # Uvicorn shim (`uvicorn main:app`)
    run.py         # Direct launcher (`python run.py`)
  frontend/
    src/
      components/  # Sidebar, Modal, Toast, Badge, EmptyState, ErrorBoundary
      features/    # importer/, crm/, templates/, history/
      lib/         # api client, lazy-loaded SheetJS helpers, formatters
      App.tsx
```

## Quick Start

### Single-server mode
```powershell
cd sheetbridge-app\frontend
npm.cmd install
npm.cmd run build

cd ..\backend
python -m pip install -r requirements.txt
python run.py
```
Open **http://127.0.0.1:8000** (or double-click `Start_SheetBridge.bat` in the parent folder).

### Development mode (hot reload)
- Backend: `cd sheetbridge-app\backend && python -m uvicorn main:app --reload --port 8000`
- Frontend: `cd sheetbridge-app\frontend && npm.cmd run dev` → **http://127.0.0.1:5173**

### Run Backend Tests
```powershell
cd sheetbridge-app\backend
python -m unittest discover -s tests -v
```
