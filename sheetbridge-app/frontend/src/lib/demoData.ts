import type { RawRowData } from "../types";

export const DEMO_HEADERS = [
  "Party Name",
  "mail id",
  "Mob",
  "Company",
  "City",
  "Deal Val",
  "Bill Amt",
  "Bill Date",
  "GST No",
  "Remarks",
];

const FIRST_NAMES = [
  "Aarav", "Priya", "Rohan", "Ananya", "Vikram", "Neha", "Siddharth", "Kavita",
  "Aditya", "Pooja", "Karan", "Meera", "Arjun", "Divya", "Rahul", "Ishita",
  "Nikhil", "Tanvi", "Harsh", "Shreya", "Manish", "Ritu", "Deepak", "Nandini", "Yash",
];

const LAST_NAMES = [
  "Sharma", "Patel", "Verma", "Nair", "Mehta", "Gupta", "Iyer", "Rao",
  "Malhotra", "Kulkarni", "Joshi", "Desai", "Singh", "Kapoor", "Bhatia",
];

const COMPANIES = [
  { name: "Meridian Media Pvt Ltd", city: "Mumbai", state: "27" },
  { name: "Bhopal BioLabs", city: "Bhopal", state: "23" },
  { name: "Solstice Solar LLP", city: "Ahmedabad", state: "24" },
  { name: "Zenith FinTech", city: "Bengaluru", state: "29" },
  { name: "Kinetix Works", city: "Pune", state: "27" },
  { name: "Atlas Advisory", city: "Delhi", state: "07" },
  { name: "Harbor Freighters", city: "Chennai", state: "33" },
  { name: "Crestline Retail", city: "Jaipur", state: "08" },
  { name: "Banyan Logistics", city: "Hyderabad", state: "36" },
  { name: "Kestrel Analytics", city: "Indore", state: "23" },
];

const DEAL_AMOUNTS = [
  15000, 22500, 35000, 48000, 50000, 62000, 75000, 84000, 95000, 120000,
  145000, 175000, 210000, 250000,
];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function makeGstin(stateCode: string, idx: number): string {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const a = letters[(idx * 3) % 26];
  const b = letters[(idx * 7 + 2) % 26];
  const num = String(1000 + ((idx * 37) % 8999));
  return `${stateCode}AAB${a}${b}${num}D1Z${(idx % 9) + 1}`;
}

/**
 * Generates a realistic 100-row messy Indian SMB dataset with intentional edge cases:
 * - Extra leading/trailing/double spaces
 * - Uppercase Gmail addresses
 * - Mixed phone formats (+91-..., 10-digit, invalid short phones)
 * - Mixed date formats (YYYY-MM-DD vs DD/MM/YYYY)
 * - Exactly 2 duplicate emails (rows 17 -> dup of row 3, row 52 -> dup of row 11)
 * - Missing critical fields (row 24 missing email, row 67 missing name, row 81 missing amount)
 * - Negative invoice amount (row 44)
 * - 18% GST mismatches (rows 8, 29, 63, 88)
 */
export function generateMessy100Demo(): { filename: string; sheetName: string; headers: string[]; rows: RawRowData[] } {
  const rows: RawRowData[] = [];

  for (let i = 1; i <= 100; i++) {
    const fn = FIRST_NAMES[(i - 1) % FIRST_NAMES.length];
    const ln = LAST_NAMES[((i - 1) * 3 + Math.floor(i / 5)) % LAST_NAMES.length];
    const co = COMPANIES[(i - 1) % COMPANIES.length];
    const baseDeal = DEAL_AMOUNTS[(i * 5) % DEAL_AMOUNTS.length];
    const expectedInvoice = Math.round(baseDeal * 1.18 * 100) / 100;

    // Default clean values (some intentionally messy in formatting)
    let partyName = `${fn} ${ln}`;
    let email = `${fn.toLowerCase()}.${ln.toLowerCase()}${i}@gmail.com`;
    const basePhoneNum = `${7 + (i % 3)}${String(100000000 + i * 731917).slice(0, 9)}`;
    let phone =
      i % 3 === 0
        ? `+91-${basePhoneNum.slice(0, 5)}-${basePhoneNum.slice(5)}`
        : i % 3 === 1
        ? basePhoneNum
        : `91 ${basePhoneNum.slice(0, 5)} ${basePhoneNum.slice(5)}`;
    const day = ((i * 2) % 27) + 1;
    const month = ((i % 3) + 1); // Jan..Mar 2026
    let billDate =
      i % 2 === 0
        ? `2026-${pad(month)}-${pad(day)}`
        : `${pad(day)}/${pad(month)}/2026`;
    let dealVal = String(baseDeal);
    let billAmt = String(expectedInvoice);
    let remarks = i % 4 === 0 ? "Annual AMC retainer" : i % 4 === 1 ? "CRM onboarding & training" : i % 4 === 2 ? "Q1 software license" : "Implementation sprint";

    // Extra spaces & uppercase Gmail normalization cases
    if (i % 7 === 0) {
      partyName = `  ${fn}  ${ln} `;
      remarks = `  ${remarks}  `;
    }
    if (i % 6 === 0) {
      email = email.toUpperCase();
    }

    // Intentional 2 duplicate emails
    if (i === 17) {
      const target = rows[2].raw; // row 3
      partyName = target["Party Name"].trim();
      email = target["mail id"].toUpperCase();
      phone = target["Mob"];
      remarks = "Re-submitted entry (duplicate email)";
    } else if (i === 52) {
      const target = rows[10].raw; // row 11
      partyName = target["Party Name"].trim();
      email = ` ${target["mail id"].toLowerCase()} `;
      phone = target["Mob"];
      remarks = "Follow-up sheet duplicate";
    }

    // Intentional 18% GST mismatches
    if (i === 8 || i === 29 || i === 63 || i === 88) {
      billAmt = String(baseDeal + 5000); // wrong GST (not * 1.18)
      remarks = "Manual bill calc (check GST 18%)";
    }

    // Intentional invalid phones (Review)
    if (i === 14 || i === 73) {
      phone = "98765";
      remarks = "Incomplete phone number";
    }

    // Intentional missing fields (Block)
    if (i === 24) {
      email = "";
      remarks = "Missing email address";
    } else if (i === 67) {
      partyName = "";
      remarks = "Missing client name";
    } else if (i === 81) {
      billAmt = "";
      remarks = "Missing invoice amount";
    }

    // Intentional negative amount (Block)
    if (i === 44) {
      billAmt = String(-Math.abs(expectedInvoice));
      remarks = "Credit note / negative entry";
    }

    // Intentional extra spaces in city occasionally
    const city = i % 9 === 0 ? `  ${co.city} ` : co.city;

    rows.push({
      rowNumber: i,
      raw: {
        "Party Name": partyName,
        "mail id": email,
        "Mob": phone,
        "Company": co.name,
        "City": city,
        "Deal Val": dealVal,
        "Bill Amt": billAmt,
        "Bill Date": billDate,
        "GST No": makeGstin(co.state, i),
        "Remarks": remarks,
      },
    });
  }

  return {
    filename: "Indian_SMB_Messy_100Rows.xlsx",
    sheetName: "Sales_Q1_2026",
    headers: DEMO_HEADERS,
    rows,
  };
}
