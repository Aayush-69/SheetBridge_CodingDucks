from __future__ import annotations

from typing import Any

SAMPLE_DATASETS: dict[str, dict[str, Any]] = {
    "contacts": {
        "filename": "Q1_Sales_Leads_Messy.xlsx",
        "sheet_name": "Leads",
        "headers": ["Full Name", "Work Email", "Mobile", "Organization", "Designation", "Lead Stage", "Location", "Comments"],
        "rows": [
            {"Full Name": "  priya sharma ", "Work Email": "PRIYA@MERIDIAN.IO", "Mobile": "9876543210", "Organization": "Meridian Design Co", "Designation": "Creative Director", "Lead Stage": "hot", "Location": "Mumbai", "Comments": "Met at design summit"},
            {"Full Name": "marcus chen", "Work Email": "m.chen@northstar-ops.com", "Mobile": "+1 (415) 555-0142", "Organization": "Northstar Logistics", "Designation": "VP Operations", "Lead Stage": "contacted", "Location": "San Francisco", "Comments": "Asked for pilot"},
            {"Full Name": "Elena Rostova", "Work Email": "elena@@kestrel.ai", "Mobile": "442079460958", "Organization": "Kestrel Analytics", "Designation": "Head of Data", "Lead Stage": "new", "Location": "London", "Comments": "Typo in email (double @)"},
            {"Full Name": "PRIYA SHARMA", "Work Email": "priya@meridian.io", "Mobile": "9876543210", "Organization": "Meridian Design Co", "Designation": "Creative Director", "Lead Stage": "qualified", "Location": "Mumbai", "Comments": "Duplicate row in sheet"},
            {"Full Name": "david park", "Work Email": "david@gmial.com", "Mobile": "312-555-0199", "Organization": "Harborline Freight", "Designation": "Operations Lead", "Lead Stage": "customer", "Location": "Chicago", "Comments": "Typo in domain (gmial.com)"},
            {"Full Name": "Ananya Verma", "Work Email": "ananya@banyanadvisory.in", "Mobile": "9123456789.0", "Organization": "Banyan Advisory", "Designation": "Managing Partner", "Lead Stage": "sql", "Location": "Bengaluru", "Comments": "Needs quarterly rollout"},
            {"Full Name": "Tom Baker", "Work Email": "", "Mobile": "555-0100", "Organization": "Acme Retail", "Designation": "Buyer", "Lead Stage": "new", "Location": "Austin", "Comments": "Missing email address"},
        ],
    },
    "companies": {
        "filename": "Target_Accounts_2027.xlsx",
        "sheet_name": "Accounts",
        "headers": ["Account Name", "Website", "Sector", "Headcount", "HQ City", "Nation", "Assigned To"],
        "rows": [
            {"Account Name": "  Meridian Design Co ", "Website": "https://www.meridian.io/about", "Sector": "Design Agency", "Headcount": "25-50", "HQ City": "Mumbai", "Nation": "India", "Assigned To": "Alex"},
            {"Account Name": "Northstar Logistics", "Website": "www.northstar-ops.com", "Sector": "Supply Chain", "Headcount": "200+", "HQ City": "San Francisco", "Nation": "USA", "Assigned To": "Jordan"},
            {"Account Name": "Kestrel Analytics", "Website": "kestrel.ai", "Sector": "SaaS", "Headcount": "50-100", "HQ City": "London", "Nation": "UK", "Assigned To": "Sam"},
            {"Account Name": "Northstar Logistics", "Website": "https://northstar-ops.com", "Sector": "Logistics", "Headcount": "250", "HQ City": "San Francisco", "Nation": "USA", "Assigned To": "Jordan"},
            {"Account Name": "", "Website": "invalid", "Sector": "Retail", "Headcount": "10", "HQ City": "Austin", "Nation": "USA", "Assigned To": "Unassigned"},
        ],
    },
    "deals": {
        "filename": "Pipeline_Forecast.xlsx",
        "sheet_name": "Deals",
        "headers": ["Opportunity", "Account", "Client Email", "Deal Amount", "Stage", "Expected Close", "Deal Owner"],
        "rows": [
            {"Opportunity": "Annual CRM Migration", "Account": "Meridian Design Co", "Client Email": "priya@meridian.io", "Deal Amount": "$12,500.00", "Stage": "proposal sent", "Expected Close": "15/02/2027", "Deal Owner": "Alex"},
            {"Opportunity": "India Ops Rollout", "Account": "Banyan Advisory", "Client Email": "ananya@banyanadvisory.in", "Deal Amount": "₹1,25,000", "Stage": "qualified", "Expected Close": "2027-03-01", "Deal Owner": "Jordan"},
            {"Opportunity": "Enterprise Data Sync", "Account": "Northstar Logistics", "Client Email": "m.chen@northstar-ops.com", "Deal Amount": "KWD 1,500", "Stage": "negotiation", "Expected Close": "46450", "Deal Owner": "Sam"},
            {"Opportunity": "EU Advisory Retainer", "Account": "Kestrel Analytics", "Client Email": "elena@kestrel.ai", "Deal Amount": "€8,400", "Stage": "closed won", "Expected Close": "Jan 25, 2027", "Deal Owner": "Alex"},
            {"Opportunity": "Broken Deal Row", "Account": "Test Co", "Client Email": "not-an-email", "Deal Amount": "abc", "Stage": "new", "Expected Close": "bad-date", "Deal Owner": "Sam"},
        ],
    },
}
