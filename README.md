# SheetBridge — Excel to CRM Importer

**SheetBridge** helps companies move messy Excel/CSV spreadsheets into their CRM accurately — without manual copy-paste.

## Highlights
- **Guided 4-Step Import Wizard:** Upload (`.xlsx`, `.xls`, `.csv`, multi-sheet) → Visual Column Mapping → Review & Clean → Results.
- **Smart Auto-Mapping & Reusable Templates:** Automatically detects header matches with confidence scores and saves column-mapping templates for recurring files.
- **Data Quality Score & One-Click Auto-Fix:** Live `0–100` score (Grade `A–D`) covering Validity, Uniqueness, and Completeness, with email typo detection (`gmial.com`, `@@`) and expandable **Before → After** cleaning diffs.
- **Built-in CRM (Contacts, Companies, Deals):** Linked records, exact/in-file duplicate handling (`Update`, `Skip`, or `Allow`), drag-and-drop **Deals Kanban Board**, Excel export, and accurate **per-currency** totals (`USD`, `INR`, `EUR`, `KWD`, etc.).
- **Safe Imports & Live Sync:** Downloadable error CSVs, one-click atomic **Batch Rollback**, and outbound `HMAC-SHA256`-signed webhooks (`Webhooks & Sync`) with a built-in demo echo endpoint.

## Repository Layout
```text
.
├── Start_SheetBridge.bat   # One-click Windows launcher
├── sheetbridge-app/
│   ├── backend/            # FastAPI + SQLite modular backend + unittest suite
│   └── frontend/           # React + TypeScript + Vite + Tailwind CSS + SheetJS
└── pitch/                  # Hackathon pitch deck, previews, and builder scripts
```

## Quick Start
See [sheetbridge-app/README.md](sheetbridge-app/README.md) for full setup, dev mode, and test commands — or double-click `Start_SheetBridge.bat` on Windows.

```powershell
# Run backend tests
cd sheetbridge-app\backend
python -m unittest discover -s tests -v
```
