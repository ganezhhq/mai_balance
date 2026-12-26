import { z } from "zod";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const loginInput = z.object({
  email,
  password: z.string().min(1).max(256),
});

export const createUserInput = loginInput.extend({
  name: z.string().trim().min(1).max(80),
  password: z.string().min(15).max(256),
});
