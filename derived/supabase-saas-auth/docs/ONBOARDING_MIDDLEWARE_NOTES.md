# Onboarding middleware notes

This note records the onboarding redirect behavior that belongs in application middleware rather than in a database migration.

After login, check whether the user's profile has completed onboarding. If the authenticated user has not completed onboarding and the current route is not under `/onboarding`, redirect the user to the onboarding page.

A server component can make the same decision after loading the user's own profile:

```ts
const { data: profile } = await supabase
  .from('profiles')
  .select('onboarding_completed')
  .eq('id', user.id)
  .single()

if (!profile?.onboarding_completed) redirect('/onboarding')
```

The `profiles: own` row-level security policy controls access to a user's own profile. Onboarding completion is server-controlled by the hardened database triggers and invitation/onboarding RPCs; authenticated users must not be allowed to update `onboarding_completed` directly.
