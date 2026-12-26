import { authJson, currentUser } from "@/server/auth/http";
import { metalQuotes } from "@/server/investments/quotes";

export async function GET() {
  if (!await currentUser()) return authJson({ error: "Sign in to continue." }, 401);
  const quotes = await metalQuotes();
  if (!quotes) return authJson({ error: "Metal prices are temporarily unavailable." }, 503);
  return authJson(quotes);
}
