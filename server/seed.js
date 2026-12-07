import { id, now, passwordHash } from "./security.js";
export const products = ["GST Surrogate", "Banking", "Income"];
export function initialRequests(parties = []) {
  return [
    {
      id: id("req"),
      type: "bank_statement",
      label: "Business bank statements",
      subjectId: "business",
      period: "Period to be confirmed for selected lenders",
      status: "outstanding",
    },
    {
      id: id("req"),
      type: "gst",
      label: "GST returns",
      subjectId: "business",
      period: "Product-specific return history",
      status: "outstanding",
    },
    {
      id: id("req"),
      type: "itr",
      label: "ITR and financial statements",
      subjectId: "business",
      period: "Financial years to be confirmed",
      status: "outstanding",
    },
    ...parties.map((p) => ({
      id: id("req"),
      type: "pan",
      label: `${p.name} · PAN / identity`,
      subjectId: p.id,
      period: "Current document",
      status: "outstanding",
    })),
  ];
}
export function fixtureFinance(offset = 0) {
  const months = [
    "Jun 2026",
    "Jul 2026",
    "Aug 2026",
    "Sep 2026",
    "Oct 2026",
    "Nov 2026",
  ];
  return {
    source: "synthetic",
    coverage: "6 months · 2 business accounts · sample only",
    accounts: [
      {
        id: "acc_hdfc",
        bank: "HDFC Bank",
        last4: "4821",
        type: "Current account",
        months: months.map((month, i) => ({
          month,
          credits:
            [1280000, 1420000, 1360000, 1530000, 1620000, 1780000][i] + offset,
          debits: [1080000, 1190000, 1150000, 1280000, 1360000, 1440000][i],
          balance: [380000, 410000, 390000, 460000, 490000, 540000][i],
          internalCredits: 100000,
          internalDebits: 0,
        })),
      },
      {
        id: "acc_icici",
        bank: "ICICI Bank",
        last4: "9065",
        type: "Current account",
        months: months.map((month, i) => ({
          month,
          credits: [380000, 420000, 390000, 460000, 510000, 540000][i],
          debits: [410000, 430000, 420000, 480000, 510000, 530000][i],
          balance: [140000, 150000, 145000, 170000, 190000, 210000][i],
          internalCredits: 0,
          internalDebits: 100000,
        })),
      },
    ],
    gstMonthly: [1540000, 1680000, 1640000, 1830000, 1980000, 2160000],
    existingEmi: 112000,
    observations: [
      "₹6 lakh of confirmed transfers between own accounts are excluded from receipts.",
      "November sales are above June; investigate seasonality with a longer history.",
      "Two historical repayment events need lender-specific review.",
    ],
  };
}
export async function seed(db) {
  if (await db.get("SELECT id FROM workspaces LIMIT 1")) return;
  for (const [tenant, brand, short] of [
    ["kredence", "Kredence", "KD"],
    ["summit", "Summit Finance", "SF"],
  ]) {
    await db.run("INSERT INTO workspaces(id,data) VALUES(?,?)", [
      tenant,
      JSON.stringify({
        name: brand,
        initials: short,
        accent: tenant === "kredence" ? "#17664f" : "#3d4eab",
      }),
    ]);
    const users =
      tenant === "kredence"
        ? [
            ["operations", "Ananya Rao", ["operations"]],
            ["analyst", "Arjun Mehta", ["credit_analyst"]],
            ["approver", "Priya Shah", ["approver"]],
            ["admin", "Nikhil Sen", ["administrator"]],
            ["viewer", "Riya Das", ["view_only"]],
          ]
        : [["operations", "Dev Malhotra", ["operations"]]];
    for (const [handle, name, roles] of users)
      await db.run(
        "INSERT INTO users(id,tenant_id,email,password_hash,data) VALUES(?,?,?,?,?)",
        [
          id("usr"),
          tenant,
          `${handle}@${tenant}.demo`,
          passwordHash("Demo@2026"),
          JSON.stringify({ name, roles }),
        ],
      );
  }
  const items = [
    [
      "app_aarav",
      "Aarav Precision Components",
      "Private Limited",
      1800000,
      "Bengaluru",
      "Review findings",
      "manufacturing",
      true,
    ],
    [
      "app_meera",
      "Meera Textile Traders",
      "Sole Proprietorship",
      750000,
      "Ahmedabad",
      "Collect documents",
      "wholesale",
      true,
    ],
    [
      "app_bluepeak",
      "Bluepeak Logistics LLP",
      "LLP",
      2000000,
      "Pune",
      "Run analysis",
      "services",
      true,
    ],
    [
      "app_northstar",
      "Northstar Foods & Co.",
      "Partnership",
      1200000,
      "Mumbai",
      "Identify business",
      "retail",
      true,
    ],
    [
      "app_summit",
      "Summit Sample Business",
      "Sole Proprietorship",
      500000,
      "Delhi",
      "Collect documents",
      "services",
      true,
    ],
  ];
  for (const [
    caseId,
    name,
    constitution,
    amount,
    city,
    stage,
    sector,
    synthetic,
  ] of items) {
    const parties = [
      {
        id: id("person"),
        name: caseId === "app_aarav" ? "Rohan Kapoor" : "Sample Applicant",
        role:
          constitution === "Sole Proprietorship"
            ? "Proprietor"
            : "Director / partner",
        mobile: "9000000001",
        pan: "SAMPLE-PAN",
        bureau: {
          source: "synthetic",
          score: 742,
          status: "Review required",
          events: [
            { month: "Jul 2026", instances: 1, daysPastDue: 12 },
            { month: "Apr 2026", instances: 1, daysPastDue: 5 },
          ],
        },
      },
    ];
    if (caseId === "app_aarav")
      parties.push({
        id: id("person"),
        name: "Aditi Kapoor",
        role: "Director",
        mobile: "9000000002",
        pan: "SAMPLE-PAN",
        bureau: {
          source: "synthetic",
          score: 768,
          status: "No sample adverse events",
          events: [],
        },
      });
    const requests = initialRequests(parties);
    const data = {
      name,
      constitution,
      amount,
      city,
      sector,
      stage,
      synthetic,
      createdAt: now(),
      products,
      parties,
      requests,
      bankAccounts: [
        { id: "acc_hdfc", bank: "HDFC Bank", last4: "4821" },
        { id: "acc_icici", bank: "ICICI Bank", last4: "9065" },
      ],
      businessPan: "SAMPLE-PAN",
      gstin: "SAMPLE-GSTIN",
      vintageMonths: 48,
      consents: [],
      facts: {
        annualTurnover: {
          value: 21800000,
          unit: "INR",
          status: "verified",
          source: "synthetic",
        },
        pat: {
          value: 1840000,
          unit: "INR",
          status: "verified",
          source: "synthetic",
        },
        gstMonths: {
          value: 18,
          unit: "months",
          status: "verified",
          source: "synthetic",
        },
      },
      commercialBureau: {
        source: "synthetic",
        rank: 4,
        reportDate: "2026-11-01",
        status: "Sample report",
      },
      notes:
        "Synthetic demonstration case. No real credit report has been obtained.",
    };
    await db.run(
      "INSERT INTO applications(id,tenant_id,version,data,updated_at) VALUES(?,?,?,?,?)",
      [
        caseId,
        caseId === "app_summit" ? "summit" : "kredence",
        1,
        JSON.stringify(data),
        now(),
      ],
    );
    if (caseId === "app_aarav")
      await db.run(
        "INSERT INTO artifacts(id,tenant_id,application_id,kind,data,created_at) VALUES(?,?,?,?,?,?)",
        [
          id("analysis"),
          "kredence",
          caseId,
          "analysis",
          JSON.stringify({
            inputVersion: 1,
            ...fixtureFinance(),
            mode: "sample",
            createdBy: "seed",
          }),
          now(),
        ],
      );
  }
}
