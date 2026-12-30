import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { monthRows } from "@/lib/admin";
import { csv } from "@/lib/csv";

export async function GET(request: NextRequest) {
  await requireAdmin();
  const month = request.nextUrl.searchParams.get("month") ?? "";
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return new Response("Choose a month", { status: 400 });
  const { rows, fee } = await monthRows(month);
  return csv(`fees-${month}`, [["Salon", "Area", "Finished visits", "Value", `Fee at ${fee}%`], ...rows.map((r) => [r.name, r.area, r.visits, (r.cents / 100).toFixed(2), (r.due / 100).toFixed(2)])]);
}
