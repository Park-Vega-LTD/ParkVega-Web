"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useNextPath } from "@/hooks/use-next-path";
import { SESSION_KEY } from "@/hooks/use-session";
import { clientFetch } from "@/lib/api.client";
import { nextQuery } from "@/lib/auth-redirect";
import type { User } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

/**
 * The exact message the BFF login Route Handler returns on a 401.
 * `clientFetch` throws a generic Error carrying this message (it does not
 * expose the HTTP status), so we match on the message text to distinguish a
 * 401 (wrong credentials) from any other failure.
 * Requirements: 12.3, 12.8
 */
const INCORRECT_CREDENTIALS_MESSAGE = "Incorrect email or password.";
const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Where to return after login, e.g. the booking or food order page.
  const next = useNextPath();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const {
    formState: { isSubmitting },
  } = form;

  async function onSubmit(values: LoginFormValues) {
    setFormError(null);

    try {
      const { user } = await clientFetch<{ user: User }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      // The header reads the cached session; without this it says "Sign in" for up to a minute.
      queryClient.setQueryData(SESSION_KEY, user);

      router.push(next);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";

      if (message === INCORRECT_CREDENTIALS_MESSAGE) {
        // Preserve the email field value; only reset the password.
        form.resetField("password");
        setFormError(INCORRECT_CREDENTIALS_MESSAGE);
      } else {
        setFormError(GENERIC_ERROR_MESSAGE);
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm font-bold uppercase tracking-wider text-primary-ink">
          Park Vega account
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight">
          Welcome back
        </h1>
        <p className="text-muted-foreground">
          Sign in to manage your bookings and plan your day.
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="h-12 rounded-xl bg-background px-4 md:text-base"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <Input
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="h-12 rounded-xl bg-background px-4 md:text-base"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Signing in…" : "Sign in"}
          </Button>

          {formError ? (
            <p
              role="alert"
              className="text-center text-sm font-medium text-destructive"
            >
              {formError}
            </p>
          ) : null}

          {/* The API gives the same 401 for an unknown email and a wrong password, so offer sign-up for both. */}
          {formError === INCORRECT_CREDENTIALS_MESSAGE ? (
            <div className="space-y-3 rounded-xl border border-border bg-muted p-4 text-center">
              <p className="text-sm font-medium">New to Park Vega? You need an account before you can sign in.</p>
              <Button asChild variant="outline" className="w-full">
                <Link href={`/register${nextQuery(next)}`}>Create an account</Link>
              </Button>
            </div>
          ) : null}
        </form>
      </Form>

      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link href={`/register${nextQuery(next)}`} className="font-medium text-primary-ink underline-offset-4 hover:underline">
          Create one
        </Link>
      </p>
    </div>
  );
}
