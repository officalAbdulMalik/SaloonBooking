import { connect, migrate } from "@/db";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL first. Without it the app looks after its own local database.");
  const raw = await connect({ url });
  const ran = await migrate(raw);
  console.log(ran.length ? `Ran ${ran.join(", ")}` : "Nothing to run");
  await raw.close();
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
