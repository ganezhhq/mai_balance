import { z } from "zod";

export const amountInput = z.string().trim()
  .regex(/^-?\d{1,12}(?:\.\d{1,2})?$/, "Enter an amount with up to 12 digits and two decimal places.")
  .transform((value) => {
    const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
    const magnitude = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    return value.startsWith("-") ? -magnitude : magnitude;
  });
